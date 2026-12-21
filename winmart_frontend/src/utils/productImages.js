import { CATALOG_IMAGE_PRODUCTS } from '../data/catalogImages.js';

export const PRODUCT_IMAGE_MAP = {
  // 'SP001': 'thung-30-goi-pho-ga-an-lien-vifon-65g.jpg',
};

export const DEFAULT_PRODUCT_IMAGE = '/images/products/default-product.png';

export function slugifyVietnamese(text = '') {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const CATALOG_BY_CODE = new Map(
  (Array.isArray(CATALOG_IMAGE_PRODUCTS) ? CATALOG_IMAGE_PRODUCTS : []).map((item) => [
    String(item.MaSP || '').trim().toUpperCase(),
    item.HinhAnh,
  ])
);

const CATALOG_BY_SLUG = new Map(
  (Array.isArray(CATALOG_IMAGE_PRODUCTS) ? CATALOG_IMAGE_PRODUCTS : []).map((item) => [
    slugifyVietnamese(item.TenSP),
    item.HinhAnh,
  ])
);

export function resolveProductImage(product) {
  if (!product) return DEFAULT_PRODUCT_IMAGE;

  const rawField =
    product.HinhAnh ??
    product.hinhanh ??
    product.HinhAnhSP ??
    product.imageUrl ??
    product.image;

  if (rawField && typeof rawField === 'string') {
    const trimmed = rawField.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('/public/')) return trimmed.replace(/^\/public/, '');
    if (trimmed.startsWith('/')) return trimmed;
    return `/images/products/${trimmed}`;
  }

  const maSP = String(product.MaSP ?? product.masp ?? '').trim().toUpperCase();
  if (maSP && PRODUCT_IMAGE_MAP[maSP]) {
    const mapped = PRODUCT_IMAGE_MAP[maSP];
    return mapped.startsWith('/') ? mapped : `/images/products/${mapped}`;
  }
  if (maSP && CATALOG_BY_CODE.has(maSP)) {
    return CATALOG_BY_CODE.get(maSP);
  }

  const tenSP = String(product.TenSP ?? product.tensp ?? '').trim();
  if (tenSP) {
    const slug = slugifyVietnamese(tenSP);
    if (CATALOG_BY_SLUG.has(slug)) {
      return CATALOG_BY_SLUG.get(slug);
    }
    return `/images/products/${slug}.jpg`;
  }

  return DEFAULT_PRODUCT_IMAGE;
}