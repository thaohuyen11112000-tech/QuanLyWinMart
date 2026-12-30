import { loadMovementLedgerLocal, saveMovementLedgerLocal } from './ledgerStorage.js';

export { INVENTORY_LEDGER_UPDATED_EVENT } from './ledgerStorage.js';

const LOT_STORE_KEY = 'winmart_inventory_lots_v1';
const LOT_UPDATED_EVENT = 'winmart:inventory-lots-updated';

export const UNIT_CONVERSION_PRESETS = [
  { label: 'Đơn vị bán lẻ (x1)', factor: 1, unitName: '' },
  { label: 'Lốc 4 (x4)', factor: 4, unitName: 'Lốc 4' },
  { label: 'Lốc 6 (x6)', factor: 6, unitName: 'Lốc 6' },
  { label: 'Hộp 12 (x12)', factor: 12, unitName: 'Hộp 12' },
  { label: 'Thùng 24 (x24)', factor: 24, unitName: 'Thùng 24' },
  { label: 'Thùng 30 (x30)', factor: 30, unitName: 'Thùng 30' },
];

export const STORE_LOCATIONS = ['Kho lưu trữ (Kho sau)', 'Quầy trưng bày (Kệ bán)', 'Khu hàng cận date'];

const MOVEMENT_TYPE_LABELS = {
  IMPORT: 'Nhập kho',
  SALE: 'Xuất bán',
  SALE_RETURN: 'Hoàn trả hủy đơn',
  DISPOSE: 'Xuất hủy / Hỏng',
  STOCKTAKE: 'Kiểm đếm thực tế',
  ADJUSTMENT: 'Điều chỉnh tồn',
  TRANSFER: 'Chuyển vị trí',
};

export const getMovementTypeLabel = (type) => MOVEMENT_TYPE_LABELS[String(type || '').toUpperCase()] || type || 'Khác';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const toIsoDate = (raw, fallbackDays = 180) => {
  if (raw && /^\d{4}-\d{2}-\d{2}/.test(String(raw).trim())) {
    return String(raw).trim().slice(0, 10);
  }
  const d = new Date();
  d.setDate(d.getDate() + fallbackDays);
  return d.toISOString().slice(0, 10);
};

const isExpiredDate = (isoDate) => {
  if (!isoDate) return false;
  const today = new Date().toISOString().slice(0, 10);
  return String(isoDate).slice(0, 10) < today;
};

const computeLotStatus = (expiresAt, qty) => {
  if (isExpiredDate(expiresAt)) return 'expired';
  if (Number(qty) <= 0) return 'depleted';
  return 'active';
};

