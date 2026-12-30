import { FULL_CATALOG_PRODUCTS } from '../data/fullCatalog.js';
import {
  getLowStockThresholdForProduct,
  loadLowStockConfig,
} from './lowStockConfig.js';
import { matchesAccentInsensitive, normalizeVietnamese } from './winmartHelpers.js';

export const ALERTS_STATE_KEY = 'winmart_alerts_state_v1';
export const ALERT_RULES_KEY = 'winmart_alert_rules_v1';

export const DEFAULT_ALERT_RULES = {
  triggerMode: 'AT_OR_BELOW_MIN', // 'AT_OR_BELOW_MIN' | 'NEAR_THRESHOLD_120'
  nearDateDays: 3,
  highValueInvoiceVnd: 1500000,
  checkIntervalLabel: 'Mỗi 1 giờ (Tự động)',
  notifyManager: true,
  notifyStaff: true,
  minStaffPerShift: 2,
};

export const ALERT_TYPE_META = {
  LOW_STOCK: { label: 'Hàng sắp hết', badgeClass: 'badge-warning', severity: 'Khẩn cấp' },
  OUT_OF_STOCK: { label: 'Hàng hết', badgeClass: 'badge-danger', severity: 'Nghiêm trọng' },
  NEAR_DATE: { label: 'Hàng sắp hết hạn', badgeClass: 'badge-warning', severity: 'Cần xử lý' },
  EXPIRED: { label: 'Hàng đã quá hạn', badgeClass: 'badge-danger', severity: 'Nghiêm trọng' },
  ABNORMAL_INVOICE: { label: 'Hóa đơn bất thường', badgeClass: 'badge-warning', severity: 'Kiểm tra' },
  UNPAID_TX: { label: 'Thanh toán lỗi / Chờ', badgeClass: 'badge-danger', severity: 'Đối soát' },
  ABNORMAL_IMPORT: { label: 'Nhập kho bất thường', badgeClass: 'badge-warning', severity: 'Kiểm tra' },
  UNDERSTAFFED_SHIFT: { label: 'Thiếu nhân viên ca', badgeClass: 'badge-warning', severity: 'Phân ca' },
};

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

export const loadAlertsState = () => {
  try {
    const raw = localStorage.getItem(ALERTS_STATE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      readIds: Array.isArray(parsed.readIds) ? parsed.readIds : [],
      resolvedIds: Array.isArray(parsed.resolvedIds) ? parsed.resolvedIds : [],
      mutedIds: Array.isArray(parsed.mutedIds) ? parsed.mutedIds : [],
    };
  } catch {
    return { readIds: [], resolvedIds: [], mutedIds: [] };
  }
};

export const saveAlertsState = (state) => {
  try {
    localStorage.setItem(ALERTS_STATE_KEY, JSON.stringify(state));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('winmart:alerts-updated', { detail: state }));
    }
  } catch {}
  return state;
};

