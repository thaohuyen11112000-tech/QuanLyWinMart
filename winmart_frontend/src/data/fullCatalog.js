import GRABBY_CATALOG from './grabbyCatalog.json';
import { applyStoredPricingFallback } from './catalogPricingStore.js';
import { mergeCatalogPreservingExisting, normalizeCatalogItem } from '../utils/mergeCatalog.js';
import { inferStorageMeta } from '../utils/lowStockConfig.js';
import { loadSharedCatalog, saveSharedCatalog } from '../utils/catalogSync.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const toFoldedKey = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const normalizeImgKey = (val) =>
  String(val || '')
    .trim()
    .replace(/^\/public/, '')
    .toLowerCase();

const normalizeMaSP = (value) => String(value ?? '').trim().toUpperCase();

const addDaysIso = (days) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const DEFAULT_SHELF_LIFE_DAYS = {
  FROZEN: 120,
  COOL: 10,
  DRY: 180,
};

function enrichCatalogDefaults(item) {
  const norm = normalizeCatalogItem(applyStoredPricingFallback(item));
  const storageMeta = inferStorageMeta(norm.NhomBaoQuan || norm.nhombaoquan || '', norm.TenLoai || '');
  const defaultDays = DEFAULT_SHELF_LIFE_DAYS[storageMeta.id] || 180;
  const hsdRaw = pick(norm, 'HSD', 'hsd', 'HanSuDung');
  const hsd = hsdRaw ? String(hsdRaw).slice(0, 10) : addDaysIso(defaultDays);
  const rawCost = Number(pick(norm, 'GiaNhap', 'gianhap') ?? 0);
  const cost = rawCost > 0 ? rawCost : norm.GiaBan > 0 ? Math.round((norm.GiaBan * 0.72) / 100) * 100 : 0;

  return {
    ...norm,
    NhomBaoQuan: norm.NhomBaoQuan || storageMeta.nhomText,
    HSD: hsd,
    HanSuDung: hsd,
    GiaNhap: cost,
  };
}

const RAW_GRABBY = Array.isArray(GRABBY_CATALOG) ? GRABBY_CATALOG : [];

const buildDedupedFullCatalog = () => {
  const seenName = new Set();
  const seenCode = new Set();
  const base = [];

  for (const rawItem of RAW_GRABBY) {
    const nameKey = toFoldedKey(pick(rawItem, 'TenSP', 'tensp', 'Title', 'title'));
    const codeKey = normalizeMaSP(pick(rawItem, 'MaSP', 'masp'));

    if ((codeKey && seenCode.has(codeKey)) || (nameKey && seenName.has(nameKey))) continue;

    if (nameKey) seenName.add(nameKey);
    if (codeKey) seenCode.add(codeKey);
    base.push(enrichCatalogDefaults(rawItem));
  }

  return mergeCatalogPreservingExisting(base).map(enrichCatalogDefaults);
};

// Nguồn nền duy nhất cho CustomerStoreView, PosPage và WarehousePage (toàn bộ grabbyCatalog + sản phẩm API)
export const FULL_CATALOG_PRODUCTS = buildDedupedFullCatalog();

export function mergeWithFullCatalog(apiProducts = [], secondaryMap = {}) {
  const baseList = FULL_CATALOG_PRODUCTS.map((item) => applyStoredPricingFallback(item));
  const validApi = (Array.isArray(apiProducts) ? apiProducts : []).filter((item) => {
    const src = String(pick(item, 'Source', 'source') ?? '').toLowerCase();
    const code = normalizeMaSP(pick(item, 'MaSP', 'masp'));
    const name = String(pick(item, 'TenSP', 'tensp', 'Title', 'title') ?? '').trim();
    if (src === 'open_food_facts' || code.startsWith('OFF')) return false;
    return Boolean(name);
  });

  const byCode = new Map();
  const byName = new Map();
  const result = [];

  const registerItem = (item) => {
    const idx = result.length;
    result.push(item);
    const codeKey = normalizeMaSP(pick(item, 'MaSP', 'masp'));
    const nameKey = toFoldedKey(pick(item, 'TenSP', 'tensp', 'Title', 'title'));
    if (codeKey) byCode.set(codeKey, idx);
    if (nameKey) byName.set(nameKey, idx);
  };

  baseList.forEach(registerItem);

  for (const apiItem of validApi) {
    const codeKey = normalizeMaSP(pick(apiItem, 'MaSP', 'masp'));
    const extra = codeKey && secondaryMap[codeKey] ? secondaryMap[codeKey] : {};
    const combinedApi = enrichCatalogDefaults({ ...extra, ...apiItem });
    const nameKey = toFoldedKey(combinedApi.TenSP);

    let matchIdx = undefined;
    if (codeKey && byCode.has(codeKey)) matchIdx = byCode.get(codeKey);
    else if (nameKey && byName.has(nameKey)) matchIdx = byName.get(nameKey);

    if (matchIdx !== undefined) {
      const prev = result[matchIdx];
      result[matchIdx] = enrichCatalogDefaults({
        ...prev,
        ...combinedApi,
        HinhAnh: prev.HinhAnh || combinedApi.HinhAnh,
        localImage: prev.localImage || combinedApi.localImage,
        sourceImageUrl: combinedApi.sourceImageUrl || prev.sourceImageUrl || prev.HinhAnh,
      });
    } else {
      registerItem(combinedApi);
    }
  }

  return result;
}

export function syncUnifiedCatalog(apiProducts = [], secondaryMap = {}, sourceRole = 'sync') {
  const freshMerged = mergeWithFullCatalog(apiProducts, secondaryMap);
  const existingShared = loadSharedCatalog(freshMerged);

  const localOverrideByCode = new Map();
  for (const item of existingShared) {
    const code = normalizeMaSP(pick(item, 'MaSP', 'masp'));
    if (code && item?.LocalOverride) {
      localOverrideByCode.set(code, item);
    }
  }

  const finalMerged = freshMerged.map((item) => {
    const code = normalizeMaSP(pick(item, 'MaSP', 'masp'));
    const localItem = code ? localOverrideByCode.get(code) : null;
    if (!localItem) return applyStoredPricingFallback(item);
    return enrichCatalogDefaults({
      ...item,
      GiaBan: Number(localItem.GiaBan) > 0 ? localItem.GiaBan : item.GiaBan,
      GiaNhap: Number(localItem.GiaNhap) >= 0 ? localItem.GiaNhap : item.GiaNhap,
      SoLuongTonKho:
        localItem.SoLuongTonKho !== undefined ? localItem.SoLuongTonKho : item.SoLuongTonKho,
      SoLuongTon:
        localItem.SoLuongTonKho !== undefined ? localItem.SoLuongTonKho : item.SoLuongTonKho,
      HSD: localItem.HSD || item.HSD,
      LocalOverride: true,
      UpdatedAt: localItem.UpdatedAt,
    });
  });

  return saveSharedCatalog(finalMerged, sourceRole);
}

