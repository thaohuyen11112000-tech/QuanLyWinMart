import fs from 'node:fs';
import path from 'node:path';

const srcPath = path.resolve('src/data/grabbyCatalog.json');
const outPath = path.resolve('src/data/grabbyCatalog.normalized.json');

const CATEGORY_MAP = {
  'banh keo': 'Bánh Kẹo',
  'sua ca loai': 'Sữa & Chế Phẩm Sữa',
  'do uong giai khat': 'Đồ Uống - Giải Khát',
  'do uong co con': 'Đồ Uống Có Cồn',
  'mi thuc pham an lien': 'Mì - Thực Phẩm Ăn Liền',
  'thuc pham kho': 'Thực Phẩm Khô',
  'thuc pham che bien': 'Thực Phẩm Chế Biến',
  'thuc pham dong lanh': 'Thực Phẩm Đông Lạnh',
  'rau cu trai cay': 'Rau - Củ - Trái Cây',
  'thit ca hai san': 'Thịt - Cá - Hải Sản',
  'gia vi': 'Gia vị',
  'cham soc ca nhan': 'Chăm Sóc Cá Nhân',
  'hoa pham tay rua': 'Hóa Phẩm - Tẩy Rửa',
  'do dung gia dinh': 'Đồ Dùng Gia Đình',
  'van phong pham do choi': 'Văn Phòng Phẩm - Đồ Chơi',
};

const stripDiacritics = (s = '') =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const raw = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
const list = Array.isArray(raw) ? raw : (raw.items || raw.products || []);

const seen = new Set();
const normalized = [];

for (const item of list) {
  const maSP = String(item?.MaSP ?? '').trim().toUpperCase();
  if (!maSP || seen.has(maSP)) continue;
  seen.add(maSP);

  const catKey = stripDiacritics(item?.TenLoai || '');
  const tenLoai = CATEGORY_MAP[catKey] || item?.TenLoai || 'Khác';
  const giaBan = Math.max(0, Number(item?.GiaBan ?? 0) || 0);
  const tonKho = Math.max(0, Number(item?.SoLuongTonKho ?? 0) || 0);
  const hinhAnh = String(item?.HinhAnh ?? '').trim();
  const moTaClean = String(item?.MoTa ?? '')
    .replace(/\?{2,}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  normalized.push({
    ...item,
    MaSP: maSP,
    TenLoai: tenLoai,
    GiaBan: giaBan,
    SoLuongTonKho: tonKho,
    DonVi: item?.DonVi || 'SP',
    HinhAnh: hinhAnh,
    MoTa: moTaClean,
  });
}

fs.writeFileSync(outPath, JSON.stringify(normalized, null, 2), 'utf8');
console.log('Normalized count:', normalized.length, 'Price<=0:', normalized.filter(x => x.GiaBan <= 0).length);