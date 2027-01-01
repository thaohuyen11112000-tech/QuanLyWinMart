import { findNearestStoresRanked } from '../data/winmartStores.js';
import { applyStockMovementToLedger, getAllMovements } from './inventoryLedger.js';
import { loadSharedCatalog, saveSharedCatalog } from './catalogSync.js';
import {
  STAFF_OPS_EVENT,
  loadApprovalQueue,
  loadStoreIncidents,
} from './staffOperationsStore.js';
import { readSavedPricingMap, writeSavedPricingMap, getCatalogItemKey, normalizeMaSP } from '../data/catalogPricingStore.js';

export const ENTERPRISE_EVENT = 'winmart:enterprise-ops-updated';

const KEYS = {
  TRANSFERS: 'winmart_ent_transfers_v1',
  BRANCH_STOCKS: 'winmart_ent_branch_stocks_v1',
  BUDGETS: 'winmart_ent_budgets_v1',
  SUPPLIER_POS: 'winmart_ent_supplier_pos_v1',
  SMART_RETURNS: 'winmart_ent_smart_returns_v1',
  RECALLS: 'winmart_ent_recalls_v1',
  PRICE_HISTORY: 'winmart_ent_price_history_v1',
  NOTIF_STATE: 'winmart_ent_notif_state_v1',
};

const RANKED_STORES = findNearestStoresRanked({ lat: 16.4637, lng: 107.5909, limit: 6 });
export const WINMART_BRANCHES = (Array.isArray(RANKED_STORES) && RANKED_STORES.length > 0
  ? RANKED_STORES
  : [
      { id: 'HUE-LE-LOI', storeName: 'WinMart+ 01 Lê Lợi (TP. Huế)', storeAddress: '01 Lê Lợi, Vĩnh Ninh, TP. Huế' },
      { id: 'HUE-VINCOM', storeName: 'WinMart Vincom Plaza Huế', storeAddress: '50A Hùng Vương, TP. Huế' },
      { id: 'DN-HAI-CHAU', storeName: 'WinMart+ Hải Châu (Đà Nẵng)', storeAddress: 'Hải Châu, Đà Nẵng' },
      { id: 'HN-HOAN-KIEM', storeName: 'WinMart+ Hoàn Kiếm (Hà Nội)', storeAddress: 'Hoàn Kiếm, Hà Nội' },
    ]
).map((st, idx) => ({
  id: st.id || `CN-${idx + 1}`,
  code: `CN0${idx + 1}`,
  name: st.storeName || st.name || `WinMart Chi nhánh ${idx + 1}`,
  address: st.storeAddress || st.province || 'Việt Nam',
}));

const emitEnterpriseUpdated = () => {
  try {
    window.dispatchEvent(new Event(ENTERPRISE_EVENT));
    window.dispatchEvent(new Event(STAFF_OPS_EVENT));
  } catch {
    // ignore SSR
  }
};

const readJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const writeJson = (key, val) => {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota
  }
  emitEnterpriseUpdated();
  return val;
};

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

// =====================================================================
// 1. MULTI-BRANCH STOCK & INTER-BRANCH TRANSFERS (#4)
// =====================================================================
export function ensureBranchStocks(products = []) {
  const existing = readJson(KEYS.BRANCH_STOCKS, null);
  if (existing && typeof existing === 'object' && Object.keys(existing).length > 0) {
    return existing;
  }
  const map = {};
  const sample = (Array.isArray(products) ? products : []).slice(0, 60);
  sample.forEach((p, idx) => {
    const code = normalizeMaSP(pick(p, 'MaSP', 'masp'));
    if (!code) return;
    const baseQty = Math.max(4, Number(pick(p, 'SoLuongTonKho', 'soluongtonkho') ?? 20));
    const branchMap = {};
    WINMART_BRANCHES.forEach((br, bIdx) => {
      if (bIdx === 0) branchMap[br.id] = baseQty;
      else if ((idx + bIdx) % 3 === 0) branchMap[br.id] = Math.max(1, (idx % 3) + 1); // low stock hotspot
      else if ((idx + bIdx) % 3 === 1) branchMap[br.id] = Math.max(24, Math.round(baseQty * 1.4)); // surplus
      else branchMap[br.id] = Math.max(8, Math.round(baseQty * 0.7));
    });
    map[code] = branchMap;
  });
  return writeJson(KEYS.BRANCH_STOCKS, map);
}

export function detectBranchImbalances(products = []) {
  const branchStocks = ensureBranchStocks(products);
  const byCode = new Map(
    (Array.isArray(products) ? products : []).map((p) => [normalizeMaSP(pick(p, 'MaSP', 'masp')), p])
  );
  const suggestions = [];
  Object.entries(branchStocks).forEach(([code, bMap]) => {
    const prod = byCode.get(code);
    if (!prod) return;
    const entries = WINMART_BRANCHES.map((br) => ({
      branch: br,
      qty: Number(bMap[br.id] ?? 0),
    }));
    const richest = [...entries].sort((a, b) => b.qty - a.qty)[0];
    const poorest = [...entries].sort((a, b) => a.qty - b.qty)[0];
    if (richest && poorest && richest.branch.id !== poorest.branch.id && richest.qty >= 20 && poorest.qty <= 4) {
      const suggestQty = Math.min(15, Math.max(4, Math.floor((richest.qty - poorest.qty) / 3)));
      suggestions.push({
        MaSP: code,
        TenSP: String(pick(prod, 'TenSP', 'tensp') || code),
        DonVi: String(pick(prod, 'DonVi', 'donvi') || 'SP'),
        fromBranchId: richest.branch.id,
        fromBranchName: richest.branch.name,
        fromQty: richest.qty,
        toBranchId: poorest.branch.id,
        toBranchName: poorest.branch.name,
        toQty: poorest.qty,
        suggestedQty: suggestQty,
      });
    }
  });
  return suggestions.slice(0, 18);
}

