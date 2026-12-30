import { resolveStoreByArea } from '../data/winmartStores.js';
import { formatDateVN } from './winmartHelpers.js';

export const SEARCH_HISTORY_KEY = 'winmart_customer_search_history_v1';
export const WISHLIST_KEY = 'winmart_customer_wishlist_v1';
export const SHOPPING_LISTS_KEY = 'winmart_customer_shopping_lists_v1';
export const ADDRESS_BOOK_KEY = 'winmart_customer_addresses_v1';
export const REVIEWS_KEY = 'winmart_product_reviews_v1';
export const CUSTOMER_NOTIFS_KEY = 'winmart_customer_notifications_v1';
export const SUPPORT_TICKETS_KEY = 'winmart_customer_support_tickets_v1';
export const CUSTOMER_ORDERS_EVENT = 'winmart:customer-portal-updated';

export const WINMART_ORDER_STATUSES = [
  'Chờ xác nhận',
  'Đã xác nhận',
  'Đang chuẩn bị hàng',
  'Đang giao hàng',
  'Đã giao thành công',
  'Đã hủy',
];

export const WINMART_FAQS = [
  {
    q: 'Quy trình đặt hàng & xác nhận đơn tại WinMart như thế nào?',
    a: 'Sau khi đặt hàng (COD hoặc VNPAY QR), đơn ở trạng thái "Chờ xác nhận" sẽ được siêu thị WinMart gần nhất tiếp nhận, kiểm tra tồn kho theo lô FEFO, đóng gói và giao trong khung giờ bạn đã chọn.',
  },
  {
    q: 'Khi nào tôi có thể tự hủy đơn hàng trên website?',
    a: 'Bạn có thể tự hủy đơn khi trạng thái còn là "Chờ xác nhận" hoặc "Đã xác nhận". Khi đơn đã chuyển sang "Đang chuẩn bị hàng", "Đang giao hàng" hoặc "Đã giao thành công", vui lòng gửi Yêu cầu hỗ trợ để nhân viên xử lý.',
  },
  {
    q: 'Chính sách phí giao hàng & thời gian giao của WinMart?',
    a: 'Nội thành (≤ 5km): Miễn phí cho đơn từ 300.000đ (dưới 300.000đ phí 25.000đ). Lân cận (5–15km): phụ thu 5.000đ/km vượt 5km. Liên huyện (> 15km): đồng giá hỗ trợ cước 35.000đ (15.000đ cho đơn từ 300.000đ).',
  },
  {
    q: 'Chính sách đổi trả hàng tươi sống & thực phẩm tại WinMart?',
    a: 'Hàng tươi sống (Thịt MeatDeli, Rau WinEco, Trái cây) được hỗ trợ đổi trả miễn phí trong 24 giờ nếu hư hỏng, dập nát hoặc không đúng quy cách; thực phẩm khô/gia dụng trong 7 ngày kèm hóa đơn điện tử.',
  },
  {
    q: 'Quy tắc tích và dùng điểm hội viên WinX / WiN?',
    a: 'Tích 1 điểm mỗi 1.000đ thực chi (x2 điểm cho MeatDeli & WinEco). Khi thanh toán, 1 điểm = 10đ, tối đa trừ 50% giá trị đơn sau khuyến mãi/voucher.',
  },
];

const readJson = (key, fallback) => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const writeJson = (key, val) => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return val;
    window.localStorage.setItem(key, JSON.stringify(val));
    window.dispatchEvent(new Event(CUSTOMER_NOTIFS_KEY));
  } catch {
    // ignore storage quota errors
  }
  return val;
};

// 1. Search history
export const loadSearchHistory = () => {
  const arr = readJson(SEARCH_HISTORY_KEY, []);
  return Array.isArray(arr) ? arr : [];
};

export const pushSearchHistory = (term) => {
  const clean = String(term || '').trim();
  if (clean.length < 2) return loadSearchHistory();
  const prev = loadSearchHistory().filter((x) => x.toLowerCase() !== clean.toLowerCase());
  return writeJson(SEARCH_HISTORY_KEY, [clean, ...prev].slice(0, 8));
};

export const clearSearchHistory = () => writeJson(SEARCH_HISTORY_KEY, []);

// 2. Wishlist & Shopping Lists
export const loadWishlistCodes = () => {
  const arr = readJson(WISHLIST_KEY, []);
  return Array.isArray(arr) ? arr : [];
};

