import { useMemo, useRef, useState } from 'react';
import { matchesAccentInsensitive } from '../utils/winmartHelpers.js';

const QUICK_PROMPTS = [
  'Tra cứu đơn hàng',
  'Ưu đãi HOT',
  'Sữa & đồ uống',
  'Thịt gà, thịt bò, thịt lợn',
];

export default function WinMartAiWidget({ products = [], promotions = [], onAddToCart }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'bot',
      text: 'Xin chào anh chị, em là trợ lý mua sắm của WinMart. Em có thể giúp gì cho anh chị ạ?',
      suggestions: [],
    },
  ]);

  const fileInputRef = useRef(null);
  const listEndRef = useRef(null);

  const activePromos = useMemo(
    () =>
      promotions.filter((km) =>
        String(km?.TrangThai ?? km?.trangthai ?? 'Đang áp dụng')
          .toLowerCase()
          .includes('đang')
      ),
    [promotions]
  );

  const buildReply = (rawText) => {
    const q = rawText.trim();
    const lower = q.toLowerCase();

    if (lower.includes('đơn hàng') || lower.includes('hóa đơn')) {
      return {
        text: 'Anh chị vui lòng cung cấp mã đơn/hóa đơn hoặc liên hệ quầy/hotline 1800 646878 để kiểm tra trạng thái giao hàng nhé.',
        suggestions: [],
      };
    }

    if (lower.includes('ưu đãi') || lower.includes('khuyến mãi') || lower.includes('hot')) {
      if (activePromos.length === 0) {
        return { text: 'Hiện chưa có chương trình khuyến mãi nào đang mở.', suggestions: [] };
      }
      const names = activePromos
        .slice(0, 4)
        .map((km) => `• ${km.TenCTKM ?? km.tenctkm}`)
        .join('\n');
      return {
        text: `Các ưu đãi đang áp dụng:\n${names}`,
        suggestions: [],
      };
    }

    const matched = products
      .filter((sp) => {
        const hay = `${sp.MaSP ?? ''} ${sp.TenSP ?? ''} ${sp.TenLoai ?? ''}`;
        return matchesAccentInsensitive(hay, q);
      })
      .slice(0, 3);

    if (matched.length > 0) {
      return {
        text: `Em tìm thấy ${matched.length} sản phẩm phù hợp với "${q}":`,
        suggestions: matched,
      };
    }

    return {
      text: `Em chưa thấy sản phẩm khớp "${q}". Anh chị thử chọn gợi ý nhanh hoặc gõ tên nhóm hàng (sữa, thịt, mì, nước...).`,
      suggestions: [],
    };
  };

  const sendMessage = (textOverride, attachedName = '') => {
    const text = (textOverride ?? input).trim();
    if (!text && !attachedName) return;

    const userContent = attachedName ? `${text || 'Đã gửi tệp:'} [${attachedName}]` : text;
    const userMsg = { id: `${Date.now()}-u`, role: 'user', text: userContent };
    const reply = buildReply(text || attachedName);
    const botMsg = { id: `${Date.now()}-b`, role: 'bot', ...reply };

    setMessages((prev) => [...prev, userMsg, botMsg]);
    if (!textOverride) setInput('');
    setTimeout(() => listEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
  };

  const resetChat = () => {
    setMessages([
      {
        id: `reset-${Date.now()}`,
        role: 'bot',
        text: 'Đã tạo cuộc trò chuyện mới. Anh chị cần tìm sản phẩm hay ưu đãi nào ạ?',
        suggestions: [],
      },
    ]);
  };

  const handleVoice = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    const rec = new SpeechRecognition();
    rec.lang = 'vi-VN';
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput(transcript);
    };
    rec.start();
  };

  return (
    <div style={{ position: 'fixed', right: '20px', bottom: '20px', zIndex: 9999 }}>
      <style>{`
        .wmai-panel {
          width: min(440px, calc(100vw - 32px));
          height: 520px;
          background: #ffffff;
          border: 1px solid #fecaca;
          border-radius: 18px;
          box-shadow: 0 16px 40px rgba(15, 23, 42, 0.22);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          margin-bottom: 12px;
          position: relative;
        }
        .wmai-head {
          background: linear-gradient(90deg, #fff5f5 0%, #fee2e2 100%);
          border-bottom: 1px solid #fecaca;
          padding: 12px 14px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .wmai-body {
          flex: 1;
          overflow-y: auto;
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          background: #fcfcfd;
        }
        .wmai-bubble-bot {
          background: #f1f5f9;
          color: #0f172a;
          padding: 10px 13px;
          border-radius: 14px;
          font-size: 13.5px;
          line-height: 1.45;
          white-space: pre-line;
        }
        .wmai-bubble-user {
          align-self: flex-end;
          background: #D32F2F;
          color: #ffffff;
          padding: 9px 13px;
          border-radius: 14px;
          font-size: 13.5px;
          max-width: 82%;
        }
        .wmai-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 8px;
        }
        .wmai-chip {
          background: #ffffff;
          border: 1px solid #fca5a5;
          color: #1f2937;
          border-radius: 999px;
          padding: 5px 11px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }
        .wmai-chip:hover {
          border-color: #D32F2F;
          color: #D32F2F;
        }
        .wmai-input-wrap {
          padding: 10px 12px;
          border-top: 1px solid #e5e7eb;
          background: #ffffff;
        }
        .wmai-input-box {
          display: flex;
          align-items: center;
          gap: 6px;
          border: 1.5px solid #93c5fd;
          border-radius: 999px;
          padding: 4px 6px 4px 12px;
        }
        .wmai-input-box input {
          flex: 1;
          border: none !important;
          outline: none !important;
          box-shadow: none !important;
          background: transparent !important;
          font-size: 13px;
          padding: 5px 0 !important;
        }
        .wmai-fab {
          margin-left: auto;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          width: 64px;
          height: 64px;
          border-radius: 14px;
          border: none;
          background: #D32F2F;
          color: #ffffff;
          font-weight: 700;
          font-size: 12px;
          cursor: pointer;
          box-shadow: 0 10px 24px rgba(211, 47, 47, 0.35);
        }
      `}</style>

      {open && (
        <div className="wmai-panel" role="dialog" aria-label="WinMart AI">
          <div className="wmai-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '999px',
                  background: '#D32F2F',
                  color: '#fff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '12px',
                }}
              >
                AI
              </span>
              <b style={{ color: '#D32F2F', fontSize: '15px' }}>WinMart AI</b>
            </div>

            <div style={{ display: 'flex', gap: '4px' }}>
              <button type="button" className="btn-outline" style={{ padding: '3px 8px', fontSize: '12px' }} onClick={resetChat} title="Chat mới">
                ✎
              </button>
              <button type="button" className="btn-outline" style={{ padding: '3px 8px', fontSize: '12px' }} onClick={() => setOpen(false)} title="Đóng">
                ✕
              </button>
            </div>
          </div>

          <div className="wmai-body">
            {messages.map((m, idx) => (
              <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div className={m.role === 'user' ? 'wmai-bubble-user' : 'wmai-bubble-bot'}>
                  {m.text}
                </div>

                {idx === 0 && (
                  <div className="wmai-chips">
                    {QUICK_PROMPTS.map((qp) => (
                      <button key={qp} type="button" className="wmai-chip" onClick={() => sendMessage(qp)}>
                        {qp}
                      </button>
                    ))}
                  </div>
                )}

                {Array.isArray(m.suggestions) && m.suggestions.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {m.suggestions.map((sp) => (
                      <div
                        key={sp.MaSP}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                          background: '#ffffff',
                          border: '1px solid #fecaca',
                          borderRadius: '10px',
                          padding: '8px 10px',
                          fontSize: '12.5px',
                        }}
                      >
                        <div>
                          <b>{sp.TenSP}</b>
                          <div style={{ color: '#D32F2F', fontWeight: 700 }}>
                            {Number(sp.GiaBan || 0).toLocaleString()}đ / {sp.DonVi || 'sp'}
                          </div>
                        </div>
                        {typeof onAddToCart === 'function' && (
                          <button
                            type="button"
                            className="btn-red"
                            style={{ padding: '4px 9px', fontSize: '11.5px' }}
                            onClick={() => onAddToCart(sp, 1)}
                          >
                            + Giỏ
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div ref={listEndRef} />
          </div>

          <form
            className="wmai-input-wrap"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) sendMessage('', file.name);
                e.target.value = '';
              }}
            />
            <div className="wmai-input-box">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '15px' }}
                title="Đính kèm ảnh/tệp"
              >
                📎
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Nhập nội dung cần tìm..."
              />
              <button
                type="button"
                onClick={handleVoice}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '15px' }}
                title="Nhập giọng nói"
              >
                🎤
              </button>
              <button
                type="submit"
                style={{
                  background: input.trim() ? '#D32F2F' : '#cbd5e1',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '999px',
                  padding: '6px 11px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ➤
              </button>
            </div>
          </form>
        </div>
      )}

      <button type="button" className="wmai-fab" onClick={() => setOpen((v) => !v)}>
        <span style={{ fontSize: '18px' }}>💬</span>
        <span>Hỗ trợ</span>
      </button>
    </div>
  );
}