export function loadTransfers() {
  const existing = readJson(KEYS.TRANSFERS, null);
  if (Array.isArray(existing)) return existing;
  const b0 = WINMART_BRANCHES[0] || { id: 'HUE-LE-LOI', name: 'WinMart+ 01 Lê Lợi (TP. Huế)' };
  const b1 = WINMART_BRANCHES[1] || { id: 'HUE-VINCOM', name: 'WinMart Vincom Plaza Huế' };
  const seed = [
    {
      id: 'TO-202701-01',
      fromBranchId: b0.id,
      fromBranchName: b0.name,
      toBranchId: b1.id,
      toBranchName: b1.name,
      status: 'Đang vận chuyển',
      createdAt: new Date(Date.now() - 3 * 3600000).toISOString(),
      expectedArrival: new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 10),
      createdBy: 'Nguyễn Thị Minh Thư (CHT)',
      note: 'Điều chuyển bổ sung cuối tuần chi nhánh Vincom Huế',
      items: [
        { MaSP: 'WM0001', TenSP: 'Cải thìa WinEco gói 300g', DonVi: 'Gói', requestedQty: 12, shippedQty: 12, receivedQty: 0 },
        { MaSP: 'WM0004', TenSP: 'Thịt ba rọi heo MeatDeli khay 400g', DonVi: 'Khay', requestedQty: 8, shippedQty: 8, receivedQty: 0 },
      ],
    },
  ];
  return writeJson(KEYS.TRANSFERS, seed);
}

export function createTransferOrder({ fromBranchId, toBranchId, items, expectedArrival, note, actor }) {
  const fromB = WINMART_BRANCHES.find((b) => b.id === fromBranchId) || WINMART_BRANCHES[0];
  const toB = WINMART_BRANCHES.find((b) => b.id === toBranchId) || WINMART_BRANCHES[1] || WINMART_BRANCHES[0];
  const list = loadTransfers();
  const next = {
    id: `TO-${String(Date.now()).slice(-6)}`,
    fromBranchId: fromB.id,
    fromBranchName: fromB.name,
    toBranchId: toB.id,
    toBranchName: toB.name,
    status: 'Chờ xuất kho',
    createdAt: new Date().toISOString(),
    expectedArrival: expectedArrival || new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    createdBy: actor?.HoTen || actor?.TenTK || 'Cửa hàng trưởng',
    note: String(note || '').trim(),
    items: (items || []).map((it) => ({
      MaSP: normalizeMaSP(it.MaSP),
      TenSP: it.TenSP || it.MaSP,
      DonVi: it.DonVi || 'SP',
      requestedQty: Math.max(1, Number(it.requestedQty || it.qty || 1)),
      shippedQty: 0,
      receivedQty: 0,
    })),
  };
  return writeJson(KEYS.TRANSFERS, [next, ...list]);
}

export function advanceTransferOrder({ transferId, action, receivedMap = {}, actor, products = [] }) {
  const list = loadTransfers();
  const branchStocks = ensureBranchStocks(products);
  const nextList = list.map((tr) => {
    if (tr.id !== transferId) return tr;
    if (action === 'SHIP') {
      const nextItems = tr.items.map((it) => {
        const cur = Number(branchStocks?.[it.MaSP]?.[tr.fromBranchId] ?? 20);
        const ship = Math.min(cur, it.requestedQty);
        if (!branchStocks[it.MaSP]) branchStocks[it.MaSP] = {};
        branchStocks[it.MaSP][tr.fromBranchId] = Math.max(0, cur - ship);
        if (tr.fromBranchId === WINMART_BRANCHES[0]?.id) {
          const prod = products.find((p) => normalizeMaSP(pick(p, 'MaSP', 'masp')) === it.MaSP);
          if (prod && ship > 0) {
            applyStockMovementToLedger({
              product: prod,
              movementType: 'ADJUST',
              rawQty: -ship,
              reason: `Xuất điều chuyển ${tr.id} -> ${tr.toBranchName}`,
              refCode: tr.id,
              actor,
            });
          }
        }
        return { ...it, shippedQty: ship };
      });
      return { ...tr, status: 'Đang vận chuyển', shippedAt: new Date().toISOString(), items: nextItems };
    }
    if (action === 'RECEIVE') {
      let allReceived = true;
      const nextItems = tr.items.map((it) => {
        const recv =
          receivedMap[it.MaSP] !== undefined
            ? Math.min(it.shippedQty || it.requestedQty, Math.max(0, Number(receivedMap[it.MaSP])))
            : it.shippedQty || it.requestedQty;
        if (recv < (it.shippedQty || it.requestedQty)) allReceived = false;
        if (!branchStocks[it.MaSP]) branchStocks[it.MaSP] = {};
        const curDest = Number(branchStocks[it.MaSP][tr.toBranchId] ?? 0);
        branchStocks[it.MaSP][tr.toBranchId] = curDest + recv;
        if (tr.toBranchId === WINMART_BRANCHES[0]?.id && recv > 0) {
          const prod = products.find((p) => normalizeMaSP(pick(p, 'MaSP', 'masp')) === it.MaSP);
          if (prod) {
            applyStockMovementToLedger({
              product: prod,
              movementType: 'ADJUST',
              rawQty: recv,
              reason: `Nhận điều chuyển ${tr.id} từ ${tr.fromBranchName}`,
              refCode: tr.id,
              actor,
            });
          }
        }
        return { ...it, receivedQty: recv };
      });
      return {
        ...tr,
        status: allReceived ? 'Đã nhận đủ' : 'Nhận một phần',
        receivedAt: new Date().toISOString(),
        items: nextItems,
      };
    }
    return tr;
  });
  writeJson(KEYS.BRANCH_STOCKS, branchStocks);
  return writeJson(KEYS.TRANSFERS, nextList);
}

