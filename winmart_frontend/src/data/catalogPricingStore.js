import { CATALOG_IMAGE_PRODUCTS } from './catalogImages.js';

export const PRICING_STORAGE_KEY = 'winmart_catalog_pricing_v1';
export const PRICING_UPDATED_EVENT = 'winmart:pricing-updated';

export const CATEGORY_DEFAULTS = {
  'Đồ uống': { GiaBan: 18000, DonVi: 'Chai', SoLuongTonKho: 30 },
  'Sữa & chế phẩm': { GiaBan: 34000, DonVi: 'Lốc', SoLuongTonKho: 25 },
  'Bánh kẹo & ăn vặt': { GiaBan: 24000, DonVi: 'Gói', SoLuongTonKho: 35 },
  'Thực phẩm khô': { GiaBan: 22000, DonVi: 'Gói', SoLuongTonKho: 40 },
  'Thịt, cá & hải sản': { GiaBan: 85000, DonVi: 'Khay', SoLuongTonKho: 15 },
  'Rau củ & trái cây': { GiaBan: 25000, DonVi: 'Gói', SoLuongTonKho: 25 },
  'Chăm sóc nhà cửa': { GiaBan: 65000, DonVi: 'Chai', SoLuongTonKho: 20 },
  'Chăm sóc cá nhân': { GiaBan: 55000, DonVi: 'Chai', SoLuongTonKho: 20 },
  Khác: { GiaBan: 29000, DonVi: 'SP', SoLuongTonKho: 15 },
};

// Giá/đơn vị/tồn kho cụ thể cho các mã/tên file catalog dễ bị thiếu (đặc biệt nhóm bánh kẹo & catalog extras)
export const CATALOG_SEED_OVERRIDES = {
  'banh-cracker-dinh-duong-afc-vi-lua-mi-hop-200g.jpg': { GiaBan: 32000, DonVi: 'Hộp', SoLuongTonKho: 24 },
  'banh-custas-kem-trung-orion-hop-276g.jpg': { GiaBan: 48000, DonVi: 'Hộp', SoLuongTonKho: 20 },
  'banh-dau-hoang-gia.jpg': { GiaBan: 28000, DonVi: 'Hộp', SoLuongTonKho: 18 },
  'banh-dau-xanh-hoang-gia-chinh-dao-truong-tho-200g.jpg': { GiaBan: 38000, DonVi: 'Hộp', SoLuongTonKho: 16 },
  'banh-gao-ngot-vi-pho-mai-bap-one-one-goi-118g.jpg': { GiaBan: 21000, DonVi: 'Gói', SoLuongTonKho: 30 },
  'banh-gao-nhat-ichi-vi-mat-ong-kameda-goi-180g.jpg': { GiaBan: 36000, DonVi: 'Gói', SoLuongTonKho: 22 },
};

const normalizeKey = (value) => String(value || '').trim().toLowerCase();
export const normalizeMaSP = (value) => String(value || '').trim().toUpperCase();

const parseFiniteNumber = (val) => {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

const sanitizePrice = (val, fallback = 0) => {
  const num = parseFiniteNumber(val);
  if (num === null || num < 0) return fallback;
  return Math.round(num);
};

const sanitizeStock = (val, fallback = 0) => {
  const num = parseFiniteNumber(val);
  if (num === null || num < 0) return fallback;
  return Math.floor(num);
};

const sanitizeUnit = (val, fallback = 'SP') => {
  const str = String(val ?? '').trim();
  return str || fallback;
};

export const getCatalogItemKey = (item) =>
  normalizeKey(
    item?.fileName ||
      String(item?.HinhAnh || item?.hinhanh || '').split('/').pop() ||
      item?.MaSP ||
      item?.masp ||
      item?.TenSP ||
      item?.tensp
  );

const getDefaultsForItem = (item) => {
  const fileKey = getCatalogItemKey(item);
  const byFile = CATALOG_SEED_OVERRIDES[fileKey];
  const byCat = CATEGORY_DEFAULTS[item?.TenLoai || item?.tenloai] || CATEGORY_DEFAULTS.Khác;
  return {
    GiaBan: byFile?.GiaBan ?? byCat.GiaBan,
    DonVi: byFile?.DonVi ?? byCat.DonVi,
    SoLuongTonKho: byFile?.SoLuongTonKho ?? byCat.SoLuongTonKho,
  };
};

export const readSavedPricingMap = () => {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(PRICING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const emitPricingUpdated = (map) => {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(PRICING_UPDATED_EVENT, { detail: map }));
  } catch {
    // Bỏ qua nếu môi trường không hỗ trợ CustomEvent
  }
};

export const writeSavedPricingMap = (map, { silent = false } = {}) => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PRICING_STORAGE_KEY, JSON.stringify(map));
    if (!silent) emitPricingUpdated(map);
  } catch {
    // Bỏ qua nếu vượt quota hoặc bị chặn storage
  }
};