export const toggleWishlistCode = (maSP) => {
  const code = String(maSP || '').trim().toUpperCase();
  if (!code) return loadWishlistCodes();
  const cur = loadWishlistCodes();
  const next = cur.includes(code) ? cur.filter((c) => c !== code) : [code, ...cur];
  return writeJson(WISHLIST_KEY, next);
};

const DEFAULT_SHOPPING_LISTS = [
  { id: 'SL-BREAKFAST', name: 'Đồ ăn sáng gia đình', items: [] },
  { id: 'SL-WEEKLY', name: 'Nhu yếu phẩm hằng tuần', items: [] },
];

export const loadShoppingLists = () => {
  const cur = readJson(SHOPPING_LISTS_KEY, null);
  if (!Array.isArray(cur) || cur.length === 0) {
    return writeJson(SHOPPING_LISTS_KEY, DEFAULT_SHOPPING_LISTS);
  }
  return cur;
};

export const saveShoppingLists = (lists) => writeJson(SHOPPING_LISTS_KEY, lists || []);

// 3. Address Book
export const loadAddressBook = () => {
  const arr = readJson(ADDRESS_BOOK_KEY, []);
  return Array.isArray(arr) ? arr : [];
};

export const saveAddressBook = (list) => writeJson(ADDRESS_BOOK_KEY, list || []);

export const upsertAddressEntry = (entry) => {
  const cur = loadAddressBook();
  const info = resolveStoreByArea(entry.province, entry.district, entry.ward);
  const full = `${entry.detail.trim()}, ${entry.ward}, ${entry.district}, ${entry.province}`;
  const item = {
    id: entry.id || `ADDR-${Date.now()}`,
    label: entry.label || 'Nhà riêng',
    province: entry.province,
    district: entry.district,
    ward: entry.ward,
    detail: entry.detail.trim(),
    full,
    distanceKm: info.distanceKm,
    destLat: info.destLat,
    destLng: info.destLng,
    storeName: info.storeName,
    storeAddress: info.storeAddress,
    isDefault: Boolean(entry.isDefault) || cur.length === 0,
  };
  let next = cur.some((x) => x.id === item.id)
    ? cur.map((x) => (x.id === item.id ? item : x))
    : [item, ...cur];
  if (item.isDefault) {
    next = next.map((x) => ({ ...x, isDefault: x.id === item.id }));
  }
  return saveAddressBook(next);
};

// 4. Verified Product Reviews
export const loadAllReviews = () => {
  const arr = readJson(REVIEWS_KEY, []);
  return Array.isArray(arr) ? arr : [];
};

export const getReviewsForProduct = (maSP) => {
  const code = String(maSP || '').trim().toUpperCase();
  return loadAllReviews().filter((r) => String(r.maSP || '').toUpperCase() === code);
};

export const getProductRatingSummary = (maSP) => {
  const list = getReviewsForProduct(maSP);
  if (list.length === 0) return { count: 0, avg: 0 };
  const sum = list.reduce((s, r) => s + Number(r.rating || 5), 0);
  return { count: list.length, avg: Number((sum / list.length).toFixed(1)) };
};

export const submitVerifiedReview = ({ maSP, orderCode, customerName, customerPhone, rating, comment }) => {
  const code = String(maSP || '').trim().toUpperCase();
  const ord = String(orderCode || '').trim().toUpperCase();
  const all = loadAllReviews();
  // Chống đánh giá trùng lặp trên cùng sản phẩm trong cùng đơn hàng (Mục 12): nếu đã có thì cập nhật
  const existingIdx = all.findIndex(
    (r) => String(r.maSP || '').toUpperCase() === code && String(r.orderCode || '').toUpperCase() === ord
  );
  const entry = {
    id: existingIdx >= 0 ? all[existingIdx].id : `REV-${Date.now()}`,
    maSP: code,
    orderCode: ord || 'VERIFIED',
    customerName: customerName || 'Khách hàng WinMart',
    customerPhone: customerPhone || '',
    rating: Math.max(1, Math.min(5, Math.round(Number(rating) || 5))),
    comment: String(comment || '').trim(),
    helpfulCount: existingIdx >= 0 ? Number(all[existingIdx].helpfulCount || 0) : 0,
    verifiedPurchase: true,
    createdAt: new Date().toISOString(),
  };
  const next = existingIdx >= 0 ? all.map((r, i) => (i === existingIdx ? entry : r)) : [entry, ...all];
  return writeJson(REVIEWS_KEY, next);
};

export const markReviewHelpful = (reviewId) => {
  const all = loadAllReviews();
  const next = all.map((r) => (r.id === reviewId ? { ...r, helpfulCount: Number(r.helpfulCount || 0) + 1 } : r));
  return writeJson(REVIEWS_KEY, next);
};