// =====================================================================
// 2. SMART BUDGET MANAGEMENT (#3)
// =====================================================================
const DEFAULT_BUDGETS = [
  { id: 'IMPORT', name: 'Ngân sách nhập hàng', planned: 180000000, manualSpent: 0, note: 'Nhập bổ sung hàng tươi sống, FMCG, đồ uống' },
  { id: 'OPS', name: 'Chi phí vận hành', planned: 28000000, manualSpent: 16400000, note: 'Điện lạnh tủ mát, bao bì, vệ sinh ATVSTP' },
  { id: 'STAFF', name: 'Chi phí nhân viên & thưởng KPI', planned: 52000000, manualSpent: 39500000, note: 'Lương ca làm việc, phụ cấp ca đêm, thưởng doanh số' },
  { id: 'PROMO', name: 'Chi phí khuyến mãi & Voucher', planned: 22000000, manualSpent: 2800000, note: 'Chiết khấu hội viên WinClub, giờ vàng, giảm giá SP chậm' },
  { id: 'LOSS', name: 'Ngân sách thất thoát & hủy date', planned: 8000000, manualSpent: 0, note: 'Hao hụt kiểm kê, rau thịt cận/quá hạn' },
];

export function loadBudgets() {
  const existing = readJson(KEYS.BUDGETS, null);
  if (existing && Array.isArray(existing.categories)) return existing;
  return writeJson(KEYS.BUDGETS, {
    month: new Date().toISOString().slice(0, 7),
    categories: DEFAULT_BUDGETS,
    expenses: [
      { id: 'EXP-01', categoryId: 'OPS', amount: 8200000, date: new Date().toISOString().slice(0, 10), note: 'Thanh toán tiền điện hệ thống kho lạnh T1' },
      { id: 'EXP-02', categoryId: 'STAFF', amount: 12500000, date: new Date().toISOString().slice(0, 10), note: 'Tạm ứng lương & thưởng KPI ca sáng/chiều' },
    ],
  });
}

export function saveBudgetPlan(categoryId, plannedAmount) {
  const state = loadBudgets();
  const next = {
    ...state,
    categories: state.categories.map((c) =>
      c.id === categoryId ? { ...c, planned: Math.max(0, Number(plannedAmount) || 0) } : c
    ),
  };
  return writeJson(KEYS.BUDGETS, next);
}

export function addBudgetExpense({ categoryId, amount, note, actor }) {
  const state = loadBudgets();
  const amt = Math.max(1000, Number(amount) || 0);
  const entry = {
    id: `EXP-${String(Date.now()).slice(-6)}`,
    categoryId,
    amount: amt,
    date: new Date().toISOString().slice(0, 10),
    note: String(note || '').trim() || 'Chi phí phát sinh cửa hàng',
    actor: actor?.HoTen || actor?.TenTK || 'Cửa hàng trưởng',
  };
  const next = {
    ...state,
    categories: state.categories.map((c) =>
      c.id === categoryId ? { ...c, manualSpent: Number(c.manualSpent || 0) + amt } : c
    ),
    expenses: [entry, ...(state.expenses || [])],
  };
  return writeJson(KEYS.BUDGETS, next);
}

// =====================================================================
// 3. SUPPLIER PORTAL (#18)
// =====================================================================
export function loadSupplierPOs() {
  const existing = readJson(KEYS.SUPPLIER_POS, null);
  if (Array.isArray(existing)) return existing;
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const seed = [
    {
      id: 'PO-2701-01',
      maNCC: 'NCC01',
      tenNCC: 'Công ty TNHH Thực phẩm WinEco / Masan',
      status: 'NCC đã xác nhận',
      createdAt: today,
      expectedDeliveryDate: tomorrow,
      invoiceNo: 'HDNCC-00841',
      totalAmount: 14850000,
      items: [
        { MaSP: 'WM0001', TenSP: 'Cải thìa WinEco gói 300g', orderedQty: 120, confirmedQty: 120, unitPrice: 14500 },
        { MaSP: 'WM0002', TenSP: 'Cà chua beef WinEco túi 500g', orderedQty: 80, confirmedQty: 75, unitPrice: 22000 },
      ],
      timeline: [
        { time: `${today} 08:15`, actor: 'WinMart CHT', text: 'Gửi đơn đặt hàng PO-2701-01 tới NCC01' },
        { time: `${today} 09:05`, actor: 'NCC01 Portal', text: 'Xác nhận giao 195 ĐVT · Ngày dự kiến ' + tomorrow },
      ],
      messages: [
        { id: 'M1', sender: 'NCC01', time: `${today} 09:06`, text: 'Cà chua beef đợt sáng còn 75 túi đạt chuẩn VietGAP, xin phép giao 75/80 túi.' },
      ],
    },
    {
      id: 'PO-2701-02',
      maNCC: 'NCC02',
      tenNCC: 'Công ty CP Sữa Việt Nam Vinamilk',
      status: 'Chờ NCC xác nhận',
      createdAt: today,
      expectedDeliveryDate: tomorrow,
      invoiceNo: '',
      totalAmount: 19200000,
      items: [
        { MaSP: 'WM0737', TenSP: 'Lốc 4 hộp sữa tươi Vinamilk Green Farm 180ml', orderedQty: 300, confirmedQty: 0, unitPrice: 32000 },
      ],
      timeline: [
        { time: `${today} 10:10`, actor: 'WinMart Kho', text: 'Phát hành đơn đặt hàng PO-2701-02 từ Trạm bổ sung hàng hóa' },
      ],
      messages: [],
    },
  ];
  return writeJson(KEYS.SUPPLIER_POS, seed);
}