const findSavedEntry = (saved, item) => {
  const key = getCatalogItemKey(item);
  const codeKey = normalizeKey(normalizeMaSP(item?.MaSP ?? item?.masp));
  if (key && saved[key]) return saved[key];
  if (codeKey && saved[codeKey]) return saved[codeKey];

  // Fallback quét theo MaSP chuẩn hóa nếu map lưu bằng key khác
  const targetCode = normalizeMaSP(item?.MaSP ?? item?.masp);
  if (!targetCode) return null;
  for (const val of Object.values(saved)) {
    if (val && normalizeMaSP(val.MaSP) === targetCode) return val;
  }
  return null;
};

/**
 * Đồng bộ bảng giá & tồn kho theo CATALOG_IMAGE_PRODUCTS:
 * - Luôn đảm bảo GiaBan > 0 và SoLuongTonKho >= 0 (dùng seed/category default nếu thiếu hoặc 0).
 * - Chuẩn hóa MaSP bằng trim().toUpperCase().
 */
export const syncPricingRowsWithCatalog = (
  catalog = CATALOG_IMAGE_PRODUCTS,
  { persist = true } = {}
) => {
  const saved = readSavedPricingMap();
  const nextMap = {};
  const now = new Date().toISOString();

  const rows = (Array.isArray(catalog) ? catalog : []).map((item, idx) => {
    const maSP = normalizeMaSP(item?.MaSP ?? item?.masp) || `SP${String(idx + 1).padStart(3, '0')}`;
    const key = getCatalogItemKey(item) || normalizeKey(maSP);
    const defaults = getDefaultsForItem({ ...item, MaSP: maSP });
    const prev = findSavedEntry(saved, { ...item, MaSP: maSP });

    const tenSP = String(prev?.TenSP ?? item?.TenSP ?? item?.tensp ?? key).trim();
    const donVi = sanitizeUnit(prev?.DonVi ?? item?.DonVi ?? item?.donvi, defaults.DonVi);

    const prevPrice = parseFiniteNumber(prev?.GiaBan);
    const itemPrice = parseFiniteNumber(item?.GiaBan ?? item?.giaban);
    const giaBan =
      prevPrice !== null && prevPrice > 0
        ? Math.round(prevPrice)
        : itemPrice !== null && itemPrice > 0
        ? Math.round(itemPrice)
        : defaults.GiaBan;

    const prevStock = parseFiniteNumber(prev?.SoLuongTonKho ?? prev?.SoLuongTon);
    const itemStock = parseFiniteNumber(
      item?.SoLuongTonKho ?? item?.soluongtonkho ?? item?.SoLuongTon
    );
    const soLuongTonKho =
      prevStock !== null && prevStock > 0
        ? Math.floor(prevStock)
        : itemStock !== null && itemStock > 0
        ? Math.floor(itemStock)
        : defaults.SoLuongTonKho;

    const entry = {
      MaSP: maSP,
      TenSP: tenSP,
      DonVi: donVi,
      GiaBan: giaBan,
      SoLuongTonKho: soLuongTonKho,
      SoLuongTon: soLuongTonKho,
      updatedAt: prev?.updatedAt || now,
    };
    nextMap[key] = entry;

    return {
      key,
      MaSP: maSP,
      fileName: item?.fileName || String(item?.HinhAnh || '').split('/').pop() || key,
      HinhAnh: item?.HinhAnh || `/images/products/${key}`,
      TenLoai: item?.TenLoai || item?.tenloai || 'Khác',
      TenSP: tenSP,
      DonVi: donVi,
      GiaBan: giaBan,
      SoLuongTonKho: soLuongTonKho,
      SoLuongTon: soLuongTonKho,
      isNewFromCatalog: !prev,
    };
  });

  if (persist) {
    writeSavedPricingMap(nextMap);
  }
  return rows;
};

