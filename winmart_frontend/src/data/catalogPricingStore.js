import { CATALOG_IMAGE_PRODUCTS } from './catalogImages.js';

export const PRICING_STORAGE_KEY = 'winmart_catalog_pricing_v1';
export const PRICING_UPDATED_EVENT = 'winmart:pricing-updated';

const CATEGORY_DEFAULTS = {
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

const normalizeKey = (value) => String(value || '').trim().toLowerCase();

const sanitizePrice = (val, fallback = 0) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
};

const sanitizeStock = (val, fallback = 0) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.floor(num);
};

const sanitizeUnit = (val, fallback = 'SP') => {
  const str = String(val ?? '').trim();
  return str || fallback;
};

export const getCatalogItemKey = (item) =>
  normalizeKey(
    item?.fileName ||
      String(item?.HinhAnh || '').split('/').pop() ||
      item?.MaSP ||
      item?.TenSP
  );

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

/**
 * Đồng bộ bảng giá & tồn kho theo danh sách catalog hiện tại:
 * - Thêm dòng mới cho SP vừa xuất hiện trong catalog.
 * - Loại bỏ các key không còn nằm trong catalog.
 */
export const syncPricingRowsWithCatalog = (
  catalog = CATALOG_IMAGE_PRODUCTS,
  { persist = true } = {}
) => {
  const saved = readSavedPricingMap();
  const nextMap = {};

  const rows = (Array.isArray(catalog) ? catalog : []).map((item, idx) => {
    const key = getCatalogItemKey(item) || `sp-${idx}`;
    const defaults = CATEGORY_DEFAULTS[item?.TenLoai] || CATEGORY_DEFAULTS.Khác;
    const prev = saved[key] || saved[normalizeKey(item?.MaSP)] || null;

    const tenSP = String(prev?.TenSP ?? item?.TenSP ?? key).trim();
    const donVi = sanitizeUnit(prev?.DonVi ?? item?.DonVi, defaults.DonVi);
    const giaBan =
      prev && prev.GiaBan !== undefined
        ? sanitizePrice(prev.GiaBan, defaults.GiaBan)
        : sanitizePrice(item?.GiaBan, 0) > 0
        ? sanitizePrice(item?.GiaBan, defaults.GiaBan)
        : defaults.GiaBan;
    const soLuongTonKho =
      prev && prev.SoLuongTonKho !== undefined
        ? sanitizeStock(prev.SoLuongTonKho, defaults.SoLuongTonKho)
        : sanitizeStock(item?.SoLuongTonKho ?? item?.SoLuongTon, 0) > 0
        ? sanitizeStock(item?.SoLuongTonKho ?? item?.SoLuongTon, defaults.SoLuongTonKho)
        : defaults.SoLuongTonKho;

    const entry = {
      TenSP: tenSP,
      DonVi: donVi,
      GiaBan: giaBan,
      SoLuongTonKho: soLuongTonKho,
      SoLuongTon: soLuongTonKho,
      updatedAt: prev?.updatedAt || new Date().toISOString(),
    };
    nextMap[key] = entry;

    return {
      key,
      MaSP: item?.MaSP || `SP${String(idx + 1).padStart(3, '0')}`,
      fileName: item?.fileName || String(item?.HinhAnh || '').split('/').pop() || key,
      HinhAnh: item?.HinhAnh || `/images/products/${key}`,
      TenLoai: item?.TenLoai || 'Khác',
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
    const key = getCatalogItemKey(r) || normalizeKey(r?.key);
    if (!key) return;
    const stock = sanitizeStock(r?.SoLuongTonKho ?? r?.SoLuongTon, 0);
    nextMap[key] = {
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

/**
 * Xuất JSON chuẩn để lưu file hoặc commit vào repo.
 */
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
      MaSP: r.MaSP,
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

/**
 * Nhập JSON từ file hoặc chuỗi:
 * - Hỗ trợ định dạng export ở trên ({ items: { ... } })
 * - Hỗ trợ map trực tiếp ({ 'file.jpg': { GiaBan, DonVi, SoLuongTonKho } })
 * - Hỗ trợ mảng ([ { fileName / MaSP, GiaBan, DonVi, SoLuongTonKho } ])
 * Tự động đồng bộ theo catalog hiện tại (bỏ SP không còn trong catalog, giữ SP mới).
 */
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
    const key = getCatalogItemKey(item) || `sp-${idx}`;
    const codeKey = normalizeKey(item?.MaSP);
    const defaults = CATEGORY_DEFAULTS[item?.TenLoai] || CATEGORY_DEFAULTS.Khác;
    const hit = incomingByKey.get(key) || (codeKey ? incomingByKey.get(codeKey) : null);

    if (hit) matchedCount += 1;

    const stock = hit ? hit.SoLuongTonKho : defaults.SoLuongTonKho;
    nextMap[key] = {
      TenSP: hit?.TenSP || String(item?.TenSP || key).trim(),
      DonVi: hit?.DonVi || sanitizeUnit(item?.DonVi, defaults.DonVi),
      GiaBan: hit ? hit.GiaBan : defaults.GiaBan,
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
 * Helper dùng cho trang nội bộ/POS/Store khi muốn áp dụng giá & tồn kho
 * đã lưu trong localStorage làm fallback khi API thiếu dữ liệu.
 */
export const applyStoredPricingFallback = (item) => {
  const saved = readSavedPricingMap();
  const key = getCatalogItemKey(item);
  const codeKey = normalizeKey(item?.MaSP);
  const entry = saved[key] || (codeKey ? saved[codeKey] : null);
  if (!entry) return item;

  const currentPrice = Number(item?.GiaBan ?? item?.giaban ?? 0);
  const currentStock = Number(
    item?.SoLuongTonKho ?? item?.soluongtonkho ?? item?.SoLuongTon ?? 0
  );

  return {
    ...item,
    DonVi: item?.DonVi || item?.donvi || entry.DonVi,
    GiaBan: currentPrice > 0 ? currentPrice : entry.GiaBan,
    SoLuongTonKho: currentStock > 0 ? currentStock : entry.SoLuongTonKho,
    SoLuongTon: currentStock > 0 ? currentStock : entry.SoLuongTonKho,
  };
};