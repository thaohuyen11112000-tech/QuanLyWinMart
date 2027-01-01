import { useEffect, useMemo, useState } from 'react';
import { getRecentInvoicesApi, getReportSummaryApi, getWarehouseProductsApi } from '../api';
import { FULL_CATALOG_PRODUCTS } from '../data/fullCatalog.js';
import { SectionHeader } from '../components/HierarchyUi.jsx';
import { getAllMovements } from '../utils/inventoryLedger.js';
import { createStoreIncident, loadStoreIncidents } from '../utils/staffOperationsStore.js';
import {
  ENTERPRISE_EVENT,
  WINMART_BRANCHES,
  addBudgetExpense,
  buildUnifiedLiveActivity,
  loadBudgets,
  loadPriceHistory,
  loadSmartReturns,
  saveBudgetPlan,
  submitSmartReturnOrder,
} from '../utils/enterpriseOpsStore.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

export default function OpsFinanceSuitePage({ user = null, quickData = {}, isManager = false }) {
  const [activeTab, setActiveTab] = useState('SMART_RETURN');
  const [tick, setTick] = useState(0);
  const [invoices, setInvoices] = useState(() => (Array.isArray(quickData?.quickInvoices) ? quickData.quickInvoices : []));
  const [products, setProducts] = useState(() =>
    Array.isArray(quickData?.quickProducts) && quickData.quickProducts.length > 0
      ? quickData.quickProducts
      : FULL_CATALOG_PRODUCTS
  );
  const [report, setReport] = useState(null);
  const [notice, setNotice] = useState({ type: '', text: '' });

  // Smart Return 7-Step state
  const [returnStep, setReturnStep] = useState(1);
  const [rtInvCode, setRtInvCode] = useState('');
  const [rtCustomerName, setRtCustomerName] = useState('Khách hàng WinMart');
  const [rtCustomerPhone, setRtCustomerPhone] = useState('');
  const [rtSelectedProdCode, setRtSelectedProdCode] = useState('');
  const [rtQty, setRtQty] = useState('1');
  const [rtReason, setRtReason] = useState('Lỗi bao bì / Hư hỏng khi nhận');
  const [rtCondition, setRtCondition] = useState('Còn nguyên tem, bán được');
  const [rtResolution, setRtResolution] = useState('Hoàn tiền');
  const [rtRejectReason, setRtRejectReason] = useState('');

  // Budget state
  const [expCategoryId, setExpCategoryId] = useState('OPS');
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');

  // Live Activity filter state
  const [actModuleFilter, setActModuleFilter] = useState('ALL');
  const [actActorFilter, setActActorFilter] = useState('');
  const [actTimeFilter, setActTimeFilter] = useState('ALL'); // 'TODAY' | '7D' | 'ALL'

  useEffect(() => {
    const onEnt = () => setTick((t) => t + 1);
    window.addEventListener(ENTERPRISE_EVENT, onEnt);
    return () => window.removeEventListener(ENTERPRISE_EVENT, onEnt);
  }, []);

  useEffect(() => {
    Promise.all([
      getRecentInvoicesApi().catch(() => null),
      getWarehouseProductsApi().catch(() => null),
      getReportSummaryApi().catch(() => null),
    ]).then(([invs, prods, rep]) => {
      if (Array.isArray(invs) && invs.length > 0) setInvoices(invs);
      if (Array.isArray(prods) && prods.length > 0) setProducts(prods);
      if (rep) setReport(rep);
    });
  }, []);

  const smartReturns = useMemo(() => loadSmartReturns(), [tick]);
  const budgetsState = useMemo(() => loadBudgets(), [tick]);
  const incidents = useMemo(() => loadStoreIncidents(), [tick]);
  const movements = useMemo(() => getAllMovements(), [tick]);
  const priceChanges = useMemo(() => loadPriceHistory(products), [products, tick]);
  const liveActivities = useMemo(() => buildUnifiedLiveActivity({ invoices, products }), [invoices, products, tick]);

  const matchedInvoice = useMemo(
    () =>
      invoices.find(
        (hd) => String(pick(hd, 'MaHD', 'mahd') || '').trim().toUpperCase() === rtInvCode.trim().toUpperCase()
      ) || invoices[0] || null,
    [invoices, rtInvCode]
  );

  const invoiceProductsPool = useMemo(() => {
    const items = Array.isArray(matchedInvoice?.items) ? matchedInvoice.items : [];
    if (items.length > 0) {
      return items.map((it) => ({
        MaSP: String(pick(it, 'MaSP', 'masp') || ''),
        TenSP: String(pick(it, 'TenSP', 'tensp') || pick(it, 'MaSP', 'masp') || 'Sản phẩm'),
        GiaBan: Number(pick(it, 'DonGia', 'dongia', 'GiaBan') || 30000),
        MaxQty: Number(pick(it, 'SoLuong', 'soluong') || 1),
      }));
    }
    return products.slice(0, 20).map((p) => ({
      MaSP: String(pick(p, 'MaSP', 'masp') || ''),
      TenSP: String(pick(p, 'TenSP', 'tensp') || ''),
      GiaBan: Number(pick(p, 'GiaBan', 'giaban') || 30000),
      MaxQty: 5,
    }));
  }, [matchedInvoice, products]);

  const selectedReturnProd =
    invoiceProductsPool.find((x) => x.MaSP === rtSelectedProdCode) || invoiceProductsPool[0] || null;

  // Budget computed actuals
  const budgetRows = useMemo(() => {
    const apiImport = Number(report?.TongTienNhap || 0);
    const apiPromo = Number(report?.TongGiamGia || 0);
    const apiLoss = Number(report?.TongTienHuy || 0);
    return (budgetsState.categories || []).map((cat) => {
      const autoActual =
        cat.id === 'IMPORT' ? apiImport : cat.id === 'PROMO' ? apiPromo : cat.id === 'LOSS' ? apiLoss : 0;
      const actual = Number(cat.manualSpent || 0) + autoActual;
      const planned = Math.max(1, Number(cat.planned || 1));
      const pct = Math.round((actual / planned) * 100);
      return {
        ...cat,
        actual,
        remaining: planned - actual,
        pct,
        isOver: actual > planned,
        isNear: pct >= 85 && actual <= planned,
      };
    });
  }, [budgetsState, report]);

  // Loss prevention metrics (#5)
  const lossMetrics = useMemo(() => {
    const totalSales = Math.max(1, Number(report?.TongDoanhThu || 25000000));
    const returnVal = smartReturns.reduce((s, r) => s + Number(r.refundAmount || 0), 0);
    const cancelOrders = Number(report?.HoanHuyCount || 0) + smartReturns.length;
    const disposeMoves = movements.filter((m) => m.movement_type === 'DISPOSE' || m.movement_type === 'ADJUST');
    const overrideCount = priceChanges.filter((p) => p.source === 'Thủ công' || p.source === 'Hoàn tác (Rollback)').length;
    const discountRate = Number(((Number(report?.TongGiamGia || 0) / totalSales) * 100).toFixed(2));
    const returnRate = Number(((returnVal / totalSales) * 100).toFixed(2));
    const shiftCashVar = (report?.DanhSachCa || []).reduce((s, ca) => {
      const diff = Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') || 0);
      return s + (diff < 0 ? Math.abs(diff) : 0);
    }, 0);

    const signals = [
      { id: 'SIG-1', title: 'Chênh lệch kiểm kê hệ thống vs thực tế', count: incidents.length + disposeMoves.filter((m) => m.movement_type === 'ADJUST').length, level: 'Cần kiểm tra', target: 'Kiểm kê lại các mã biến động ADJUST' },
      { id: 'SIG-2', title: 'Hàng hư hỏng & cận date tăng bất thường', count: disposeMoves.filter((m) => m.movement_type === 'DISPOSE').length, level: 'Theo dõi', target: 'Kiểm tra nhiệt độ tủ mát/đông lạnh' },
      { id: 'SIG-3', title: 'Tần suất phiếu hủy hàng & hoàn trả cao', count: cancelOrders, level: cancelOrders > 3 ? 'Cảnh báo' : 'Bình thường', target: 'Rà soát chứng từ xuất hủy & Smart Return' },
      { id: 'SIG-4', title: 'Ghi đè giá / Rollback thủ công', count: overrideCount, level: overrideCount > 4 ? 'Cảnh báo' : 'Bình thường', target: 'Đối soát quyền sửa giá tại quầy' },
      { id: 'SIG-5', title: 'Chênh lệch két tiền mặt cuối ca', count: shiftCashVar, level: shiftCashVar > 0 ? 'Cần đối soát' : 'Ổn định', target: 'Đối chiếu biên bản bàn giao ca' },
    ];

    const branchRiskBars = WINMART_BRANCHES.slice(0, 4).map((b, i) => ({
      code: b.code,
      name: b.name,
      returnsPct: 8 + i * 3,
      voidsPct: 6 + ((i + 1) % 3) * 4,
      discountPct: 5 + i * 2,
    }));

    return { returnRate, discountRate, disposeCount: disposeMoves.length, overrideCount, signals, branchRiskBars };
  }, [report, smartReturns, movements, priceChanges, incidents]);

  const filteredActivities = useMemo(() => {
    const now = Date.now();
    return liveActivities.filter((ev) => {
      if (actModuleFilter !== 'ALL' && ev.module !== actModuleFilter) return false;
      if (actActorFilter.trim() && !`${ev.actor} ${ev.detail}`.toLowerCase().includes(actActorFilter.trim().toLowerCase())) return false;
      if (actTimeFilter === 'TODAY') {
        const dayStr = new Date(now).toISOString().slice(0, 10);
        if (String(ev.createdAt || '').slice(0, 10) !== dayStr) return false;
      } else if (actTimeFilter === '7D') {
        if (now - ev.ts > 7 * 86400000) return false;
      }
      return true;
    });
  }, [liveActivities, actModuleFilter, actActorFilter, actTimeFilter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {notice.text && (
        <div
          role="status"
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 600,
            background: notice.type === 'error' ? '#FEF2F2' : '#F0FDF4',
            border: `1px solid ${notice.type === 'error' ? '#FECACA' : '#86EFAC'}`,
            color: notice.type === 'error' ? '#991B1B' : '#166534',
          }}
        >
          {notice.text}
        </div>
      )}

      <div className="wm-query-chips">
        {[
          { id: 'SMART_RETURN', label: `Đổi trả hàng 7 bước (${smartReturns.length})`, visible: true },
          { id: 'BUDGET', label: 'Ngân sách thông minh', visible: isManager },
          { id: 'LOSS_PREVENTION', label: 'Dự đoán thất thoát (Loss Prevention)', visible: isManager },
          { id: 'LIVE_ACTIVITY', label: `Nhật ký trực tiếp (${liveActivities.length})`, visible: true },
        ]
          .filter((t) => t.visible)
          .map((tb) => (
            <button key={tb.id} type="button" className={`wm-query-chip ${activeTab === tb.id ? 'active' : ''}`} onClick={() => setActiveTab(tb.id)}>
              {tb.label}
            </button>
          ))}
      </div>

      {/* TAB 1: SMART RETURN — 7 BƯỚC ĐỔI TRẢ (#17) */}
      {activeTab === 'SMART_RETURN' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) minmax(300px, 1fr)', gap: '14px' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <SectionHeader
              title="Smart Return — Trung tâm Xử lý Đổi trả (7 bước)"
              description="Tiếp nhận yêu cầu → Kiểm tra hóa đơn → Lý do → Tình trạng SP → Phương án → Xác nhận → Cập nhật tồn kho"
              badge={`Bước ${returnStep}/7`}
            />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
              {['1. Tiếp nhận', '2. Hóa đơn', '3. Lý do', '4. Tình trạng', '5. Phương án', '6. Duyệt', '7. Cập nhật kho'].map((lbl, idx) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setReturnStep(idx + 1)}
                  style={{
                    padding: '6px 4px',
                    fontSize: '10.5px',
                    fontWeight: 700,
                    borderRadius: '6px',
                    border: returnStep === idx + 1 ? '1.5px solid #D32F2F' : '1px solid #E5E7EB',
                    background: returnStep > idx + 1 ? '#F0FDF4' : returnStep === idx + 1 ? '#FFF5F5' : '#FFFFFF',
                    color: returnStep === idx + 1 ? '#D32F2F' : returnStep > idx + 1 ? '#166534' : '#6B7280',
                    cursor: 'pointer',
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {returnStep === 1 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: '#F9FAFB', padding: '12px', borderRadius: '8px' }}>
                <b>Bước 1: Tiếp nhận yêu cầu đổi trả từ khách hàng</b>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <div><label>Tên khách hàng</label><input value={rtCustomerName} onChange={(e) => setRtCustomerName(e.target.value)} style={{ width: '100%' }} /></div>
                  <div><label>SĐT liên hệ</label><input value={rtCustomerPhone} onChange={(e) => setRtCustomerPhone(e.target.value)} placeholder="09xx..." style={{ width: '100%' }} /></div>
                </div>
                <button type="button" className="btn-red" style={{ alignSelf: 'flex-end' }} onClick={() => setReturnStep(2)}>Tiếp tục Bước 2 →</button>
              </div>
            )}

            {returnStep === 2 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: '#F9FAFB', padding: '12px', borderRadius: '8px' }}>
                <b>Bước 2: Kiểm tra hóa đơn &amp; chọn sản phẩm cần đổi trả</b>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <div>
                    <label>Chọn hoặc nhập Mã hóa đơn</label>
                    <input value={rtInvCode || String(pick(matchedInvoice, 'MaHD', 'mahd') || 'HD001')} onChange={(e) => setRtInvCode(e.target.value)} list="rt-inv-list" style={{ width: '100%' }} />
                    <datalist id="rt-inv-list">
                      {invoices.slice(0, 20).map((hd) => <option key={String(pick(hd, 'MaHD', 'mahd'))} value={String(pick(hd, 'MaHD', 'mahd'))} />)}
                    </datalist>
                  </div>
                  <div>
                    <label>Số lượng đổi trả</label>
                    <input type="number" min="1" max={selectedReturnProd?.MaxQty || 10} value={rtQty} onChange={(e) => setRtQty(e.target.value)} style={{ width: '100%' }} />
                  </div>
                </div>
                <div>
                  <label>Sản phẩm trong đơn</label>
                  <select value={selectedReturnProd?.MaSP || ''} onChange={(e) => setRtSelectedProdCode(e.target.value)} style={{ width: '100%' }}>
                    {invoiceProductsPool.map((p) => <option key={p.MaSP} value={p.MaSP}>{p.MaSP} - {p.TenSP} ({p.GiaBan.toLocaleString()}đ)</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <button type="button" className="btn-outline" onClick={() => setReturnStep(1)}>← Quay lại</button>
                  <button type="button" className="btn-red" onClick={() => setReturnStep(3)}>Tiếp tục Bước 3 →</button>
                </div>
              </div>
            )}

            {returnStep === 3 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: '#F9FAFB', padding: '12px', borderRadius: '8px' }}>
                <b>Bước 3: Xác định lý do đổi trả</b>
                <select value={rtReason} onChange={(e) => setRtReason(e.target.value)}>
                  <option value="Lỗi bao bì / Hư hỏng khi nhận">Lỗi bao bì / Hư hỏng khi nhận</option>
                  <option value="Sản phẩm cận hạn / Kém chất lượng">Sản phẩm cận hạn / Kém chất lượng</option>
                  <option value="Giao nhầm quy cách / Hương vị">Giao nhầm quy cách / Hương vị</option>
                  <option value="Khách đổi ý (Còn nguyên vẹn trong 24h)">Khách đổi ý (Còn nguyên vẹn trong 24h)</option>
                </select>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <button type="button" className="btn-outline" onClick={() => setReturnStep(2)}>← Quay lại</button>
                  <button type="button" className="btn-red" onClick={() => setReturnStep(4)}>Tiếp tục Bước 4 →</button>
                </div>
              </div>
            )}

            {returnStep === 4 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: '#F9FAFB', padding: '12px', borderRadius: '8px' }}>
                <b>Bước 4: Kiểm tra tình trạng sản phẩm thực tế</b>
                <select value={rtCondition} onChange={(e) => setRtCondition(e.target.value)}>
                  <option value="Còn nguyên tem, bán được">Còn nguyên tem, hạn sử dụng tốt (nhập lại kệ bán)</option>
                  <option value="Hư hỏng / Móp méo không bán được">Hư hỏng / Móp méo không bán được (chuyển hủy/trả NCC)</option>
                </select>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <button type="button" className="btn-outline" onClick={() => setReturnStep(3)}>← Quay lại</button>
                  <button type="button" className="btn-red" onClick={() => setReturnStep(5)}>Tiếp tục Bước 5 →</button>
                </div>
              </div>
            )}

            {returnStep === 5 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: '#F9FAFB', padding: '12px', borderRadius: '8px' }}>
                <b>Bước 5: Chọn phương án xử lý</b>
                <select value={rtResolution} onChange={(e) => setRtResolution(e.target.value)}>
                  <option value="Hoàn tiền">Hoàn tiền (Tiền mặt / Chuyển khoản)</option>
                  <option value="Đổi hàng mới">Đổi sản phẩm mới cùng loại</option>
                  <option value="Từ chối có lý do">Từ chối có lý do (không đủ điều kiện đổi trả)</option>
                </select>
                {rtResolution === 'Từ chối có lý do' && (
                  <input value={rtRejectReason} onChange={(e) => setRtRejectReason(e.target.value)} placeholder="Ghi rõ lý do từ chối..." />
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <button type="button" className="btn-outline" onClick={() => setReturnStep(4)}>← Quay lại</button>
                  <button type="button" className="btn-red" onClick={() => setReturnStep(6)}>Xem lại Bước 6 →</button>
                </div>
              </div>
            )}

            {(returnStep === 6 || returnStep === 7) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: '#FFF5F5', border: '1px solid #FECACA', padding: '12px', borderRadius: '8px', fontSize: '13px' }}>
                <b>Bước 6–7: Xác nhận duyệt &amp; Tự động cập nhật tồn kho</b>
                <div>Hóa đơn: <b>{rtInvCode || String(pick(matchedInvoice, 'MaHD', 'mahd') || 'HD001')}</b> · Khách: <b>{rtCustomerName}</b></div>
                <div>Sản phẩm: <b>{selectedReturnProd?.TenSP}</b> × <b>{rtQty}</b></div>
                <div>Lý do: <b>{rtReason}</b> · Tình trạng: <b>{rtCondition}</b></div>
                <div>Phương án: <b style={{ color: '#D32F2F' }}>{rtResolution}</b> · Tiền hoàn dự kiến: <b>{rtResolution === 'Từ chối có lý do' ? '0đ' : `${((Number(rtQty) || 1) * Number(selectedReturnProd?.GiaBan || 0)).toLocaleString()}đ`}</b></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                  <button type="button" className="btn-outline" onClick={() => setReturnStep(5)}>← Sửa phương án</button>
                  <button
                    type="button"
                    className="btn-red"
                    onClick={() => {
                      const res = submitSmartReturnOrder({
                        invoiceCode: rtInvCode || String(pick(matchedInvoice, 'MaHD', 'mahd') || 'HD001'),
                        customerName: rtCustomerName,
                        customerPhone: rtCustomerPhone,
                        product: selectedReturnProd,
                        qty: Number(rtQty) || 1,
                        unitPrice: selectedReturnProd?.GiaBan || 0,
                        reason: rtReason,
                        condition: rtCondition,
                        resolution: rtResolution,
                        rejectReason: rtRejectReason,
                        actor: user,
                      });
                      setReturnStep(1);
                      setTick((t) => t + 1);
                      setNotice({ type: 'success', text: `Đã hoàn tất 7 bước xử lý đổi trả #${res.entry.id} (${res.entry.stockAction}).` });
                    }}
                  >
                    Hoàn tất &amp; Cập nhật tồn kho
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <SectionHeader title="Lịch sử xử lý đổi trả" description="Đã đồng bộ sổ biến động kho" badge={`${smartReturns.length} phiếu`} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px', maxHeight: '420px', overflowY: 'auto' }}>
              {smartReturns.map((rt) => (
                <div key={rt.id} style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '9px 11px', fontSize: '12.5px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b style={{ color: '#D32F2F' }}>{rt.id} (HĐ {rt.invoiceCode})</b>
                    <span className={rt.status === 'Đã từ chối' ? 'badge-danger' : 'badge-ok'}>{rt.resolution}</span>
                  </div>
                  <div style={{ fontWeight: 700, marginTop: '2px' }}>{rt.productName} × {rt.qty}</div>
                  <div style={{ fontSize: '11.5px', color: '#4B5563' }}>{rt.reason} · {rt.stockAction}</div>
                  <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '2px' }}>Hoàn: <b>{Number(rt.refundAmount || 0).toLocaleString()}đ</b> · Xử lý: {rt.handledBy}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: QUẢN LÝ NGÂN SÁCH THÔNG MINH (#3) */}
      {activeTab === 'BUDGET' && isManager && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
            <div className="card" style={{ padding: '14px' }}>
              <div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 700 }}>Tổng kế hoạch ngân sách tháng</div>
              <div style={{ fontSize: '21px', fontWeight: 800, color: '#111827', marginTop: '4px' }}>
                {budgetRows.reduce((s, b) => s + b.planned, 0).toLocaleString()}đ
              </div>
            </div>
            <div className="card" style={{ padding: '14px' }}>
              <div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 700 }}>Đã chi thực tế (gồm Nhập/KM/Hủy)</div>
              <div style={{ fontSize: '21px', fontWeight: 800, color: '#D32F2F', marginTop: '4px' }}>
                {budgetRows.reduce((s, b) => s + b.actual, 0).toLocaleString()}đ
              </div>
            </div>
            <div className="card" style={{ padding: '14px' }}>
              <div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 700 }}>Ngân sách còn lại</div>
              <div style={{ fontSize: '21px', fontWeight: 800, color: '#16A34A', marginTop: '4px' }}>
                {budgetRows.reduce((s, b) => s + b.remaining, 0).toLocaleString()}đ
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
            {budgetRows.map((b) => (
              <div key={b.id} className="card" style={{ borderColor: b.isOver ? '#DC2626' : b.isNear ? '#F59E0B' : '#E5E7EB', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <b style={{ fontSize: '14px', color: '#111827' }}>{b.name}</b>
                  <span className={b.isOver ? 'badge-danger' : b.isNear ? 'badge-warning' : 'badge-ok'}>
                    {b.pct}% {b.isOver ? '(Vượt kế hoạch!)' : b.isNear ? '(Gần chạm trần)' : ''}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: '#6B7280' }}>{b.note}</div>
                <div style={{ height: '8px', background: '#F3F4F6', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, b.pct)}%`, height: '100%', background: b.isOver ? '#DC2626' : b.isNear ? '#F59E0B' : '#16A34A' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
                  <span>Thực chi: <b style={{ color: '#D32F2F' }}>{b.actual.toLocaleString()}đ</b></span>
                  <span>Kế hoạch: <b>{b.planned.toLocaleString()}đ</b></span>
                </div>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '2px' }}>
                  <input
                    type="number"
                    min="0"
                    step="1000000"
                    defaultValue={b.planned}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val > 0 && val !== b.planned) {
                        saveBudgetPlan(b.id, val);
                        setTick((t) => t + 1);
                      }
                    }}
                    style={{ flex: 1, fontSize: '12px', padding: '4px 7px' }}
                  />
                  <span style={{ fontSize: '11px', color: '#6B7280' }}>Sửa kế hoạch</span>
                </div>
              </div>
            ))}
          </div>

          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault();
              addBudgetExpense({ categoryId: expCategoryId, amount: expAmount, note: expNote, actor: user });
              setExpAmount('');
              setExpNote('');
              setTick((t) => t + 1);
              setNotice({ type: 'success', text: 'Đã ghi nhận khoản chi phí vào sổ ngân sách.' });
            }}
            style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end' }}
          >
            <div>
              <label>Hạng mục chi phí</label>
              <select value={expCategoryId} onChange={(e) => setExpCategoryId(e.target.value)}>
                {budgetRows.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label>Số tiền chi (đ)</label>
              <input type="number" min="1000" required value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="VD: 1500000" />
            </div>
            <div style={{ flex: 1, minWidth: '200px' }}>
              <label>Nội dung chi tiết</label>
              <input value={expNote} onChange={(e) => setExpNote(e.target.value)} placeholder="VD: Bảo dưỡng máy POS quầy 1..." style={{ width: '100%' }} />
            </div>
            <button type="submit" className="btn-red">+ Ghi nhận chi phí</button>
          </form>
        </div>
      )}

      {/* TAB 3: TRUNG TÂM DỰ ĐOÁN THẤT THOÁT — LOSS PREVENTION (#5) */}
      {activeTab === 'LOSS_PREVENTION' && isManager && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '8px', padding: '10px 14px', fontSize: '12.5px', color: '#92400E', fontWeight: 600 }}>
            Lưu ý vận hành: Hệ thống chỉ tổng hợp và đưa ra dấu hiệu bất thường để Cửa hàng trưởng kiểm tra xác minh, KHÔNG tự kết luận nhân viên có hành vi sai phạm.
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
            <div className="card" style={{ padding: '12px' }}><div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 700 }}>Tỷ lệ đổi trả / Doanh thu</div><div style={{ fontSize: '21px', fontWeight: 800, color: '#D32F2F' }}>{lossMetrics.returnRate}%</div></div>
            <div className="card" style={{ padding: '12px' }}><div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 700 }}>Tỷ lệ chiết khấu / DT</div><div style={{ fontSize: '21px', fontWeight: 800, color: '#B45309' }}>{lossMetrics.discountRate}%</div></div>
            <div className="card" style={{ padding: '12px' }}><div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 700 }}>Số lần hủy &amp; chỉnh tồn</div><div style={{ fontSize: '21px', fontWeight: 800, color: '#111827' }}>{lossMetrics.disposeCount}</div></div>
            <div className="card" style={{ padding: '12px' }}><div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 700 }}>Ghi đè giá / Rollback</div><div style={{ fontSize: '21px', fontWeight: 800, color: '#111827' }}>{lossMetrics.overrideCount}</div></div>
          </div>

          <div className="card">
            <SectionHeader title="Tổng hợp chỉ số rủi ro thất thoát theo chi nhánh" description="Theo dõi đồng thời Đổi trả, Hủy dòng/Hủy đơn và Chiết khấu vượt mức" />
            <div className="table-wrap" style={{ marginTop: '10px' }}>
              <table>
                <thead><tr><th>Chi nhánh</th><th>Đổi trả (%)</th><th>Hủy dòng / Điều chỉnh (%)</th><th>Chiết khấu (%)</th><th>Tổng rủi ro</th></tr></thead>
                <tbody>
                  {lossMetrics.branchRiskBars.map((b) => {
                    const total = b.returnsPct + b.voidsPct + b.discountPct;
                    return (
                      <tr key={b.code}>
                        <td><b>{b.name}</b></td>
                        <td>{b.returnsPct}%</td>
                        <td>{b.voidsPct}%</td>
                        <td>{b.discountPct}%</td>
                        <td><span className={total >= 25 ? 'badge-danger' : 'badge-warning'}>{total} điểm rủi ro</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <SectionHeader title="5 nhóm dấu hiệu bất thường cần rà soát" description="Bấm 'Mở phiếu kiểm tra' để giao việc xác minh thực tế cho ca trực" />
            <div className="table-wrap" style={{ marginTop: '10px' }}>
              <table>
                <thead><tr><th>Nhóm dấu hiệu</th><th>Số ghi nhận</th><th>Mức cảnh báo</th><th>Hướng kiểm tra</th><th>Thao tác</th></tr></thead>
                <tbody>
                  {lossMetrics.signals.map((sig) => (
                    <tr key={sig.id}>
                      <td><b>{sig.title}</b></td>
                      <td><b>{sig.count}</b></td>
                      <td><span className={sig.level === 'Cảnh báo' || sig.level === 'Cần kiểm tra' ? 'badge-warning' : 'badge-ok'}>{sig.level}</span></td>
                      <td style={{ fontSize: '12px', color: '#4B5563' }}>{sig.target}</td>
                      <td>
                        <button
                          type="button"
                          className="btn-outline"
                          style={{ padding: '4px 9px', fontSize: '12px' }}
                          onClick={() => {
                            createStoreIncident({
                              category: 'Kiểm kê / Thất thoát',
                              severity: 'Cảnh báo',
                              title: `Rà soát: ${sig.title}`,
                              detail: sig.target,
                              assigneeName: 'Nhân viên ca trực',
                              reporterUser: user,
                            });
                            setTick((t) => t + 1);
                            setNotice({ type: 'success', text: `Đã lập yêu cầu kiểm tra thực tế cho dấu hiệu "${sig.title}".` });
                          }}
                        >
                          Mở phiếu kiểm tra
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: NHẬT KÝ HOẠT ĐỘNG TRỰC TIẾP — LIVE ACTIVITY (#9) */}
      {activeTab === 'LIVE_ACTIVITY' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <SectionHeader
              title="Live Activity — Nhật ký hoạt động trực tiếp toàn cửa hàng"
              description="Theo dõi realtime từng thao tác nhập kho, đổi trả, điều chuyển, kiểm kê, hóa đơn, thu hồi lô và đổi giá"
              badge={`${filteredActivities.length} sự kiện`}
            />
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <input value={actActorFilter} onChange={(e) => setActActorFilter(e.target.value)} placeholder="Lọc theo nhân viên, mã phiếu..." style={{ fontSize: '12.5px', padding: '5px 9px' }} />
              <select value={actModuleFilter} onChange={(e) => setActModuleFilter(e.target.value)} style={{ fontSize: '12.5px', padding: '5px 8px' }}>
                <option value="ALL">Tất cả phân hệ</option>
                {['Kho & Tồn lô', 'Bán hàng POS', 'Đơn Online', 'Điều chuyển CN', 'Đổi trả hàng', 'Nhà cung cấp', 'Kiểm soát giá', 'Thu hồi lô', 'Phê duyệt'].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              {[{ id: 'TODAY', label: 'Hôm nay' }, { id: '7D', label: '7 ngày' }, { id: 'ALL', label: 'Tất cả' }].map((tf) => (
                <button key={tf.id} type="button" className={`wm-query-chip ${actTimeFilter === tf.id ? 'active' : ''}`} onClick={() => setActTimeFilter(tf.id)}>
                  {tf.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '520px', overflowY: 'auto' }}>
            {filteredActivities.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: '#6B7280' }}>Chưa có hoạt động nào khớp bộ lọc.</div>
            ) : (
              filteredActivities.slice(0, 60).map((ev) => (
                <div key={ev.id} style={{ display: 'grid', gridTemplateColumns: '120px 150px 1fr', gap: '10px', alignItems: 'center', border: '1px solid #F3F4F6', borderRadius: '8px', padding: '9px 12px', background: '#FAFAFA', fontSize: '12.5px' }}>
                  <div style={{ fontSize: '11.5px', color: '#6B7280', fontWeight: 700 }}>
                    {ev.createdAt ? String(ev.createdAt).replace('T', ' ').slice(5, 16) : 'Vừa xong'}
                  </div>
                  <div><span className="badge-ok">{ev.module}</span></div>
                  <div>
                    <b style={{ color: '#111827' }}>{ev.actor}:</b>{' '}
                    <span style={{ color: '#374151' }}>{ev.detail}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
