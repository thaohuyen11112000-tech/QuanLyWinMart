import { useMemo, useState } from 'react';
import {
  GRAB_DELIVERY_STAGES,
  buildGoogleMapsUrls,
  buildGrabDispatchSession,
} from '../data/winmartStores.js';
import { updateOnlineOrderWorkflow } from '../utils/staffOperationsStore.js';

const STAGE_TO_WINMART_STATUS = {
  0: 'Đã xác nhận',
  1: 'Đang chuẩn bị hàng',
  2: 'Đang giao hàng',
  3: 'Đang giao hàng',
  4: 'Đã giao thành công',
};

export default function GrabTrackingModal({
  order,
  onClose,
  isStaffMode = false,
  staffUser = null,
  onSynced,
}) {
  const initialGrab = useMemo(() => {
    if (order?.GrabTracking && order.GrabTracking.trackingCode) return order.GrabTracking;
    return buildGrabDispatchSession({
      orderCode: order?.MaHD,
      storeName: order?.StoreName || order?.DonViVanChuyen || 'Siêu thị WinMart',
      storeAddress: order?.StoreAddress || '',
      storeLat: order?.StoreLat,
      storeLng: order?.StoreLng,
      destAddress: order?.DiaChiGiaoHang || '',
      destLat: order?.DestLat,
      destLng: order?.DestLng,
      distanceKm: order?.DistanceKm || 3,
      initialStage:
        order?.OrderStatus === 'Đã giao thành công'
          ? 4
          : order?.OrderStatus === 'Đang giao hàng'
          ? 2
          : order?.OrderStatus === 'Đang chuẩn bị hàng'
          ? 1
          : 0,
    });
  }, [order]);

  const [grabState, setGrabState] = useState(initialGrab);
  const [chatInput, setChatInput] = useState('');
  const [showCallToast, setShowCallToast] = useState(false);

  if (!order) return null;

  const currentStage = GRAB_DELIVERY_STAGES[grabState.stageIndex] || GRAB_DELIVERY_STAGES[0];
  const progressPct = Math.round(((grabState.stageIndex + 1) / GRAB_DELIVERY_STAGES.length) * 100);
  const remainingMins =
    grabState.stageIndex >= 4
      ? 0
      : Math.max(2, Math.round((grabState.etaMinutes || 18) * (1 - grabState.stageIndex * 0.25)));

  const maps = buildGoogleMapsUrls({
    storeName: grabState.storeName,
    storeAddress: grabState.storeAddress,
    storeLat: grabState.storeLat,
    storeLng: grabState.storeLng,
    destAddress: Number.isFinite(grabState.destLat) && Number.isFinite(grabState.destLng)
      ? `${grabState.destLat},${grabState.destLng}`
      : grabState.destAddress,
    destLat: grabState.destLat,
    destLng: grabState.destLng,
  });

  const persistGrabPatch = (nextGrab, nextWinmartStatus = null, actionNote = '') => {
    setGrabState(nextGrab);
    try {
      const syncKey = 'winmart_pos_invoices_sync_v1';
      const raw = localStorage.getItem(syncKey);
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) {
        const patched = list.map((row) =>
          String(row?.MaHD || '').trim() === String(order.MaHD).trim()
            ? { ...row, GrabTracking: nextGrab }
            : row
        );
        localStorage.setItem(syncKey, JSON.stringify(patched));
      }
    } catch {
      // ignore storage error
    }
    if (nextWinmartStatus) {
      updateOnlineOrderWorkflow({
        orderCode: order.MaHD,
        nextStatus: nextWinmartStatus,
        staffUser: staffUser || { HoTen: `GrabExpress (${nextGrab.driverName})` },
        carrierName: `${nextGrab.provider} · ${nextGrab.driverName} (${nextGrab.plateNumber})`,
        note: actionNote || `${GRAB_DELIVERY_STAGES[nextGrab.stageIndex]?.label}`,
      });
    }
    onSynced?.(nextGrab);
  };

  const handleAdvanceStage = () => {
    if (grabState.stageIndex >= 4) return;
    const nextIdx = grabState.stageIndex + 1;
    const nextStageObj = GRAB_DELIVERY_STAGES[nextIdx];
    const nextGrab = {
      ...grabState,
      stageIndex: nextIdx,
      updatedAt: new Date().toISOString(),
      messages: [
        ...(Array.isArray(grabState.messages) ? grabState.messages : []),
        {
          sender: 'driver',
          text: `[Cập nhật tự động Grab] ${nextStageObj.label}: ${nextStageObj.sub}`,
          at: new Date().toISOString(),
        },
      ],
    };
    persistGrabPatch(
      nextGrab,
      STAGE_TO_WINMART_STATUS[nextIdx],
      `${nextStageObj.label} · Tài xế ${nextGrab.driverName} (${nextGrab.plateNumber})`
    );
  };

  const handleSendMessage = (text) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    const replyText = isStaffMode
      ? `Tài xế ${grabState.driverName} đã nhận chỉ dẫn từ cửa hàng WinMart.`
      : `Dạ em đã nhận lời nhắn "${clean}" ạ, em đang di chuyển tới ngay!`;
    const nextGrab = {
      ...grabState,
      messages: [
        ...(Array.isArray(grabState.messages) ? grabState.messages : []),
        { sender: isStaffMode ? 'staff' : 'customer', text: clean, at: new Date().toISOString() },
        { sender: 'driver', text: replyText, at: new Date().toISOString() },
      ],
    };
    setChatInput('');
    persistGrabPatch(nextGrab, null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Theo dõi vận chuyển GrabExpress x WinMart"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        background: 'rgba(15, 23, 42, 0.58)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        style={{
          width: '860px',
          maxWidth: '100%',
          maxHeight: '92vh',
          overflowX: 'hidden',
          overflowY: 'auto',
          background: '#FFFFFF',
          borderRadius: '16px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.28)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Top Grab Header */}
        <div
          style={{
            background: 'linear-gradient(90deg, #009B43 0%, #00B14F 65%, #06C158 100%)',
            color: '#FFFFFF',
            padding: '14px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div style={{ minWidth: 0, flex: '1 1 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 900, fontSize: '18px', letterSpacing: '-0.3px' }}>GrabExpress</span>
              <span style={{ background: '#D32F2F', color: '#FFFFFF', padding: '2px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 800 }}>
                WinMart Partner
              </span>
              <span style={{ background: 'rgba(255,255,255,0.2)', padding: '2px 9px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700 }}>
                #{grabState.trackingCode}
              </span>
            </div>
            <div style={{ fontSize: '12.5px', opacity: 0.94, marginTop: '3px', lineHeight: 1.4 }}>
              Đơn hàng <b>#{order.MaHD}</b> · {grabState.storeName} → {grabState.destAddress || order.DiaChiGiaoHang}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '11px', opacity: 0.88 }}>Thời gian dự kiến</div>
              <div style={{ fontSize: '16px', fontWeight: 900 }}>
                {grabState.stageIndex >= 4 ? 'Đã hoàn tất' : `~${remainingMins} phút (${grabState.distanceKm}km)`}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: 'rgba(255,255,255,0.22)',
                border: 'none',
                color: '#FFFFFF',
                width: '32px',
                height: '32px',
                borderRadius: '999px',
                fontSize: '18px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ×
            </button>
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: '16px 20px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(290px, 1fr)', gap: '14px' }}>
          {/* Cột trái: Google Maps + 5 chặng Grab */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ position: 'relative', borderRadius: '12px', overflow: 'hidden', border: '1px solid #D1FAE5', background: '#ECFDF5' }}>
              <iframe
                title="Bản đồ hành trình GrabExpress x WinMart"
                src={maps.embedRouteUrl}
                style={{ width: '100%', height: '240px', border: 0, display: 'block' }}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
              <div
                style={{
                  position: 'absolute',
                  left: '10px',
                  right: '10px',
                  bottom: '10px',
                  background: 'rgba(255, 255, 255, 0.96)',
                  border: '1px solid #A7F3D0',
                  borderRadius: '10px',
                  padding: '8px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: '0 6px 16px rgba(0, 0, 0, 0.1)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#00883C' }}>{currentStage.label}</div>
                  <div style={{ fontSize: '11px', color: '#4B5563', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {grabState.storeName} → {grabState.destAddress || order.DiaChiGiaoHang}
                  </div>
                </div>
                <a
                  href={maps.directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: '11.5px', fontWeight: 800, color: '#00883C', textDecoration: 'none', whiteSpace: 'nowrap' }}
                >
                  Google Maps ↗
                </a>
              </div>
            </div>

            {/* 5-step Grab Stepper */}
            <div style={{ border: '1px solid #E5E7EB', borderRadius: '12px', padding: '12px 14px', background: '#FFFFFF' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <b style={{ fontSize: '13px', color: '#111827' }}>Tiến trình vận chuyển Grab ({progressPct}%)</b>
                {grabState.stageIndex < 4 && (
                  <button
                    type="button"
                    onClick={handleAdvanceStage}
                    style={{
                      background: '#00B14F',
                      color: '#FFFFFF',
                      border: 'none',
                      borderRadius: '999px',
                      padding: '4px 11px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {isStaffMode ? 'Điều phối chặng tiếp →' : 'Mô phỏng chặng tiếp →'}
                  </button>
                )}
              </div>
              <div style={{ height: '6px', background: '#E5E7EB', borderRadius: '999px', overflow: 'hidden', marginBottom: '10px' }}>
                <div style={{ width: `${progressPct}%`, height: '100%', background: '#00B14F', transition: 'width 0.3s ease' }} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                {GRAB_DELIVERY_STAGES.map((st) => {
                  const done = st.id < grabState.stageIndex;
                  const active = st.id === grabState.stageIndex;
                  return (
                    <div key={st.id} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                      <div
                        style={{
                          width: '18px',
                          height: '18px',
                          borderRadius: '999px',
                          marginTop: '1px',
                          flexShrink: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '10.5px',
                          fontWeight: 800,
                          background: done ? '#00B14F' : active ? '#ECFDF5' : '#F3F4F6',
                          border: active ? '2px solid #00B14F' : '1px solid #D1D5DB',
                          color: done ? '#FFFFFF' : active ? '#00883C' : '#9CA3AF',
                        }}
                      >
                        {done ? '✓' : st.id + 1}
                      </div>
                      <div style={{ opacity: st.id > grabState.stageIndex ? 0.55 : 1 }}>
                        <div style={{ fontSize: '12.5px', fontWeight: active ? 800 : 700, color: active ? '#00883C' : '#111827' }}>
                          {st.label}
                        </div>
                        <div style={{ fontSize: '11px', color: '#6B7280' }}>{st.sub}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Cột phải: Thông tin tài xế Grab & Nhắn tin nhanh */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ border: '1px solid #BBF7D0', borderRadius: '12px', padding: '14px', background: '#F0FDF4' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '999px',
                    background: '#00B14F',
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '18px',
                    fontWeight: 900,
                    flexShrink: 0,
                  }}
                >
                  {(grabState.driverName || 'G').split(' ').slice(-1)[0]?.[0] || 'G'}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <b style={{ fontSize: '15px', color: '#111827' }}>{grabState.driverName}</b>
                    <span style={{ background: '#FEF3C7', color: '#B45309', padding: '1px 7px', borderRadius: '999px', fontSize: '11px', fontWeight: 800 }}>
                      {grabState.driverRating} ★ ({grabState.driverTrips} chuyến)
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#374151', marginTop: '2px' }}>
                    <b>{grabState.plateNumber}</b> · {grabState.vehicle}
                  </div>
                </div>
              </div>

              <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed #86EFAC', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ fontSize: '12px', color: '#166534' }}>
                  Mã PIN giao nhận Grab: <b style={{ fontSize: '14px', color: '#00883C' }}>{grabState.pinCode}</b>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCallToast((v) => !v)}
                  style={{ background: '#FFFFFF', border: '1px solid #00B14F', color: '#00883C', borderRadius: '999px', padding: '5px 12px', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
                >
                  Gọi tài xế ({grabState.driverPhone})
                </button>
              </div>
              {showCallToast && (
                <div style={{ marginTop: '6px', fontSize: '11.5px', color: '#166534', fontWeight: 600 }}>
                  Đang kết nối tổng đài ẩn danh Grab x WinMart tới tài xế {grabState.driverName} ({grabState.driverPhone})...
                </div>
              )}
            </div>

            {/* Nhắn tin trực tiếp tài xế Grab */}
            <div style={{ border: '1px solid #E5E7EB', borderRadius: '12px', padding: '12px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
              <b style={{ fontSize: '13px', color: '#111827' }}>Nhắn tin trực tiếp tài xế Grab</b>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '190px', overflowY: 'auto', padding: '6px', background: '#F9FAFB', borderRadius: '8px' }}>
                {(Array.isArray(grabState.messages) ? grabState.messages : []).map((m, idx) => (
                  <div
                    key={idx}
                    style={{
                      alignSelf: m.sender === 'driver' ? 'flex-start' : 'flex-end',
                      maxWidth: '88%',
                      background: m.sender === 'driver' ? '#FFFFFF' : '#00B14F',
                      color: m.sender === 'driver' ? '#1F2937' : '#FFFFFF',
                      border: m.sender === 'driver' ? '1px solid #E5E7EB' : 'none',
                      borderRadius: '10px',
                      padding: '6px 10px',
                      fontSize: '12px',
                    }}
                  >
                    {m.text}
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                {[
                  'Gọi mình khi tới cổng nhé',
                  'Để hàng ở sảnh bảo vệ giúp mình',
                  'Ưu tiên hàng đông lạnh giúp mình ạ',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSendMessage(q)}
                    style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', color: '#166534', borderRadius: '999px', padding: '3px 9px', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
                  >
                    {q}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage(chatInput);
                }}
                style={{ display: 'flex', gap: '6px' }}
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Nhắn cho tài xế Grab..."
                  style={{ flex: 1, border: '1px solid #D1D5DB', borderRadius: '8px', padding: '6px 9px', fontSize: '12.5px' }}
                />
                <button type="submit" style={{ background: '#00B14F', color: '#FFFFFF', border: 'none', borderRadius: '8px', padding: '6px 12px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}>
                  Gửi
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