// 5. Customer Notifications
const DEFAULT_NOTIFS = [
  {
    id: 'NOTIF-WELCOME-WINMART',
    type: 'PROMO',
    title: 'Chào mừng bạn đến với WinMart Click & Get',
    message: 'Nhập mã WINMART10 hoặc dùng điểm WinX giảm ngay tối đa 50% đơn hàng tươi ngon mỗi ngày.',
    createdAt: new Date().toISOString(),
    isRead: false,
  },
];

export const loadCustomerNotifications = () => {
  const list = readJson(CUSTOMER_NOTIFS_KEY, null);
  if (!Array.isArray(list) || list.length === 0) {
    return writeJson(CUSTOMER_NOTIFS_KEY, DEFAULT_NOTIFS);
  }
  return list;
};

export const pushCustomerNotification = ({ type = 'ORDER', title, message }) => {
  const cur = loadCustomerNotifications();
  const item = {
    id: `NOTIF-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    type,
    title,
    message,
    createdAt: new Date().toISOString(),
    isRead: false,
  };
  return writeJson(CUSTOMER_NOTIFS_KEY, [item, ...cur].slice(0, 60));
};

export const markCustomerNotifRead = (id) => {
  const next = loadCustomerNotifications().map((n) => (n.id === id ? { ...n, isRead: true } : n));
  return writeJson(CUSTOMER_NOTIFS_KEY, next);
};

export const markAllCustomerNotifsRead = () => {
  const next = loadCustomerNotifications().map((n) => ({ ...n, isRead: true }));
  return writeJson(CUSTOMER_NOTIFS_KEY, next);
};

export const deleteCustomerNotif = (id) => {
  const next = loadCustomerNotifications().filter((n) => n.id !== id);
  return writeJson(CUSTOMER_NOTIFS_KEY, next);
};

// 6. Customer Support Tickets / Complaints
export const loadSupportTickets = () => {
  const arr = readJson(SUPPORT_TICKETS_KEY, []);
  return Array.isArray(arr) ? arr : [];
};

export const createSupportTicket = ({ category, orderCode = '', customerName, customerPhone, detail }) => {
  const cur = loadSupportTickets();
  const ticket = {
    id: `HT-${String(Date.now()).slice(-6)}`,
    category: category || 'Khiếu nại đơn hàng',
    orderCode: String(orderCode || '').trim().toUpperCase(),
    customerName: customerName || 'Khách hàng WinMart',
    customerPhone: customerPhone || '',
    detail: String(detail || '').trim(),
    status: 'Đang tiếp nhận',
    staffReply: 'Bộ phận CSKH WinMart đã tiếp nhận phản ánh và sẽ liên hệ lại trong 15–30 phút.',
    createdAt: new Date().toISOString(),
  };
  const next = [ticket, ...cur].slice(0, 40);
  writeJson(SUPPORT_TICKETS_KEY, next);
  pushCustomerNotification({
    type: 'SUPPORT',
    title: `Tiếp nhận yêu cầu hỗ trợ #${ticket.id}`,
    message: `${ticket.category}${ticket.orderCode ? ` (Đơn ${ticket.orderCode})` : ''}: ${ticket.detail.slice(0, 80)}`,
  });
  return next;
};

// 7. Customer Orders & Status Helpers
export const resolveWinmartOrderStatus = (hd) => {
  const explicit = String(hd?.OrderStatus || hd?.TrangThaiDonHang || hd?.status || '').trim();
  if (/cancelled|hủy/i.test(explicit)) return 'Đã hủy';
  if (WINMART_ORDER_STATUSES.includes(explicit)) return explicit;
  const payStatus = String(hd?.TrangThaiThanhToan || '').toLowerCase();
  if (/hủy/i.test(payStatus)) return 'Đã hủy';
  if (/đã thanh toán|tiền mặt/i.test(payStatus)) return 'Đã xác nhận';
  return 'Chờ xác nhận';
};

export const canCustomerCancelOrder = (status) =>
  status === 'Chờ xác nhận' || status === 'Đã xác nhận';

export const loadCustomerOrders = () => {
  const list = readJson('winmart_pos_invoices_sync_v1', []);
  return (Array.isArray(list) ? list : []).map((hd) => ({
    ...hd,
    OrderStatus: resolveWinmartOrderStatus(hd),
    NgayTaoLabel: hd?.NgayTao ? formatDateVN(String(hd.NgayTao).slice(0, 10)) : '',
  }));
};
