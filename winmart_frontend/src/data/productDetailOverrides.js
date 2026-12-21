// src/data/productDetailOverrides.js
export const PRODUCT_DETAIL_OVERRIDES = {
  // Ví dụ trích từ file PDF NEPTUNE gạo ST25 special 5kg
  '8938516870935': {
    Barcode: '8938516870935',
    ThuongHieu: 'NEPTUNE',
    GiaGoc: 251200,      // Giá niêm yết
    GiaBan: 126900,      // Giá khuyến mại / bán hiện tại
    DonVi: 'GÓI',    MoTa: 'Gạo thơm dẻo đặc biệt ST25 đóng túi 5kg, phù hợp nấu cơm hằng ngày.',
  },
};

export const getProductDetailOverride = (product) => {
  if (!product) return null;
  const code = String(product.MaSP || product.masp || '').trim().toUpperCase();
  const barcode = String(product.Barcode || product.MaVach || product.barcode || '').trim();
  return PRODUCT_DETAIL_OVERRIDES[barcode] || PRODUCT_DETAIL_OVERRIDES[code] || null;
};