import { useMemo, useState } from 'react';
import { DetailModal } from './HierarchyUi.jsx';
import { FALLBACK_VN_ADDRESS_TREE, resolveStoreByArea } from '../data/winmartStores.js';
import { WINX_POINT_VALUE_VND } from '../data/winxMemberStore.js';
import {
  WINMART_FAQS,
  WINMART_ORDER_STATUSES,
  canCustomerCancelOrder,
  createSupportTicket,
  deleteCustomerNotif,
  loadAddressBook,
  loadCustomerNotifications,
  loadCustomerOrders,
  loadShoppingLists,
  loadSupportTickets,
  markAllCustomerNotifsRead,
  markCustomerNotifRead,
  pushCustomerNotification,
  saveAddressBook,
  saveShoppingLists,
  toggleWishlistCode,
  upsertAddressEntry,
} from '../utils/customerPortalStore.js';
import { matchesAccentInsensitive } from '../utils/winmartHelpers.js';

const PORTAL_TABS = [
  { id: 'orders', label: 'Đơn hàng của tôi' },
  { id: 'wishlist', label: 'Yêu thích & DS Gia đình' },
  { id: 'addresses', label: 'Sổ địa chỉ' },
  { id: 'notifications', label: 'Thông báo' },
  { id: 'support', label: 'Hỗ trợ & Khiếu nại' },
  { id: 'account', label: 'Hồ sơ WiN' },
];

const VISUAL_ORDER_STEPS = [
  'Đơn hàng đã được xác nhận',
  'Cửa hàng đang chuẩn bị hàng',
  'Nhân viên đang giao hàng',
  'Đơn hàng đã giao thành công',
];

const resolveOrderStepIndex = (status) => {
  const s = String(status || '').toLowerCase();
  if (s.includes('hủy')) return -1;
  if (s.includes('thành công') || s.includes('hoàn tất')) return 3;
  if (s.includes('đang giao')) return 2;
  if (s.includes('chuẩn bị') || s.includes('đóng gói')) return 1;
  return 0;
};