export const savePricingRows = (rows) => {
  const nextMap = {};
  const now = new Date().toISOString();
  (Array.isArray(rows) ? rows : []).forEach((r) => {
    const maSP = normalizeMaSP(r?.MaSP ?? r?.masp);
    const key = getCatalogItemKey(r) || normalizeKey(r?.key || maSP);
    if (!key) return;
    const stock = sanitizeStock(r?.SoLuongTonKho ?? r?.SoLuongTon, 0);
    nextMap[key] = {
      MaSP: maSP,
      TenSP: String(r?.TenSP ?? key).trim(),
      DonVi: sanitizeUnit(r?.DonVi, 'SP'),
      GiaBan: sanitizePrice(r?.GiaBan, 0),
      SoLuongTonKho: stock,
      SoLuongTon: stock,
      updatedAt: now,
    };
  });
  writeSavedPricingMap(nextMap);
  return nextMap;
};

export const resetPricingMap = (catalog = CATALOG_IMAGE_PRODUCTS) => {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(PRICING_STORAGE_KEY);
  }
  return syncPricingRowsWithCatalog(catalog, { persist: true });
};

export const exportPricingJson = (rows, catalog = CATALOG_IMAGE_PRODUCTS) => {
  const sourceRows =
    Array.isArray(rows) && rows.length > 0
      ? rows
      : syncPricingRowsWithCatalog(catalog, { persist: false });

  const items = {};
  sourceRows.forEach((r) => {
    const key = r.fileName || r.key || r.MaSP;
    const stock = sanitizeStock(r.SoLuongTonKho ?? r.SoLuongTon, 0);
    items[key] = {
      MaSP: normalizeMaSP(r.MaSP),
      TenSP: r.TenSP,
      TenLoai: r.TenLoai,
      DonVi: sanitizeUnit(r.DonVi, 'SP'),
      GiaBan: sanitizePrice(r.GiaBan, 0),
      SoLuongTonKho: stock,
    };
  });

  return JSON.stringify(
    {
      schema: 'winmart.catalog.pricing.v1',
      exportedAt: new Date().toISOString(),
      totalItems: Object.keys(items).length,
      items,
    },
    null,
    2
  );
};

