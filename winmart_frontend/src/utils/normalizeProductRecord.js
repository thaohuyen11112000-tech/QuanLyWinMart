import {
  applyStoredPricingFallback,
  normalizeCategoryName,
  normalizeMaSP,
} from '../data/catalogPricingStore.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

export const DEFAULT_PRODUCT_IMAGE = '/images/products/default-product.png';

export const PRODUCT_SVG_FALLBACK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" viewBox="0 0 240 180"><rect width="240" height="180" fill="#F3F4F6"/><text x="120" y="96" text-anchor="middle" fill="#6B7280" font-family="Arial,sans-serif" font-size="13">WinMart</text></svg>'
  );

export const resolveProductImageSrc = (rawImage) => {
  if (!rawImage) return DEFAULT_PRODUCT_IMAGE;
  const trimmed = String(rawImage).trim();
  if (!trimmed || trimmed.startsWith('blob:')) return DEFAULT_PRODUCT_IMAGE;
  if (/^(https?:\/\/|data:image\/)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/public/')) return trimmed.replace(/^\/public/, '');
  if (trimmed.startsWith('/')) return trimmed;
  return `/images/products/${trimmed}`;
};

export const handleProductImgError = (e) => {
  const img = e.currentTarget;
  const stage = img.dataset.imgStage || '0';
  if (stage === '0' && !img.src.endsWith(DEFAULT_PRODUCT_IMAGE)) {
    img.dataset.imgStage = '1';
    img.src = DEFAULT_PRODUCT_IMAGE;
    return;
  }
  if (stage !== '2') {
    img.dataset.imgStage = '2';
    img.src = PRODUCT_SVG_FALLBACK;
    return;
  }
  img.onerror = null;
};

export const normalizeStaffProduct = (rawItem) => {
  const merged = applyStoredPricingFallback(rawItem);
  const maSP = normalizeMaSP(pick(merged, 'MaSP', 'masp'));
  const tenSP = String(pick(merged, 'TenSP', 'tensp') ?? maSP).trim();
  const tenLoai = normalizeCategoryName(
    pick(merged, 'TenLoai', 'tenloai') ?? 'Khác',
    tenSP,
    pick(merged, 'NhomBaoQuan', 'nhombaoquan') ?? ''
  );
  const donVi = String(pick(merged, 'DonVi', 'donvi') ?? 'SP').trim() || 'SP';

  const giaBan = Math.max(0, Math.round(Number(pick(merged, 'GiaBan', 'giaban') ?? 0)));
  const giaGocRaw = Number(pick(merged, 'GiaGoc', 'giagoc', 'GiaNiemYet') ?? 0);
  const giaGoc = giaGocRaw > giaBan ? Math.round(giaGocRaw) : 0;

  const tonKho = Math.max(
    0,
    Math.floor(Number(pick(merged, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0))
  );

  // Chỉ đánh dấu hết hạn khi có ngày hết hạn hợp lệ và đã qua hôm nay
  const rawExpiry = pick(merged, 'NgayHetHan', 'ngayhethan', 'HSD', 'HanSuDung');
  const daysLeftRaw = pick(merged, 'SoNgayConLai', 'songayconlai');
  let isExpired = false;
  if (daysLeftRaw !== undefined && daysLeftRaw !== null && Number.isFinite(Number(daysLeftRaw))) {
    isExpired = Number(daysLeftRaw) < 0;
  } else if (rawExpiry) {
    const expStr = String(rawExpiry).slice(0, 10);
    const todayStr = new Date().toISOString().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(expStr) && expStr < todayStr) {
      isExpired = true;
    }
  }

  const isOutOfStock = tonKho <= 0;
  const statusLabel = isExpired ? 'Hết hạn' : isOutOfStock ? 'Hết hàng' : 'Còn hàng';

  const rawImage = pick(merged, 'HinhAnh', 'hinhanh', 'HinhAnhSP', 'imageUrl', 'image');

  return {
    ...merged,
    MaSP: maSP,
    TenSP: tenSP,
    TenLoai: tenLoai,
    DonVi: donVi,
    GiaBan: giaBan,
    GiaGoc: giaGoc,
    SoLuongTonKho: tonKho,
    SoLuongTon: tonKho,
    HinhAnh: resolveProductImageSrc(rawImage),
    IsExpired: isExpired,
    IsOutOfStock: isOutOfStock,
    StatusLabel: statusLabel,
  };
};