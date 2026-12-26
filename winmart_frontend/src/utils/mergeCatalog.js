const toFoldedKey = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const CATEGORY_MAP = {
  'banh keo': 'Bánh Kẹo',
  'cham soc be': 'Chăm Sóc Bé',
  'sua ca loai': 'Sữa & Chế Phẩm Sữa',
  'do uong giai khat': 'Đồ Uống - Giải Khát',
  'do uong co con': 'Đồ Uống Có Cồn',
  'dien gia dung': 'Điện Gia Dụng',
  'gia sieu re': 'Giá Siêu Rẻ',
  'mi thuc pham an lien': 'Mì - Thực Phẩm Ăn Liền',
  'thuc pham kho': 'Thực Phẩm Khô',
  'thuc pham che bien': 'Thực Phẩm Chế Biến',
  'thuc pham dong lanh': 'Thực Phẩm Đông Lạnh',
  'rau cu trai cay': 'Rau - Củ - Trái Cây',
  'thit ca hai san': 'Thịt - Cá - Hải Sản',
  'thit hai san tuoi': 'Thịt - Cá - Hải Sản',
  'trung dau hu': 'Trứng - Đậu Hũ',
  'gia vi': 'Gia vị',
  'cham soc ca nhan': 'Chăm Sóc Cá Nhân',
  'hoa pham tay rua': 'Hóa Phẩm - Tẩy Rửa',
  'do dung gia dinh': 'Đồ Dùng Gia Đình',
  'van phong pham do choi': 'Văn Phòng Phẩm - Đồ Chơi',
};

export function normalizeCatalogItem(item = {}) {
  const maSP = String(item?.MaSP ?? item?.masp ?? '').trim().toUpperCase();
  const rawCat = String(item?.TenLoai ?? item?.tenloai ?? 'Khác').trim();
  const catKey = toFoldedKey(rawCat);
  const tenLoai = CATEGORY_MAP[catKey] || rawCat || 'Khác';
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