export const importPricingJson = (rawJson, catalog = CATALOG_IMAGE_PRODUCTS) => {
  const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('File JSON không hợp lệ.');
  }

  const rawEntries = [];
  if (Array.isArray(parsed)) {
    parsed.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const key = getCatalogItemKey(item);
      if (key) rawEntries.push([key, item]);
    });
  } else {
    const container =
      parsed.items && typeof parsed.items === 'object' && !Array.isArray(parsed.items)
        ? parsed.items
        : parsed;

    Object.entries(container).forEach(([k, val]) => {
      if (!val || typeof val !== 'object') return;
      rawEntries.push([normalizeKey(k), val]);
    });
  }

  if (rawEntries.length === 0) {
    throw new Error('Không tìm thấy dữ liệu giá/tồn kho hợp lệ trong JSON.');
  }

  const incomingByKey = new Map();
  rawEntries.forEach(([k, val]) => {
    const stock = sanitizeStock(val.SoLuongTonKho ?? val.SoLuongTon, 0);
    incomingByKey.set(k, {
      MaSP: normalizeMaSP(val.MaSP),
      TenSP: val.TenSP ? String(val.TenSP).trim() : undefined,
      DonVi: val.DonVi ? sanitizeUnit(val.DonVi) : undefined,
      GiaBan: sanitizePrice(val.GiaBan, 0),
      SoLuongTonKho: stock,
      SoLuongTon: stock,
      updatedAt: new Date().toISOString(),
    });
  });

  const catalogList = Array.isArray(catalog) ? catalog : [];
  const nextMap = {};
  let matchedCount = 0;

  catalogList.forEach((item, idx) => {
    const maSP = normalizeMaSP(item?.MaSP) || `SP${String(idx + 1).padStart(3, '0')}`;
    const key = getCatalogItemKey(item) || `sp-${idx}`;
    const codeKey = normalizeKey(maSP);
    const defaults = getDefaultsForItem({ ...item, MaSP: maSP });
    const hit = incomingByKey.get(key) || (codeKey ? incomingByKey.get(codeKey) : null);

    if (hit) matchedCount += 1;

    const giaBan = hit && hit.GiaBan > 0 ? hit.GiaBan : defaults.GiaBan;
    const stock = hit && hit.SoLuongTonKho > 0 ? hit.SoLuongTonKho : defaults.SoLuongTonKho;

    nextMap[key] = {
      MaSP: maSP,
      TenSP: hit?.TenSP || String(item?.TenSP || key).trim(),
      DonVi: hit?.DonVi || sanitizeUnit(item?.DonVi, defaults.DonVi),
      GiaBan: giaBan,
      SoLuongTonKho: stock,
      SoLuongTon: stock,
      updatedAt: hit?.updatedAt || new Date().toISOString(),
    };
  });

  writeSavedPricingMap(nextMap);
  const rows = syncPricingRowsWithCatalog(catalogList, { persist: false });

  return {
    rows,
    matchedCount,
    totalCatalog: catalogList.length,
    ignoredCount: Math.max(0, rawEntries.length - matchedCount),
  };
};

/**
 * Luôn đảm bảo item có MaSP chuẩn hóa, GiaBan > 0 và SoLuongTonKho/SoLuongTon hợp lệ
 * (ưu tiên giá/tồn thật > localStorage > seed/default theo danh mục).
 */
export const applyStoredPricingFallback = (item) => {
  if (!item || typeof item !== 'object') return item;

  const maSP = normalizeMaSP(item?.MaSP ?? item?.masp);
  const saved = readSavedPricingMap();
  const entry = findSavedEntry(saved, { ...item, MaSP: maSP });
  const defaults = getDefaultsForItem({ ...item, MaSP: maSP });

  const currentPrice = parseFiniteNumber(item?.GiaBan ?? item?.giaban) ?? 0;
  const savedPrice = parseFiniteNumber(entry?.GiaBan) ?? 0;
  const resolvedPrice =
    currentPrice > 0 ? currentPrice : savedPrice > 0 ? savedPrice : defaults.GiaBan;

  const currentStock =
    parseFiniteNumber(item?.SoLuongTonKho ?? item?.soluongtonkho ?? item?.SoLuongTon) ?? 0;
  const savedStock = parseFiniteNumber(entry?.SoLuongTonKho ?? entry?.SoLuongTon) ?? 0;
  const resolvedStock =
    currentStock > 0 ? currentStock : savedStock > 0 ? savedStock : defaults.SoLuongTonKho;

  const resolvedUnit = sanitizeUnit(
    item?.DonVi ?? item?.donvi ?? entry?.DonVi,
    defaults.DonVi
  );

  return {
    ...item,
    MaSP: maSP || item?.MaSP,
    DonVi: resolvedUnit,
    GiaBan: Math.round(resolvedPrice),
    SoLuongTonKho: Math.floor(resolvedStock),
    SoLuongTon: Math.floor(resolvedStock),
  };
};