export const loadAlertRules = () => {
  try {
    const raw = localStorage.getItem(ALERT_RULES_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return { ...DEFAULT_ALERT_RULES, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
  } catch {
    return { ...DEFAULT_ALERT_RULES };
  }
};

export const saveAlertRules = (rules) => {
  const next = { ...DEFAULT_ALERT_RULES, ...(rules || {}) };
  try {
    localStorage.setItem(ALERT_RULES_KEY, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('winmart:alerts-updated', { detail: next }));
    }
  } catch {}
  return next;
};

const computeDaysLeft = (hsd, rawDays) => {
  if (rawDays !== undefined && rawDays !== null && String(rawDays).trim() !== '' && !Number.isNaN(Number(rawDays))) {
    return Number(rawDays);
  }
  if (!hsd) return 999;
  const parsed = new Date(String(hsd).slice(0, 10));
  if (Number.isNaN(parsed.getTime())) return 999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  parsed.setHours(0, 0, 0, 0);
  return Math.round((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
};

export function evaluateStoreAlerts({
  products = FULL_CATALOG_PRODUCTS,
  invoices = [],
  movements = [],
  lowStockConfig = loadLowStockConfig(),
  rules = loadAlertRules(),
  alertsState = loadAlertsState(),
} = {}) {
  const alerts = [];
  const readSet = new Set(alertsState.readIds || []);
  const resolvedSet = new Set(alertsState.resolvedIds || []);
  const mutedSet = new Set(alertsState.mutedIds || []);

  const nearLimitDays = Math.max(1, Number(rules.nearDateDays) || 3);
  const ratioMultiplier = rules.triggerMode === 'NEAR_THRESHOLD_120' ? 1.2 : 1.0;

  (products || []).forEach((sp) => {
    const code = String(pick(sp, 'MaSP', 'masp') || '').trim();
    const name = String(pick(sp, 'TenSP', 'tensp') || code);
    if (!code) return;
    const stock = Math.max(0, Number(pick(sp, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0));
    const unit = String(pick(sp, 'DonVi', 'donvi') || 'SP');
    const tenLoai = String(pick(sp, 'TenLoai', 'tenloai') || '');
    const nhom = String(pick(sp, 'NhomBaoQuan', 'nhombaoquan') || '');
    const hsd = String(pick(sp, 'HSD', 'hsd', 'HanSuDung') || '');
    const daysLeft = computeDaysLeft(hsd, pick(sp, 'SoNgayConLai', 'songayconlai'));
    const minStock = getLowStockThresholdForProduct({ TenLoai: tenLoai, NhomBaoQuan: nhom }, lowStockConfig);

    if (stock <= 0) {
      const id = `OUT_OF_STOCK:${code}`;
      alerts.push({
        id,
        type: 'OUT_OF_STOCK',
        productCode: code,
        productName: name,
        unit,
        category: tenLoai,
        stock,
        minStock,
        suggestedImport: Math.max(10, minStock * 2),
        title: `Hết hàng: ${name}`,
        detail: `Tồn kho hiện tại = 0 ${unit} (ngưỡng tối thiểu ${minStock} ${unit}). Cần tạo phiếu nhập bổ sung ngay.`,
        urgent: true,
        isRead: readSet.has(id),
        isResolved: resolvedSet.has(id),
        isMuted: mutedSet.has(id),
      });
    } else if (stock <= Math.ceil(minStock * ratioMultiplier)) {
      const id = `LOW_STOCK:${code}`;
      const missing = Math.max(1, minStock - stock);
      const isBelowMin = stock <= minStock;
      alerts.push({
        id,
        type: 'LOW_STOCK',
        productCode: code,
        productName: name,
        unit,
        category: tenLoai,
        stock,
        minStock,
        suggestedImport: Math.max(missing, minStock * 2 - stock),
        title: `Tồn thấp: ${name}`,
        detail: isBelowMin
          ? `Tồn kho còn ${stock} ${unit} / ngưỡng tối thiểu ${minStock} ${unit}. Cần xem xét nhập thêm ít nhất ${missing} ${unit}.`
          : `Tồn kho (${stock} ${unit}) đang tiệm cận ngưỡng tối thiểu (${minStock} ${unit}).`,
        urgent: stock <= Math.max(3, Math.floor(minStock * 0.6)),
        isRead: readSet.has(id),
        isResolved: resolvedSet.has(id),
        isMuted: mutedSet.has(id),
      });
    }

    if (hsd && daysLeft < 0) {
      const id = `EXPIRED:${code}`;
      alerts.push({
        id,
        type: 'EXPIRED',
        productCode: code,
        productName: name,
        unit,
        category: tenLoai,
        stock,
        minStock,
        title: `Đã quá hạn: ${name}`,
        detail: `HSD ${hsd.slice(0, 10)} (quá hạn ${Math.abs(daysLeft)} ngày). Khóa bán POS & lập phiếu xuất hủy theo quy trình WinMart.`,
        urgent: true,
        isRead: readSet.has(id),
        isResolved: resolvedSet.has(id),
        isMuted: mutedSet.has(id),
      });
    } else if (hsd && daysLeft >= 0 && daysLeft <= nearLimitDays) {
      const id = `NEAR_DATE:${code}`;
      alerts.push({
        id,
        type: 'NEAR_DATE',
        productCode: code,
        productName: name,
        unit,
        category: tenLoai,
        stock,
        minStock,
        title: `Sắp hết hạn (${daysLeft} ngày): ${name}`,
        detail: `Còn ${daysLeft} ngày tới HSD (${hsd.slice(0, 10)}), tồn ${stock} ${unit}. Đề xuất chuyển khu cận date hoặc chạy giảm giá xả hàng.`,
        urgent: daysLeft <= 1,
        isRead: readSet.has(id),
        isResolved: resolvedSet.has(id),
        isMuted: mutedSet.has(id),
      });
    }
  });

  // Hóa đơn bất thường & thanh toán chờ/lỗi
  (invoices || []).forEach((hd) => {
    const maHD = String(pick(hd, 'MaHD', 'mahd') || '').trim();
    if (!maHD) return;
    const total = Number(pick(hd, 'TongTien', 'tongtien') ?? 0);
    const discount = Number(pick(hd, 'SoTienGiamGia', 'sotiengiamgia') ?? 0);
    const payStatus = String(pick(hd, 'TrangThaiThanhToan', 'trangthaithanhtoan') || '');

    if (/chờ|pending|lỗi|error/i.test(payStatus)) {
      const id = `UNPAID_TX:${maHD}`;
      alerts.push({
        id,
        type: 'UNPAID_TX',
        refCode: maHD,
        title: `Giao dịch chưa hoàn tất #${maHD}`,
        detail: `Trạng thái "${payStatus}" · Giá trị ${total.toLocaleString()}đ. Cần thu ngân hoặc quản lý đối soát VNPAY/chuyển khoản.`,
        urgent: true,
        isRead: readSet.has(id),
        isResolved: resolvedSet.has(id),
        isMuted: mutedSet.has(id),
      });
    }

    if (
      total >= Number(rules.highValueInvoiceVnd || 1500000) ||
      (total > 0 && discount / (total + discount) >= 0.35) ||
      /hủy/i.test(payStatus)
    ) {
      const id = `ABNORMAL_INVOICE:${maHD}`;
      alerts.push({
        id,
        type: 'ABNORMAL_INVOICE',
        refCode: maHD,
        title: `Hóa đơn cần rà soát #${maHD}`,
        detail: /hủy/i.test(payStatus)
          ? `Hóa đơn #${maHD} (${total.toLocaleString()}đ) đã hủy — kiểm tra hoàn tồn & điểm WinClub.`
          : `Giá trị ${total.toLocaleString()}đ · Giảm giá ${discount.toLocaleString()}đ. Cần đối chiếu chứng từ giảm giá.`,
        urgent: false,
        isRead: readSet.has(id),
        isResolved: resolvedSet.has(id),
        isMuted: mutedSet.has(id),
      });
    }
  });

  // Nhập kho / kiểm kê bất thường
  (movements || []).forEach((mv) => {
    const mType = String(mv.movement_type || '').toUpperCase();
    const delta = Math.abs(Number(mv.qty_delta || 0));
    if ((mType === 'STOCKTAKE' || mType === 'ADJUSTMENT' || mType === 'IMPORT') && delta >= 20) {
      const id = `ABNORMAL_IMPORT:${mv.movement_code || mv.id || mv.product_code}`;
      alerts.push({
        id,
        type: 'ABNORMAL_IMPORT',
        productCode: mv.product_code,
        productName: mv.product_name,
        refCode: mv.movement_code,
        title: `Biến động kho lớn: ${mv.product_name || mv.product_code}`,
        detail: `${mv.reason || mType} · Chênh lệch ${mv.qty_delta >= 0 ? `+${mv.qty_delta}` : mv.qty_delta} ${mv.unit || 'SP'} (${mv.actor_name || 'Nhân viên'}).`,
        urgent: delta >= 50,
        isRead: readSet.has(id),
        isResolved: resolvedSet.has(id),
        isMuted: mutedSet.has(id),
      });
    }
  });

  // Cảnh báo thiếu nhân viên ca từ Lịch phân ca tuần
  try {
    const rawSched = localStorage.getItem('winmart_weekly_schedule_v1');
    const sched = rawSched ? JSON.parse(rawSched) : [];
    if (Array.isArray(sched) && sched.length > 0) {
      const dayNames = { T2: 'Thứ 2', T3: 'Thứ 3', T4: 'Thứ 4', T5: 'Thứ 5', T6: 'Thứ 6', T7: 'Thứ 7', CN: 'Chủ nhật' };
      const minStaff = Math.max(1, Number(rules.minStaffPerShift) || 2);
      Object.entries(dayNames).forEach(([dayId, dayLabel]) => {
        [
          { slotId: 'S1', name: 'Ca sáng (06:00–14:00)' },
          { slotId: 'S2', name: 'Ca chiều (14:00–22:00)' },
        ].forEach((slot) => {
          const count = sched.filter((x) => x.dayId === dayId && x.slotId === slot.slotId).length;
          if (count < minStaff) {
            const id = `UNDERSTAFFED_SHIFT:${dayId}:${slot.slotId}`;
            alerts.push({
              id,
              type: 'UNDERSTAFFED_SHIFT',
              refCode: `${dayId}-${slot.slotId}`,
              title: `Thiếu nhân viên ${dayLabel} - ${slot.name}`,
              detail: `Hiện chỉ có ${count}/${minStaff} nhân sự cho ${slot.name} ngày ${dayLabel}. Cần phân ca bổ sung để đảm bảo vận hành quầy & kho.`,
              urgent: count === 0,
              isRead: readSet.has(id),
              isResolved: resolvedSet.has(id),
              isMuted: mutedSet.has(id),
            });
          }
        });
      });
    }
  } catch {}

  alerts.sort((a, b) => {
    if (a.isResolved !== b.isResolved) return a.isResolved ? 1 : -1;
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    return String(a.type).localeCompare(String(b.type));
  });

  return alerts;
}

const WEEKDAY_NAMES = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

export function computeDemandForecast({
  products = FULL_CATALOG_PRODUCTS,
  invoices = [],
  movements = [],
  topProductsFromReport = [],
  windowDays = 14,
  leadTimeDays = 2,
  safetyDays = 3,
} = {}) {
  const safeN = Math.max(7, Math.min(60, Number(windowDays) || 14));
  const safeL = Math.max(1, Math.min(14, Number(leadTimeDays) || 2));
  const safeS = Math.max(1, Math.min(14, Number(safetyDays) || 3));

  const salesByCode = new Map();
  const weekdayTotals = [0, 0, 0, 0, 0, 0, 0]; // 0=CN..6=T7
  const dailyTotalsMap = new Map();

  // Gom lịch sử hóa đơn + biến động xuất bán
  (invoices || []).forEach((hd) => {
    const rawDate = String(pick(hd, 'NgayTao', 'ngaytao') || '').slice(0, 10);
    const dt = rawDate ? new Date(rawDate) : new Date();
    const dow = !Number.isNaN(dt.getTime()) ? dt.getDay() : new Date().getDay();
    const dayKey = rawDate || new Date().toISOString().slice(0, 10);
    const items = Array.isArray(hd?.items) ? hd.items : [];
    items.forEach((it) => {
      const code = String(pick(it, 'MaSP', 'masp') || '').trim().toUpperCase();
      const qty = Math.max(1, Number(pick(it, 'SoLuong', 'soluong', 'qty') || 1));
      if (code) salesByCode.set(code, (salesByCode.get(code) || 0) + qty);
      weekdayTotals[dow] += qty;
      dailyTotalsMap.set(dayKey, (dailyTotalsMap.get(dayKey) || 0) + qty);
    });
  });

  (movements || []).forEach((mv) => {
    if (String(mv.movement_type || '').toUpperCase() !== 'SALE') return;
    const code = String(mv.product_code || '').trim().toUpperCase();
    const qty = Math.abs(Number(mv.qty_delta || 0));
    if (code && qty > 0) {
      salesByCode.set(code, (salesByCode.get(code) || 0) + qty);
    }
  });

  (topProductsFromReport || []).forEach((tp) => {
    const code = String(pick(tp, 'MaSP', 'masp') || '').trim().toUpperCase();
    const qty = Number(pick(tp, 'SoLuongBan', 'soluongban', 'TongSoLuongBan', 'tongsoluongban') || 0);
    if (code && qty > 0) {
      salesByCode.set(code, Math.max(salesByCode.get(code) || 0, qty));
    }
  });

  // Phân bố thứ trong tuần (ưu tiên dữ liệu thật, nếu dữ liệu còn ít vẫn dựng chuẩn tương đối từ tổng hóa đơn)
  const sumDow = weekdayTotals.reduce((a, b) => a + b, 0);
  const weekdayProfile = WEEKDAY_NAMES.map((name, idx) => {
    if (sumDow > 0) {
      return { day: name, dowIdx: idx, soldQty: weekdayTotals[idx], isWeekend: idx === 0 || idx === 6 || idx === 5 };
    }
    return { day: name, dowIdx: idx, soldQty: 0, isWeekend: idx === 0 || idx === 6 || idx === 5 };
  });
  // Sắp theo Thứ 2 -> Chủ nhật (1,2,3,4,5,6,0)
  const orderedWeekdays = [1, 2, 3, 4, 5, 6, 0].map((d) => weekdayProfile[d]);
  const avgWeekdaySold = orderedWeekdays.slice(0, 4).reduce((s, d) => s + d.soldQty, 0) / 4;
  const avgWeekendSold = orderedWeekdays.slice(4).reduce((s, d) => s + d.soldQty, 0) / 3;
  const hasWeekendSpike = avgWeekendSold > avgWeekdaySold * 1.12;

  const lowStockCfg = loadLowStockConfig();

  const items = (products || []).map((sp, idx) => {
    const code = String(pick(sp, 'MaSP', 'masp') || '').trim().toUpperCase();
    const name = String(pick(sp, 'TenSP', 'tensp') || code);
    const unit = String(pick(sp, 'DonVi', 'donvi') || 'SP');
    const category = String(pick(sp, 'TenLoai', 'tenloai') || '');
    const supplier = String(pick(sp, 'TenNCC', 'tenncc') || 'WinMart Supply');
    const stock = Math.max(0, Number(pick(sp, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0));
    const minStock = getLowStockThresholdForProduct({ TenLoai: category, NhomBaoQuan: pick(sp, 'NhomBaoQuan', 'nhombaoquan') }, lowStockCfg);

    // Nếu SP đã có lịch sử bán thực tế -> dùng đúng tốc độ thật; nếu SP chưa có giao dịch -> ước lượng nền từ mức chuẩn danh mục / tồn để trình bày mô hình dự báo (đánh dấu rõ hasRealSales)
    const realSoldN = salesByCode.get(code) || 0;
    const isFreshFast = /rau|thit|sua|mi|nuoc|trung|banh/i.test(normalizeVietnamese(`${category} ${name}`));
    const estimatedSoldN = realSoldN > 0 ? realSoldN : Math.max(isFreshFast ? 14 : 6, Math.round(minStock * (idx % 5 === 0 ? 2.1 : 0.9)));
    const avgDailyD = Number((estimatedSoldN / safeN).toFixed(2));

    // Công thức mục 7.3: Q = max(0, D * (L + S) - I)
    const targetStock = Math.ceil(avgDailyD * (safeL + safeS));
    const reorderPoint = Math.max(minStock, Math.ceil(avgDailyD * safeL + minStock * 0.4));
    const rawQ = Math.max(0, avgDailyD * (safeL + safeS) - stock);
    const suggestedQtyQ = Math.ceil(rawQ);
    const daysRemaining = avgDailyD > 0 ? Number((stock / avgDailyD).toFixed(1)) : 999;

    const status =
      stock === 0 || (daysRemaining <= safeL && suggestedQtyQ > 0)
        ? 'KHẨN CẤP'
        : suggestedQtyQ > 0 || stock <= reorderPoint
        ? 'CẦN ĐẶT LẠI'
        : stock > targetStock * 2
        ? 'TỒN DƯ'
        : 'ỔN ĐỊNH';

    return {
      MaSP: code,
      TenSP: name,
      TenLoai: category,
      TenNCC: supplier,
      DonVi: unit,
      currentStockI: stock,
      minStock,
      soldInWindow: estimatedSoldN,
      hasRealSales: realSoldN > 0,
      avgDailyD,
      leadTimeL: safeL,
      safetyDaysS: safeS,
      reorderPoint,
      targetStock,
      suggestedQtyQ,
      daysRemaining,
      forecastNextWindow: Math.round(avgDailyD * safeN),
      status,
      raw: sp,
    };
  });

  items.sort((a, b) => {
    if (b.suggestedQtyQ !== a.suggestedQtyQ) return b.suggestedQtyQ - a.suggestedQtyQ;
    return a.daysRemaining - b.daysRemaining;
  });

  return {
    windowDays: safeN,
    leadTimeDays: safeL,
    safetyDays: safeS,
    items,
    orderedWeekdays,
    hasWeekendSpike,
    totalInventoryI: items.reduce((s, x) => s + x.currentStockI, 0),
    totalForecastNextN: items.reduce((s, x) => s + x.forecastNextWindow, 0),
    totalSuggestedQ: items.reduce((s, x) => s + x.suggestedQtyQ, 0),
    urgentCount: items.filter((x) => x.status === 'KHẨN CẤP' || x.status === 'CẦN ĐẶT LẠI').length,
  };
}

export function answerWinMartAssistantQuery({
  question = '',
  role = 'manager',
  products = FULL_CATALOG_PRODUCTS,
  invoices = [],
  promotions = [],
  suppliers = [],
  alerts = [],
  forecastSummary = null,
} = {}) {
  const q = normalizeVietnamese(question);
  const canViewFinance = role === 'manager' || role === 'cashier';

  // Kiểm tra phân quyền truy vấn (Mục 5.2)
  if (!canViewFinance && (q.includes('doanh thu') || q.includes('hoa don') || q.includes('chua thanh toan') || q.includes('tien'))) {
    return {
      text: 'Theo phân quyền WinMart, tài khoản Nhân viên kho chỉ được truy vấn dữ liệu tồn kho, hạn sử dụng, nhà cung cấp và hướng dẫn vận hành kho; không truy cập doanh thu và chi tiết hóa đơn bán hàng.',
      cards: [],
      rows: [],
      action: { label: 'Kiểm tra tồn kho thấp', targetTab: 'warehouse' },
    };
  }

  // B. Hướng dẫn sử dụng website WinMart (5.1.B)
  if (q.includes('huong dan') || q.includes('giai thich') || q.includes('lam sao') || q.includes('quy trinh')) {
    if (q.includes('hoa don') && (q.includes('trang thai') || q.includes('giai thich'))) {
      return {
        text: 'Giải thích trạng thái hóa đơn trong hệ thống WinMart:\n• Đã thanh toán: Tiền mặt hoặc VNPAY QR đã thu đủ, tồn kho lô FEFO và điểm WinClub đã cập nhật.\n• Chờ đối soát QR / Chờ thanh toán: Đã xuất chứng từ thanh toán QR/CK, hệ thống giữ trạng thái chờ xác nhận thu tiền.\n• Đã hủy: Chỉ Cửa hàng trưởng được phép hủy kèm lý do; hệ thống tự hoàn trả tồn kho và hoàn điểm WinClub.',
        rows: [
          { cột1: 'Đã thanh toán', cột2: 'Hoàn tất trừ kho FEFO & cộng điểm WinClub' },
          { cột1: 'Chờ đối soát QR', cột2: 'Chờ thu ngân/quản lý bấm Xác nhận thanh toán' },
          { cột1: 'Đã hủy', cột2: 'Hoàn tồn kho & hoàn điểm (chỉ Cửa hàng trưởng)' },
        ],
        action: { label: 'Mở quản lý Hóa đơn POS', targetTab: 'pos' },
      };
    }
    if (q.includes('tao hoa don') || q.includes('ban hang') || q.includes('pos')) {
      return {
        text: 'Quy trình lập hóa đơn POS tại WinMart:\n1. Chọn hoặc quét mã vạch (MaVach / MaSP) sản phẩm — hệ thống tự kiểm tra HSD & tồn kho.\n2. Gắn SĐT hội viên WinClub (nếu có) để áp dụng giá thành viên & đổi điểm.\n3. Có thể bấm "Lưu tạm" để giữ đơn dở dang, hoặc chọn Tiền mặt / Mã QR VietQR.\n4. Bấm Thanh toán → xem & in Hóa đơn điện tử.',
        action: { label: 'Mở quầy bán hàng POS', targetTab: 'pos' },
      };
    }
    if (q.includes('nhap kho') || q.includes('nhap hang') || q.includes('fefo')) {
      return {
        text: 'Quy trình nhập kho WinMart theo lô & HSD:\n1. Vào Sản phẩm / Kho & Hạn SD → chọn mặt hàng hoặc "Đặt lại theo NCC".\n2. Chọn Nhà cung cấp, nhập số lượng, đơn giá nhập, Mã lô (MaLo) và Hạn sử dụng (HSD).\n3. Xác nhận nhập kho — hệ thống tự ghi tăng tồn và lưu nhật ký vào Sổ biến động kho (BIENDONGKHO).',
        action: { label: 'Mở Kho & Hạn sử dụng', targetTab: 'warehouse' },
      };
    }
    if (q.includes('khuyen mai') || q.includes('ctkm')) {
      return {
        text: 'Quy trình tạo Chương trình khuyến mãi (CTKM):\n1. Vào mục Khuyến mãi → bấm "+ Tạo CTKM".\n2. Chọn phạm vi áp dụng (theo sản phẩm hoặc toàn danh mục/ngành hàng), mức giảm (% hoặc VNĐ) và đối tượng (Tất cả / Hội viên WinClub).\n3. Thiết lập NgayBD -> NgayKT hợp lệ và lưu.',
        action: { label: 'Mở Chương trình khuyến mãi', targetTab: 'promo' },
      };
    }
    if (q.includes('het hang') || q.includes('can date') || q.includes('xu ly')) {
      return {
        text: 'Hướng dẫn xử lý hàng hết hàng hoặc cận date tại WinMart:\n• Hàng hết (Tồn = 0): Mở Cảnh báo hoặc Dự báo nhập → bấm "Tạo phiếu nhập" để bổ sung theo NCC.\n• Hàng cận date (0–3 ngày): Chuyển sang "Khu hàng cận date" & chạy khuyến mãi giảm giá xả kho.\n• Hàng đã quá hạn (<0 ngày): POS tự động khóa bán, nhân viên kho lập "Phiếu xuất hủy" ghi nhận lý do.',
        action: { label: 'Mở Trung tâm Cảnh báo', targetTab: 'alerts' },
      };
    }
  }

  // A1. Hôm nay bán được bao nhiêu đơn?
  if (q.includes('hom nay') && (q.includes('bao nhieu don') || q.includes('ban duoc') || q.includes('doanh thu'))) {
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayInvs = (invoices || []).filter((hd) => String(pick(hd, 'NgayTao', 'ngaytao') || '').startsWith(todayIso));
    const listToCount = todayInvs.length > 0 ? todayInvs : (invoices || []).slice(0, 5);
    const rev = listToCount.reduce((s, hd) => s + Number(pick(hd, 'TongTien', 'tongtien') || 0), 0);
    return {
      text:
        todayInvs.length > 0
          ? `Hôm nay (${todayIso}) cửa hàng ghi nhận **${todayInvs.length} hóa đơn**, tổng doanh thu **${rev.toLocaleString()}đ**.`
          : `Trong ngày hôm nay chưa phát sinh hóa đơn mới trên hệ thống (gần nhất có ${invoices.length} hóa đơn đã ghi nhận với tổng giá trị ${invoices.reduce((s, hd) => s + Number(pick(hd, 'TongTien', 'tongtien') || 0), 0).toLocaleString()}đ).`,
      rows: listToCount.slice(0, 6).map((hd) => ({
        cột1: `#${pick(hd, 'MaHD', 'mahd')}`,
        cột2: `${pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') || 'Tiền mặt'} · ${pick(hd, 'TrangThaiThanhToan', 'trangthaithanhtoan') || 'Đã thanh toán'}`,
        cột3: `${Number(pick(hd, 'TongTien', 'tongtien') || 0).toLocaleString()}đ`,
      })),
      action: { label: 'Xem chi tiết tại Đơn hàng POS', targetTab: 'pos' },
    };
  }

  // A2. Sản phẩm bán chạy nhất tuần này
  if (q.includes('ban chay') || q.includes('top san pham') || q.includes('nhieu nhat')) {
    const fc = forecastSummary || computeDemandForecast({ products, invoices });
    const top = [...fc.items].sort((a, b) => b.soldInWindow - a.soldInWindow).slice(0, 6);
    return {
      text: `Top 6 sản phẩm có tốc độ tiêu thụ cao nhất dựa trên dữ liệu bán hàng ${fc.windowDays} ngày qua:`,
      rows: top.map((it, idx) => ({
        cột1: `#${idx + 1} ${it.TenSP}`,
        cột2: `Bán ~${it.avgDailyD} ${it.DonVi}/ngày · Tồn ${it.currentStockI}`,
        cột3: `${it.soldInWindow} ${it.DonVi}`,
      })),
      action: { label: 'Mở Dự báo & Đề xuất nhập', targetTab: 'forecast' },
    };
  }

  // A3. Có bao nhiêu sản phẩm sắp hết hàng / cảnh báo tồn?
  if (q.includes('sap het') || q.includes('het hang') || q.includes('ton thap') || q.includes('can date') || q.includes('canh bao')) {
    const lowOrOut = (alerts || []).filter((a) => !a.isResolved && (a.type === 'LOW_STOCK' || a.type === 'OUT_OF_STOCK' || a.type === 'NEAR_DATE' || a.type === 'EXPIRED'));
    return {
      text: `Hệ thống cảnh báo tự động đang ghi nhận **${lowOrOut.length}** cảnh báo tồn kho & hạn sử dụng chưa xử lý (Tồn thấp/Hết hàng/Cận hạn).`,
      rows: lowOrOut.slice(0, 6).map((a) => ({
        cột1: `${a.productCode || ''} ${a.productName || a.title}`,
        cột2: ALERT_TYPE_META[a.type]?.label || a.type,
        cột3: a.suggestedImport ? `Gợi ý nhập +${a.suggestedImport}` : 'Kiểm tra ngay',
      })),
      action: { label: 'Mở Trung tâm Cảnh báo', targetTab: 'alerts' },
    };
  }

  // A4. Sản phẩm doanh thu thấp nhất / bán chậm
  if (q.includes('thap nhat') || q.includes('ban cham') || q.includes('it nhat')) {
    const fc = forecastSummary || computeDemandForecast({ products, invoices });
    const slow = [...fc.items].sort((a, b) => a.soldInWindow - b.soldInWindow || b.currentStockI - a.currentStockI).slice(0, 6);
    return {
      text: 'Nhóm sản phẩm có sức mua / doanh thu thấp nhất cần xem xét chạy khuyến mãi hoặc điều chỉnh lượng nhập:',
      rows: slow.map((it) => ({
        cột1: `${it.MaSP} · ${it.TenSP}`,
        cột2: `Tồn ${it.currentStockI} ${it.DonVi}`,
        cột3: `${it.soldInWindow} ${it.DonVi} / ${fc.windowDays}n`,
      })),
      action: { label: 'Tạo khuyến mãi kích cầu', targetTab: 'promo' },
    };
  }

  // A5. Hóa đơn nào chưa thanh toán
  if (q.includes('chua thanh toan') || q.includes('cho thanh toan') || q.includes('doi soat')) {
    const unpaid = (invoices || []).filter((hd) => /chờ|pending|lỗi/i.test(String(pick(hd, 'TrangThaiThanhToan', 'trangthaithanhtoan') || '')));
    return {
      text:
        unpaid.length > 0
          ? `Có **${unpaid.length} hóa đơn** đang ở trạng thái chưa hoàn tất / chờ đối soát thanh toán:`
          : 'Tuyệt vời! Toàn bộ hóa đơn gần đây đều đã hoàn tất thanh toán (0 hóa đơn treo).',
      rows: unpaid.slice(0, 6).map((hd) => ({
        cột1: `#${pick(hd, 'MaHD', 'mahd')}`,
        cột2: String(pick(hd, 'TrangThaiThanhToan', 'trangthaithanhtoan') || 'Chờ thanh toán'),
        cột3: `${Number(pick(hd, 'TongTien', 'tongtien') || 0).toLocaleString()}đ`,
      })),
      action: { label: 'Đối soát tại Hóa đơn POS', targetTab: 'pos' },
    };
  }

  // A6. Nhà cung cấp nào cung cấp nhiều sản phẩm nhất
  if (q.includes('nha cung cap') || q.includes('ncc')) {
    const bySup = new Map();
    (products || []).forEach((sp) => {
      const name = String(pick(sp, 'TenNCC', 'tenncc') || pick(sp, 'MaNCC', 'mancc') || 'Khác');
      bySup.set(name, (bySup.get(name) || 0) + 1);
    });
    const sorted = [...bySup.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    return {
      text: sorted.length > 0
        ? `Nhà cung cấp có danh mục hàng hóa lớn nhất tại WinMart là **${sorted[0][0]}** (${sorted[0][1]} mặt hàng):`
        : 'Chưa có dữ liệu nhà cung cấp.',
      rows: sorted.map(([ncc, cnt], i) => ({
        cột1: `#${i + 1} ${ncc}`,
        cột2: 'Đang cung ứng',
        cột3: `${cnt} sản phẩm`,
      })),
      action: { label: 'Xem Nhà cung cấp trong Kho', targetTab: 'warehouse' },
    };
  }

  // C. Phân tích & đề xuất nhập hàng tổng hợp hoặc tìm sản phẩm theo từ khóa
  const matchedProds = (products || []).filter((sp) =>
    matchesAccentInsensitive(`${pick(sp, 'MaSP', 'masp')} ${pick(sp, 'TenSP', 'tensp')} ${pick(sp, 'TenLoai', 'tenloai')}`, question)
  );
  if (matchedProds.length > 0 && question.trim().length >= 2) {
    const fc = forecastSummary || computeDemandForecast({ products, invoices });
    return {
      text: `Tìm thấy **${matchedProds.length}** sản phẩm liên quan đến "${question}" kèm phân tích nhu cầu nhập hàng:`,
      rows: matchedProds.slice(0, 6).map((sp) => {
        const code = String(pick(sp, 'MaSP', 'masp') || '').toUpperCase();
        const fItem = fc.items.find((x) => x.MaSP === code);
        return {
          cột1: `${code} · ${pick(sp, 'TenSP', 'tensp')}`,
          cột2: `Tồn: ${pick(sp, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0} ${pick(sp, 'DonVi', 'donvi') || 'SP'}`,
          cột3: fItem && fItem.suggestedQtyQ > 0 ? `Nên nhập +${fItem.suggestedQtyQ}` : `${Number(pick(sp, 'GiaBan', 'giaban') || 0).toLocaleString()}đ`,
        };
      }),
      action: { label: 'Xem Dự báo & Nhập hàng', targetTab: 'forecast' },
    };
  }

  // Mặc định: Tóm tắt điều hành thông minh (Proactive Briefing - 5.1.C)
  const fcDefault = forecastSummary || computeDemandForecast({ products, invoices });
  const topNeed = fcDefault.items.find((x) => x.suggestedQtyQ > 0) || fcDefault.items[0];
  return {
    text:
      `Tóm tắt nhanh cửa hàng WinMart hôm nay:\n• Đang có **${(alerts || []).filter((a) => !a.isResolved).length} cảnh báo** cần chú ý (tồn thấp, cận date, ca làm).\n• Theo mô hình dự báo, mặt hàng **${topNeed?.TenSP || 'tiêu dùng nhanh'}** đang bán trung bình **${topNeed?.avgDailyD || 0} ${topNeed?.DonVi || 'SP'}/ngày** (tồn còn **${topNeed?.currentStockI ?? 0}**), đề xuất nhập thêm **+${topNeed?.suggestedQtyQ || 0} ${topNeed?.DonVi || 'SP'}** để tránh đứt hàng.\nBạn có thể hỏi bất kỳ câu nào ở danh sách gợi ý bên trái!`,
    rows: fcDefault.items.slice(0, 4).map((x) => ({
      cột1: x.TenSP,
      cột2: `Tồn ${x.currentStockI} · Bán ~${x.avgDailyD}/ngày`,
      cột3: x.suggestedQtyQ > 0 ? `Đề xuất +${x.suggestedQtyQ}` : 'Đủ tồn',
    })),
    action: { label: 'Mở Dự báo nhập hàng', targetTab: 'forecast' },
  };
}

// =====================================================================
// MỤC 8: MÃ TRA CỨU NGẪU NHIÊN BẢO MẬT CHO QR HÓA ĐƠN (KHÔNG LỘ PII)
// =====================================================================
export const INVOICE_QR_TOKENS_KEY = 'winmart_invoice_qr_tokens_v1';

const randomTokenPart = (len = 10) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
};

export function loadInvoiceTokenMap() {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(INVOICE_QR_TOKENS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function ensureInvoiceLookupToken(maHD) {
  const code = String(maHD || '').trim().toUpperCase();
  if (!code) return '';
  const map = loadInvoiceTokenMap();
  const existing = Object.values(map).find((e) => String(e?.maHD || '').toUpperCase() === code);
  if (existing?.token) return existing.token;

  const token = `WMQR-${randomTokenPart(10)}`;
  map[token] = { token, maHD: code, createdAt: new Date().toISOString() };
  try {
    window.localStorage.setItem(INVOICE_QR_TOKENS_KEY, JSON.stringify(map));
  } catch {}
  return token;
}

export function buildInvoiceLookupUrl(maHD) {
  const token = ensureInvoiceLookupToken(maHD);
  const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://winmart-pos.local';
  return {
    token,
    url: `${origin}/?invoiceLookup=${encodeURIComponent(String(maHD || '').trim())}&token=${encodeURIComponent(token)}`,
  };
}

export function resolveInvoiceLookupQuery(rawInput = '', invoices = []) {
  const raw = String(rawInput || '').trim();
  if (!raw) return { error: 'Vui lòng nhập mã tra cứu QR, URL hoặc mã hóa đơn.' };

  let invoiceCode = raw;
  let providedToken = '';

  if (raw.includes('invoiceLookup=')) {
    try {
      const urlObj = new URL(raw.startsWith('http') ? raw : `https://winmart.local/${raw.replace(/^\/+/, '')}`);
      invoiceCode = urlObj.searchParams.get('invoiceLookup') || '';
      providedToken = urlObj.searchParams.get('token') || '';
    } catch {
      const mCode = raw.match(/invoiceLookup=([^&]+)/i);
      const mTok = raw.match(/token=([^&]+)/i);
      if (mCode) invoiceCode = decodeURIComponent(mCode[1]);
      if (mTok) providedToken = decodeURIComponent(mTok[1]);
    }
  } else if (/^WMQR-/i.test(raw)) {
    const map = loadInvoiceTokenMap();
    const hit = map[raw.toUpperCase()] || Object.values(map).find((x) => String(x?.token || '').toUpperCase() === raw.toUpperCase());
    if (!hit) {
      return { error: 'Mã xác thực QR không tồn tại hoặc chưa được phát hành trên hệ thống.' };
    }
    invoiceCode = hit.maHD;
    providedToken = hit.token;
  }

  if (providedToken) {
    const map = loadInvoiceTokenMap();
    const hit = map[providedToken] || Object.values(map).find((x) => String(x?.token || '').toUpperCase() === providedToken.toUpperCase());
    if (hit && String(hit.maHD || '').toUpperCase() !== String(invoiceCode || '').toUpperCase()) {
      return { error: 'Mã xác thực QR không khớp với hóa đơn yêu cầu (từ chối truy cập).' };
    }
  }

  const targetUpper = String(invoiceCode || '').trim().toUpperCase();
  const matched = (invoices || []).find(
    (hd) => String(pick(hd, 'MaHD', 'mahd') || '').trim().toUpperCase() === targetUpper
  );
  return { invoiceCode: targetUpper, token: providedToken || ensureInvoiceLookupToken(targetUpper), invoice: matched || null };
}

// =====================================================================
// MỤC 9: QUẢN LÝ KHUYẾN MÃI THÔNG MINH & VOUCHER WINMART (7 LOẠI)
// =====================================================================
export const SMART_PROMOS_KEY = 'winmart_smart_promos_v1';
export const PROMO_USAGE_LOG_KEY = 'winmart_promo_usage_logs_v1';

export const SMART_PROMO_TYPES = [
  { id: 'PERCENT', label: 'Giảm theo phần trăm', example: 'Giảm 10%', group: 'PRODUCT_DISCOUNT' },
  { id: 'FIXED_AMOUNT', label: 'Giảm theo số tiền', example: 'Giảm 20.000đ', group: 'PRODUCT_DISCOUNT' },
  { id: 'BUY_X_GET_Y', label: 'Mua X tặng Y', example: 'Mua 2 tặng 1', group: 'COMBO_GIFT' },
  { id: 'BULK_QTY', label: 'Giảm theo số lượng', example: 'Mua từ 3 SP giảm 5%', group: 'COMBO_GIFT' },
  { id: 'VOUCHER', label: 'Voucher', example: 'Nhập mã WINMART10', group: 'CART_VOUCHER' },
  { id: 'TIME_SLOT', label: 'Khuyến mãi theo thời gian', example: 'Giảm giá cuối tuần', group: 'MEMBER_TIME' },
  { id: 'MEMBER_ONLY', label: 'Khuyến mãi theo thành viên', example: 'Ưu đãi riêng cho WinClub', group: 'MEMBER_TIME' },
];

const DEFAULT_SMART_PROMOS = [
  {
    id: 'SM-VOUCHER-10',
    MaKM: 'WINMART10',
    TenCTKM: 'Voucher giảm 10% toàn hóa đơn từ 150.000đ',
    promoType: 'VOUCHER',
    HinhThucKM: 'Voucher',
    discountValue: 10,
    isPercent: true,
    minOrderVnd: 150000,
    minQty: 1,
    buyX: 0,
    getY: 0,
    voucherCode: 'WINMART10',
    maxUses: 200,
    usedCount: 18,
    memberOnly: false,
    weekendOnly: false,
    status: 'ACTIVE',
    startDate: '2026-01-01',
    endDate: '2027-12-31',
    productCodes: [],
    categoryNames: [],
  },
  {
    id: 'SM-BULK-DRINK',
    MaKM: 'SMBULK03',
    TenCTKM: 'Mua từ 3 chai/lon nước giải khát giảm 5%',
    promoType: 'BULK_QTY',
    HinhThucKM: 'Giảm theo số lượng',
    discountValue: 5,
    isPercent: true,
    minOrderVnd: 0,
    minQty: 3,
    buyX: 0,
    getY: 0,
    voucherCode: '',
    maxUses: 500,
    usedCount: 24,
    memberOnly: false,
    weekendOnly: false,
    status: 'ACTIVE',
    startDate: '2026-01-01',
    endDate: '2027-12-31',
    productCodes: [],
    categoryNames: ['Đồ Uống - Giải Khát', 'Nước giải khát & Trà', 'Sữa & Chế Phẩm Sữa'],
  },
  {
    id: 'SM-BXGY-NOODLE',
    MaKM: 'SM2TANG1',
    TenCTKM: 'Mua 2 tặng 1 Mì ăn liền / Snack',
    promoType: 'BUY_X_GET_Y',
    HinhThucKM: 'Mua X tặng Y',
    discountValue: 0,
    isPercent: false,
    minOrderVnd: 0,
    minQty: 2,
    buyX: 2,
    getY: 1,
    voucherCode: '',
    maxUses: 300,
    usedCount: 11,
    memberOnly: false,
    weekendOnly: false,
    status: 'ACTIVE',
    startDate: '2026-01-01',
    endDate: '2027-12-31',
    productCodes: [],
    categoryNames: ['Mì - Thực Phẩm Ăn Liền', 'Bánh Kẹo'],
  },
  {
    id: 'SM-WEEKEND-8',
    MaKM: 'SMCUOITUAN',
    TenCTKM: 'Giảm giá cuối tuần (Thứ 6 - CN) thêm 5%',
    promoType: 'TIME_SLOT',
    HinhThucKM: 'Khuyến mãi theo thời gian',
    discountValue: 5,
    isPercent: true,
    minOrderVnd: 100000,
    minQty: 1,
    buyX: 0,
    getY: 0,
    voucherCode: '',
    maxUses: 1000,
    usedCount: 31,
    memberOnly: false,
    weekendOnly: true,
    status: 'ACTIVE',
    startDate: '2026-01-01',
    endDate: '2027-12-31',
    productCodes: [],
    categoryNames: [],
  },
  {
    id: 'SM-WINCLUB-20K',
    MaKM: 'SMWIN20K',
    TenCTKM: 'Ưu đãi hội viên WinClub giảm 20.000đ đơn từ 300.000đ',
    promoType: 'MEMBER_ONLY',
    HinhThucKM: 'Khuyến mãi theo thành viên',
    discountValue: 20000,
    isPercent: false,
    minOrderVnd: 300000,
    minQty: 1,
    buyX: 0,
    getY: 0,
    voucherCode: '',
    maxUses: 400,
    usedCount: 19,
    memberOnly: true,
    weekendOnly: false,
    status: 'ACTIVE',
    startDate: '2026-01-01',
    endDate: '2027-12-31',
    productCodes: [],
    categoryNames: [],
  },
];

export function loadSmartPromotions() {
  if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_SMART_PROMOS;
  try {
    const raw = window.localStorage.getItem(SMART_PROMOS_KEY);
    if (!raw) {
      window.localStorage.setItem(SMART_PROMOS_KEY, JSON.stringify(DEFAULT_SMART_PROMOS));
      return DEFAULT_SMART_PROMOS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SMART_PROMOS;
  } catch {
    return DEFAULT_SMART_PROMOS;
  }
}

export function saveSmartPromotions(list) {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(SMART_PROMOS_KEY, JSON.stringify(list || []));
    } catch {}
  }
  return list || [];
}

export function loadPromoUsageLogs() {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(PROMO_USAGE_LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordPromoUsage({ invoiceCode, appliedRules = [], freeGifts = [] }) {
  if (!Array.isArray(appliedRules) || appliedRules.length === 0) return;
  const promos = loadSmartPromotions();
  const ids = new Set(appliedRules.map((r) => r.promoId));
  const nextPromos = promos.map((p) => (ids.has(p.id) || ids.has(p.MaKM) ? { ...p, usedCount: Number(p.usedCount || 0) + 1 } : p));
  saveSmartPromotions(nextPromos);

  const logs = loadPromoUsageLogs();
  const newLogs = appliedRules.map((r) => ({
    id: `PLOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    invoiceCode,
    promoId: r.promoId,
    promoCode: r.promoCode,
    promoType: r.promoTypeLabel,
    discountVnd: r.discountVnd,
    giftCount: freeGifts.filter((g) => g.promoId === r.promoId).reduce((s, g) => s + Number(g.freeQty || 0), 0),
    createdAt: new Date().toISOString(),
  }));
  try {
    window.localStorage.setItem(PROMO_USAGE_LOG_KEY, JSON.stringify([...newLogs, ...logs].slice(0, 300)));
  } catch {}
}

export function buildAiPromoRecommendations({ products = [], alerts = [], forecast = null, existingPromos = [] }) {
  const recs = [];
  const existingCodes = new Set((existingPromos || []).map((p) => String(p.MaKM || '').toUpperCase()));

  // 1) Đề xuất giảm giá cho hàng sắp hết hạn (cần quản lý duyệt)
  const nearExpAlerts = (alerts || []).filter((a) => !a.isResolved && a.type === 'NEAR_DATE').slice(0, 2);
  nearExpAlerts.forEach((a, idx) => {
    const code = `AI-HSD-${String(a.productCode || idx).slice(-4)}`;
    if (existingCodes.has(code)) return;
    recs.push({
      id: `REC-HSD-${a.productCode}`,
      suggestedCode: code,
      title: `Xả hàng cận date -25%: ${a.productName}`,
      reason: `${a.detail}`,
      promoType: 'PERCENT',
      discountValue: 25,
      isPercent: true,
      productCodes: [a.productCode],
      requiresManagerApproval: true,
    });
  });

  // 2) Đề xuất combo/giảm giá cho hàng bán chậm
  const fcItems = forecast?.items || [];
  const slowItems = [...fcItems]
    .filter((it) => it.currentStockI >= 15 && it.avgDailyD < 1.2)
    .slice(0, 2);
  slowItems.forEach((it) => {
    const code = `AI-SLOW-${String(it.MaSP || '').slice(-4)}`;
    if (existingCodes.has(code)) return;
    recs.push({
      id: `REC-SLOW-${it.MaSP}`,
      suggestedCode: code,
      title: `Kích cầu hàng bán chậm (-15%): ${it.TenSP}`,
      reason: `Tồn ${it.currentStockI} ${it.DonVi}, tốc độ bán chậm (~${it.avgDailyD}/ngày). Khuyến nghị giảm 15% trong 7 ngày.`,
      promoType: 'PERCENT',
      discountValue: 15,
      isPercent: true,
      productCodes: [it.MaSP],
      requiresManagerApproval: true,
    });
  });

  return recs;
}

export function evaluateSmartPromotionsForCart({
  cart = [],
  smartPromos = loadSmartPromotions(),
  customer = null,
  voucherCode = '',
  now = new Date(),
} = {}) {
  const todayIso = now.toISOString().slice(0, 10);
  const dow = now.getDay(); // 0=CN, 5=T6, 6=T7
  const isWeekend = dow === 0 || dow === 5 || dow === 6;
  const cleanVoucher = String(voucherCode || '').trim().toUpperCase();

  const subtotal = (cart || []).reduce(
    (s, it) => s + Number(it.GiaBan ?? it.DonGia ?? 0) * Math.max(1, Number(it.qty ?? it.SoLuong ?? 1)),
    0
  );

  let autoDiscountVnd = 0;
  let voucherDiscountVnd = 0;
  let voucherError = '';
  let voucherMatched = false;
  const appliedRules = [];
  const freeGifts = [];

  (smartPromos || []).forEach((p) => {
    if (p.status !== 'ACTIVE') return;
    if (p.startDate && todayIso < p.startDate) return;
    if (p.endDate && todayIso > p.endDate) return;
    if (p.maxUses > 0 && Number(p.usedCount || 0) >= Number(p.maxUses)) return;
    if (p.memberOnly && !customer) return;
    if (p.weekendOnly && !isWeekend) return;

    const pCodes = Array.isArray(p.productCodes) ? p.productCodes.map((x) => String(x).toUpperCase()) : [];
    const cNames = Array.isArray(p.categoryNames) ? p.categoryNames.map((x) => normalizeVietnamese(x)) : [];

    const matchingItems = (cart || []).filter((it) => {
      if (pCodes.length === 0 && cNames.length === 0) return true;
      const c = String(it.MaSP || '').trim().toUpperCase();
      const cat = normalizeVietnamese(it.TenLoai || '');
      return pCodes.includes(c) || cNames.some((cn) => cn && cat.includes(cn));
    });
    if (matchingItems.length === 0) return;

    const matchedSub = matchingItems.reduce(
      (s, it) => s + Number(it.GiaBan ?? it.DonGia ?? 0) * Math.max(1, Number(it.qty ?? it.SoLuong ?? 1)),
      0
    );
    const matchedQty = matchingItems.reduce((s, it) => s + Math.max(1, Number(it.qty ?? it.SoLuong ?? 1)), 0);

    if (p.promoType === 'VOUCHER') {
      const codeUpper = String(p.voucherCode || p.MaKM || '').trim().toUpperCase();
      if (!cleanVoucher || cleanVoucher !== codeUpper) return;
      voucherMatched = true;
      if (Number(p.minOrderVnd || 0) > 0 && subtotal < Number(p.minOrderVnd)) {
        voucherError = `Mã ${codeUpper} yêu cầu đơn từ ${Number(p.minOrderVnd).toLocaleString()}đ.`;
        return;
      }
      const disc = p.isPercent
        ? Math.round((matchedSub * Number(p.discountValue || 0)) / 100)
        : Math.min(matchedSub, Number(p.discountValue || 0));
      if (disc > 0) {
        voucherDiscountVnd += disc;
        appliedRules.push({
          promoId: p.id,
          promoCode: codeUpper,
          title: p.TenCTKM,
          promoTypeLabel: p.HinhThucKM || 'Voucher',
          discountVnd: disc,
        });
      }
      return;
    }

    if (p.promoType === 'BUY_X_GET_Y') {
      const bx = Math.max(1, Number(p.buyX || 2));
      const gy = Math.max(1, Number(p.getY || 1));
      let ruleGifts = 0;
      matchingItems.forEach((it) => {
        const q = Math.max(1, Number(it.qty ?? it.SoLuong ?? 1));
        const freeQ = Math.floor(q / bx) * gy;
        if (freeQ > 0) {
          ruleGifts += freeQ;
          freeGifts.push({
            promoId: p.id,
            MaSP: it.MaSP,
            TenSP: it.TenSP,
            freeQty: freeQ,
            DonVi: it.DonVi || 'SP',
          });
        }
      });
      if (ruleGifts > 0) {
        appliedRules.push({
          promoId: p.id,
          promoCode: p.MaKM,
          title: `${p.TenCTKM} (+${ruleGifts} quà tặng)`,
          promoTypeLabel: 'Mua X tặng Y',
          discountVnd: 0,
        });
      }
      return;
    }

    if (Number(p.minQty || 1) > 1 && matchedQty < Number(p.minQty)) return;
    if (Number(p.minOrderVnd || 0) > 0 && subtotal < Number(p.minOrderVnd)) return;

    const disc = p.isPercent
      ? Math.round((matchedSub * Number(p.discountValue || 0)) / 100)
      : Math.min(matchedSub, Number(p.discountValue || 0));
    if (disc > 0) {
      autoDiscountVnd += disc;
      appliedRules.push({
        promoId: p.id,
        promoCode: p.MaKM,
        title: p.TenCTKM,
        promoTypeLabel: p.HinhThucKM || p.promoType,
        discountVnd: disc,
      });
    }
  });

  if (cleanVoucher && !voucherMatched && !voucherError) {
    voucherError = `Mã voucher "${cleanVoucher}" không tồn tại hoặc đã hết hạn / lượt sử dụng.`;
  }

  return {
    autoDiscountVnd,
    voucherDiscountVnd,
    totalPromoSavingsVnd: autoDiscountVnd + voucherDiscountVnd,
    appliedRules,
    freeGifts,
    voucherError,
    matchedVoucherOk: Boolean(cleanVoucher && voucherMatched && !voucherError),
  };
}
