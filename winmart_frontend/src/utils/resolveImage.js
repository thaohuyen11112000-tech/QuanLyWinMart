const PRODUCT_FALLBACK = '/images/products/default-product.png';
const BRAND_FALLBACK = '/images/brands/default-brand.png';

const PRODUCT_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" viewBox="0 0 240 180"><rect width="240" height="180" fill="#F3F4F6"/><text x="120" y="96" text-anchor="middle" fill="#6B7280" font-family="Arial,sans-serif" font-size="13">WinMart</text></svg>'
  );

const BRAND_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="60" viewBox="0 0 160 60"><rect width="160" height="60" fill="#FFF5F5"/><text x="80" y="36" text-anchor="middle" fill="#B71C1C" font-family="Arial,sans-serif" font-size="13" font-weight="700">Brand</text></svg>'
  );

export function resolveImageSrc(raw, kind = 'product') {
  const isBrand = kind === 'brand';
  const fallback = isBrand ? BRAND_FALLBACK : PRODUCT_FALLBACK;
  if (!raw) return fallback;

  const s = String(raw).trim();
  if (!s || s.startsWith('blob:')) return fallback;
  if (/^(https?:\/\/|data:image\/)/i.test(s)) return s;
  if (s.startsWith('/public/')) return s.replace(/^\/public/, '');
  if (s.startsWith('/')) return s;
  return isBrand ? `/images/brands/${s}` : `/images/products/${s}`;
}

export function createImgErrorHandler(kind = 'product') {
  const isBrand = kind === 'brand';
  const fileFallback = isBrand ? BRAND_FALLBACK : PRODUCT_FALLBACK;
  const svgFallback = isBrand ? BRAND_SVG : PRODUCT_SVG;

  return (e) => {
    const img = e.currentTarget;
    const stage = img.dataset.imgStage || '0';

    if (stage === '0' && !img.src.endsWith(fileFallback)) {
      img.dataset.imgStage = '1';
      img.src = fileFallback;
      return;
    }

    if (stage !== '2') {
      img.dataset.imgStage = '2';
      img.src = svgFallback;
      return;
    }

    img.onerror = null;
  };
}