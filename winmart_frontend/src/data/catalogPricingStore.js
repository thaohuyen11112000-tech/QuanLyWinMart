import { CATALOG_IMAGE_PRODUCTS, getProductImageSrc, handleProductImageError } from './catalogImages.js';
import { resolveCanonicalCategory } from '../utils/categoryCanonicalizer.js';

export { getProductImageSrc, handleProductImageError };

export const PRICING_STORAGE_KEY = 'winmart_catalog_pricing_v2';
export const PRICING_UPDATED_EVENT = 'winmart:pricing-updated';

export const CATEGORY_DEFAULTS = {
  'Đồ Uống - Giải Khát': { GiaBan: 18000, DonVi: 'Chai', SoLuongTonKho: 30 },
  'Đồ Uống Có Cồn': { GiaBan: 22000, DonVi: 'Lon', SoLuongTonKho: 36 },
  'Sữa & Chế Phẩm Sữa': { GiaBan: 34000, DonVi: 'Lốc', SoLuongTonKho: 25 },
  'Bánh Kẹo': { GiaBan: 24000, DonVi: 'Gói', SoLuongTonKho: 35 },
  'Mì - Thực Phẩm Ăn Liền': { GiaBan: 14000, DonVi: 'Gói', SoLuongTonKho: 50 },
  'Thực Phẩm Khô': { GiaBan: 32000, DonVi: 'Gói', SoLuongTonKho: 40 },
  'Thực Phẩm Chế Biến': { GiaBan: 55000, DonVi: 'Gói', SoLuongTonKho: 25 },
  'Thực Phẩm Đông Lạnh': { GiaBan: 62000, DonVi: 'Gói', SoLuongTonKho: 20 },
  'Gia Vị & Dầu Ăn': { GiaBan: 35000, DonVi: 'Chai', SoLuongTonKho: 30 },
  'Thịt - Cá - Hải Sản': { GiaBan: 85000, DonVi: 'Khay', SoLuongTonKho: 15 },
  'Rau - Củ - Trái Cây': { GiaBan: 25000, DonVi: 'Gói', SoLuongTonKho: 25 },
  'Hóa Phẩm - Tẩy Rửa': { GiaBan: 65000, DonVi: 'Chai', SoLuongTonKho: 20 },
  'Chăm Sóc Cá Nhân': { GiaBan: 55000, DonVi: 'Chai', SoLuongTonKho: 20 },
  'Đồ Dùng Gia Đình': { GiaBan: 45000, DonVi: 'SP', SoLuongTonKho: 20 },
  Khác: { GiaBan: 29000, DonVi: 'SP', SoLuongTonKho: 15 },
};

export const CATEGORY_ALIASES = {
  'banh keo': 'Bánh Kẹo',
  'banh keo & an vat': 'Bánh Kẹo',
  'banh keo & do an vat': 'Bánh Kẹo',
  'do uong': 'Đồ Uống - Giải Khát',
  'do uong - giai khat': 'Đồ Uống - Giải Khát',
  'do uong co con': 'Đồ Uống Có Cồn',
  'sua & che pham': 'Sữa & Chế Phẩm Sữa',
  'sua & che pham sua': 'Sữa & Chế Phẩm Sữa',
  'mi - thuc pham an lien': 'Mì - Thực Phẩm Ăn Liền',
  'mi an lien & do kho': 'Mì - Thực Phẩm Ăn Liền',
  'thuc pham kho': 'Thực Phẩm Khô',
  'thuc pham che bien': 'Thực Phẩm Chế Biến',
  'thuc pham dong lanh': 'Thực Phẩm Đông Lạnh',
  'gia vi': 'Gia Vị & Dầu Ăn',
  'gia vi & dau an': 'Gia Vị & Dầu Ăn',
  'gia vi & nuoc cham': 'Gia Vị & Dầu Ăn',
  'thit, ca & hai san': 'Thịt - Cá - Hải Sản',
  'thit - ca - hai san': 'Thịt - Cá - Hải Sản',
  'rau cu & trai cay': 'Rau - Củ - Trái Cây',
  'rau - cu - trai cay': 'Rau - Củ - Trái Cây',
  'cham soc nha cua': 'Hóa Phẩm - Tẩy Rửa',
  'hoa pham - tay rua': 'Hóa Phẩm - Tẩy Rửa',
  'giat tay & ve sinh nha cua': 'Hóa Phẩm - Tẩy Rửa',
  'cham soc ca nhan': 'Chăm Sóc Cá Nhân',
  'do dung gia dinh': 'Đồ Dùng Gia Đình',
  khac: 'Khác',
};