export function createSupplierPO({ maNCC, tenNCC, items, expectedDeliveryDate, actorName = 'WinMart CHT' }) {
  const list = loadSupplierPOs();
  const cleanItems = (items || []).map((it) => ({
    MaSP: normalizeMaSP(it.MaSP),
    TenSP: it.TenSP || it.MaSP,
    orderedQty: Math.max(1, Number(it.orderedQty || it.qty || 1)),
    confirmedQty: 0,
    unitPrice: Math.max(1000, Number(it.unitPrice || it.DonGiaNhap || 20000)),
  }));
  const total = cleanItems.reduce((s, x) => s + x.orderedQty * x.unitPrice, 0);
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const po = {
    id: `PO-${String(Date.now()).slice(-6)}`,
    maNCC: maNCC || 'NCC01',
    tenNCC: tenNCC || maNCC || 'Nhà cung cấp WinMart',
    status: 'Chờ NCC xác nhận',
    createdAt: new Date().toISOString().slice(0, 10),
    expectedDeliveryDate: expectedDeliveryDate || new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    invoiceNo: '',
    totalAmount: total,
    items: cleanItems,
    timeline: [{ time: nowStr, actor: actorName, text: `Tạo đơn đặt hàng ${cleanItems.length} mặt hàng` }],
    messages: [],
  };
  return writeJson(KEYS.SUPPLIER_POS, [po, ...list]);
}

export function updateSupplierPOAction({ poId, status, confirmedQtyMap, expectedDeliveryDate, invoiceNo, messageText, senderLabel = 'NCC Portal' }) {
  const list = loadSupplierPOs();
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const next = list.map((po) => {
    if (po.id !== poId) return po;
    const nextItems = confirmedQtyMap
      ? po.items.map((it) => ({
          ...it,
          confirmedQty:
            confirmedQtyMap[it.MaSP] !== undefined
              ? Math.max(0, Number(confirmedQtyMap[it.MaSP]))
              : it.confirmedQty || it.orderedQty,
        }))
      : po.items;
    const nextTimeline = [...(po.timeline || [])];
    if (status && status !== po.status) {
      nextTimeline.push({ time: nowStr, actor: senderLabel, text: `Cập nhật trạng thái: ${status}` });
    }
    if (invoiceNo && invoiceNo !== po.invoiceNo) {
      nextTimeline.push({ time: nowStr, actor: senderLabel, text: `Gửi số hóa đơn NCC: ${invoiceNo}` });
    }
    const nextMessages = [...(po.messages || [])];
    if (messageText && messageText.trim()) {
      nextMessages.push({
        id: `M-${Date.now()}`,
        sender: senderLabel,
        time: nowStr,
        text: messageText.trim(),
      });
    }
    return {
      ...po,
      status: status || po.status,
      expectedDeliveryDate: expectedDeliveryDate || po.expectedDeliveryDate,
      invoiceNo: invoiceNo !== undefined ? invoiceNo : po.invoiceNo,
      items: nextItems,
      timeline: nextTimeline,
      messages: nextMessages,
    };
  });
  return writeJson(KEYS.SUPPLIER_POS, next);
}

// =====================================================================
// 4. SMART RETURN 7-STEP CENTER (#17)
// =====================================================================
export function loadSmartReturns() {
  const existing = readJson(KEYS.SMART_RETURNS, null);
  if (Array.isArray(existing)) return existing;
  const seed = [
    {
      id: 'RT-2701-01',
      invoiceCode: 'HD261201',
      customerName: 'Nguyễn Minh An',
      customerPhone: '0905123456',
      productCode: 'WM0737',
      productName: 'Lốc 4 hộp sữa tươi Vinamilk Green Farm 180ml',
      qty: 1,
      unitPrice: 36000,
      refundAmount: 36000,
      reason: 'Bao bì móp nhẹ khi vận chuyển',
      condition: 'Còn nguyên tem, bán được',
      resolution: 'Đổi hàng mới',
      stockAction: 'Cộng lại tồn bán (+1)',
      status: 'Hoàn tất đổi trả',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      handledBy: 'Hồ Ngọc Thanh (Thu ngân)',
    },
  ];
  return writeJson(KEYS.SMART_RETURNS, seed);
}

