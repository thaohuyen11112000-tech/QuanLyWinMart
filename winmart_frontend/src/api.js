const BASE_URL = 'https://quanlywinmart.onrender.com';

function normalizeProduct(item) {
  const maSP = item.MaSP ?? item.masp ?? '';
  const tenSP = item.TenSP ?? item.tensp ?? '';
  const giaBan = Number(item.GiaBan ?? item.giaban ?? 0) || 0;
  const giaKMRaw = item.GiaKM ?? item.giakm;
  const giaKM =
    giaKMRaw !== null && giaKMRaw !== undefined && giaKMRaw !== ''
      ? Number(giaKMRaw)
      : null;
  const tonKho = Number(item.SoLuongTonKho ?? item.soluongtonkho ?? 0) || 0;
  const donVi = item.DonVi ?? item.donvi ?? '';
  const tenLoai = item.TenLoai ?? item.tenloai ?? '';
  const nhomBaoQuan = item.NhomBaoQuan ?? item.nhombaoquan ?? '';
  const tenNCC = item.TenNCC ?? item.tenncc ?? '';
  const hsd = item.HSD ?? item.hsd ?? '';
  const soNgayConLaiRaw = item.SoNgayConLai ?? item.songayconlai;
  const soNgayConLai =
    typeof soNgayConLaiRaw === 'object' && soNgayConLaiRaw !== null
      ? Number(soNgayConLaiRaw.days ?? 0)
      : Number(soNgayConLaiRaw ?? 0);

  return {
    ...item,
    MaSP: maSP,
    TenSP: tenSP,
    GiaBan: giaBan,
    GiaKM: giaKM,
    SoLuongTonKho: tonKho,
    DonVi: donVi,
    TenLoai: tenLoai,
    NhomBaoQuan: nhomBaoQuan,
    TenNCC: tenNCC,
    HSD: hsd,
    SoNgayConLai: soNgayConLai,
    masp: maSP,
    tensp: tenSP,
    giaban: giaBan,
    giakm: giaKM,
    soluongtonkho: tonKho,
    donvi: donVi,
    tenloai: tenLoai,
    nhombaoquan: nhomBaoQuan,
    tenncc: tenNCC,
    hsd: hsd,
    songayconlai: soNgayConLai,
  };
}

async function request(endpoint, options = {}, isProductList = false) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
  const errMsg =
    typeof data?.detail === 'string'
      ? data.detail
      : JSON.stringify(data?.detail || data || { status: res.status });
  throw new Error(errMsg);
}
  if (isProductList && Array.isArray(data)) {
    return data.map(normalizeProduct);
  }
  return data;
}

export const loginApi = (TenTK) =>
  request('/api/login', { method: 'POST', body: JSON.stringify({ TenTK }) });

export const getPosProductsApi = () =>
  request('/api/pos/products', {}, true);

export const getCustomerByPhoneApi = (sdt) =>
  request(`/api/pos/customers/${encodeURIComponent(sdt)}`);

export const checkoutApi = (payload) =>
  request('/api/pos/checkout', { method: 'POST', body: JSON.stringify(payload) });

export const getWarehouseProductsApi = () =>
  request('/api/warehouse/products', {}, true);

export const importWarehouseApi = (payload) =>
  request('/api/warehouse/import', { method: 'POST', body: JSON.stringify(payload) });

export const disposeWarehouseApi = (payload) =>
  request('/api/warehouse/dispose', { method: 'POST', body: JSON.stringify(payload) });

export const getReportSummaryApi = () => request('/api/reports/summary');