export default function CustomerPortalModal({
  initialTab = 'orders',
  onClose,
  products = [],
  wishlistCodes = [],
  onWishlistChange,
  onAddProductToCart,
  onReorderItems,
  onSelectDeliveryAddress,
  onOpenEInvoice,
  onTrackGrab,
  onCancelOrder,
  vnAddressTree = FALLBACK_VN_ADDRESS_TREE,
  winxMember,
  winxPhoneInput,
  setWinxPhoneInput,
  winxNameInput,
  setWinxNameInput,
  useWinxPricing,
  setUseWinxPricing,
  winxNotice,
  onApplyWinxMember,
  onLogoutWinxMember,
  onOpenAccountSettings,
  onExitCustomerAccount,
}) {
  const [tab, setTab] = useState(initialTab);
  const [orders, setOrders] = useState(() => loadCustomerOrders());
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [portalNotice, setPortalNotice] = useState({ type: '', text: '' });

  // Wishlist & Shopping Lists
  const [shoppingLists, setShoppingLists] = useState(() => loadShoppingLists());
  const [newListName, setNewListName] = useState('');
  const [familyMemberTag, setFamilyMemberTag] = useState('Mẹ');
  const [familyManualItem, setFamilyManualItem] = useState('');
  const [selectedListId, setSelectedListId] = useState(() => loadShoppingLists()[0]?.id || 'SL-BREAKFAST');

  // Address Book
  const [addresses, setAddresses] = useState(() => loadAddressBook());
  const [addrLabel, setAddrLabel] = useState('Nhà riêng');
  const [addrProv, setAddrProv] = useState('');
  const [addrDist, setAddrDist] = useState('');
  const [addrWard, setAddrWard] = useState('');
  const [addrDetail, setAddrDetail] = useState('');
  const [addrDefault, setAddrDefault] = useState(true);

  // Notifications
  const [notifs, setNotifs] = useState(() => loadCustomerNotifications());
  const [notifFilter, setNotifFilter] = useState('ALL');

  // Support Tickets
  const [tickets, setTickets] = useState(() => loadSupportTickets());
  const [supCat, setSupCat] = useState('Giao thiếu sản phẩm');
  const [supOrderCode, setSupOrderCode] = useState('');
  const [supDetail, setSupDetail] = useState('');

  const showToast = (type, text) => {
    setPortalNotice({ type, text });
    setTimeout(() => setPortalNotice({ type: '', text: '' }), 3500);
  };

  const productByCode = useMemo(() => {
    const m = new Map();
    (products || []).forEach((p) => m.set(String(p.MaSP || '').trim().toUpperCase(), p));
    return m;
  }, [products]);

  const wishlistProducts = useMemo(
    () => (wishlistCodes || []).map((c) => productByCode.get(String(c).toUpperCase())).filter(Boolean),
    [wishlistCodes, productByCode]
  );

  const filteredOrders = useMemo(() => {
    return orders.filter((hd) => {
      if (orderStatusFilter !== 'ALL' && hd.OrderStatus !== orderStatusFilter) return false;
      if (orderSearch.trim()) {
        return matchesAccentInsensitive(
          `${hd.MaHD || ''} ${hd.DiaChiGiaoHang || ''} ${hd.NguoiNhan || ''}`,
          orderSearch
        );
      }
      return true;
    });
  }, [orders, orderStatusFilter, orderSearch]);

  const unreadNotifCount = notifs.filter((n) => !n.isRead).length;
  const filteredNotifs = notifs.filter((n) => notifFilter === 'ALL' || n.type === notifFilter);

  const provObj = vnAddressTree.find((p) => p.n === addrProv);
  const distList = provObj?.d || [];
  const distObj = distList.find((d) => d.n === addrDist);
  const wardList = distObj?.w || [];

  const handleReorder = (hd) => {
    const items = Array.isArray(hd.items) ? hd.items : [];
    const added = [];
    const unavailable = [];
    items.forEach((it) => {
      const code = String(it.MaSP || '').trim().toUpperCase();
      const liveProd = productByCode.get(code);
      if (!liveProd || !liveProd.InStock || liveProd.GiaBan <= 0) {
        unavailable.push(it.TenSP || code);
        return;
      }
      added.push({ product: liveProd, qty: Math.min(liveProd.MaxQty || 1, Math.max(1, Number(it.SoLuong || 1))) });
    });
    if (added.length > 0) {
      onReorderItems?.(added);
      showToast(
        'success',
        `Đã thêm ${added.length} sản phẩm còn hàng theo GIÁ HIỆN TẠI vào giỏ.${unavailable.length > 0 ? ` (${unavailable.length} món tạm hết hàng)` : ''}`
      );
    } else {
      showToast('error', 'Các sản phẩm trong đơn này hiện tạm hết hàng hoặc ngừng kinh doanh.');
    }
  };

  const handleSelfCancelOrder = async (hd) => {
    if (!canCustomerCancelOrder(hd.OrderStatus)) {
      showToast('error', `Đơn đang ở trạng thái "${hd.OrderStatus}", vui lòng gửi Yêu cầu hỗ trợ để nhân viên xử lý.`);
      return;
    }
    const reason = window.prompt(`Nhập lý do hủy đơn #${hd.MaHD}:`, 'Khách hàng thay đổi nhu cầu mua sắm');
    if (reason === null) return;
    await onCancelOrder?.(hd.MaHD, reason || 'Khách hàng hủy đơn');
    setOrders(loadCustomerOrders());
    setNotifs(loadCustomerNotifications());
    showToast('success', `Đã hủy đơn #${hd.MaHD} và cập nhật lại kho & điểm WinX (nếu có).`);
  };

  const activeList = shoppingLists.find((l) => l.id === selectedListId) || shoppingLists[0];

  return (
    <DetailModal
      title="Trung tâm Mua sắm & Tài khoản Khách hàng WinMart"
      subtitle="Quản lý đơn hàng, danh sách mua sắm, sổ địa chỉ Google Maps, thông báo và hỗ trợ khách hàng"
      width="960px"
      onClose={onClose}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', borderBottom: '1px solid #E5E7EB', paddingBottom: '10px' }}>
          {PORTAL_TABS.map((t) => {
            const badge =
              t.id === 'orders'
                ? orders.length
                : t.id === 'wishlist'
                ? wishlistProducts.length
                : t.id === 'notifications' && unreadNotifCount > 0
                ? unreadNotifCount
                : null;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '999px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: tab === t.id ? '1.5px solid #D32F2F' : '1px solid #E5E7EB',
                  background: tab === t.id ? '#D32F2F' : '#FFFFFF',
                  color: tab === t.id ? '#FFFFFF' : '#374151',
                }}
              >
                {t.label}
                {badge !== null ? ` (${badge})` : ''}
              </button>
            );
          })}
        </div>

        {portalNotice.text && (
          <div
            role="status"
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              fontSize: '12.5px',
              fontWeight: 600,
              background: portalNotice.type === 'error' ? '#FEF2F2' : '#F0FDF4',
              border: `1px solid ${portalNotice.type === 'error' ? '#FECACA' : '#86EFAC'}`,
              color: portalNotice.type === 'error' ? '#991B1B' : '#166534',
            }}
          >
            {portalNotice.text}
          </div>
        )}

        {/* TAB 1: ĐƠN HÀNG CỦA TÔI */}
        {tab === 'orders' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                {['ALL', ...WINMART_ORDER_STATUSES].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: orderStatusFilter === st ? '1px solid #D32F2F' : '1px solid #E5E7EB',
                      background: orderStatusFilter === st ? '#FFF5F5' : '#FFFFFF',
                      color: orderStatusFilter === st ? '#B71C1C' : '#4B5563',
                    }}
                  >
                    {st === 'ALL' ? `Tất cả (${orders.length})` : st}
                  </button>
                ))}
              </div>
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Tìm mã đơn (WM..., HD...)..."
                style={{ fontSize: '12.5px', padding: '6px 10px', border: '1px solid #D1D5DB', borderRadius: '6px', minWidth: '200px' }}
              />
            </div>

            {filteredOrders.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '28px', color: '#6B7280', background: '#F9FAFB', borderRadius: '8px' }}>
                Chưa có đơn hàng nào khớp bộ lọc. Đặt hàng ngay tại WinMart để theo dõi lịch sử &amp; tích điểm WinX!
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '460px', overflowY: 'auto' }}>
                {filteredOrders.map((hd) => {
                  const items = Array.isArray(hd.items) ? hd.items : [];
                  const allowCancel = canCustomerCancelOrder(hd.OrderStatus);
                  return (
                    <div key={hd.MaHD} style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px 14px', background: '#FFFFFF' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', paddingBottom: '8px', borderBottom: '1px solid #F3F4F6' }}>
                        <div>
                          <b style={{ color: '#D32F2F', fontSize: '14px' }}>Đơn hàng #{hd.MaHD}</b>
                          <span style={{ fontSize: '12px', color: '#6B7280', marginLeft: '8px' }}>
                            {hd.NgayTao ? new Date(hd.NgayTao).toLocaleString('vi-VN') : '-'}
                          </span>
                        </div>
                        <span
                          style={{
                            fontSize: '11.5px',
                            fontWeight: 800,
                            padding: '3px 9px',
                            borderRadius: '999px',
                            background: hd.OrderStatus === 'Đã hủy' ? '#FEE2E2' : '#DCFCE7',
                            color: hd.OrderStatus === 'Đã hủy' ? '#991B1B' : '#166534',
                          }}
                        >
                          {hd.OrderStatus} · {hd.TrangThaiThanhToan || hd.HinhThucThanhToan}
                        </span>
                      </div>

                      <div style={{ fontSize: '12.5px', color: '#374151', marginTop: '8px', lineHeight: 1.6 }}>
                        <div>
                          <b>Cửa hàng xử lý:</b> {hd.DonViVanChuyen || 'Siêu thị WinMart'} · <b>Giao đến:</b> {hd.DiaChiGiaoHang || 'Tại quầy'}
                        </div>
                        <div>
                          <b>Dự kiến giao:</b> {hd.ThoiGianGiaoHang || 'Giao nhanh 2–4 giờ'} ·{' '}
                          <b>Sản phẩm ({items.length} dòng):</b>{' '}
                          {items.slice(0, 3).map((it) => `${it.TenSP || it.MaSP} (x${it.SoLuong || 1})`).join(', ')}
                          {items.length > 3 ? ` và ${items.length - 3} món khác` : ''}
                        </div>
                      </div>

                      {(() => {
                        const stepIdx = resolveOrderStepIndex(hd.OrderStatus);
                        if (stepIdx < 0) return null;
                        return (
                          <div style={{ marginTop: '10px', padding: '8px 10px', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                              {VISUAL_ORDER_STEPS.map((label, idx) => {
                                const done = idx <= stepIdx;
                                const isCurrent = idx === stepIdx;
                                return (
                                  <div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '4px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', width: '100%', justifyContent: 'center' }}>
                                      <span
                                        style={{
                                          width: '20px',
                                          height: '20px',
                                          borderRadius: '999px',
                                          fontSize: '11px',
                                          fontWeight: 800,
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          background: done ? '#16A34A' : '#E5E7EB',
                                          color: done ? '#FFFFFF' : '#6B7280',
                                          boxShadow: isCurrent ? '0 0 0 3px #DCFCE7' : 'none',
                                        }}
                                      >
                                        {idx + 1}
                                      </span>
                                    </div>
                                    <span style={{ fontSize: '10.5px', fontWeight: isCurrent ? 800 : 600, color: done ? '#166534' : '#6B7280', lineHeight: 1.25 }}>
                                      {label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed #E5E7EB' }}>
                        <div style={{ fontSize: '13.5px' }}>
                          Tổng thanh toán: <b style={{ color: '#D32F2F', fontSize: '15px' }}>{Number(hd.TongTien || 0).toLocaleString('vi-VN')}đ</b>
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button type="button" className="btn-outline" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => onOpenEInvoice?.(hd)}>
                            Xem HĐĐT &amp; QR
                          </button>
                          {(hd.KenhBanHang === 'Online' || hd.GrabTracking) && hd.OrderStatus !== 'Đã hủy' && (
                            <button
                              type="button"
                              style={{
                                padding: '4px 10px',
                                fontSize: '12px',
                                fontWeight: 800,
                                borderRadius: '6px',
                                border: '1px solid #00B14F',
                                background: '#F0FDF4',
                                color: '#007A33',
                                cursor: 'pointer',
                              }}
                              onClick={() => onTrackGrab?.(hd)}
                            >
                              Theo dõi GrabLive
                            </button>
                          )}
                          <button type="button" className="btn-red" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => handleReorder(hd)}>
                            Mua lại (Giá hiện tại)
                          </button>
                          {allowCancel && (
                            <button type="button" className="btn-outline" style={{ padding: '4px 10px', fontSize: '12px', borderColor: '#DC2626', color: '#DC2626' }} onClick={() => handleSelfCancelOrder(hd)}>
                              Hủy đơn
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ padding: '4px 10px', fontSize: '12px' }}
                            onClick={() => {
                              setSupOrderCode(hd.MaHD);
                              setTab('support');
                            }}
                          >
                            Hỗ trợ
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: YÊU THÍCH & DANH SÁCH MUA SẮM */}
        {tab === 'wishlist' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: '12px' }}>
            <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: '#FFFFFF' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <b style={{ color: '#D32F2F', fontSize: '13.5px' }}>Sản phẩm yêu thích ({wishlistProducts.length})</b>
                {wishlistProducts.length > 0 && (
                  <button
                    type="button"
                    className="btn-red"
                    style={{ padding: '4px 10px', fontSize: '11.5px' }}
                    onClick={() => {
                      const available = wishlistProducts.filter((p) => p.InStock && p.GiaBan > 0).map((p) => ({ product: p, qty: 1 }));
                      onReorderItems?.(available);
                      showToast('success', `Đã thêm ${available.length} sản phẩm yêu thích còn hàng vào giỏ.`);
                    }}
                  >
                    Thêm tất cả vào giỏ
                  </button>
                )}
              </div>
              {wishlistProducts.length === 0 ? (
                <div style={{ fontSize: '12.5px', color: '#6B7280', padding: '16px 0' }}>
                  Chưa có sản phẩm yêu thích. Bấm nút "Yêu thích" trong trang chi tiết sản phẩm để lưu lại.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '360px', overflowY: 'auto' }}>
                  {wishlistProducts.map((sp) => (
                    <div key={sp.MaSP} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', borderBottom: '1px solid #F3F4F6', paddingBottom: '7px' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#111827' }}>{sp.TenSP}</div>
                        <div style={{ fontSize: '11.5px', color: sp.InStock ? '#166534' : '#B91C1C' }}>
                          {sp.GiaBan > 0 ? `${sp.GiaBan.toLocaleString('vi-VN')}đ` : 'Liên hệ'} · {sp.InStock ? `Còn ${sp.MaxQty} ${sp.DonVi}` : 'Tạm hết hàng'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                        <button
                          type="button"
                          className="btn-red"
                          style={{ padding: '3px 8px', fontSize: '11px' }}
                          disabled={!sp.InStock || sp.GiaBan <= 0}
                          onClick={() => onAddProductToCart?.(sp, 1)}
                        >
                          + Giỏ
                        </button>
                        {activeList && (
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ padding: '3px 8px', fontSize: '11px' }}
                            onClick={() => {
                              const next = shoppingLists.map((l) =>
                                l.id === activeList.id && !l.items.includes(sp.MaSP)
                                  ? { ...l, items: [...l.items, sp.MaSP] }
                                  : l
                              );
                              setShoppingLists(saveShoppingLists(next));
                              showToast('success', `Đã thêm vào danh sách "${activeList.name}".`);
                            }}
                          >
                            + DS
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-outline"
                          style={{ padding: '3px 7px', fontSize: '11px', color: '#B91C1C' }}
                          onClick={() => onWishlistChange?.(toggleWishlistCode(sp.MaSP))}
                        >
                          Xóa
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: '#FFFFFF' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
                <b style={{ color: '#D32F2F', fontSize: '13.5px' }}>Danh sách mua sắm gia đình</b>
                {activeList && (
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ fontSize: '11px', padding: '3px 8px', minHeight: 'auto' }}
                    onClick={() => {
                      const shareText = `[WinMart Gia Đình - ${activeList.name}] Mã chia sẻ: ${activeList.id}`;
                      navigator?.clipboard?.writeText?.(shareText).catch(() => {});
                      showToast('success', `Đã sao chép mã chia sẻ danh sách gia đình (${activeList.id})!`);
                    }}
                  >
                    Chia sẻ gia đình
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                <input
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="Tên nhóm mới (VD: Tiệc cuối tuần)..."
                  style={{ flex: 1, fontSize: '12px', padding: '5px 8px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
                />
                <button
                  type="button"
                  className="btn-outline"
                  style={{ fontSize: '11.5px', padding: '5px 10px' }}
                  onClick={() => {
                    if (!newListName.trim()) return;
                    const created = { id: `SL-${Date.now()}`, name: newListName.trim(), items: [], memberTags: {}, checkedItems: [] };
                    const next = [created, ...shoppingLists];
                    setShoppingLists(saveShoppingLists(next));
                    setSelectedListId(created.id);
                    setNewListName('');
                  }}
                >
                  + Tạo DS
                </button>
              </div>
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginBottom: '8px' }}>
                {shoppingLists.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setSelectedListId(l.id)}
                    style={{
                      padding: '4px 9px',
                      borderRadius: '999px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: activeList?.id === l.id ? '1px solid #D32F2F' : '1px solid #E5E7EB',
                      background: activeList?.id === l.id ? '#FFF5F5' : '#FFFFFF',
                      color: activeList?.id === l.id ? '#B71C1C' : '#374151',
                    }}
                  >
                    {l.name} ({l.items.length})
                  </button>
                ))}
              </div>
              {activeList && (
                <div style={{ background: '#F9FAFB', borderRadius: '8px', padding: '9px', fontSize: '12px' }}>
                  <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                    <select
                      value={familyMemberTag}
                      onChange={(e) => setFamilyMemberTag(e.target.value)}
                      style={{ fontSize: '11.5px', padding: '4px 6px', border: '1px solid #D1D5DB', borderRadius: '6px', background: '#FFFFFF' }}
                    >
                      <option value="Mẹ">Mẹ</option>
                      <option value="Bố">Bố</option>
                      <option value="Con">Con</option>
                      <option value="Gia đình">Chung</option>
                    </select>
                    <input
                      value={familyManualItem}
                      onChange={(e) => setFamilyManualItem(e.target.value)}
                      placeholder="Ghi món cần mua (VD: Sữa tươi, Rau)..."
                      style={{ flex: 1, fontSize: '11.5px', padding: '4px 8px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
                    />
                    <button
                      type="button"
                      className="btn-red"
                      style={{ fontSize: '11px', padding: '4px 8px', minHeight: 'auto' }}
                      onClick={() => {
                        const kw = familyManualItem.trim();
                        if (!kw) return;
                        const matched = products.find((p) => matchesAccentInsensitive(`${p.TenSP} ${p.MaSP}`, kw));
                        const codeToAdd = matched ? matched.MaSP : kw;
                        const next = shoppingLists.map((l) =>
                          l.id === activeList.id && !l.items.includes(codeToAdd)
                            ? {
                                ...l,
                                items: [...l.items, codeToAdd],
                                memberTags: { ...(l.memberTags || {}), [codeToAdd]: familyMemberTag },
                              }
                            : l
                        );
                        setShoppingLists(saveShoppingLists(next));
                        setFamilyManualItem('');
                        showToast('success', `${familyMemberTag} đã thêm "${matched ? matched.TenSP : kw}" vào danh sách.`);
                      }}
                    >
                      + Thêm
                    </button>
                  </div>
                  {activeList.items.length === 0 ? (
                    <div style={{ color: '#6B7280' }}>
                      Danh sách trống. Thành viên trong gia đình có thể bấm "+ DS" ở cột Yêu thích hoặc thêm món ở trên.
                    </div>
                  ) : (
                    <>
                      {activeList.items.map((code) => {
                        const sp = productByCode.get(code);
                        const isChecked = (activeList.checkedItems || []).includes(code);
                        const tag = activeList.memberTags?.[code] || 'Gia đình';
                        return (
                          <div key={code} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', padding: '4px 0', borderBottom: '1px dashed #E5E7EB' }}>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', flex: 1, textDecoration: isChecked ? 'line-through' : 'none', color: isChecked ? '#9CA3AF' : '#111827' }}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  const next = shoppingLists.map((l) => {
                                    if (l.id !== activeList.id) return l;
                                    const cur = Array.isArray(l.checkedItems) ? l.checkedItems : [];
                                    return {
                                      ...l,
                                      checkedItems: cur.includes(code) ? cur.filter((x) => x !== code) : [...cur, code],
                                    };
                                  });
                                  setShoppingLists(saveShoppingLists(next));
                                }}
                                style={{ accentColor: '#D32F2F' }}
                              />
                              <span>{sp?.TenSP || code}</span>
                              <span style={{ fontSize: '10px', background: '#FFF5F5', border: '1px solid #FECACA', color: '#B71C1C', padding: '1px 5px', borderRadius: '4px', fontWeight: 700 }}>{tag}</span>
                            </label>
                            <button
                              type="button"
                              style={{ background: 'transparent', border: 'none', color: '#B91C1C', cursor: 'pointer', fontSize: '11px' }}
                              onClick={() => {
                                const next = shoppingLists.map((l) =>
                                  l.id === activeList.id ? { ...l, items: l.items.filter((x) => x !== code) } : l
                                );
                                setShoppingLists(saveShoppingLists(next));
                              }}
                            >
                              Bỏ
                            </button>
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        className="btn-red"
                        style={{ marginTop: '8px', width: '100%', padding: '6px', fontSize: '12px' }}
                        onClick={() => {
                          const listItems = activeList.items
                            .filter((c) => !(activeList.checkedItems || []).includes(c))
                            .map((c) => productByCode.get(c))
                            .filter((p) => p && p.InStock && p.GiaBan > 0)
                            .map((p) => ({ product: p, qty: 1 }));
                          onReorderItems?.(listItems);
                          showToast('success', `Đã thêm ${listItems.length} món cần mua từ "${activeList.name}" vào giỏ hàng.`);
                        }}
                      >
                        Cho các món cần mua vào giỏ hàng
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: SỔ ĐỊA CHỈ */}
        {tab === 'addresses' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: '12px' }}>
            <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: '#FFFFFF' }}>
              <b style={{ color: '#D32F2F', fontSize: '13.5px', display: 'block', marginBottom: '8px' }}>
                Địa chỉ giao hàng đã lưu ({addresses.length})
              </b>
              {addresses.length === 0 ? (
                <div style={{ fontSize: '12.5px', color: '#6B7280' }}>
                  Chưa có địa chỉ nào được lưu. Thêm địa chỉ mới bên cạnh để đặt hàng nhanh hơn.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto' }}>
                  {addresses.map((ad) => (
                    <div key={ad.id} style={{ border: ad.isDefault ? '1.5px solid #D32F2F' : '1px solid #E5E7EB', borderRadius: '8px', padding: '9px 11px', background: ad.isDefault ? '#FFF5F5' : '#FFFFFF' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontWeight: 700, fontSize: '12.5px', color: '#111827' }}>
                          {ad.label} {ad.isDefault && <span style={{ color: '#D32F2F', fontSize: '11px' }}>(Mặc định)</span>}
                        </span>
                        <span style={{ fontSize: '11px', color: '#166534', fontWeight: 700 }}>{ad.storeName} (~{ad.distanceKm}km)</span>
                      </div>
                      <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '3px' }}>{ad.full}</div>
                      <div style={{ display: 'flex', gap: '6px', marginTop: '7px' }}>
                        <button
                          type="button"
                          className="btn-red"
                          style={{ padding: '3px 9px', fontSize: '11px' }}
                          onClick={() => {
                            onSelectDeliveryAddress?.(ad);
                            showToast('success', `Đã chọn giao đến "${ad.label}" · ${ad.storeName}.`);
                          }}
                        >
                          Chọn giao đến đây
                        </button>
                        {!ad.isDefault && (
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ padding: '3px 8px', fontSize: '11px' }}
                            onClick={() => setAddresses(saveAddressBook(addresses.map((x) => ({ ...x, isDefault: x.id === ad.id }))))}
                          >
                            Đặt mặc định
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-outline"
                          style={{ padding: '3px 8px', fontSize: '11px', color: '#B91C1C' }}
                          onClick={() => setAddresses(saveAddressBook(addresses.filter((x) => x.id !== ad.id)))}
                        >
                          Xóa
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!addrProv || !addrDist || !addrWard || !addrDetail.trim()) {
                  showToast('error', 'Vui lòng chọn đầy đủ Tỉnh/Huyện/Xã và số nhà chi tiết.');
                  return;
                }
                const next = upsertAddressEntry({
                  label: addrLabel,
                  province: addrProv,
                  district: addrDist,
                  ward: addrWard,
                  detail: addrDetail,
                  isDefault: addrDefault,
                });
                setAddresses(next);
                setAddrDetail('');
                showToast('success', 'Đã lưu địa chỉ mới vào sổ địa chỉ WinMart.');
              }}
              style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '8px' }}
            >
              <b style={{ color: '#D32F2F', fontSize: '13.5px' }}>Thêm địa chỉ mới</b>
              <select value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} style={{ fontSize: '12.5px', padding: '6px 8px', border: '1px solid #D1D5DB', borderRadius: '6px' }}>
                <option value="Nhà riêng">Nhà riêng</option>
                <option value="Cơ quan">Cơ quan</option>
                <option value="Địa chỉ khác">Địa chỉ khác</option>
              </select>
              <select value={addrProv} onChange={(e) => { setAddrProv(e.target.value); setAddrDist(''); setAddrWard(''); }} style={{ fontSize: '12.5px', padding: '6px 8px', border: '1px solid #D1D5DB', borderRadius: '6px' }}>
                <option value="">Chọn Tỉnh/Thành phố</option>
                {vnAddressTree.map((p) => <option key={p.n} value={p.n}>{p.n}</option>)}
              </select>
              <select value={addrDist} disabled={!addrProv} onChange={(e) => { setAddrDist(e.target.value); setAddrWard(''); }} style={{ fontSize: '12.5px', padding: '6px 8px', border: '1px solid #D1D5DB', borderRadius: '6px' }}>
                <option value="">Chọn Quận/Huyện</option>
                {distList.map((d) => <option key={d.n} value={d.n}>{d.n}</option>)}
              </select>
              <select value={addrWard} disabled={!addrDist} onChange={(e) => setAddrWard(e.target.value)} style={{ fontSize: '12.5px', padding: '6px 8px', border: '1px solid #D1D5DB', borderRadius: '6px' }}>
                <option value="">Chọn Phường/Xã</option>
                {wardList.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
              <input value={addrDetail} onChange={(e) => setAddrDetail(e.target.value)} placeholder="Số nhà, tên đường, tòa nhà, tầng..." style={{ fontSize: '12.5px', padding: '6px 8px', border: '1px solid #D1D5DB', borderRadius: '6px' }} />
              {addrProv && (
                <div style={{ fontSize: '11.5px', color: '#166534', background: '#F0FDF4', padding: '5px 8px', borderRadius: '6px' }}>
                  Cửa hàng phục vụ dự kiến: <b>{resolveStoreByArea(addrProv, addrDist, addrWard).storeName}</b>
                </div>
              )}
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                <input type="checkbox" checked={addrDefault} onChange={(e) => setAddrDefault(e.target.checked)} /> Đặt làm địa chỉ mặc định
              </label>
              <button type="submit" className="btn-red" style={{ padding: '7px 12px', fontSize: '12.5px' }}>Lưu địa chỉ</button>
            </form>
          </div>
        )}

        {/* TAB 4: THÔNG BÁO */}
        {tab === 'notifications' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[
                  { id: 'ALL', label: 'Tất cả' },
                  { id: 'ORDER', label: 'Đơn hàng' },
                  { id: 'PAYMENT', label: 'Thanh toán' },
                  { id: 'PROMO', label: 'Khuyến mãi' },
                  { id: 'SUPPORT', label: 'Hỗ trợ' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setNotifFilter(f.id)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: notifFilter === f.id ? '1px solid #D32F2F' : '1px solid #E5E7EB',
                      background: notifFilter === f.id ? '#FFF5F5' : '#FFFFFF',
                      color: notifFilter === f.id ? '#B71C1C' : '#4B5563',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button type="button" className="btn-outline" style={{ fontSize: '12px', padding: '4px 10px' }} onClick={() => setNotifs(markAllCustomerNotifsRead())}>
                Đánh dấu tất cả đã đọc
              </button>
            </div>

            {filteredNotifs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px', color: '#6B7280' }}>Không có thông báo nào.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '380px', overflowY: 'auto' }}>
                {filteredNotifs.map((n) => (
                  <div
                    key={n.id}
                    style={{
                      border: n.isRead ? '1px solid #E5E7EB' : '1px solid #FECACA',
                      background: n.isRead ? '#FFFFFF' : '#FFF5F5',
                      borderRadius: '8px',
                      padding: '10px 12px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '13px', color: '#111827' }}>{n.title}</div>
                      <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '2px' }}>{n.message}</div>
                      <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '3px' }}>{new Date(n.createdAt).toLocaleString('vi-VN')}</div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                      {!n.isRead && (
                        <button type="button" className="btn-outline" style={{ padding: '3px 8px', fontSize: '11px' }} onClick={() => setNotifs(markCustomerNotifRead(n.id))}>
                          Đã đọc
                        </button>
                      )}
                      <button type="button" className="btn-outline" style={{ padding: '3px 8px', fontSize: '11px', color: '#B91C1C' }} onClick={() => setNotifs(deleteCustomerNotif(n.id))}>
                        Xóa
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: HỖ TRỢ & KHIẾU NẠI */}
        {tab === 'support' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <b style={{ color: '#D32F2F', fontSize: '13.5px' }}>Câu hỏi thường gặp (FAQ WinMart)</b>
              <div style={{ fontSize: '12px', background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '6px', padding: '7px 10px' }}>
                Hotline CSKH: <b>0247 1066866</b> · Email: <b>cskh@winmart.masangroup.com</b>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '300px', overflowY: 'auto' }}>
                {WINMART_FAQS.map((fq, idx) => (
                  <details key={idx} style={{ border: '1px solid #E5E7EB', borderRadius: '6px', padding: '7px 10px', fontSize: '12px' }}>
                    <summary style={{ fontWeight: 700, cursor: 'pointer', color: '#111827' }}>{fq.q}</summary>
                    <p style={{ margin: '5px 0 0', color: '#4B5563', lineHeight: 1.5 }}>{fq.a}</p>
                  </details>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!supDetail.trim()) return;
                  const next = createSupportTicket({
                    category: supCat,
                    orderCode: supOrderCode,
                    customerName: winxMember?.fullName || 'Khách hàng WinMart',
                    customerPhone: winxMember?.phone || '',
                    detail: supDetail,
                  });
                  setTickets(next);
                  setNotifs(loadCustomerNotifications());
                  setSupDetail('');
                  showToast('success', 'Đã gửi yêu cầu hỗ trợ thành công. Xem tiến độ xử lý ngay bên dưới.');
                }}
                style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '8px' }}
              >
                <b style={{ color: '#D32F2F', fontSize: '13.5px' }}>Gửi khiếu nại / Yêu cầu hỗ trợ</b>
                <select value={supCat} onChange={(e) => setSupCat(e.target.value)} style={{ fontSize: '12.5px', padding: '6px 8px', border: '1px solid #D1D5DB', borderRadius: '6px' }}>
                  <option value="Giao thiếu sản phẩm">Giao thiếu sản phẩm</option>
                  <option value="Sản phẩm hư hỏng / cận date">Sản phẩm hư hỏng / cận date</option>
                  <option value="Sản phẩm không đúng mô tả">Sản phẩm không đúng mô tả</option>
                  <option value="Giao hàng chậm">Giao hàng chậm</option>
                  <option value="Thanh toán bị lỗi">Thanh toán bị lỗi</option>
                  <option value="Yêu cầu hủy đơn đang xử lý">Yêu cầu hủy đơn đang xử lý</option>
                </select>
                <input value={supOrderCode} onChange={(e) => setSupOrderCode(e.target.value.toUpperCase())} placeholder="Mã đơn hàng liên quan (nếu có, VD: WM123456)" style={{ fontSize: '12.5px', padding: '6px 8px', border: '1px solid #D1D5DB', borderRadius: '6px' }} />
                <textarea rows={3} value={supDetail} onChange={(e) => setSupDetail(e.target.value)} required placeholder="Mô tả chi tiết vấn đề cần hỗ trợ..." style={{ fontSize: '12.5px', padding: '6px 8px', border: '1px solid #D1D5DB', borderRadius: '6px' }} />
                <button type="submit" className="btn-red" style={{ padding: '7px 12px', fontSize: '12.5px' }}>Gửi yêu cầu hỗ trợ</button>
              </form>

              {tickets.length > 0 && (
                <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '10px 12px', background: '#FFFFFF', maxHeight: '170px', overflowY: 'auto' }}>
                  <b style={{ fontSize: '12.5px', color: '#111827', display: 'block', marginBottom: '6px' }}>Yêu cầu đã gửi ({tickets.length})</b>
                  {tickets.map((tk) => (
                    <div key={tk.id} style={{ borderTop: '1px solid #F3F4F6', paddingTop: '5px', marginTop: '5px', fontSize: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <b>#{tk.id} · {tk.category}</b>
                        <span style={{ color: '#B45309', fontWeight: 700 }}>{tk.status}</span>
                      </div>
                      <div style={{ color: '#4B5563' }}>{tk.detail}</div>
                      <div style={{ color: '#166534', fontSize: '11px' }}>{tk.staffReply}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: HỒ SƠ & HỘI VIÊN WiN */}
        {tab === 'account' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '520px' }}>
            {winxMember ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '10px', padding: '14px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '13px' }}>
                  <div><span style={{ color: '#6B7280' }}>Hội viên:</span> <b>{winxMember.fullName}</b></div>
                  <div><span style={{ color: '#6B7280' }}>Mã thẻ:</span> <b>{winxMember.memberCode}</b></div>
                  <div><span style={{ color: '#6B7280' }}>Số điện thoại:</span> <b>{winxMember.phone}</b></div>
                  <div><span style={{ color: '#6B7280' }}>Hạng thẻ:</span> <b style={{ color: '#B71C1C' }}>{winxMember.tier || 'Thành viên WiN'}</b></div>
                  <div style={{ gridColumn: '1 / -1', borderTop: '1px dashed #FECACA', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#6B7280' }}>Điểm tích lũy hiện có:</span>
                    <b style={{ fontSize: '16px', color: '#D32F2F' }}>
                      {Number(winxMember.points || 0).toLocaleString('vi-VN')} điểm (≈ {(Number(winxMember.points || 0) * WINX_POINT_VALUE_VND).toLocaleString('vi-VN')}đ)
                    </b>
                  </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={useWinxPricing} onChange={(e) => setUseWinxPricing(e.target.checked)} />
                  <span>Tự động áp dụng giá ưu đãi Hội viên WiN khi mua sắm</span>
                </label>
                {winxNotice && <div style={{ fontSize: '12.5px', color: '#166534', fontWeight: 600 }}>{winxNotice}</div>}
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {typeof onOpenAccountSettings === 'function' && (
                    <button type="button" className="btn-outline" onClick={() => { onClose(); onOpenAccountSettings(); }}>
                      Đổi mật khẩu &amp; Cài đặt
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => {
                      onLogoutWinxMember?.();
                      onClose();
                      onExitCustomerAccount?.();
                    }}
                  >
                    Đăng xuất
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onApplyWinxMember?.();
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
              >
                <p style={{ margin: 0, fontSize: '13px', color: '#4B5563' }}>
                  Nhập số điện thoại để đăng nhập hoặc kích hoạt thẻ <b>Hội viên WiN</b> nhận ưu đãi và tích điểm đổi quà trên từng đơn hàng.
                </p>
                <input value={winxPhoneInput} onChange={(e) => setWinxPhoneInput(e.target.value)} placeholder="Số điện thoại (VD: 0912345678)" required style={{ padding: '8px 10px', border: '1px solid #D1D5DB', borderRadius: '6px' }} />
                <input value={winxNameInput} onChange={(e) => setWinxNameInput(e.target.value)} placeholder="Họ và tên (nếu đăng ký mới)" style={{ padding: '8px 10px', border: '1px solid #D1D5DB', borderRadius: '6px' }} />
                {winxNotice && <div style={{ fontSize: '12.5px', color: '#166534', fontWeight: 600 }}>{winxNotice}</div>}
                <button type="submit" className="btn-red" style={{ alignSelf: 'flex-start' }}>Kích hoạt / Đăng nhập WiN</button>
              </form>
            )}
          </div>
        )}
      </div>
    </DetailModal>
  );
}
