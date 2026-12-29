import { resolveCanonicalCategory } from './categoryCanonicalizer.js';

export function normalizeCatalogItem(item = {}) {
  const maSP = String(item?.MaSP ?? item?.masp ?? '').trim().toUpperCase();
  const rawCat = String(item?.TenLoai ?? item?.tenloai ?? 'Khác').trim();
  const tenSP = String(item?.TenSP ?? item?.tensp ?? item?.Title ?? item?.title ?? '').trim();
  const nhomBaoQuan = String(item?.NhomBaoQuan ?? item?.nhombaoquan ?? '').trim();
  const tenLoai = resolveCanonicalCategory(rawCat, tenSP, nhomBaoQuan);
  const giaBan = Math.max(0, Number(item?.GiaBan ?? item?.giaban ?? 0) || 0);
  const tonKho = Math.max(
    0,
    Math.floor(Number(item?.SoLuongTonKho ?? item?.soluongtonkho ?? item?.SoLuongTon ?? 0) || 0)
  );
  const hinhAnh = String(item?.HinhAnh ?? item?.hinhanh ?? item?.sourceImageUrl ?? '').trim();
  const moTa = String(item?.MoTa ?? item?.mota ?? '')
    .replace(/\?{2,}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return {
    ...item,
    MaSP: maSP,
    TenLoai: tenLoai,
    GiaBan: giaBan,
    SoLuongTonKho: tonKho,
    SoLuongTon: tonKho,
    DonVi: item?.DonVi || 'SP',
    HinhAnh: hinhAnh,
    MoTa: moTa,
  };
}

export function mergeCatalogPreservingExisting(existingProducts = [], baseCatalog = []) {
  const listExisting = Array.isArray(existingProducts) ? existingProducts : [];
  const listBase = Array.isArray(baseCatalog) ? baseCatalog : [];
  const map = new Map();

  for (const item of listBase) {
    const norm = normalizeCatalogItem(item);
    const key = norm.MaSP || toFoldedKey(norm.TenSP);
    if (key) map.set(key, norm);
  }

  for (const item of listExisting) {
    const norm = normalizeCatalogItem(item);
    const key = norm.MaSP || toFoldedKey(norm.TenSP);
    if (!key) continue;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, norm);
      continue;
    }
    map.set(key, {
      ...prev,
      ...norm,
      GiaBan: norm.GiaBan > 0 ? norm.GiaBan : prev.GiaBan,
      SoLuongTonKho:
        norm.SoLuongTonKho > 0 || norm.UpdatedAt ? norm.SoLuongTonKho : prev.SoLuongTonKho,
      HinhAnh: norm.HinhAnh || prev.HinhAnh,
      sourceImageUrl: norm.sourceImageUrl || prev.sourceImageUrl || norm.HinhAnh,
      MoTa: norm.MoTa || prev.MoTa,
    });
  }

  return Array.from(map.values());
}