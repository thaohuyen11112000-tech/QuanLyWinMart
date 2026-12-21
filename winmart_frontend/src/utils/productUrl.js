export const DEFAULT_STORE_CODE = '1535';
export const DEFAULT_STORE_GROUP_CODE = '1998';

export const slugifyProductName = (text = '') =>
  String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const buildProductPath = (
  product,
  storeCode = DEFAULT_STORE_CODE,
  storeGroupCode = DEFAULT_STORE_GROUP_CODE
) => {
  const slug = slugifyProductName(product?.TenSP || 'san-pham');
  const code = encodeURIComponent(String(product?.MaSP || '').trim().toLowerCase());
  const params = new URLSearchParams({
    storeCode: String(storeCode),
    storeGroupCode: String(storeGroupCode),
  });
  return `/products/${slug}--${code}?${params.toString()}`;
};

export const parseProductCodeFromPath = (pathname = window.location.pathname) => {
  const match = String(pathname).match(/^\/products\/.+--([^/?#]+)/i);
  if (!match) return '';
  try {
    return decodeURIComponent(match[1]).trim().toUpperCase();
  } catch {
    return match[1].trim().toUpperCase();
  }
};