export const CATALOG_SEED_OVERRIDES = {
  'banh-cracker-dinh-duong-afc-vi-lua-mi-hop-200g.png': {
    GiaBan: 32000,
    DonVi: 'Hộp',
    SoLuongTonKho: 24,
    TenLoai: 'Bánh Kẹo',
  },
  'banh-custas-kem-trung-orion-hop-276g.png': {
    GiaBan: 48000,
    DonVi: 'Hộp',
    SoLuongTonKho: 20,
    TenLoai: 'Bánh Kẹo',
  },
  'banh-dau-hoang-gia.jpg': {
    GiaBan: 28000,
    DonVi: 'Hộp',
    SoLuongTonKho: 18,
    TenLoai: 'Bánh Kẹo',
  },
  'banh-dau-xanh-hoang-gia-chinh-dao-truong-tho-200g.jpg': {
    GiaBan: 38000,
    DonVi: 'Hộp',
    SoLuongTonKho: 16,
    TenLoai: 'Bánh Kẹo',
  },
  'banh-gao-ngot-vi-pho-mai-bap-one-one-goi-118g.jpg': {
    GiaBan: 21000,
    DonVi: 'Gói',
    SoLuongTonKho: 30,
    TenLoai: 'Bánh Kẹo',
  },
  'banh-gao-nhat-ichi-vi-mat-ong-kameda-goi-180g.jpg': {
    GiaBan: 36000,
    DonVi: 'Gói',
    SoLuongTonKho: 22,
    TenLoai: 'Bánh Kẹo',
  },
};

const stripAccentsLower = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const normalizeMaSP = (value) => String(value ?? '').trim().toUpperCase();

export const normalizeCategoryName = (rawCategory, productName = '', storageGroup = '') =>
  resolveCanonicalCategory(rawCategory, productName, storageGroup);

const normalizeKey = (value) => stripAccentsLower(value);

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
  const category = normalizeCategoryName(
    byFile?.TenLoai ?? item?.TenLoai ?? item?.tenloai ?? 'Khác'
  );
  const byCat = CATEGORY_DEFAULTS[category] || CATEGORY_DEFAULTS.Khác;
  return {
    TenLoai: category,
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
    // ignore
  }
};

export const writeSavedPricingMap = (map, { silent = false } = {}) => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PRICING_STORAGE_KEY, JSON.stringify(map));
    if (!silent) emitPricingUpdated(map);
  } catch {
    // ignore
  }
};