export function loadLotStoreMap() {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(LOT_STORE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLotStoreMap(map) {
  if (typeof window === 'undefined') return map;
  try {
    window.localStorage.setItem(LOT_STORE_KEY, JSON.stringify(map || {}));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(LOT_UPDATED_EVENT, { detail: map }));
  return map;
}

export function subscribeInventoryLedger(callback) {
  if (typeof window === 'undefined' || typeof callback !== 'function') return () => {};
  const handler = () => callback();
  window.addEventListener('winmart:inventory-ledger-updated', handler);
  window.addEventListener(LOT_UPDATED_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener('winmart:inventory-ledger-updated', handler);
    window.removeEventListener(LOT_UPDATED_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function getAllMovements(productCode = '') {
  const list = loadMovementLedgerLocal();
  const target = String(productCode || '').trim().toUpperCase();
  if (!target) return list;
  return list.filter((m) => String(m.product_code || '').trim().toUpperCase() === target);
}

export function appendMovements(newEntries = []) {
  if (!Array.isArray(newEntries) || newEntries.length === 0) return loadMovementLedgerLocal();
  const current = loadMovementLedgerLocal();
  const next = [...newEntries, ...current].slice(0, 500);
  saveMovementLedgerLocal(next);
  return next;
}

const shiftDaysIso = (baseIso, offsetDays) => {
  const d = baseIso ? new Date(String(baseIso).slice(0, 10)) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};

function buildBaselineLot(product) {
  const maSP = String(pick(product, 'MaSP', 'masp') ?? '').trim().toUpperCase();
  const qty = Math.max(0, Number(pick(product, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0));
  const hsd = toIsoDate(pick(product, 'HSD', 'hsd', 'HanSuDung'), 180);
  const receivedAt = toIsoDate(pick(product, 'NgayNhap', 'ngaynhap', 'received_at'), -7);
  const mfgDate = toIsoDate(pick(product, 'NgaySanXuat', 'ngaysanxuat', 'mfg_date'), -30);
  const computedMfg = mfgDate > hsd ? shiftDaysIso(hsd, -90) : mfgDate;
  return {
    lot_code: `LOT-${maSP}-01`,
    product_code: maSP,
    product_name: String(pick(product, 'TenSP', 'tensp') ?? maSP),
    category_code: String(pick(product, 'MaLoai', 'maloai') ?? ''),
    brand_line: String(pick(product, 'TenLoai', 'tenloai') ?? 'WinMart Standard'),
    unit: String(pick(product, 'DonVi', 'donvi') ?? 'SP'),
    initial_qty: Math.max(qty, Number(pick(product, 'InitialQty', 'initial_qty') ?? qty)),
    quantity_on_hand: qty,
    cost_price: Number(pick(product, 'GiaNhap', 'gianhap') ?? 0),
    sale_price: Number(pick(product, 'GiaBan', 'giaban') ?? 0),
    mfg_date: computedMfg,
    received_at: receivedAt > hsd ? shiftDaysIso(hsd, -14) : receivedAt,
    expires_at: hsd,
    location: qty > 0 ? 'Quầy trưng bày (Kệ bán)' : 'Kho lưu trữ (Kho sau)',
    status: computeLotStatus(hsd, qty),
  };
}

export function getLotsForProduct(product, lotMap = null) {
  const maSP = String(pick(product, 'MaSP', 'masp') ?? '').trim().toUpperCase();
  if (!maSP) return [];
  const map = lotMap || loadLotStoreMap();
  const stored = Array.isArray(map[maSP]) ? map[maSP] : null;
  const currentQty = Math.max(0, Number(pick(product, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0));

  if (!stored || stored.length === 0) {
    return [buildBaselineLot(product)];
  }

  const sumLots = stored.reduce((s, l) => s + Math.max(0, Number(l.quantity_on_hand || 0)), 0);
  // Giữ tổng các lô khớp với tồn hiện tại của sản phẩm nếu tồn đã bị sửa ngoài lot map
  let normalizedLots = stored.map((l) => {
    const qtyHand = Math.max(0, Number(l.quantity_on_hand || 0));
    const initQty = Math.max(qtyHand, Number(l.initial_qty || qtyHand));
    return {
      ...l,
      product_code: maSP,
      product_name: String(pick(product, 'TenSP', 'tensp') ?? l.product_name ?? maSP),
      unit: String(pick(product, 'DonVi', 'donvi') ?? l.unit ?? 'SP'),
      cost_price: Number(pick(product, 'GiaNhap', 'gianhap') ?? l.cost_price ?? 0),
      sale_price: Number(pick(product, 'GiaBan', 'giaban') ?? l.sale_price ?? 0),
      initial_qty: initQty,
      mfg_date: l.mfg_date || shiftDaysIso(l.expires_at, -90),
      received_at: l.received_at || shiftDaysIso(l.expires_at, -14),
      status: computeLotStatus(l.expires_at, qtyHand),
    };
  });

  if (sumLots !== currentQty) {
    const diff = currentQty - sumLots;
    const targetIdx = 0;
    const adjustedQty = Math.max(0, Number(normalizedLots[targetIdx].quantity_on_hand || 0) + diff);
    normalizedLots[targetIdx] = {
      ...normalizedLots[targetIdx],
      quantity_on_hand: adjustedQty,
      status: computeLotStatus(normalizedLots[targetIdx].expires_at, adjustedQty),
    };
  }

  return normalizedLots.sort((a, b) => String(a.expires_at || '').localeCompare(String(b.expires_at || '')));
}

export function getAllLotsFromProducts(products = []) {
  const lotMap = loadLotStoreMap();
  const all = [];
  (Array.isArray(products) ? products : []).forEach((p, idx) => {
    const pLots = getLotsForProduct(p, lotMap);
    pLots.forEach((lot, lIdx) => {
      all.push({
        id: `${lot.lot_code}-${idx}-${lIdx}`,
        ...lot,
      });
    });
  });
  return all.sort((a, b) => {
    const cmp = String(a.expires_at || '').localeCompare(String(b.expires_at || ''));
    if (cmp !== 0) return cmp;
    return String(a.product_code || '').localeCompare(String(b.product_code || ''), 'vi', { numeric: true });
  });
}

function makeMovementCode(prefix = 'MV') {
  return `${prefix}${new Date().toISOString().replace(/\D/g, '').slice(2, 14)}${String(Math.floor(Math.random() * 900) + 100)}`;
}

export function applyStockMovementToLedger({
  product,
  movementType,
  rawQty = 0,
  countedQty = null,
  unitFactor = 1,
  inputUnit = '',
  lotCode = '',
  mfgDate = '',
  receivedAt = '',
  expiresAt = '',
  locationFrom = '',
  locationTo = '',
  reason = '',
  refCode = '',
  actor = {},
}) {
  const maSP = String(pick(product, 'MaSP', 'masp') ?? '').trim().toUpperCase();
  if (!maSP) throw new Error('Thiếu mã sản phẩm để ghi nhận biến động kho.');
  const pname = String(pick(product, 'TenSP', 'tensp') ?? maSP);
  const baseUnit = String(pick(product, 'DonVi', 'donvi') ?? 'SP');
  const mtype = String(movementType || 'ADJUSTMENT').toUpperCase();
  const factor = Math.max(1, Math.trunc(Number(unitFactor) || 1));

  const lotMap = loadLotStoreMap();
  let lots = getLotsForProduct(product, lotMap).map((l) => ({ ...l }));
  const qtyBefore = lots.reduce((s, l) => s + Math.max(0, Number(l.quantity_on_hand || 0)), 0);

  let delta = 0;
  if (mtype === 'STOCKTAKE') {
    const targetCount = Math.trunc(Number(countedQty));
    if (!Number.isFinite(targetCount) || targetCount < 0) {
      throw new Error('Số lượng đếm thực tế không được âm.');
    }
    delta = targetCount * factor - qtyBefore;
  } else if (mtype === 'TRANSFER') {
    const transferQty = Math.trunc(Math.abs(Number(rawQty) || 0)) * factor;
    if (transferQty <= 0) {
      throw new Error('Số lượng chuyển vị trí phải lớn hơn 0.');
    }
    const sourceLoc = locationFrom || 'Kho lưu trữ (Kho sau)';
    const destLoc = locationTo || 'Quầy trưng bày (Kệ bán)';
    if (sourceLoc === destLoc) {
      throw new Error('Vị trí nguồn và vị trí đích phải khác nhau.');
    }
    const chosenLot = lots.find((l) => l.lot_code === lotCode && l.quantity_on_hand > 0) || lots.find((l) => l.quantity_on_hand > 0);
    if (!chosenLot) {
      throw new Error(`Sản phẩm ${maSP} hiện không còn tồn kho để chuyển vị trí.`);
    }
    const moveQty = Math.min(transferQty, Number(chosenLot.quantity_on_hand || 0));
    if (moveQty < chosenLot.quantity_on_hand) {
      chosenLot.quantity_on_hand -= moveQty;
      chosenLot.status = computeLotStatus(chosenLot.expires_at, chosenLot.quantity_on_hand);
      lots.push({
        ...chosenLot,
        lot_code: `${chosenLot.lot_code}-K`,
        quantity_on_hand: moveQty,
        location: destLoc,
        status: computeLotStatus(chosenLot.expires_at, moveQty),
      });
    } else {
      chosenLot.location = destLoc;
    }

    lotMap[maSP] = lots;
    saveLotStoreMap(lotMap);
    const movement = {
      movement_code: makeMovementCode('TR'),
      product_code: maSP,
      product_name: pname,
      lot_code: chosenLot.lot_code,
      expires_at: chosenLot.expires_at,
      movement_type: 'TRANSFER',
      qty_delta: 0,
      qty_before: qtyBefore,
      qty_after: qtyBefore,
      unit: inputUnit || baseUnit,
      unit_factor: factor,
      transfer_qty: moveQty,
      location_from: sourceLoc,
      location_to: destLoc,
      reason: reason || `Chuyển ${moveQty} ${baseUnit} từ ${sourceLoc} sang ${destLoc}`,
      ref_code: refCode || null,
      actor_code: actor?.MaNV || 'MANAGER',
      actor_name: actor?.HoTen || actor?.TenNhanVien || 'Cửa hàng trưởng',
      actor_role: actor?.ChucVu || 'Cửa hàng trưởng',
      created_at: new Date().toISOString(),
    };
    appendMovements([movement]);
    return {
      movement,
      nextLots: lots,
      nextStockQty: qtyBefore,
      nextHsd: lots.find((l) => l.quantity_on_hand > 0)?.expires_at || chosenLot.expires_at,
    };
  } else {
    const absScaled = Math.trunc(Math.abs(Number(rawQty) || 0)) * factor;
    if (mtype === 'IMPORT' || mtype === 'SALE_RETURN') {
      if (absScaled <= 0) throw new Error('Số lượng nhập/hoàn phải lớn hơn 0.');
      delta = absScaled;
    } else if (mtype === 'DISPOSE' || mtype === 'SALE') {
      if (absScaled <= 0) throw new Error('Số lượng xuất/hủy phải lớn hơn 0.');
      delta = -absScaled;
    } else {
      const signedScaled = Math.trunc(Number(rawQty) || 0) * factor;
      if (signedScaled === 0) throw new Error('Số lượng điều chỉnh phải khác 0.');
      delta = signedScaled;
    }
  }

  const qtyAfter = qtyBefore + delta;
  if (qtyAfter < 0) {
    throw new Error(`Không đủ tồn kho ${maSP} (hiện có ${qtyBefore}, yêu cầu giảm ${Math.abs(delta)}).`);
  }

  const leadLot = lots[0] || buildBaselineLot(product);
  const resolvedLotCode = (lotCode || '').trim() || (delta > 0 && expiresAt ? `LOT-${maSP}-${expiresAt.replace(/-/g, '').slice(2)}` : leadLot.lot_code);
  const resolvedHsd = toIsoDate(expiresAt || leadLot.expires_at, 180);
  const resolvedReceivedAt = toIsoDate(receivedAt || new Date().toISOString().slice(0, 10), 0);
  const resolvedMfgDate = mfgDate ? toIsoDate(mfgDate, -30) : shiftDaysIso(resolvedHsd, -90);
  const destLocation = locationTo || (mtype === 'IMPORT' ? 'Kho lưu trữ (Kho sau)' : leadLot.location);
  const allocatedLots = [];

  if (delta > 0) {
    const existingLot = lots.find(
      (l) => l.lot_code === resolvedLotCode && String(l.expires_at).slice(0, 10) === resolvedHsd
    );
    if (existingLot) {
      existingLot.quantity_on_hand += delta;
      existingLot.initial_qty = Math.max(Number(existingLot.initial_qty || 0) + delta, existingLot.quantity_on_hand);
      existingLot.mfg_date = existingLot.mfg_date || resolvedMfgDate;
      existingLot.received_at = existingLot.received_at || resolvedReceivedAt;
      existingLot.location = destLocation || existingLot.location;
      existingLot.status = computeLotStatus(existingLot.expires_at, existingLot.quantity_on_hand);
    } else {
      lots.push({
        lot_code: resolvedLotCode,
        product_code: maSP,
        product_name: pname,
        category_code: String(pick(product, 'MaLoai', 'maloai') ?? ''),
        brand_line: String(pick(product, 'TenLoai', 'tenloai') ?? 'WinMart Standard'),
        unit: baseUnit,
        initial_qty: delta,
        quantity_on_hand: delta,
        cost_price: Number(pick(product, 'GiaNhap', 'gianhap') ?? 0),
        sale_price: Number(pick(product, 'GiaBan', 'giaban') ?? 0),
        mfg_date: resolvedMfgDate,
        received_at: resolvedReceivedAt,
        expires_at: resolvedHsd,
        location: destLocation,
        status: computeLotStatus(resolvedHsd, delta),
      });
    }
  } else if (delta < 0) {
    // FEFO (First Expired, First Out): khi bán (SALE) bắt buộc bỏ qua lô đã hết hạn, chỉ trừ lô còn điều kiện bán có HSD gần nhất trước
    let rem = Math.abs(delta);
    const ordered = [...lots]
      .filter((l) => (mtype === 'SALE' ? !isExpiredDate(l.expires_at) : true))
      .sort((a, b) => {
        if (lotCode) {
          if (a.lot_code === lotCode && b.lot_code !== lotCode) return -1;
          if (b.lot_code === lotCode && a.lot_code !== lotCode) return 1;
        }
        return String(a.expires_at || '').localeCompare(String(b.expires_at || ''));
      });
    const sellableQty = ordered.reduce((s, l) => s + Math.max(0, Number(l.quantity_on_hand || 0)), 0);
    if (mtype === 'SALE' && sellableQty < rem) {
      throw new Error(`Lô còn hạn sử dụng của ${maSP} chỉ còn ${sellableQty} ${baseUnit} (các lô quá hạn bị khóa xuất bán theo quy trình WinMart).`);
    }
    for (const lot of ordered) {
      if (rem <= 0) break;
      const avail = Math.max(0, Number(lot.quantity_on_hand || 0));
      if (avail <= 0) continue;
      const take = Math.min(rem, avail);
      lot.quantity_on_hand = avail - take;
      lot.status = computeLotStatus(lot.expires_at, lot.quantity_on_hand);
      allocatedLots.push({ lot_code: lot.lot_code, expires_at: lot.expires_at, qty_taken: take });
      rem -= take;
    }
  }

  lots.sort((a, b) => String(a.expires_at || '').localeCompare(String(b.expires_at || '')));
  lotMap[maSP] = lots;
  saveLotStoreMap(lotMap);

  const activeNearestLot = lots.find((l) => Number(l.quantity_on_hand || 0) > 0) || lots[0];
  const movement = {
    movement_code: makeMovementCode('MV'),
    product_code: maSP,
    product_name: pname,
    lot_code: allocatedLots[0]?.lot_code || resolvedLotCode,
    allocated_lots: allocatedLots,
    expires_at: allocatedLots[0]?.expires_at || resolvedHsd,
    movement_type: mtype,
    qty_delta: delta,
    qty_before: qtyBefore,
    qty_after: qtyAfter,
    unit: inputUnit ? `${inputUnit} -> ${baseUnit}` : baseUnit,
    unit_factor: factor,
    location_from: locationFrom || (delta < 0 ? activeNearestLot?.location || 'Quầy trưng bày (Kệ bán)' : 'Nhà cung cấp / Ngoài kho'),
    location_to: locationTo || (delta > 0 ? destLocation : mtype === 'SALE' ? 'Khách hàng' : 'Xuất hủy'),
    reason: reason || getMovementTypeLabel(mtype),
    ref_code: refCode || null,
    actor_code: actor?.MaNV || 'SYSTEM',
    actor_name: actor?.HoTen || actor?.TenNhanVien || 'Hệ thống WinMart',
    actor_role: actor?.ChucVu || 'Nhân viên',
    created_at: new Date().toISOString(),
  };

  if (delta !== 0 || mtype === 'STOCKTAKE') {
    appendMovements([movement]);
  }

  return {
    movement,
    allocatedLots,
    nextLots: lots,
    nextStockQty: qtyAfter,
    nextHsd: activeNearestLot?.expires_at || resolvedHsd,
  };
}

export function recordDirectStockDelta({
  product,
  qtyBefore,
  qtyAfter,
  movementType = 'ADJUSTMENT',
  reason = 'Điều chỉnh tồn kho',
  refCode = '',
  actor = {},
}) {
  const beforeNum = Math.max(0, Math.trunc(Number(qtyBefore) || 0));
  const afterNum = Math.max(0, Math.trunc(Number(qtyAfter) || 0));
  if (beforeNum === afterNum) return null;
  return applyStockMovementToLedger({
    product: { ...product, SoLuongTonKho: beforeNum, SoLuongTon: beforeNum },
    movementType,
    countedQty: afterNum,
    rawQty: afterNum - beforeNum,
    reason,
    refCode,
    actor,
  });
}

export function recordSaleOrReturnBatch({
  items = [],
  productsList = [],
  isReturn = false,
  refCode = '',
  salesChannel = 'Tại quầy',
  actor = {},
}) {
  const byCode = new Map(
    (Array.isArray(productsList) ? productsList : []).map((p) => [
      String(pick(p, 'MaSP', 'masp') ?? '').trim().toUpperCase(),
      p,
    ])
  );
  const results = [];
  items.forEach((it) => {
    const code = String(pick(it, 'MaSP', 'masp', 'product_code') ?? '').trim().toUpperCase();
    const qty = Math.trunc(Math.abs(Number(pick(it, 'SoLuong', 'soluong', 'qty') ?? 0)));
    const prod = byCode.get(code);
    if (!code || !qty || !prod) return;
    try {
      const res = applyStockMovementToLedger({
        product: prod,
        movementType: isReturn ? 'SALE_RETURN' : 'SALE',
        rawQty: qty,
        locationFrom: isReturn ? `Khách hàng (${salesChannel})` : 'Quầy trưng bày (Kệ bán)',
        locationTo: isReturn ? 'Kho lưu trữ (Kho sau)' : `Khách hàng (${salesChannel})`,
        reason: isReturn ? `Hoàn tồn hủy hóa đơn ${refCode}` : `Xuất bán hóa đơn ${refCode}`,
        refCode,
        actor,
      });
      results.push(res);
    } catch {
      // Bỏ qua nếu tồn cục bộ lệch nhỏ để không chặn giao dịch thanh toán chính
    }
  });
  return results;
}