export function submitSmartReturnOrder({
  invoiceCode,
  customerName,
  customerPhone,
  product,
  qty,
  unitPrice,
  reason,
  condition,
  resolution,
  rejectReason = '',
  actor,
}) {
  const maSP = normalizeMaSP(pick(product, 'MaSP', 'masp'));
  const tenSP = String(pick(product, 'TenSP', 'tensp') || maSP);
  const safeQty = Math.max(1, Number(qty) || 1);
  const refundAmt = resolution === 'Từ chối có lý do' ? 0 : Math.round(safeQty * (Number(unitPrice) || 0));
  let stockAction = 'Không đổi tồn kho';

  const catalog = loadSharedCatalog([]);
  const catProd = catalog.find((p) => normalizeMaSP(pick(p, 'MaSP', 'masp')) === maSP) || product;

  if (resolution !== 'Từ chối có lý do' && catProd) {
    if (resolution === 'Hoàn tiền' && String(condition).includes('bán được')) {
      const mov = applyStockMovementToLedger({
        product: catProd,
        movementType: 'SALE_RETURN',
        rawQty: safeQty,
        reason: `Smart Return ${invoiceCode} — ${reason} (còn nguyên vẹn)`,
        refCode: invoiceCode,
        actor,
      });
      stockAction = `Hoàn nhập tồn bán (+${safeQty})`;
      if (catalog.length > 0) {
        saveSharedCatalog(
          catalog.map((p) =>
            normalizeMaSP(pick(p, 'MaSP', 'masp')) === maSP
              ? { ...p, SoLuongTonKho: mov.nextStockQty, SoLuongTon: mov.nextStockQty, LocalOverride: true, UpdatedAt: Date.now() }
              : p
          ),
          'smart-return'
        );
      }
    } else if (resolution === 'Đổi hàng mới') {
      const mov = applyStockMovementToLedger({
        product: catProd,
        movementType: 'DISPOSE',
        rawQty: -safeQty,
        reason: `Smart Return đổi hàng mới ${invoiceCode} — ${reason} (${condition})`,
        refCode: invoiceCode,
        actor,
      });
      stockAction = `Xuất đổi SP mới & ghi nhận hỏng (-${safeQty})`;
      if (catalog.length > 0) {
        saveSharedCatalog(
          catalog.map((p) =>
            normalizeMaSP(pick(p, 'MaSP', 'masp')) === maSP
              ? { ...p, SoLuongTonKho: mov.nextStockQty, SoLuongTon: mov.nextStockQty, LocalOverride: true, UpdatedAt: Date.now() }
              : p
          ),
          'smart-return'
        );
      }
    } else {
      stockAction = 'Ghi nhận hàng lỗi/hỏng (chờ đổi NCC)';
    }
  }

  const list = loadSmartReturns();
  const entry = {
    id: `RT-${String(Date.now()).slice(-6)}`,
    invoiceCode,
    customerName: customerName || 'Khách lẻ',
    customerPhone: customerPhone || '-',
    productCode: maSP,
    productName: tenSP,
    qty: safeQty,
    unitPrice: Number(unitPrice) || 0,
    refundAmount: refundAmt,
    reason,
    condition,
    resolution,
    rejectReason,
    stockAction,
    status: resolution === 'Từ chối có lý do' ? 'Đã từ chối' : 'Hoàn tất đổi trả',
    createdAt: new Date().toISOString(),
    handledBy: actor?.HoTen || actor?.TenTK || 'Nhân viên xử lý',
  };
  return { entry, list: writeJson(KEYS.SMART_RETURNS, [entry, ...list]) };
}

// =====================================================================
// 5. SMART RECALL — BATCH PRODUCT RECALL (#19)
// =====================================================================
export function loadRecalls() {
  const existing = readJson(KEYS.RECALLS, null);
  if (Array.isArray(existing)) return existing;
  const seed = [
    {
      id: 'RC-2027-01',
      lotCode: 'LOT-MD-2701A',
      productCode: 'WM0790',
      productName: 'Thịt sườn non MeatDeli Special',
      manufacturerNotice: 'Kiểm tra nhiệt độ bảo quản lô vận chuyển lạnh miền Trung ngày 01/01',
      severity: 'Cao',
      status: 'Đang thu hồi',
      stoppedOnShelf: false,
      createdAt: new Date().toISOString().slice(0, 10),
      branchImpacts: WINMART_BRANCHES.slice(0, 4).map((b, i) => ({
        branchId: b.id,
        branchName: b.name,
        receivedQty: 30 - i * 4,
        soldQty: 14 - i * 2,
        remainingQty: 16 - i * 2,
        recalledQty: i === 0 ? 12 : 0,
      })),
      checklist: [
        { id: 'c1', label: 'Khóa ngừng bán lô bị ảnh hưởng trên Kệ & POS', done: false },
        { id: 'c2', label: 'Cách ly hàng còn tồn tại kho mát/đông lạnh', done: true },
        { id: 'c3', label: 'Rà soát hóa đơn đã bán để nhắn tin thu hồi / đổi cho khách', done: false },
        { id: 'c4', label: 'Lập biên bản bàn giao lại nhà sản xuất', done: false },
      ],
      minuteNote: '',
    },
  ];
  return writeJson(KEYS.RECALLS, seed);
}

