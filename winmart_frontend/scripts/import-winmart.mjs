import fs from 'node:fs';
import path from 'node:path';

const candidateDirs = [
  path.resolve('src/data'),
  path.resolve('data'),
];

const CATEGORY_FROM_FILE = {
  banh_keo: 'Bánh Kẹo',
  cham_soc_be: 'Chăm Sóc Bé',
  cham_soc_ca_nhan: 'Chăm Sóc Cá Nhân',
  dien_gia_dung: 'Điện Gia Dụng',
  do_dung_gia_dinh: 'Đồ Dùng Gia Đình',
  do_uong_co_con: 'Đồ Uống Có Cồn',
  do_uong_giai_khat: 'Đồ Uống - Giải Khát',
  gia_sieu_re: 'Giá Siêu Rẻ',
  gia_vi: 'Gia Vị',
  hoa_pham_tay_rua: 'Hóa Phẩm - Tẩy Rửa',
  mi_thuc_pham_an_lien: 'Mì - Thực Phẩm Ăn Liền',
  rau_cu_trai_cay: 'Rau - Củ - Trái Cây',
  sua_ca_loai: 'Sữa Các Loại',
  thit_hai_san_tuoi: 'Thịt - Hải Sản Tươi',
  thuc_pham_che_bien: 'Thực Phẩm Chế Biến',
  thuc_pham_dong_lanh: 'Thực Phẩm Đông Lạnh',
  thuc_pham_kho: 'Thực Phẩm Khô',
  trung_dau_hu: 'Trứng - Đậu Hũ',
  van_phong_pham_do_choi: 'Văn Phòng Phẩm - Đồ Chơi',
};

const readJsonSafe = (filePath) => {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').trim();
  if (!raw) return null;
  return JSON.parse(raw);
};

const extractItems = (parsed) => {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    for (const key of ['data', 'items', 'products', 'results', 'categories']) {
      if (Array.isArray(parsed[key])) return parsed[key];
    }
  }
  return [];
};

const inferCategoryFromFile = (fileName) => {
  const slug = fileName
    .replace(/^winmart_/i, '')
    .replace(/\.json$/i, '')
    .toLowerCase();
  if (CATEGORY_FROM_FILE[slug]) return CATEGORY_FROM_FILE[slug];
  return slug
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ') || 'Khác';
};

const pickField = (item, keys) => {
  for (const key of keys) {
    if (item[key] !== undefined && item[key] !== null && String(item[key]).trim() !== '') {
      return String(item[key]).trim();
    }
  }
  return '';
};

let rawEntries = [];
const foundSources = [];

for (const dir of candidateDirs) {
  if (!fs.existsSync(dir)) continue;

  const rawFile = path.join(dir, 'winmart_raw.json');
  if (fs.existsSync(rawFile)) {
    const items = extractItems(readJsonSafe(rawFile));
    if (items.length > 0) {
      for (const item of items) rawEntries.push({ item, defaultCategory: 'Danh mục' });
      foundSources.push(path.relative(process.cwd(), rawFile));
    }
  }

  const extraFiles = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json') && f.startsWith('winmart_') && f !== 'winmart_raw.json')
    .sort();

  for (const file of extraFiles) {
    const fullPath = path.join(dir, file);
    const items = extractItems(readJsonSafe(fullPath));
    if (items.length > 0) {
      const cat = inferCategoryFromFile(file);
      for (const item of items) rawEntries.push({ item, defaultCategory: cat });
      foundSources.push(path.relative(process.cwd(), fullPath));
    }
  }
}

if (rawEntries.length === 0) {
  console.error('Không tìm thấy dữ liệu JSON hợp lệ trong src/data/ hoặc data/.');
  process.exit(1);
}

const toSlug = (str = '') =>
  String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const parsePrice = (item) => {
  const direct = pickField(item, ['price', 'GiaBan', 'giaban', 'Text 2', 'text 2', 'text2']);
  if (direct) {
    const digits = direct.replace(/[^\d]/g, '');
    const num = Number(digits);
    if (Number.isFinite(num) && num > 0) return Math.round(num);
  }
  const fallbackText = pickField(item, ['priceText', 'price_text', 'Old price', 'oldPrice']);
  const digits = fallbackText.replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
};

const catalog = [];
const interactions = {};
const seenKeys = new Set();

for (const { item, defaultCategory } of rawEntries) {
  if (!item || typeof item !== 'object') continue;

  const tenSP = pickField(item, ['Title', 'title', 'name', 'TenSP']);
  if (!tenSP) continue;

  const tenLoai = pickField(item, ['category', 'TenLoai']) || defaultCategory;
  const sourceUrl = pickField(item, ['Link', 'link', 'url', 'Image', 'image', 'HinhAnh']);
  const imageUrl = pickField(item, ['Image', 'image', 'HinhAnh']);
  const donVi = pickField(item, ['Text', 'text', 'unit', 'DonVi']) || 'SP';

  const dedupeKey = sourceUrl
    ? `${toSlug(tenSP)}|${toSlug(sourceUrl)}`
    : `${toSlug(tenSP)}|${toSlug(tenLoai)}|${toSlug(donVi)}`;
  if (seenKeys.has(dedupeKey)) continue;
  seenKeys.add(dedupeKey);

  const code = `WM${String(catalog.length + 1).padStart(4, '0')}`;
  const fileName = `${toSlug(tenSP) || 'san-pham'}-${code.toLowerCase()}.jpg`;
  const giaBan = parsePrice(item);

  catalog.push({
    MaSP: code,
    TenSP: tenSP,
    TenLoai: tenLoai,
    DonVi: donVi,
    GiaBan: giaBan,
    GiaNhap: Math.round(giaBan * 0.75),
    SoLuongTon: 30,
    SoLuongTonKho: 30,
    HinhAnh: `/images/products/${fileName}`,
    sourceUrl,
    sourceImageUrl: imageUrl,
  });

  interactions[code] = {
    description: `${tenSP} (${donVi})`,
    packCount: null,
    liquidColor: null,
    innerVisual: null,
  };
}

const outDir = path.resolve('src/data');
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(
  path.join(outDir, 'winmart_catalog.generated.js'),
  `export const WINMART_CATALOG = ${JSON.stringify(catalog, null, 2)};\n`,
  'utf8'
);

fs.writeFileSync(
  path.join(outDir, 'productInteractions.generated.js'),
  `export const PRODUCT_INTERACTIONS = ${JSON.stringify(interactions, null, 2)};\n`,
  'utf8'
);

console.log(`Nguồn đã đọc: ${foundSources.join(', ')}`);
console.log(`Đã xuất ${catalog.length} mục vào src/data/winmart_catalog.generated.js`);