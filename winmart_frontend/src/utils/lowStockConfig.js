import { normalizeVietnamese } from './winmartHelpers.js';

export const LOW_STOCK_STORAGE_KEY = 'winmart_low_stock_config_v1';
export const LOW_STOCK_UPDATED_EVENT = 'winmart:low-stock-config-updated';

export const STORAGE_BUCKET_LABELS = {
  FROZEN: 'Hàng Đông Lạnh',
  COOL: 'Hàng Mát (Tươi sống / Sữa)',
  DRY: 'Hàng Nhiệt Độ Thường',
};

export const DEFAULT_STORAGE_THRESHOLDS = {
  FROZEN: 8,
  COOL: 12,
  DRY: 15,
};

export const DEFAULT_CATEGORY_THRESHOLDS = {
  'Thực Phẩm Đông Lạnh': 8,
  'Thịt - Cá - Hải Sản': 8,
  'Thịt sạch MeatDeli': 8,
  'Rau - Củ - Trái Cây': 10,
  'Rau củ quả tươi WinEco': 10,
  'Trái cây nhập khẩu & Nội địa': 10,
  'Sữa & Chế Phẩm Sữa': 12,
  'Sữa tươi & Sữa chua': 12,
  'Thực Phẩm Chế Biến': 10,
  'Trứng - Đậu Hũ': 10,
  'Mì - Thực Phẩm Ăn Liền': 18,
  'Mì ăn liền & Đồ khô': 18,
  'Thực Phẩm Khô': 15,
  'Gia vị': 15,
  'Gia Vị & Dầu Ăn': 15,
  'Gia vị & Nước chấm': 15,
  'Bánh Kẹo': 15,
  'Bánh kẹo & Đồ ăn vặt': 15,
  'Đồ Uống - Giải Khát': 15,
  'Nước giải khát & Trà': 15,
  'Đồ Uống Có Cồn': 12,
  'Đồ uống có cồn & Bia': 12,
  'Chăm Sóc Cá Nhân': 10,
  'Hóa mỹ phẩm & Chăm sóc cá nhân': 10,
  'Hóa Phẩm - Tẩy Rửa': 10,
  'Giặt tẩy & Vệ sinh nhà cửa': 10,
  'Đồ Dùng Gia Đình': 8,
  'Văn Phòng Phẩm - Đồ Chơi': 6,
  'Chăm Sóc Bé': 8,
  'Điện Gia Dụng': 5,
  'Giá Siêu Rẻ': 10,
};

export function inferStorageMeta(nhomBaoQuan = '', tenLoai = '') {
  const n = normalizeVietnamese(nhomBaoQuan);
  if (n.includes('dong')) {
    return { id: 'FROZEN', label: 'Hàng Đông Lạnh', nhomText: nhomBaoQuan || 'Hàng đông lạnh (-18°C)' };
  }
  if (n.includes('mat')) {
    return { id: 'COOL', label: 'Hàng Mát', nhomText: nhomBaoQuan || 'Hàng mát (0–4°C)' };
  }

  const c = normalizeVietnamese(tenLoai);
  if (c.includes('dong lanh') || c.includes('kem ')) {
    return { id: 'FROZEN', label: 'Hàng Đông Lạnh', nhomText: nhomBaoQuan || 'Hàng đông lạnh (-18°C)' };
  }
  if (
    c.includes('thit') ||
    c.includes('hai san') ||
    c.includes('rau') ||
    c.includes('trai cay') ||
    c.includes('sua') ||
    c.includes('trung') ||
    c.includes('che bien') ||
    c.includes('meatdeli') ||
    c.includes('wineco')
  ) {
    return { id: 'COOL', label: 'Hàng Mát', nhomText: nhomBaoQuan || 'Hàng mát (0–4°C)' };
  }
  return {
    id: 'DRY',
    label: 'Hàng Nhiệt Độ Thường',
    nhomText: nhomBaoQuan || 'Nhiệt độ thường',
  };
}

export function getDefaultLowStockConfig() {
  return {
    byStorage: { ...DEFAULT_STORAGE_THRESHOLDS },
    byCategory: { ...DEFAULT_CATEGORY_THRESHOLDS },
  };
}

export function loadLowStockConfig() {
  const defaults = getDefaultLowStockConfig();
  if (typeof window === 'undefined' || !window.localStorage) return defaults;
  try {
    const raw = window.localStorage.getItem(LOW_STOCK_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      byStorage: {
        ...defaults.byStorage,
        ...(parsed?.byStorage || {}),
      },
      byCategory: {
        ...defaults.byCategory,
        ...(parsed?.byCategory || {}),
      },
    };
  } catch {
    return defaults;
  }
}

export function saveLowStockConfig(config) {
  const defaults = getDefaultLowStockConfig();
  const next = {
    byStorage: { ...defaults.byStorage, ...(config?.byStorage || {}) },
    byCategory: { ...defaults.byCategory, ...(config?.byCategory || {}) },
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOW_STOCK_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Bỏ qua lỗi quota
    }
    window.dispatchEvent(new CustomEvent(LOW_STOCK_UPDATED_EVENT, { detail: next }));
  }
  return next;
}