export function createBatchRecall({ product, lotCode, manufacturerNotice, severity = 'Cao', invoices = [] }) {
  const code = normalizeMaSP(pick(product, 'MaSP', 'masp'));
  const name = String(pick(product, 'TenSP', 'tensp') || code);
  const stock = Math.max(5, Number(pick(product, 'SoLuongTonKho', 'soluongtonkho') ?? 15));
  let soldFromInv = 0;
  (invoices || []).forEach((inv) => {
    const items = Array.isArray(inv?.items) ? inv.items : [];
    items.forEach((it) => {
      if (normalizeMaSP(pick(it, 'MaSP', 'masp')) === code) {
        soldFromInv += Number(pick(it, 'SoLuong', 'soluong') || 0);
      }
    });
  });

  const rec = {
    id: `RC-${String(Date.now()).slice(-6)}`,
    lotCode: lotCode || `LOT-${code}-RECALL`,
    productCode: code,
    productName: name,
    manufacturerNotice: manufacturerNotice || 'Thu hồi kiểm tra chất lượng theo thông báo NSX',
    severity,
    status: 'Cần xử lý',
    stoppedOnShelf: false,
    createdAt: new Date().toISOString().slice(0, 10),
    branchImpacts: WINMART_BRANCHES.slice(0, 4).map((b, i) => ({
      branchId: b.id,
      branchName: b.name,
      receivedQty: (i === 0 ? stock : 10) + (i === 0 ? Math.max(2, soldFromInv) : 4),
      soldQty: i === 0 ? Math.max(2, soldFromInv) : 4,
      remainingQty: i === 0 ? stock : Math.max(2, 10 - i * 2),
      recalledQty: 0,
    })),
    checklist: [
      { id: 'c1', label: 'Khóa ngừng bán lô bị ảnh hưởng trên Kệ & POS', done: false },
      { id: 'c2', label: 'Cách ly hàng còn tồn tại kho lưu trữ', done: false },
      { id: 'c3', label: 'Rà soát khách hàng đã mua lô hàng', done: false },
      { id: 'c4', label: 'Lưu biên bản thu hồi gửi Nhà cung cấp', done: false },
    ],
    minuteNote: '',
  };
  return writeJson(KEYS.RECALLS, [rec, ...loadRecalls()]);
}

export function updateRecallProgress({ recallId, stopSellingNow, toggleCheckId, status, minuteNote, actor }) {
  const list = loadRecalls();
  const next = list.map((rc) => {
    if (rc.id !== recallId) return rc;
    let nextCheck = rc.checklist || [];
    let nextStopped = rc.stoppedOnShelf;
    if (stopSellingNow) {
      nextStopped = true;
      nextCheck = nextCheck.map((c) => (c.id === 'c1' ? { ...c, done: true } : c));
      const cat = loadSharedCatalog([]);
      if (cat.length > 0) {
        saveSharedCatalog(
          cat.map((p) =>
            normalizeMaSP(pick(p, 'MaSP', 'masp')) === rc.productCode
              ? { ...p, TrangThai: 'Ngừng bán (Thu hồi lô)', SoLuongTonKho: 0, LocalOverride: true, UpdatedAt: Date.now() }
              : p
          ),
          'smart-recall-stop'
        );
      }
      const prod = cat.find((p) => normalizeMaSP(pick(p, 'MaSP', 'masp')) === rc.productCode);
      if (prod) {
        applyStockMovementToLedger({
          product: prod,
          movementType: 'DISPOSE',
          rawQty: -Math.max(0, Number(pick(prod, 'SoLuongTonKho', 'soluongtonkho') || 0)),
          reason: `Thu hồi lô ${rc.lotCode}: ${rc.manufacturerNotice}`,
          refCode: rc.id,
          actor,
        });
      }
    }
    if (toggleCheckId) {
      nextCheck = nextCheck.map((c) => (c.id === toggleCheckId ? { ...c, done: !c.done } : c));
    }
    const allDone = nextCheck.length > 0 && nextCheck.every((c) => c.done);
    return {
      ...rc,
      stoppedOnShelf: nextStopped,
      checklist: nextCheck,
      status: status || (allDone ? 'Hoàn tất' : nextStopped ? 'Đang thu hồi' : rc.status),
      minuteNote: minuteNote !== undefined ? minuteNote : rc.minuteNote,
    };
  });
  return writeJson(KEYS.RECALLS, next);
}

// =====================================================================
// 6. PRICE INTELLIGENCE (#16)
// =====================================================================
export function loadPriceHistory(products = []) {
  const existing = readJson(KEYS.PRICE_HISTORY, null);
  if (Array.isArray(existing) && existing.length > 0) return existing;
  const seedProds = (products || []).slice(0, 8);
  const sources = ['AI đề xuất', 'Thủ công', 'Tự động'];
  const entries = [];
  seedProds.forEach((p, idx) => {
    const code = normalizeMaSP(pick(p, 'MaSP', 'masp'));
    const curPrice = Number(pick(p, 'GiaBan', 'giaban') || 35000);
    const oldPrice = Math.round(curPrice * (idx % 2 === 0 ? 1.08 : 0.94) / 100) * 100;
    entries.push({
      id: `PH-${code}-1`,
      MaSP: code,
      TenSP: String(pick(p, 'TenSP', 'tensp') || code),
      GiaNhap: Number(pick(p, 'GiaNhap', 'gianhap') || Math.round(curPrice * 0.72)),
      oldPrice,
      newPrice: curPrice,
      promoPrice: Number(pick(p, 'GiaKM', 'giakm') || 0),
      source: sources[idx % 3],
      reason: idx % 3 === 0 ? 'AI đề xuất điều chỉnh theo tốc độ bán & giá đối thủ' : 'Cập nhật bảng giá định kỳ',
      actor: idx % 3 === 1 ? 'Nguyễn Thị Minh Thư (CHT)' : 'Price Engine',
      status: 'Đã áp dụng',
      effectiveFrom: new Date(Date.now() - idx * 86400000).toISOString().slice(0, 10),
      createdAt: new Date(Date.now() - idx * 86400000).toISOString(),
    });
  });
  return writeJson(KEYS.PRICE_HISTORY, entries);
}

