import { useEffect, useMemo, useState } from 'react';
import {
  getPromotionsApi,
  getRecentInvoicesApi,
  getSuppliersApi,
  getWarehouseProductsApi,
  queryAssistantApi,
} from '../api';
import { FULL_CATALOG_PRODUCTS, syncUnifiedCatalog } from '../data/fullCatalog.js';
import { loadSharedCatalog } from '../utils/catalogSync.js';
import { getAllMovements } from '../utils/inventoryLedger.js';
import { loadLowStockConfig } from '../utils/lowStockConfig.js';
import {
  answerWinMartAssistantQuery,
  computeDemandForecast,
  evaluateStoreAlerts,
} from '../utils/winmartIntelligenceEngine.js';

const CHAT_THREADS_KEY = 'winmart_staff_ai_threads_v1';

const SUGGESTED_DATA_QUESTIONS = [
  'Hôm nay bán được bao nhiêu đơn?',
  'Sản phẩm nào bán chạy nhất tuần này?',
  'Có bao nhiêu sản phẩm sắp hết hàng?',
  'Sản phẩm nào có doanh thu thấp nhất?',
  'Hóa đơn nào chưa thanh toán?',
  'Nhà cung cấp nào đang cung cấp nhiều sản phẩm nhất?',
];

const SUGGESTED_GUIDE_QUESTIONS = [
  'Hướng dẫn tạo hóa đơn POS WinMart',
  'Hướng dẫn nhập kho theo lô FEFO',
  'Hướng dẫn tạo chương trình khuyến mãi',
  'Giải thích các trạng thái hóa đơn',
  'Hướng dẫn xử lý khi sản phẩm hết hàng / cận date',
];

