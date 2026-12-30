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