const findSavedEntry = (saved, item) => {
  const key = getCatalogItemKey(item);
  const maSP = normalizeMaSP(item?.MaSP ?? item?.masp);
  const codeKey = normalizeKey(maSP);
  if (key && saved[key]) return saved[key];
  if (codeKey && saved[codeKey]) return saved[codeKey];

  if (!maSP) return null;
  for (const val of Object.values(saved)) {
    if (val && normalizeMaSP(val.MaSP) === maSP) return val;
  }
  return null;
};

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
    const tenLoai = normalizeCategoryName(
      item?.TenLoai ?? item?.tenloai ?? prev?.TenLoai ?? defaults.TenLoai,
      tenSP,
      item?.NhomBaoQuan ?? item?.nhombaoquan ?? ''
    );
    const donVi = sanitizeUnit(prev?.DonVi ?? item?.DonVi ?? item?.donvi, defaults.DonVi);

    const prevPrice = parseFiniteNumber(prev?.GiaBan);
    const itemPrice = parseFiniteNumber(item?.GiaBan ?? item?.giaban);
    const giaBan =
      prevPrice !== null
        ? Math.max(0, Math.round(prevPrice))
        : itemPrice !== null && itemPrice > 0
        ? Math.round(itemPrice)
        : defaults.GiaBan;

    const prevStock = parseFiniteNumber(prev?.SoLuongTonKho ?? prev?.SoLuongTon);
    const itemStock = parseFiniteNumber(
      item?.SoLuongTonKho ?? item?.soluongtonkho ?? item?.SoLuongTon
    );
    const soLuongTonKho =
      prevStock !== null
        ? Math.max(0, Math.floor(prevStock))
        : itemStock !== null
        ? Math.max(0, Math.floor(itemStock))
        : defaults.SoLuongTonKho;

    const entry = {
      MaSP: maSP,
      TenSP: tenSP,
      TenLoai: tenLoai,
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
      HinhAnh: getProductImageSrc(item) || item?.HinhAnh || `/images/products/${key}`,
      TenLoai: tenLoai,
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
      TenLoai: normalizeCategoryName(
        r?.TenLoai ?? r?.tenloai ?? 'Khác',
        r?.TenSP ?? key,
        r?.NhomBaoQuan ?? r?.nhombaoquan ?? ''
      ),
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
    try {
      window.localStorage.removeItem(PRICING_STORAGE_KEY);
      window.localStorage.removeItem('winmart_catalog_pricing_v1');
    } catch {
      // ignore
    }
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
      TenLoai: normalizeCategoryName(r.TenLoai, r.TenSP, r.NhomBaoQuan || ''),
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
    const parsedPrice = parseFiniteNumber(val.GiaBan ?? val.giaban);
    const parsedStock = parseFiniteNumber(val.SoLuongTonKho ?? val.SoLuongTon ?? val.soluongtonkho);
    incomingByKey.set(k, {
      MaSP: normalizeMaSP(val.MaSP),
      TenSP: val.TenSP ? String(val.TenSP).trim() : undefined,
      TenLoai: val.TenLoai ? normalizeCategoryName(val.TenLoai) : undefined,
      DonVi: val.DonVi ? sanitizeUnit(val.DonVi) : undefined,
      GiaBan: parsedPrice !== null ? Math.max(0, Math.round(parsedPrice)) : null,
      SoLuongTonKho: parsedStock !== null ? Math.max(0, Math.floor(parsedStock)) : null,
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

    const giaBan = hit && hit.GiaBan !== null ? hit.GiaBan : defaults.GiaBan;
    const stock = hit && hit.SoLuongTonKho !== null ? hit.SoLuongTonKho : defaults.SoLuongTonKho;
    const tenLoai = normalizeCategoryName(
      hit?.TenLoai ?? item?.TenLoai ?? defaults.TenLoai,
      hit?.TenSP || String(item?.TenSP || key).trim(),
      item?.NhomBaoQuan ?? ''
    );

    nextMap[key] = {
      MaSP: maSP,
      TenSP: hit?.TenSP || String(item?.TenSP || key).trim(),
      TenLoai: tenLoai,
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

export const applyStoredPricingFallback = (item) => {
  if (!item || typeof item !== 'object') return item;

  const maSP = normalizeMaSP(item?.MaSP ?? item?.masp);
  const saved = readSavedPricingMap();
  const entry = findSavedEntry(saved, { ...item, MaSP: maSP });
  const defaults = getDefaultsForItem({ ...item, MaSP: maSP });

  const currentPrice = parseFiniteNumber(item?.GiaBan ?? item?.giaban);
  const savedPrice = parseFiniteNumber(entry?.GiaBan);
  const resolvedPrice =
    currentPrice !== null && currentPrice > 0
      ? currentPrice
      : savedPrice !== null
      ? savedPrice
      : defaults.GiaBan;

  const currentStock = parseFiniteNumber(
    item?.SoLuongTonKho ?? item?.soluongtonkho ?? item?.SoLuongTon
  );
  const savedStock = parseFiniteNumber(entry?.SoLuongTonKho ?? entry?.SoLuongTon);
  const resolvedStock =
    currentStock !== null && currentStock > 0
      ? currentStock
      : savedStock !== null
      ? savedStock
      : defaults.SoLuongTonKho;

  const resolvedUnit = sanitizeUnit(
    item?.DonVi ?? item?.donvi ?? entry?.DonVi,
    defaults.DonVi
  );

  const resolvedCategory = normalizeCategoryName(
    item?.TenLoai ?? item?.tenloai ?? entry?.TenLoai ?? defaults.TenLoai,
    item?.TenSP ?? item?.tensp ?? entry?.TenSP ?? '',
    item?.NhomBaoQuan ?? item?.nhombaoquan ?? ''
  );

  const normalizedStock = Math.max(0, Math.floor(resolvedStock));

  return {
    ...item,
    MaSP: maSP || item?.MaSP,
    TenLoai: resolvedCategory,
    DonVi: resolvedUnit,
    GiaBan: Math.max(0, Math.round(resolvedPrice)),
    SoLuongTonKho: normalizedStock,
    SoLuongTon: normalizedStock,
  };
};