export function applyOrRollbackPriceChange({
  product,
  newPrice,
  promoPrice = 0,
  source = 'Thủ công',
  reason = '',
  effectiveFrom = '',
  isRollback = false,
  actor,
}) {
  const code = normalizeMaSP(pick(product, 'MaSP', 'masp'));
  const oldPrice = Number(pick(product, 'GiaBan', 'giaban') || 0);
  const importCost = Number(pick(product, 'GiaNhap', 'gianhap') || 0);
  const targetPrice = Math.max(importCost, Math.round(Number(newPrice) || oldPrice));
  const catalog = loadSharedCatalog([]);
  const updatedCatalog = catalog.map((p) => {
    if (normalizeMaSP(pick(p, 'MaSP', 'masp')) !== code) return p;
    return {
      ...p,
      GiaBan: targetPrice,
      GiaKM: promoPrice > 0 && promoPrice < targetPrice ? Math.round(promoPrice) : p.GiaKM,
      LocalOverride: true,
      UpdatedAt: Date.now(),
    };
  });
  if (catalog.length > 0) saveSharedCatalog(updatedCatalog, 'price-intelligence');

  try {
    const saved = readSavedPricingMap();
    const targetObj = updatedCatalog.find((p) => normalizeMaSP(pick(p, 'MaSP', 'masp')) === code) || product;
    const key = getCatalogItemKey(targetObj);
    if (key) {
      saved[key] = { ...(saved[key] || {}), MaSP: code, GiaBan: targetPrice };
      writeSavedPricingMap(saved, { silent: true });
    }
  } catch {
    // ignore
  }

  const list = loadPriceHistory(catalog);
  const entry = {
    id: `PH-${Date.now()}`,
    MaSP: code,
    TenSP: String(pick(product, 'TenSP', 'tensp') || code),
    GiaNhap: importCost,
    oldPrice,
    newPrice: targetPrice,
    promoPrice: promoPrice > 0 ? Math.round(promoPrice) : 0,
    source: isRollback ? 'Hoàn tác (Rollback)' : source,
    reason: reason || (isRollback ? 'Hoàn tác về mức giá trước đó' : 'Cập nhật từ Trung tâm kiểm soát giá'),
    actor: actor?.HoTen || actor?.TenTK || 'Cửa hàng trưởng',
    status: 'Đã áp dụng',
    effectiveFrom: effectiveFrom || new Date().toISOString().slice(0, 10),
    createdAt: new Date().toISOString(),
  };
  return writeJson(KEYS.PRICE_HISTORY, [entry, ...list]);
}

// =====================================================================
// 7. UNIFIED LIVE ACTIVITY STREAM (#9) & NOTIFICATION INBOX (#7)
// =====================================================================
export function buildUnifiedLiveActivity({ invoices = [], products = [] } = {}) {
  const events = [];
  const pushEv = (ev) => events.push({ ...ev, ts: ev.createdAt ? new Date(ev.createdAt).getTime() || Date.now() : Date.now() });

  (getAllMovements() || []).slice(0, 40).forEach((m) => {
    pushEv({
      id: `MOV-${m.movement_code}`,
      module: 'Kho & Tồn lô',
      actor: m.actor_name || m.actor_code || 'Kho WinMart',
      detail: `${m.movement_type}: ${m.product_name || m.product_code} (${m.qty_delta >= 0 ? '+' : ''}${m.qty_delta} ${m.unit || 'SP'}) — ${m.reason || ''}`,
      createdAt: m.created_at,
      badge: m.movement_type,
    });
  });

  (invoices || []).slice(0, 30).forEach((hd) => {
    const code = String(pick(hd, 'MaHD', 'mahd') || '');
    if (!code) return;
    pushEv({
      id: `INV-${code}`,
      module: String(pick(hd, 'KenhBan', 'KenhBanHang') || '').toLowerCase().includes('online') ? 'Đơn Online' : 'Bán hàng POS',
      actor: String(pick(hd, 'TenNhanVien', 'tennhanvien', 'MaNV') || 'Thu ngân'),
      detail: `Hóa đơn ${code} (${Number(pick(hd, 'TongTien', 'tongtien') || 0).toLocaleString()}đ) · ${pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') || 'Tiền mặt'}`,
      createdAt: pick(hd, 'NgayTao', 'ngaytao'),
      badge: 'SALE',
    });
  });

  loadTransfers().forEach((tr) => {
    pushEv({
      id: `TR-${tr.id}`,
      module: 'Điều chuyển CN',
      actor: tr.createdBy || 'Cửa hàng trưởng',
      detail: `${tr.id}: ${tr.fromBranchName} → ${tr.toBranchName} (${tr.items?.length || 0} SP) [${tr.status}]`,
      createdAt: tr.receivedAt || tr.shippedAt || tr.createdAt,
      badge: 'TRANSFER',
    });
  });

  loadSmartReturns().forEach((rt) => {
    pushEv({
      id: `RT-${rt.id}`,
      module: 'Đổi trả hàng',
      actor: rt.handledBy || 'Thu ngân',
      detail: `${rt.id} (HĐ ${rt.invoiceCode}): ${rt.productName} — ${rt.resolution} [${rt.status}]`,
      createdAt: rt.createdAt,
      badge: 'RETURN',
    });
  });

  loadSupplierPOs().forEach((po) => {
    pushEv({
      id: `PO-${po.id}`,
      module: 'Nhà cung cấp',
      actor: po.tenNCC,
      detail: `Đơn đặt hàng ${po.id} (${Number(po.totalAmount || 0).toLocaleString()}đ) — ${po.status}`,
      createdAt: po.createdAt,
      badge: 'SUPPLIER',
    });
  });

  loadPriceHistory(products).slice(0, 15).forEach((ph) => {
    pushEv({
      id: `PH-${ph.id}`,
      module: 'Kiểm soát giá',
      actor: ph.actor,
      detail: `${ph.TenSP}: ${Number(ph.oldPrice).toLocaleString()}đ → ${Number(ph.newPrice).toLocaleString()}đ (${ph.source})`,
      createdAt: ph.createdAt,
      badge: 'PRICE',
    });
  });

  loadRecalls().forEach((rc) => {
    pushEv({
      id: `RC-${rc.id}`,
      module: 'Thu hồi lô',
      actor: 'Cửa hàng trưởng',
      detail: `Thu hồi ${rc.lotCode} (${rc.productName}) — ${rc.status}`,
      createdAt: rc.createdAt,
      badge: 'RECALL',
    });
  });

  loadApprovalQueue().forEach((ap) => {
    pushEv({
      id: `AP-${ap.id}`,
      module: 'Phê duyệt',
      actor: ap.requesterName || 'Nhân viên',
      detail: `${ap.type}: ${ap.title} [${ap.status}]`,
      createdAt: ap.createdAt,
      badge: 'APPROVAL',
    });
  });

  return events.sort((a, b) => b.ts - a.ts);
}

