import {
  CUSTOMER_ORDERS_EVENT,
  SUPPORT_TICKETS_KEY,
  WINMART_ORDER_STATUSES,
  loadCustomerOrders,
  loadSupportTickets,
  pushCustomerNotification,
} from './customerPortalStore.js';

export const STAFF_CASH_LEDGER_KEY = 'winmart_shift_cash_ledger_v1';
export const STAFF_ATTENDANCE_KEY = 'winmart_staff_attendance_v1';
export const STAFF_SHIFT_REQUESTS_KEY = 'winmart_staff_shift_requests_v1';
export const STAFF_INTERNAL_NOTICES_KEY = 'winmart_internal_notices_v1';
export const STAFF_OPS_EVENT = 'winmart:staff-ops-updated';

const POS_INVOICES_SYNC_KEY = 'winmart_pos_invoices_sync_v1';
const LOCAL_SYNCED_INVOICES_KEY = 'winmart_local_synced_invoices_v1';

const emitStaffOpsChange = () => {
  try {
    window.dispatchEvent(new CustomEvent(STAFF_OPS_EVENT));
    window.dispatchEvent(new CustomEvent(CUSTOMER_ORDERS_EVENT));
  } catch {
    // ignore in SSR/test
  }
};

const safeParse = (raw, fallback) => {
  try {
    const parsed = raw ? JSON.parse(raw) : fallback;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const todayIso = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/* =========================================================
 * 1. ĐỒNG BỘ & XỬ LÝ ĐƠN HÀNG TRỰC TUYẾN (VIEW KH <-> VIEW NV)
 * ========================================================= */
export { WINMART_ORDER_STATUSES };

const NEXT_ONLINE_STATUS = {
  'Chờ xác nhận': 'Đã xác nhận',
  'Đã xác nhận': 'Đang chuẩn bị hàng',
  'Đang chuẩn bị hàng': 'Đang giao hàng',
  'Đang giao hàng': 'Đã giao thành công',
};

export function getNextOnlineOrderStatus(currentStatus) {
  return NEXT_ONLINE_STATUS[currentStatus] || null;
}

export function loadStaffOnlineOrders(apiInvoices = []) {
  const customerOrders = loadCustomerOrders();
  const posSynced = safeParse(localStorage.getItem(POS_INVOICES_SYNC_KEY), []);
  const localSynced = safeParse(localStorage.getItem(LOCAL_SYNCED_INVOICES_KEY), []);

  const byCode = new Map();
  const register = (row) => {
    if (!row) return;
    const code = String(row.MaHD || row.mahd || '').trim();
    if (!code) return;
    const channel = String(row.KenhBanHang || row.kenhbanhang || '').trim();
    const isOnline =
      /online/i.test(channel) ||
      Boolean(row.DiaChiGiaoHang) ||
      Boolean(row.OrderStatus) ||
      code.startsWith('WM');
    if (!isOnline) return;
    const existing = byCode.get(code) || {};
    const status =
      row.OrderStatus ||
      existing.OrderStatus ||
      (String(row.TrangThaiThanhToan || '').toLowerCase().includes('hủy') ? 'Đã hủy' : 'Chờ xác nhận');
    byCode.set(code, {
      ...existing,
      ...row,
      MaHD: code,
      OrderStatus: status,
      pickedCodes: Array.isArray(row.pickedCodes)
        ? row.pickedCodes
        : Array.isArray(existing.pickedCodes)
        ? existing.pickedCodes
        : [],
    });
  };

  (Array.isArray(apiInvoices) ? apiInvoices : []).forEach(register);
  (Array.isArray(localSynced) ? localSynced : []).forEach(register);
  (Array.isArray(posSynced) ? posSynced : []).forEach(register);
  (Array.isArray(customerOrders) ? customerOrders : []).forEach(register);

  return Array.from(byCode.values()).sort(
    (a, b) => new Date(b.NgayTao || 0).getTime() - new Date(a.NgayTao || 0).getTime()
  );
}

const syncOrderRecordAcrossStores = (orderCode, updater) => {
  let updatedRecord = null;
  const applyToKey = (key, createIfMissing = false) => {
    const list = safeParse(localStorage.getItem(key), []);
    if (!Array.isArray(list)) return;
    let found = false;
    const next = list.map((row) => {
      if (String(row?.MaHD || row?.mahd || '').trim() === orderCode) {
        found = true;
        updatedRecord = updater(row);
        return updatedRecord;
      }
      return row;
    });
    if (!found && createIfMissing && updatedRecord) {
      next.unshift(updatedRecord);
    }
    try {
      localStorage.setItem(key, JSON.stringify(next.slice(0, 120)));
    } catch {
      // ignore quota
    }
  };

  applyToKey(POS_INVOICES_SYNC_KEY, false);
  applyToKey(LOCAL_SYNCED_INVOICES_KEY, false);
  emitStaffOpsChange();
  return updatedRecord;
};

export function updateOnlineOrderWorkflow({
  orderCode,
  nextStatus,
  staffUser,
  pickedCodes,
  note = '',
  carrierName = '',
  substitutionProposal = '',
}) {
  const actor = staffUser?.HoTen || staffUser?.TenTK || 'Nhân viên WinMart';
  const nowIso = new Date().toISOString();
  const updated = syncOrderRecordAcrossStores(orderCode, (row) => {
    const prevLog = Array.isArray(row.workflowHistory) ? row.workflowHistory : [];
    const next = {
      ...row,
      OrderStatus: nextStatus || row.OrderStatus || 'Chờ xác nhận',
      StaffHandler: actor,
      StaffUpdatedAt: nowIso,
      pickedCodes: Array.isArray(pickedCodes) ? pickedCodes : row.pickedCodes || [],
      DonViVanChuyen: carrierName || row.DonViVanChuyen || 'WinMart Giao Nhanh 2h',
      SubstitutionProposal: substitutionProposal || row.SubstitutionProposal || '',
      StaffNote: note || row.StaffNote || '',
      workflowHistory: [
        {
          at: nowIso,
          actor,
          status: nextStatus || row.OrderStatus,
          note: note || `Cập nhật trạng thái: ${nextStatus || row.OrderStatus}`,
        },
        ...prevLog,
      ].slice(0, 20),
    };
    if (nextStatus === 'Đã giao thành công' && next.TrangThaiThanhToan === 'Chờ thanh toán khi nhận') {
      next.TrangThaiThanhToan = 'Đã thanh toán (COD)';
    }
    if (nextStatus === 'Đã hủy') {
      next.TrangThaiThanhToan = 'Đã hủy';
      next.CancelReason = note || 'Nhân viên cửa hàng hủy do hết hàng / yêu cầu khách';
    }
    return next;
  });

  if (nextStatus) {
    const notifMap = {
      'Đã xác nhận': {
        title: `Đơn #${orderCode} đã được cửa hàng xác nhận`,
        message: `${actor} đã tiếp nhận & kiểm tra tồn kho thực tế cho đơn hàng của bạn.`,
      },
      'Đang chuẩn bị hàng': {
        title: `Đơn #${orderCode} đang được soạn & đóng gói`,
        message: substitutionProposal
          ? `${actor} đề xuất sản phẩm thay thế: ${substitutionProposal}`
          : `Nhân viên WinMart đang nhặt hàng và kiểm tra hạn sử dụng cho đơn #${orderCode}.`,
      },
      'Đang giao hàng': {
        title: `Đơn #${orderCode} đang trên đường giao đến bạn`,
        message: `Đơn vị giao nhận: ${carrierName || updated?.DonViVanChuyen || 'WinMart Giao Nhanh 2h'}.`,
      },
      'Đã giao thành công': {
        title: `Giao thành công đơn #${orderCode}`,
        message: 'Cảm ơn quý khách đã mua sắm tại WinMart! Bạn có thể đánh giá sản phẩm trong mục Đơn hàng.',
      },
      'Đã hủy': {
        title: `Đơn #${orderCode} đã được hủy`,
        message: `Lý do: ${note || 'Cập nhật từ cửa hàng WinMart'}.`,
      },
    };
    const meta = notifMap[nextStatus];
    if (meta) {
      pushCustomerNotification({
        type: 'ORDER',
        title: meta.title,
        message: meta.message,
      });
    }
  }
  return updated;
}

/* =========================================================
 * 2. HỖ TRỢ & KHIẾU NẠI KHÁCH HÀNG (STAFF SUPPORT DESK)
 * ========================================================= */
export const SUPPORT_TICKET_STATUSES = [
  'Đang tiếp nhận',
  'Đang xử lý',
  'Chuyển Cửa hàng trưởng',
  'Đã giải quyết',
];

export function loadAllSupportTickets() {
  return loadSupportTickets();
}

export function replyAndUpdateSupportTicket({ ticketId, status, staffReply, staffUser }) {
  const list = loadSupportTickets();
  const actor = staffUser?.HoTen || staffUser?.TenTK || 'CSKH WinMart';
  const nowIso = new Date().toISOString();
  let targetTicket = null;
  const next = list.map((tk) => {
    if (tk.id !== ticketId) return tk;
    targetTicket = {
      ...tk,
      status: status || tk.status,
      staffReply: staffReply ? `[${actor}] ${staffReply}` : tk.staffReply,
      handledBy: actor,
      updatedAt: nowIso,
    };
    return targetTicket;
  });
  try {
    localStorage.setItem(SUPPORT_TICKETS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  if (targetTicket) {
    pushCustomerNotification({
      type: 'SUPPORT',
      title: `Phản hồi yêu cầu #${ticketId} (${targetTicket.status})`,
      message: `${actor}: ${staffReply || 'Đã cập nhật tiến độ xử lý yêu cầu hỗ trợ của bạn.'}`,
    });
  }
  emitStaffOpsChange();
  return next;
}

/* =========================================================
 * 3. QUẢN LÝ THU CHI TIỀN MẶT TRONG CA (SHIFT CASH LEDGER)
 * ========================================================= */
export function loadCashLedgerEntries() {
  const list = safeParse(localStorage.getItem(STAFF_CASH_LEDGER_KEY), []);
  return Array.isArray(list) ? list : [];
}

export function addCashLedgerEntry({ type, amount, reason, staffUser, shiftName }) {
  const cleanAmount = Math.max(0, Math.round(Number(amount || 0)));
  if (!cleanAmount || !String(reason || '').trim()) return loadCashLedgerEntries();
  const list = loadCashLedgerEntries();
  const entry = {
    id: `TC-${Date.now().toString().slice(-6)}`,
    date: todayIso(),
    createdAt: new Date().toISOString(),
    type: type === 'IN' ? 'IN' : 'OUT',
    amount: cleanAmount,
    reason: String(reason).trim(),
    shiftName: shiftName || 'Ca làm việc hiện tại',
    staffName: staffUser?.HoTen || staffUser?.TenTK || 'Thu ngân WinMart',
    staffCode: staffUser?.MaNV || '',
  };
  const next = [entry, ...list].slice(0, 100);
  try {
    localStorage.setItem(STAFF_CASH_LEDGER_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return next;
}

export function computeShiftCashReconciliation({ openingCash = 500000, posCashSales = 0, entries = [] }) {
  const today = todayIso();
  const todayEntries = (Array.isArray(entries) ? entries : []).filter((e) => e.date === today);
  const otherCashIn = todayEntries.filter((e) => e.type === 'IN').reduce((s, e) => s + Number(e.amount || 0), 0);
  const approvedCashOut = todayEntries.filter((e) => e.type === 'OUT').reduce((s, e) => s + Number(e.amount || 0), 0);
  const expectedClosingCash = Number(openingCash || 0) + Number(posCashSales || 0) + otherCashIn - approvedCashOut;
  return {
    openingCash: Number(openingCash || 0),
    posCashSales: Number(posCashSales || 0),
    otherCashIn,
    approvedCashOut,
    expectedClosingCash,
    todayEntries,
  };
}

/* =========================================================
 * 4. CHẤM CÔNG, ĐỔI CA / NGHỈ PHÉP & THÔNG BÁO NỘI BỘ
 * ========================================================= */
const DEFAULT_INTERNAL_NOTICES = [
  {
    id: 'TB-001',
    category: 'Vận hành',
    title: 'Rà soát hàng cận date quầy MeatDeli & Sữa tươi mỗi đầu ca',
    content: 'Nhân viên kho & quầy kiểm tra hạn sử dụng FEFO trước 08:00 và gắn tem giảm giá hoặc xuất hủy đúng quy định.',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    author: 'Nguyễn Thị Minh Thư (Cửa hàng trưởng)',
    readBy: [],
  },
  {
    id: 'TB-002',
    category: 'Khuyến mãi',
    title: 'Triển khai ưu đãi Hội viên WiN & đối soát QR VNPAY trong ca',
    content: 'Kiểm tra đúng SĐT Hội viên WiN trước khi xuất hóa đơn; tiền VNPAY QR tách riêng khỏi két tiền mặt 500.000đ.',
    createdAt: new Date(Date.now() - 3600000 * 6).toISOString(),
    author: 'Nguyễn Thị Minh Thư (Cửa hàng trưởng)',
    readBy: [],
  },
];

export function loadAttendanceLogs() {
  const list = safeParse(localStorage.getItem(STAFF_ATTENDANCE_KEY), []);
  return Array.isArray(list) ? list : [];
}

export function getTodayShiftAttendance(maNV) {
  const today = todayIso();
  const code = String(maNV || '').trim();
  const logs = loadAttendanceLogs();
  return logs.find((r) => r.date === today && String(r.maNV) === code) || null;
}

export function recordEmployeeClock({ user, action, shiftName = 'Ca sáng (06:00–14:00)', note = '' }) {
  const today = todayIso();
  const maNV = String(user?.MaNV || user?.TenTK || 'STAFF').trim();
  const hoTen = user?.HoTen || user?.TenTK || maNV;
  const nowIso = new Date().toISOString();
  const logs = loadAttendanceLogs();
  const idx = logs.findIndex((r) => r.date === today && String(r.maNV) === maNV);
  let next;
  if (idx >= 0) {
    next = logs.map((row, i) => {
      if (i !== idx) return row;
      if (action === 'CLOCK_OUT') {
        return { ...row, clockOutAt: nowIso, status: 'Đã tan ca', note: note || row.note };
      }
      return { ...row, clockInAt: row.clockInAt || nowIso, status: 'Đang trong ca', note: note || row.note };
    });
  } else {
    next = [
      {
        id: `CC-${Date.now().toString().slice(-6)}`,
        date: today,
        maNV,
        hoTen,
        chucVu: user?.ChucVu || 'Nhân viên WinMart',
        shiftName,
        clockInAt: nowIso,
        clockOutAt: action === 'CLOCK_OUT' ? nowIso : '',
        status: action === 'CLOCK_OUT' ? 'Đã tan ca' : 'Đang trong ca',
        note,
      },
      ...logs,
    ].slice(0, 120);
  }
  try {
    localStorage.setItem(STAFF_ATTENDANCE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return next;
}

export function loadShiftRequests() {
  const list = safeParse(localStorage.getItem(STAFF_SHIFT_REQUESTS_KEY), []);
  return Array.isArray(list) ? list : [];
}

export function submitShiftRequest({ user, requestType, shiftSlot, targetDate, reason }) {
  const list = loadShiftRequests();
  const item = {
    id: `YC-${Date.now().toString().slice(-6)}`,
    maNV: String(user?.MaNV || user?.TenTK || 'STAFF').trim(),
    hoTen: user?.HoTen || user?.TenTK || 'Nhân viên',
    chucVu: user?.ChucVu || 'Nhân viên WinMart',
    requestType: requestType || 'Đổi ca làm việc',
    shiftSlot: shiftSlot || 'Ca chiều (14:00–22:00)',
    targetDate: targetDate || todayIso(),
    reason: String(reason || '').trim(),
    status: 'Chờ Cửa hàng trưởng duyệt',
    createdAt: new Date().toISOString(),
  };
  const next = [item, ...list].slice(0, 60);
  try {
    localStorage.setItem(STAFF_SHIFT_REQUESTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return next;
}

export function resolveShiftRequest({ requestId, approved, managerUser }) {
  const actor = managerUser?.HoTen || managerUser?.TenTK || 'Cửa hàng trưởng';
  const list = loadShiftRequests();
  const next = list.map((r) =>
    r.id === requestId
      ? {
          ...r,
          status: approved ? 'Đã duyệt' : 'Từ chối',
          approvedBy: actor,
          resolvedAt: new Date().toISOString(),
        }
      : r
  );
  try {
    localStorage.setItem(STAFF_SHIFT_REQUESTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return next;
}

export function loadInternalNotices() {
  const raw = localStorage.getItem(STAFF_INTERNAL_NOTICES_KEY);
  if (!raw) {
    try {
      localStorage.setItem(STAFF_INTERNAL_NOTICES_KEY, JSON.stringify(DEFAULT_INTERNAL_NOTICES));
    } catch {
      // ignore
    }
    return DEFAULT_INTERNAL_NOTICES;
  }
  const parsed = safeParse(raw, DEFAULT_INTERNAL_NOTICES);
  return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_INTERNAL_NOTICES;
}

export function publishInternalNotice({ category, title, content, managerUser }) {
  const list = loadInternalNotices();
  const item = {
    id: `TB-${Date.now().toString().slice(-6)}`,
    category: category || 'Công việc',
    title: String(title || '').trim(),
    content: String(content || '').trim(),
    createdAt: new Date().toISOString(),
    author: `${managerUser?.HoTen || managerUser?.TenTK || 'Cửa hàng trưởng'} (${managerUser?.ChucVu || 'Quản lý'})`,
    readBy: [],
  };
  const next = [item, ...list].slice(0, 40);
  try {
    localStorage.setItem(STAFF_INTERNAL_NOTICES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return next;
}

export function markInternalNoticeRead(noticeId, maNV) {
  const code = String(maNV || '').trim();
  const list = loadInternalNotices();
  const next = list.map((n) => {
    if (n.id !== noticeId) return n;
    const readBy = Array.isArray(n.readBy) ? n.readBy : [];
    if (code && !readBy.includes(code)) {
      return { ...n, readBy: [...readBy, code] };
    }
    return n;
  });
  try {
    localStorage.setItem(STAFF_INTERNAL_NOTICES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return next;
}