const readLocalInvoicesSafe = () => {
  try {
    const raw = localStorage.getItem('winmart_local_synced_invoices_v1');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export default function AiAssistantPage({
  user,
  role = 'manager',
  quickData = {},
  onNavigateTab,
}) {
  const [products, setProducts] = useState(() =>
    Array.isArray(quickData?.quickProducts) && quickData.quickProducts.length > 0
      ? quickData.quickProducts
      : loadSharedCatalog(FULL_CATALOG_PRODUCTS)
  );
  const [invoices, setInvoices] = useState(() =>
    Array.isArray(quickData?.quickInvoices) && quickData.quickInvoices.length > 0
      ? quickData.quickInvoices
      : readLocalInvoicesSafe()
  );
  const [promotions, setPromotions] = useState(() =>
    Array.isArray(quickData?.quickPromos) ? quickData.quickPromos : []
  );
  const [suppliers, setSuppliers] = useState([]);
  const [inputText, setInputText] = useState('');
  const [asking, setAsking] = useState(false);

  const [threads, setThreads] = useState(() => {
    try {
      const raw = localStorage.getItem(CHAT_THREADS_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
    return [
      {
        id: 'THREAD-DEFAULT',
        title: 'Phân tích vận hành hôm nay',
        createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        messages: [],
      },
    ];
  });
  const [activeThreadId, setActiveThreadId] = useState(() => threads[0]?.id || 'THREAD-DEFAULT');

  useEffect(() => {
    Promise.all([
      getWarehouseProductsApi().catch(() => null),
      getRecentInvoicesApi().catch(() => null),
      getPromotionsApi().catch(() => null),
      getSuppliersApi().catch(() => null),
    ]).then(([prods, invs, promos, sups]) => {
      if (Array.isArray(prods) && prods.length > 0) setProducts(syncUnifiedCatalog(prods, {}, 'assistant-sync'));
      if (Array.isArray(invs) && invs.length > 0) {
        const local = readLocalInvoicesSafe();
        const seen = new Set();
        const merged = [];
        [...local, ...invs].forEach((r) => {
          const id = String(r?.MaHD || r?.mahd || '').trim();
          if (id && seen.has(id)) return;
          if (id) seen.add(id);
          merged.push(r);
        });
        setInvoices(merged);
      }
      if (Array.isArray(promos)) setPromotions(promos);
      if (Array.isArray(sups)) setSuppliers(sups);
    });
  }, []);

  const persistThreads = (next) => {
    setThreads(next);
    try {
      localStorage.setItem(CHAT_THREADS_KEY, JSON.stringify(next.slice(0, 12)));
    } catch {}
  };

  const alerts = useMemo(
    () =>
      evaluateStoreAlerts({
        products,
        invoices,
        movements: getAllMovements(),
        lowStockConfig: loadLowStockConfig(),
      }),
    [products, invoices]
  );

  const forecastSummary = useMemo(
    () =>
      computeDemandForecast({
        products,
        invoices,
        movements: getAllMovements(),
        windowDays: 14,
        leadTimeDays: 2,
        safetyDays: 3,
      }),
    [products, invoices]
  );

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );

  // Gợi ý chủ động sáng nay (Mục 5.1.C)
  const proactiveBriefings = useMemo(() => {
    const out = [];
    const topDemandNeed = forecastSummary.items.find((x) => x.suggestedQtyQ > 0);
    if (topDemandNeed) {
      out.push({
        id: 'brief-demand',
        tag: 'Đề xuất nhập hàng',
        title: `Sản phẩm ${topDemandNeed.TenSP} đang tiêu thụ tăng`,
        body: `Tốc độ bán TB ~${topDemandNeed.avgDailyD} ${topDemandNeed.DonVi}/ngày, tồn kho hiện còn ${topDemandNeed.currentStockI} ${topDemandNeed.DonVi}. Bạn nên kiểm tra nhu cầu nhập thêm +${topDemandNeed.suggestedQtyQ} ${topDemandNeed.DonVi} để tránh hết hàng.`,
        actionLabel: 'Xem dự báo nhập',
        targetTab: 'forecast',
      });
    }
    const urgentAlert = alerts.find((a) => !a.isResolved && a.urgent);
    if (urgentAlert) {
      out.push({
        id: 'brief-alert',
        tag: 'Cảnh báo vận hành',
        title: urgentAlert.title,
        body: urgentAlert.detail,
        actionLabel: 'Mở Cảnh báo',
        targetTab: 'alerts',
      });
    }
    const unpaidCnt = alerts.filter((a) => a.type === 'UNPAID_TX' && !a.isResolved).length;
    if (unpaidCnt > 0) {
      out.push({
        id: 'brief-unpaid',
        tag: 'Đối soát thanh toán',
        title: `${unpaidCnt} giao dịch đang chờ xác nhận thanh toán`,
        body: 'Kiểm tra lại các hóa đơn QR / Chuyển khoản chưa hoàn tất tại quầy POS.',
        actionLabel: 'Kiểm tra hóa đơn',
        targetTab: 'pos',
      });
    }
    if (out.length === 0 && forecastSummary.items.length > 0) {
      const topItem = forecastSummary.items[0];
      out.push({
        id: 'brief-velocity',
        tag: 'Theo dõi tiêu thụ',
        title: `Nhóm tốc độ bán cao: ${topItem.TenSP}`,
        body: `Tốc độ bán ước tính ${topItem.avgDailyD} ${topItem.DonVi}/ngày, tồn hiện tại ${topItem.currentStockI} ${topItem.DonVi} (đủ bán ~${topItem.daysRemaining} ngày). Tiếp tục theo dõi để đặt hàng trước khi chạm điểm đặt lại (${topItem.reorderPoint} ${topItem.DonVi}).`,
        actionLabel: 'Mở Dự báo nhập',
        targetTab: 'forecast',
      });
      out.push({
        id: 'brief-health',
        tag: 'Trạng thái cửa hàng',
        title: `Tồn kho & vận hành đang ổn định (${products.length.toLocaleString()} mặt hàng)`,
        body: 'Chưa phát sinh cảnh báo hết hàng hay hóa đơn quá hạn chưa xử lý. Bạn có thể hỏi dữ liệu trực tiếp hoặc kiểm tra ngưỡng cảnh báo.',
        actionLabel: 'Mở Trung tâm Cảnh báo',
        targetTab: 'alerts',
      });
    }
    return out;
  }, [forecastSummary, alerts, products.length]);

  const handleNewConversation = () => {
    const newThread = {
      id: `THREAD-${Date.now()}`,
      title: `Phiên hỏi đáp ${threads.length + 1}`,
      createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      messages: [],
    };
    const next = [newThread, ...threads].slice(0, 12);
    persistThreads(next);
    setActiveThreadId(newThread.id);
  };

  const handleAsk = async (rawQuestion) => {
    const question = (rawQuestion ?? inputText).trim();
    if (!question || asking) return;
    setAsking(true);
    setInputText('');

    const userMsg = {
      id: `U-${Date.now()}`,
      sender: 'user',
      text: question,
      time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    };

    try {
      // Thử truy vấn qua endpoint kiểm soát an toàn phía Backend trước, kết hợp dữ liệu realtime trên client
      let serverRes = null;
      try {
        serverRes = await queryAssistantApi(question, role);
      } catch {
        serverRes = null;
      }

      const localAns = answerWinMartAssistantQuery({
        question,
        role,
        products,
        invoices,
        promotions,
        suppliers,
        alerts,
        forecastSummary,
      });

      const mergedRows =
        serverRes && serverRes.allowed === false
          ? []
          : serverRes && Array.isArray(serverRes.rows) && serverRes.rows.length > 0 && localAns.rows?.length === 0
          ? serverRes.rows.map((r) => {
              const vals = Object.values(r);
              return { cột1: String(vals[0] ?? ''), cột2: String(vals[1] ?? ''), cột3: String(vals[2] ?? '') };
            })
          : localAns.rows || [];

      const finalText =
        serverRes && serverRes.allowed === false
          ? serverRes.answer
          : serverRes?.answer && serverRes.rows?.length > 0 && !localAns.text
          ? serverRes.answer
          : localAns.text;

      const aiMsg = {
        id: `A-${Date.now() + 1}`,
        sender: 'assistant',
        text: finalText,
        rows: mergedRows,
        action: localAns.action || null,
        sourceBadge: serverRes?.intent ? `SQL an toàn (${serverRes.intent})` : 'Phân tích dữ liệu WinMart',
        time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      };

      const updatedThreads = threads.map((th) => {
        if (th.id !== activeThread.id) return th;
        const firstUserTitle = th.messages.length === 0 ? question.slice(0, 32) : th.title;
        return {
          ...th,
          title: firstUserTitle,
          messages: [...th.messages, userMsg, aiMsg],
        };
      });
      persistThreads(updatedThreads);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <style>{`
        .ai-page-grid { display: grid; grid-template-columns: 270px minmax(0, 1fr); gap: 14px; align-items: start; }
        .ai-thread-btn { width: 100%; text-align: left; background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px; padding: 8px 10px; font-size: 12.5px; color: #1F2937; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 6px; }
        .ai-thread-btn.active { background: #FFF5F5; border-color: #D32F2F; color: #B91C1C; font-weight: 700; }
        .ai-prompt-pill { width: 100%; text-align: left; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 8px; padding: 6px 9px; font-size: 12px; color: #374151; cursor: pointer; }
        .ai-prompt-pill:hover { background: #FFF5F5; border-color: #FCA5A5; color: #B91C1C; }
        .ai-chat-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 14px; display: flex; flex-direction: column; min-height: 580px; overflow: hidden; }
        .ai-chat-scroll { flex: 1; padding: 16px; display: flex; flex-direction: column; gap: 12px; overflow-y: auto; max-height: 540px; background: #F9FAFB; }
        .ai-msg-user { align-self: flex-end; max-width: 78%; background: #D32F2F; color: #FFFFFF; border-radius: 14px 14px 4px 14px; padding: 10px 14px; font-size: 13px; font-weight: 600; }
        .ai-msg-ai { align-self: flex-start; max-width: 92%; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 14px 14px 14px 4px; padding: 12px 14px; font-size: 13px; color: #1F2937; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04); }
        @media (max-width: 960px) { .ai-page-grid { grid-template-columns: 1fr; } }
      `}</style>

      {/* Top Briefing Header */}
      <div className="card" style={{ padding: '14px 18px', background: 'linear-gradient(90deg, #FFF5F5 0%, #FFFFFF 65%)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ color: '#D32F2F', margin: 0, fontSize: '18px', fontWeight: 800 }}>Trợ lý WinMart AI</h2>
              <span className="badge-ok" style={{ fontSize: '11px' }}>Truy vấn an toàn theo quyền ({user?.ChucVu || role})</span>
            </div>
            <div style={{ fontSize: '12.5px', color: '#4B5563', marginTop: '3px' }}>
              Hỏi đáp dữ liệu cửa hàng bằng tiếng Việt, hướng dẫn quy trình POS/Kho và tự động đề xuất nhập hàng
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn-outline" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => onNavigateTab?.('alerts')}>
              Cảnh báo ({alerts.filter((a) => !a.isResolved).length})
            </button>
            <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => onNavigateTab?.('forecast')}>
              Dự báo nhập hàng ({forecastSummary.urgentCount})
            </button>
          </div>
        </div>
      </div>

      <div className="ai-page-grid">
        {/* Cột trái: Lịch sử trò chuyện + Câu hỏi gợi ý */}
        <aside className="card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <button type="button" className="btn-red" style={{ width: '100%', padding: '8px 12px', fontSize: '13px' }} onClick={handleNewConversation}>
            + Cuộc trò chuyện mới
          </button>

          <div>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#6B7280', textTransform: 'uppercase', marginBottom: '6px' }}>
              Lịch sử trò chuyện
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', maxHeight: '165px', overflowY: 'auto' }}>
              {threads.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  className={`ai-thread-btn ${th.id === activeThread?.id ? 'active' : ''}`}
                  onClick={() => setActiveThreadId(th.id)}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{th.title}</span>
                  <span style={{ fontSize: '10.5px', color: '#9CA3AF', flexShrink: 0 }}>{th.messages.length}</span>
                </button>
              ))}
            </div>
          </div>

          <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: '10px' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#B91C1C', marginBottom: '6px' }}>
              A. Hỏi đáp dữ liệu cửa hàng
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              {SUGGESTED_DATA_QUESTIONS.map((q) => (
                <button key={q} type="button" className="ai-prompt-pill" onClick={() => handleAsk(q)}>
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: '10px' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#374151', marginBottom: '6px' }}>
              B. Hướng dẫn nghiệp vụ WinMart
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              {SUGGESTED_GUIDE_QUESTIONS.map((q) => (
                <button key={q} type="button" className="ai-prompt-pill" onClick={() => handleAsk(q)}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Cột phải: Hội thoại & Phân tích đề xuất */}
        <section className="ai-chat-card" aria-label="Cửa sổ Trợ lý WinMart AI">
          <div style={{ padding: '12px 16px', background: '#FFFFFF', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <b style={{ fontSize: '14px', color: '#111827' }}>{activeThread?.title}</b>
              <div style={{ fontSize: '11.5px', color: '#6B7280' }}>
                Hệ thống sử dụng danh sách truy vấn SQL kiểm soát sẵn, kiểm tra phân quyền vai trò trước khi trả lời
              </div>
            </div>
            <button type="button" className="btn-outline" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => handleAsk('Phân tích tổng quan cửa hàng hôm nay')}>
              Tóm tắt buổi sáng
            </button>
          </div>

          <div className="ai-chat-scroll">
            {/* Phân tích chủ động ban đầu (Mục 5.1.C) */}
            {proactiveBriefings.length > 0 && (
              <div style={{ background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: '12px', padding: '12px 14px' }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#B91C1C', marginBottom: '8px' }}>
                  C. Phân tích &amp; Đề xuất chủ động từ WinMart AI
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
                  {proactiveBriefings.map((br) => (
                    <div key={br.id} style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '9px 11px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '6px' }}>
                      <div>
                        <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#D32F2F', textTransform: 'uppercase' }}>{br.tag}</span>
                        <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#111827', marginTop: '2px' }}>{br.title}</div>
                        <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '3px', lineHeight: 1.4 }}>{br.body}</div>
                      </div>
                      <button
                        type="button"
                        className="btn-outline"
                        style={{ alignSelf: 'flex-start', padding: '3px 9px', fontSize: '11.5px', background: '#FFFFFF' }}
                        onClick={() => onNavigateTab?.(br.targetTab)}
                      >
                        {br.actionLabel} →
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeThread?.messages.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#6B7280', padding: '24px 12px', fontSize: '13px' }}>
                Chọn một câu hỏi gợi ý bên trái hoặc nhập câu hỏi bất kỳ về doanh thu, sản phẩm bán chạy, tồn kho hoặc quy trình WinMart phía dưới.
              </div>
            ) : (
              activeThread.messages.map((m) =>
                m.sender === 'user' ? (
                  <div key={m.id} className="ai-msg-user">
                    <div>{m.text}</div>
                    <div style={{ fontSize: '10px', opacity: 0.85, marginTop: '4px', textAlign: 'right' }}>{m.time}</div>
                  </div>
                ) : (
                  <div key={m.id} className="ai-msg-ai">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <b style={{ color: '#D32F2F', fontSize: '12px' }}>WinMart AI Assistant</b>
                      <span style={{ fontSize: '10.5px', color: '#6B7280', background: '#F3F4F6', padding: '2px 7px', borderRadius: '999px' }}>{m.sourceBadge}</span>
                    </div>
                    <div style={{ whiteSpace: 'pre-line', lineHeight: 1.55 }}>
                      {m.text.replace(/\*\*/g, '')}
                    </div>
                    {Array.isArray(m.rows) && m.rows.length > 0 && (
                      <div className="table-wrap" style={{ marginTop: '8px' }}>
                        <table>
                          <tbody>
                            {m.rows.map((r, rIdx) => (
                              <tr key={rIdx}>
                                <td style={{ fontWeight: 700, color: '#111827' }}>{r.cột1}</td>
                                <td style={{ color: '#4B5563' }}>{r.cột2}</td>
                                {r.cột3 && <td style={{ textAlign: 'right', fontWeight: 700, color: '#D32F2F', whiteSpace: 'nowrap' }}>{r.cột3}</td>}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {m.action && (
                      <div style={{ marginTop: '8px' }}>
                        <button
                          type="button"
                          className="btn-outline"
                          style={{ padding: '4px 10px', fontSize: '11.5px', borderColor: '#FCA5A5', color: '#B91C1C' }}
                          onClick={() => onNavigateTab?.(m.action.targetTab)}
                        >
                          {m.action.label} →
                        </button>
                      </div>
                    )}
                  </div>
                )
              )
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk();
            }}
            style={{ padding: '12px 14px', background: '#FFFFFF', borderTop: '1px solid #E5E7EB', display: 'flex', gap: '8px' }}
          >
            <input
              aria-label="Nhập câu hỏi cho Trợ lý WinMart AI"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Hỏi dữ liệu cửa hàng hoặc hướng dẫn nghiệp vụ WinMart..."
              style={{ flex: 1, minWidth: 0, padding: '9px 12px', fontSize: '13.5px', borderRadius: '999px', border: '1px solid #D1D5DB' }}
            />
            <button type="submit" className="btn-red" disabled={asking} style={{ padding: '8px 18px', borderRadius: '999px', fontSize: '13px', whiteSpace: 'nowrap' }}>
              {asking ? 'Đang xử lý...' : 'Hỏi AI'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
