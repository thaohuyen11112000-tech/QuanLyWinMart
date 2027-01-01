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

/* =========================================================
 * 5. TRUNG TÂM PHÊ DUYỆT, CHỈ TIÊU, NHIỆM VỤ & SỰ CỐ CỬA HÀNG TRƯỞNG
 * ========================================================= */
export const MANAGER_APPROVALS_KEY = 'winmart_manager_approvals_v1';
export const STORE_TARGET_KEY = 'winmart_store_target_v1';
export const STORE_TASKS_KEY = 'winmart_store_tasks_v1';
export const STORE_INCIDENTS_KEY = 'winmart_store_incidents_v1';

export const MANAGER_APPROVAL_LIMIT_VND = 10000000; // Hạn mức phê duyệt tại chi nhánh: 10 triệu đồng

export const APPROVAL_TYPES = [
  'Đề xuất nhập hàng',
  'Điều chỉnh kiểm kê',
  'Khoản chi nội bộ',
  'Hủy đơn / Hoàn tiền',
  'Điều chỉnh giá bán',
  'Đổi ca / Nghỉ phép',
];

const DEFAULT_APPROVALS = [
  {
    id: 'PD-1001',
    type: 'Đề xuất nhập hàng',
    title: 'Nhập bổ sung lô thịt MeatDeli & sữa Vinamilk dưới ngưỡng tồn',
    detail: 'Kho đề xuất bổ sung +40 sản phẩm nhóm Thực phẩm tươi sống & Sữa chuẩn bị ca sáng cuối tuần.',
    productCode: 'SP01',
    supplierName: 'MeatDeli & Vinamilk',
    qty: 40,
    amount: 3450000,
    requesterName: 'Nhân viên kho WinMart',
    requesterRole: 'Nhân viên kho',
    status: 'Chờ duyệt',
    decisionNote: '',
    decidedBy: '',
    decidedAt: '',
    createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
  },
];

export function loadApprovalQueue() {
  let base = safeParse(localStorage.getItem(MANAGER_APPROVALS_KEY), null);
  if (!Array.isArray(base)) {
    base = DEFAULT_APPROVALS;
    try {
      localStorage.setItem(MANAGER_APPROVALS_KEY, JSON.stringify(base));
    } catch {
      // ignore
    }
  }
  const shiftReqs = loadShiftRequests().map((rq) => ({
    id: rq.id,
    sourceKind: 'SHIFT_REQUEST',
    type: 'Đổi ca / Nghỉ phép',
    title: `${rq.requestType} (${rq.targetDate})`,
    detail: `${rq.hoTen} (${rq.maNV}) · Khung: ${rq.shiftSlot} · Lý do: ${rq.reason}`,
    amount: 0,
    requesterName: `${rq.hoTen} (${rq.maNV})`,
    requesterRole: rq.chucVu || 'Nhân viên',
    status: String(rq.status || '').includes('Chờ') ? 'Chờ duyệt' : rq.status,
    decisionNote: '',
    decidedBy: rq.approvedBy || '',
    decidedAt: rq.resolvedAt || '',
    createdAt: rq.createdAt,
  }));
  return [...base, ...shiftReqs].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
}