export function loadNotifInboxState() {
  return readJson(KEYS.NOTIF_STATE, { readIds: [], dismissedIds: [] });
}

export function saveNotifInboxState(next) {
  return writeJson(KEYS.NOTIF_STATE, next);
}

export function buildUnifiedInboxNotifications({ baseAlerts = [], invoices = [], products = [] } = {}) {
  const state = loadNotifInboxState();
  const readSet = new Set(state.readIds || []);
  const dismissedSet = new Set(state.dismissedIds || []);
  const items = [];

  (baseAlerts || []).forEach((a) => {
    const category =
      a.type === 'LOW_STOCK' || a.type === 'OUT_OF_STOCK' || a.type === 'NEAR_DATE' || a.type === 'EXPIRED'
        ? 'Cảnh báo tồn kho'
        : a.type === 'UNPAID_TX' || a.type === 'ABNORMAL_INVOICE'
        ? 'Thông báo đơn hàng'
        : 'Cảnh báo doanh thu';
    items.push({
      id: `AL-${a.id}`,
      category,
      severity: a.severity === 'CRITICAL' ? 'Khẩn cấp' : 'Cảnh báo',
      title: a.title,
      detail: a.detail,
      targetTab: a.targetTab || 'warehouse',
      productCode: a.productCode || '',
      createdAt: a.timestamp || new Date().toISOString(),
    });
  });

  loadApprovalQueue()
    .filter((ap) => ap.status === 'Chờ duyệt')
    .forEach((ap) => {
      items.push({
        id: `AP-${ap.id}`,
        category: 'Yêu cầu phê duyệt',
        severity: 'Cần duyệt',
        title: `Chờ duyệt: ${ap.title}`,
        detail: `${ap.requesterName || 'Nhân viên'} · Giá trị: ${Number(ap.amountVnd || 0).toLocaleString()}đ`,
        targetTab: 'manager_ops',
        createdAt: ap.createdAt || new Date().toISOString(),
      });
    });

  loadSupplierPOs().forEach((po) => {
    items.push({
      id: `SUP-${po.id}-${po.status}`,
      category: 'Thông báo nhà cung cấp',
      severity: po.status === 'Chờ NCC xác nhận' ? 'Thông tin' : 'Cập nhật',
      title: `${po.tenNCC}: Đơn ${po.id} (${po.status})`,
      detail: `Ngày giao dự kiến: ${po.expectedDeliveryDate} · Tổng: ${Number(po.totalAmount || 0).toLocaleString()}đ`,
      targetTab: 'supply_chain',
      createdAt: po.createdAt,
    });
  });

  loadRecalls()
    .filter((rc) => rc.status !== 'Hoàn tất')
    .forEach((rc) => {
      items.push({
        id: `REC-${rc.id}`,
        category: 'Cảnh báo tồn kho',
        severity: 'Khẩn cấp',
        title: `Thu hồi lô ${rc.lotCode}: ${rc.productName}`,
        detail: rc.manufacturerNotice,
        targetTab: 'supply_chain',
        createdAt: rc.createdAt,
      });
    });

  const incidents = loadStoreIncidents().filter((inc) => inc.status !== 'Đã khắc phục');
  if (incidents.length > 0 || (products || []).length > 0) {
    items.push({
      id: `INVCHK-${new Date().toISOString().slice(0, 10)}`,
      category: 'Nhắc lịch kiểm kê',
      severity: 'Nhắc lịch',
      title: 'Nhắc lịch kiểm kê định kỳ nhóm Hàng Tươi Sống & Đông Lạnh',
      detail: `Còn ${incidents.length} sự cố tồn đọng cần đối soát số lượng thực tế trước 21:00 hôm nay.`,
      targetTab: 'warehouse',
      createdAt: new Date().toISOString(),
    });
  }

  return items
    .filter((it) => !dismissedSet.has(it.id))
    .map((it) => ({ ...it, isRead: readSet.has(it.id) }));
}