export function subscribeLowStockConfig(callback) {
  if (typeof window === 'undefined' || typeof callback !== 'function') return () => {};
  const onLocal = (e) => callback(e?.detail || loadLowStockConfig());
  const onStorage = (e) => {
    if (e.key === LOW_STOCK_STORAGE_KEY) callback(loadLowStockConfig());
  };
  window.addEventListener(LOW_STOCK_UPDATED_EVENT, onLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(LOW_STOCK_UPDATED_EVENT, onLocal);
    window.removeEventListener('storage', onStorage);
  };
}

export function getLowStockThresholdForProduct(product = {}, config = null) {
  const cfg = config || loadLowStockConfig();
  const tenLoai = String(product?.TenLoai ?? product?.tenloai ?? '').trim();
  const nhom = String(product?.NhomBaoQuan ?? product?.nhombaoquan ?? '').trim();
  const catMap = cfg?.byCategory || {};

  if (tenLoai) {
    if (catMap[tenLoai] !== undefined && catMap[tenLoai] !== null) {
      return Math.max(0, Number(catMap[tenLoai]) || 0);
    }
    const targetFolded = normalizeVietnamese(tenLoai);
    for (const [k, v] of Object.entries(catMap)) {
      if (normalizeVietnamese(k) === targetFolded) {
        return Math.max(0, Number(v) || 0);
      }
    }
  }

  const storageMeta = inferStorageMeta(nhom, tenLoai);
  const storageVal = cfg?.byStorage?.[storageMeta.id];
  if (storageVal !== undefined && storageVal !== null) {
    return Math.max(0, Number(storageVal) || 0);
  }
  return 15;
}

export const EXPIRY_RULES_STORAGE_KEY = 'winmart_expiry_rules_by_storage_v1';

export const DEFAULT_EXPIRY_RULES_BY_STORAGE = {
  DRY: { normalOver: 15, nearStart: 7, handleStart: 3, urgentStart: 0 },
  COOL: { normalOver: 10, nearStart: 5, handleStart: 2, urgentStart: 0 },
  FROZEN: { normalOver: 30, nearStart: 15, handleStart: 7, urgentStart: 0 },
};

export function loadExpiryRulesConfig() {
  const defaults = {
    DRY: { ...DEFAULT_EXPIRY_RULES_BY_STORAGE.DRY },
    COOL: { ...DEFAULT_EXPIRY_RULES_BY_STORAGE.COOL },
    FROZEN: { ...DEFAULT_EXPIRY_RULES_BY_STORAGE.FROZEN },
  };
  if (typeof window === 'undefined' || !window.localStorage) return defaults;
  try {
    const raw = window.localStorage.getItem(EXPIRY_RULES_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      DRY: { ...defaults.DRY, ...(parsed?.DRY || {}) },
      COOL: { ...defaults.COOL, ...(parsed?.COOL || {}) },
      FROZEN: { ...defaults.FROZEN, ...(parsed?.FROZEN || {}) },
    };
  } catch {
    return defaults;
  }
}

export function saveExpiryRulesConfig(cfg) {
  const defaults = loadExpiryRulesConfig();
  const next = {
    DRY: { ...defaults.DRY, ...(cfg?.DRY || {}) },
    COOL: { ...defaults.COOL, ...(cfg?.COOL || {}) },
    FROZEN: { ...defaults.FROZEN, ...(cfg?.FROZEN || {}) },
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(EXPIRY_RULES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota
    }
  }
  return next;
}

export function classifyLotExpiryTier(expiresAt, product = {}, expiryConfig = null) {
  const cfg = expiryConfig || loadExpiryRulesConfig();
  const storageMeta = inferStorageMeta(
    product?.NhomBaoQuan ?? product?.nhombaoquan ?? product?.brand_line ?? '',
    product?.TenLoai ?? product?.tenloai ?? ''
  );
  const rules = cfg[storageMeta.id] || DEFAULT_EXPIRY_RULES_BY_STORAGE.DRY;

  if (!expiresAt) {
    return { key: 'NORMAL', label: 'Bình thường', badgeClass: 'badge-ok', daysLeft: 999, allowSale: true, storageLabel: storageMeta.label };
  }
  const parsed = new Date(String(expiresAt).slice(0, 10));
  if (Number.isNaN(parsed.getTime())) {
    return { key: 'NORMAL', label: 'Bình thường', badgeClass: 'badge-ok', daysLeft: 999, allowSale: true, storageLabel: storageMeta.label };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  parsed.setHours(0, 0, 0, 0);
  const daysLeft = Math.round((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (daysLeft < 0) {
    return { key: 'EXPIRED', label: 'Ngừng bán', badgeClass: 'badge-danger', daysLeft, allowSale: false, storageLabel: storageMeta.label };
  }
  if (daysLeft < Number(rules.handleStart ?? 3)) {
    return { key: 'URGENT', label: 'Khẩn cấp', badgeClass: 'badge-danger', daysLeft, allowSale: true, storageLabel: storageMeta.label };
  }
  if (daysLeft < Number(rules.nearStart ?? 7)) {
    return { key: 'HANDLE', label: 'Cần xử lý', badgeClass: 'badge-warning', daysLeft, allowSale: true, storageLabel: storageMeta.label };
  }
  if (daysLeft <= Number(rules.normalOver ?? 15)) {
    return { key: 'NEAR', label: 'Sắp hết hạn', badgeClass: 'badge-warning', daysLeft, allowSale: true, storageLabel: storageMeta.label };
  }
  return { key: 'NORMAL', label: 'Bình thường', badgeClass: 'badge-ok', daysLeft, allowSale: true, storageLabel: storageMeta.label };
}