export function submitApprovalRequest({
  type = 'Đề xuất nhập hàng',
  title,
  detail,
  amount = 0,
  productCode = '',
  supplierName = '',
  qty = 0,
  staffUser,
}) {
  const existing = safeParse(localStorage.getItem(MANAGER_APPROVALS_KEY), DEFAULT_APPROVALS);
  const list = Array.isArray(existing) ? existing : DEFAULT_APPROVALS;
  const item = {
    id: `PD-${Date.now().toString().slice(-6)}`,
    type,
    title: String(title || type).trim(),
    detail: String(detail || '').trim(),
    productCode: String(productCode || '').trim(),
    supplierName: String(supplierName || '').trim(),
    qty: Number(qty || 0),
    amount: Math.max(0, Number(amount || 0)),
    requesterName: staffUser?.HoTen || staffUser?.TenTK || 'Nhân viên WinMart',
    requesterRole: staffUser?.ChucVu || 'Nhân viên',
    status: 'Chờ duyệt',
    decisionNote: '',
    decidedBy: '',
    decidedAt: '',
    createdAt: new Date().toISOString(),
  };
  const next = [item, ...list].slice(0, 80);
  try {
    localStorage.setItem(MANAGER_APPROVALS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return loadApprovalQueue();
}

export function decideApprovalRequest({ id, decision, note = '', managerUser }) {
  const actor = managerUser?.HoTen || managerUser?.TenTK || 'Cửa hàng trưởng';
  if (String(id || '').startsWith('YC-')) {
    resolveShiftRequest({
      requestId: id,
      approved: decision === 'Đã duyệt',
      managerUser,
    });
    return loadApprovalQueue();
  }
  const existing = safeParse(localStorage.getItem(MANAGER_APPROVALS_KEY), DEFAULT_APPROVALS);
  const list = Array.isArray(existing) ? existing : DEFAULT_APPROVALS;
  const next = list.map((item) =>
    item.id === id
      ? {
          ...item,
          status: decision,
          decisionNote: String(note || '').trim(),
          decidedBy: actor,
          decidedAt: new Date().toISOString(),
        }
      : item
  );
  try {
    localStorage.setItem(MANAGER_APPROVALS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return loadApprovalQueue();
}

export function loadStoreTarget() {
  const saved = safeParse(localStorage.getItem(STORE_TARGET_KEY), null);
  if (saved && Number(saved.monthlyTarget || 0) > 0) return saved;
  return {
    monthlyTarget: 150000000,
    dailyTarget: 5000000,
    updatedBy: 'Hệ thống WinMart',
    updatedAt: new Date().toISOString(),
  };
}

export function saveStoreTarget({ monthlyTarget, dailyTarget, managerUser }) {
  const payload = {
    monthlyTarget: Math.max(1000000, Number(monthlyTarget || 150000000)),
    dailyTarget: Math.max(100000, Number(dailyTarget || 5000000)),
    updatedBy: managerUser?.HoTen || managerUser?.TenTK || 'Cửa hàng trưởng',
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORE_TARGET_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return payload;
}

const DEFAULT_STORE_TASKS = [
  {
    id: 'NV-201',
    title: 'Kiểm tra 5 sản phẩm sắp hết hạn quầy Rau WinEco & Thịt MeatDeli',
    area: 'Quầy hàng tươi sống',
    skillTag: 'Kho / Tươi sống',
    assigneeMaNV: '',
    assigneeName: 'Chưa nhận',
    deadline: todayIso(),
    priority: 'Cao',
    status: 'Chợ nhiệm vụ',
    createdBy: 'Hệ thống Smart Operations',
    createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
  },
  {
    id: 'NV-202',
    title: 'Xác nhận hàng nhập & đối chiếu lô PO mới về kho',
    area: 'Kho bảo quản & HSD FEFO',
    skillTag: 'Nhân viên kho',
    assigneeMaNV: '',
    assigneeName: 'Chưa nhận',
    deadline: todayIso(),
    priority: 'Cao',
    status: 'Chợ nhiệm vụ',
    createdBy: 'Hệ thống Smart Operations',
    createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
  },
  {
    id: 'NV-203',
    title: 'Kiểm tra hàng tồn & châm thêm lên kệ nước giải khát / sữa',
    area: 'Kệ đồ uống & Sữa',
    skillTag: 'Bán hàng / Chung',
    assigneeMaNV: '',
    assigneeName: 'Chưa nhận',
    deadline: todayIso(),
    priority: 'Trung bình',
    status: 'Chợ nhiệm vụ',
    createdBy: 'Hệ thống Smart Operations',
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
  },
  {
    id: 'NV-204',
    title: 'Vệ sinh khu vực quầy thu ngân & sắp xếp túi gói hàng',
    area: 'Quầy thu ngân & POS',
    skillTag: 'Thu ngân',
    assigneeMaNV: '',
    assigneeName: 'Chưa nhận',
    deadline: todayIso(),
    priority: 'Thấp',
    status: 'Chợ nhiệm vụ',
    createdBy: 'Hệ thống Smart Operations',
    createdAt: new Date(Date.now() - 3600000 * 1).toISOString(),
  },
];

export function loadStoreTasks() {
  const raw = localStorage.getItem(STORE_TASKS_KEY);
  if (!raw) {
    try {
      localStorage.setItem(STORE_TASKS_KEY, JSON.stringify(DEFAULT_STORE_TASKS));
    } catch {
      // ignore
    }
    return DEFAULT_STORE_TASKS;
  }
  const parsed = safeParse(raw, DEFAULT_STORE_TASKS);
  return Array.isArray(parsed) ? parsed : DEFAULT_STORE_TASKS;
}

export function createStoreTask({ title, area, assigneeMaNV, assigneeName, deadline, priority, managerUser }) {
  const list = loadStoreTasks();
  const item = {
    id: `NV-${Date.now().toString().slice(-5)}`,
    title: String(title || '').trim(),
    area: String(area || 'Toàn cửa hàng').trim(),
    assigneeMaNV: String(assigneeMaNV || '').trim(),
    assigneeName: String(assigneeName || 'Nhân viên trong ca').trim(),
    deadline: deadline || todayIso(),
    priority: priority || 'Trung bình',
    status: 'Mới giao',
    createdBy: managerUser?.HoTen || managerUser?.TenTK || 'Cửa hàng trưởng',
    createdAt: new Date().toISOString(),
  };
  const next = [item, ...list].slice(0, 80);
  try {
    localStorage.setItem(STORE_TASKS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return next;
}

export function updateStoreTaskStatus({ taskId, status, actorUser }) {
  const actor = actorUser?.HoTen || actorUser?.TenTK || 'Nhân viên WinMart';
  const list = loadStoreTasks();
  const next = list.map((tk) =>
    tk.id === taskId
      ? {
          ...tk,
          status,
          completedBy: status === 'Hoàn thành' ? actor : tk.completedBy,
          updatedAt: new Date().toISOString(),
        }
      : tk
  );
  try {
    localStorage.setItem(STORE_TASKS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return next;
}

export function claimMarketplaceTask({ taskId, actorUser }) {
  const actorName = actorUser?.HoTen || actorUser?.TenNhanVien || actorUser?.TenTK || 'Nhân viên WinMart';
  const actorMaNV = actorUser?.MaNV || '';
  const list = loadStoreTasks();
  const next = list.map((tk) =>
    tk.id === taskId
      ? {
          ...tk,
          assigneeMaNV: actorMaNV,
          assigneeName: actorName,
          status: 'Đang thực hiện',
          claimedAt: new Date().toISOString(),
        }
      : tk
  );
  try {
    localStorage.setItem(STORE_TASKS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return next;
}

export function loadStoreIncidents() {
  const list = safeParse(localStorage.getItem(STORE_INCIDENTS_KEY), []);
  return Array.isArray(list) ? list : [];
}

export function createStoreIncident({ category, severity, title, detail, assigneeName, reporterUser }) {
  const list = loadStoreIncidents();
  const item = {
    id: `SC-${Date.now().toString().slice(-5)}`,
    category: category || 'Sự cố vận hành',
    severity: severity || 'Trung bình',
    title: String(title || '').trim(),
    detail: String(detail || '').trim(),
    assigneeName: String(assigneeName || 'Cửa hàng trưởng').trim(),
    reporter: reporterUser?.HoTen || reporterUser?.TenTK || 'Cửa hàng trưởng',
    status: 'Đang tiếp nhận',
    resolution: '',
    createdAt: new Date().toISOString(),
  };
  const next = [item, ...list].slice(0, 60);
  try {
    localStorage.setItem(STORE_INCIDENTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return next;
}

export function updateStoreIncidentStatus({ incidentId, status, resolution = '', actorUser }) {
  const actor = actorUser?.HoTen || actorUser?.TenTK || 'Cửa hàng trưởng';
  const list = loadStoreIncidents();
  const next = list.map((sc) =>
    sc.id === incidentId
      ? {
          ...sc,
          status,
          resolution: resolution || sc.resolution,
          handledBy: actor,
          updatedAt: new Date().toISOString(),
        }
      : sc
  );
  try {
    localStorage.setItem(STORE_INCIDENTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  emitStaffOpsChange();
  return next;
}
