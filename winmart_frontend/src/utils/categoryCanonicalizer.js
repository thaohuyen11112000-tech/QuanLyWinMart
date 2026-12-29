export const CANONICAL_CATEGORIES = [
  'Thịt - Cá - Hải Sản',
  'Rau - Củ - Trái Cây',
  'Trứng - Đậu Hũ',
  'Thực Phẩm Chế Biến',
  'Thực Phẩm Đông Lạnh',
  'Sữa & Chế Phẩm Sữa',
  'Đồ Uống - Giải Khát',
  'Đồ Uống Có Cồn',
  'Bánh Kẹo',
  'Mì - Thực Phẩm Ăn Liền',
  'Thực Phẩm Khô',
  'Gia Vị & Dầu Ăn',
  'Chăm Sóc Cá Nhân',
  'Hóa Phẩm - Tẩy Rửa',
  'Chăm Sóc Bé',
  'Đồ Dùng Gia Đình',
  'Điện Gia Dụng',
  'Văn Phòng Phẩm - Đồ Chơi',
  'Giá Siêu Rẻ',
];

export function toFoldedCategoryKey(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const EXACT_CATEGORY_ALIASES = {
  'thit hai san tuoi': 'Thịt - Cá - Hải Sản',
  'thit ca hai san': 'Thịt - Cá - Hải Sản',
  'thit ca va hai san': 'Thịt - Cá - Hải Sản',
  'thit ca hai san tuoi': 'Thịt - Cá - Hải Sản',
  'thit sach hai san': 'Thịt - Cá - Hải Sản',
  'thit sach meatdeli': 'Thịt - Cá - Hải Sản',

  'rau cu trai cay': 'Rau - Củ - Trái Cây',
  'rau cu va trai cay': 'Rau - Củ - Trái Cây',
  'rau cu qua tuoi wineco': 'Rau - Củ - Trái Cây',
  'trai cay nhap khau noi dia': 'Rau - Củ - Trái Cây',

  'trung dau hu': 'Trứng - Đậu Hũ',
  'trung dau phu': 'Trứng - Đậu Hũ',

  'sua ca loai': 'Sữa & Chế Phẩm Sữa',
  'sua cac loai': 'Sữa & Chế Phẩm Sữa',
  'sua che pham': 'Sữa & Chế Phẩm Sữa',
  'sua che pham sua': 'Sữa & Chế Phẩm Sữa',
  'sua che pham tu sua': 'Sữa & Chế Phẩm Sữa',
  'sua tuoi sua chua': 'Sữa & Chế Phẩm Sữa',

  'do uong giai khat': 'Đồ Uống - Giải Khát',
  'do uong': 'Đồ Uống - Giải Khát',
  'nuoc giai khat tra': 'Đồ Uống - Giải Khát',
  'ca phe tra': 'Đồ Uống - Giải Khát',

  'do uong co con': 'Đồ Uống Có Cồn',
  'do uong co con bia': 'Đồ Uống Có Cồn',

  'banh keo': 'Bánh Kẹo',
  'banh keo an vat': 'Bánh Kẹo',
  'banh keo do an vat': 'Bánh Kẹo',

  'mi thuc pham an lien': 'Mì - Thực Phẩm Ăn Liền',
  'mi an lien do kho': 'Mì - Thực Phẩm Ăn Liền',

  'thuc pham kho': 'Thực Phẩm Khô',
  'thuc pham che bien': 'Thực Phẩm Chế Biến',
  'thuc pham dong lanh': 'Thực Phẩm Đông Lạnh',

  'gia vi': 'Gia Vị & Dầu Ăn',
  'gia vi dau an': 'Gia Vị & Dầu Ăn',
  'gia vi nuoc cham': 'Gia Vị & Dầu Ăn',

  'cham soc ca nhan': 'Chăm Sóc Cá Nhân',
  'hoa my pham': 'Chăm Sóc Cá Nhân',
  'hoa my pham cham soc ca nhan': 'Chăm Sóc Cá Nhân',

  'hoa pham tay rua': 'Hóa Phẩm - Tẩy Rửa',
  'cham soc nha cua': 'Hóa Phẩm - Tẩy Rửa',
  'giat tay ve sinh nha cua': 'Hóa Phẩm - Tẩy Rửa',

  'cham soc be': 'Chăm Sóc Bé',
  'me va be': 'Chăm Sóc Bé',

  'do dung gia dinh': 'Đồ Dùng Gia Đình',
  'dien gia dung': 'Điện Gia Dụng',
  'van phong pham do choi': 'Văn Phòng Phẩm - Đồ Chơi',
  'gia sieu re': 'Giá Siêu Rẻ',
  khac: 'Khác',
};

const WORD_BOUNDARY_CATEGORY_RULES = [
  { canonical: 'Chăm Sóc Cá Nhân', test: /\b(cham soc ca nhan|hoa my pham)\b/ },
  { canonical: 'Hóa Phẩm - Tẩy Rửa', test: /\b(hoa pham|tay rua|cham soc nha cua|giat tay)\b/ },
  { canonical: 'Chăm Sóc Bé', test: /\b(cham soc be|me va be)\b/ },
  { canonical: 'Văn Phòng Phẩm - Đồ Chơi', test: /\b(van phong pham|do choi)\b/ },
  { canonical: 'Điện Gia Dụng', test: /\b(dien gia dung)\b/ },
  { canonical: 'Đồ Dùng Gia Đình', test: /\b(do dung gia dinh|gia dung)\b/ },
  { canonical: 'Đồ Uống Có Cồn', test: /\b(co con|bia|ruou)\b/ },
  { canonical: 'Đồ Uống - Giải Khát', test: /\b(do uong|giai khat|nuoc ngot|ca phe)\b/ },
  { canonical: 'Sữa & Chế Phẩm Sữa', test: /\b(sua|phomai|pho mai)\b/ },
  { canonical: 'Rau - Củ - Trái Cây', test: /\b(rau cu|trai cay|wineco)\b/ },
  { canonical: 'Trứng - Đậu Hũ', test: /\b(trung|dau hu|dau phu)\b/ },
  { canonical: 'Thực Phẩm Đông Lạnh', test: /\b(dong lanh)\b/ },
  { canonical: 'Thực Phẩm Chế Biến', test: /\b(che bien)\b/ },
  { canonical: 'Mì - Thực Phẩm Ăn Liền', test: /\b(mi|an lien)\b/ },
  { canonical: 'Thực Phẩm Khô', test: /\b(thuc pham kho|do kho)\b/ },
  { canonical: 'Gia Vị & Dầu Ăn', test: /\b(gia vi|dau an|nuoc cham)\b/ },
  { canonical: 'Bánh Kẹo', test: /\b(banh keo|an vat)\b/ },
  { canonical: 'Thịt - Cá - Hải Sản', test: /\b(thit|hai san|meatdeli)\b/ },
  { canonical: 'Giá Siêu Rẻ', test: /\b(gia sieu re|sieu re|xa kho)\b/ },
];

const RE_PERSONAL_CARE =
  /\b(kem danh rang|ban chai danh rang|dau goi|dau xa|sua tam|lan khu mui|nuoc suc mieng|sua rua mat|kem u|mat na|dao cao rau|bong tay trang|dung dich ve sinh|son duong|nuoc hoa|xit khu mui)\b/;
const RE_BABY_SPECIFIC = /\b(tre em|cho be|em be|so sinh|baby|kids|lactacyd|carrie|johnson|pampers|huggies|bobby)\b/;
const RE_HOUSEHOLD_CHEM =
  /\b(nuoc giat|bot giat|nuoc xa vai|nuoc lau san|nuoc rua chen|nrc|omo ng|omo matic|nuoc tay|xit con trung|giay ve sinh|khan giay)\b/;
const RE_BEVERAGE =
  /\b(ca phe|coffee|cafe|tra xanh|tra o long|tra dao|tra bi dao|nuoc ngot|nuoc khoang|nuoc tang luc|nuoc uong|nuoc giai khat|soda|pepsi|coca|sting|7up|mirinda|red bull|revive|aquafina|fuzetea|lavie)\b/;
const RE_NOT_BEVERAGE_NOISE = /\b(dau xa|dau goi|sua tam|kem u|nuoc giat|nuoc rua|nrc|banh|keo|thach|hat nem)\b/;
const RE_PRODUCE =
  /\b(rau muong|rau cai|cai ngot|cai thia|cai xanh|bap cai|xa lach|ca chua|dua leo|dua chuot|khoai tay|khoai lang|cu cai|sup lo|buoi|tao |chuoi |cam sanh|nho |xoai |thanh long|dua hau|le duong|man |chanh |hanh tay|nam kim cham|wineco)\b/;
const RE_MEAT_SEAFOOD =
  /\b(thit heo|thit bo|thit ga|thit vit|thit xay|ba roi|ba chi|nac dam|nac vai|nac nong|nac than|nac dui|suon non|suon st louis|xuong heo|xuong duoi|chan gio|bap gio|uc ga|canh ga|dui ga|gau bo|than bo|ca hoi|ca basa|ca thac lac|ca thu|ca ngu|ca loc|cua dong|ngheu|hau sua|nom sua|nhong tam|tom su|muc ong|meatdeli|pacow)\b/;

export function inferCanonicalCategoryFromName(productName = '', currentCategory = '') {
  const name = toFoldedCategoryKey(productName);
  if (!name) return currentCategory || 'Khác';

  // 1. Hóa phẩm / giấy vệ sinh tuyệt đối không lẫn vào Chăm sóc cá nhân hay Thực phẩm
  if (RE_HOUSEHOLD_CHEM.test(name)) {
    return 'Hóa Phẩm - Tẩy Rửa';
  }

  // 2. Chăm sóc cá nhân (kem đánh răng, dầu gội, sữa tắm, bàn chải...)
  if (RE_PERSONAL_CARE.test(name)) {
    if (currentCategory === 'Chăm Sóc Bé' && RE_BABY_SPECIFIC.test(name)) {
      return 'Chăm Sóc Bé';
    }
    return 'Chăm Sóc Cá Nhân';
  }

  // 3. Đồ uống - giải khát (cà phê, trà đóng chai, nước ngọt)
  if (RE_BEVERAGE.test(name) && !RE_NOT_BEVERAGE_NOISE.test(name)) {
    return 'Đồ Uống - Giải Khát';
  }

  // 4. Rau củ trái cây
  if (
    RE_PRODUCE.test(name) &&
    !/\b(banh|keo|sua|nuoc giat|nuoc rua|dau goi|sua tam|khoai tay chien|snack|mi )\b/.test(name)
  ) {
    return 'Rau - Củ - Trái Cây';
  }

  // 5. Trứng - Đậu hũ
  if (/\b(trung ga|trung vit|trung cut|dau hu|dau phu)\b/.test(name) && !/\b(banh bao|banh|mi )\b/.test(name)) {
    return 'Trứng - Đậu Hũ';
  }

  // 6. Thịt - Cá - Hải sản tươi sống
  if (RE_MEAT_SEAFOOD.test(name) && !/\b(banh bao|pate|chao |mi |chay|vien tha lau|xuc xich)\b/.test(name)) {
    return 'Thịt - Cá - Hải Sản';
  }

  if (/\b(sua tuoi|sua tiet trung|sua chua|vang sua|pho mai|nuvi st)\b/.test(name) && !/\b(sua tam|sua rua mat|banh )\b/.test(name)) {
    return 'Sữa & Chế Phẩm Sữa';
  }
  if (
    (/\b(hat nem|nuoc mam|n mam|nuoc tuong|dau an|dau dau nanh|tuong ot|muoi)\b/.test(name) ||
      (/\b(duong tinh luyen|duong mia|duong cat|duong trang)\b/.test(name) && !/\b(co duong|it duong|khong duong)\b/.test(name)))
  ) {
    return 'Gia Vị & Dầu Ăn';
  }
  if (/\b(gao |yen mach)\b/.test(name)) {
    return 'Thực Phẩm Khô';
  }
  if (/\b(mi |pho |chao an lien|hu tieu)\b/.test(name) && !/\b(sua tam|dau goi|nuoc giat)\b/.test(name)) {
    return 'Mì - Thực Phẩm Ăn Liền';
  }

  return currentCategory || 'Khác';
}

export function resolveCanonicalCategory(rawCategory = '', productName = '', _storageGroup = '') {
  const cleaned = String(rawCategory ?? '').replace(/\s+/g, ' ').trim();
  const folded = toFoldedCategoryKey(cleaned);

  let baseCat = 'Khác';
  if (folded && EXACT_CATEGORY_ALIASES[folded]) {
    baseCat = EXACT_CATEGORY_ALIASES[folded];
  } else if (folded) {
    const rule = WORD_BOUNDARY_CATEGORY_RULES.find((r) => r.test.test(folded));
    baseCat = rule ? rule.canonical : cleaned;
  }

  const foldedName = toFoldedCategoryKey(productName);
  if (!foldedName) return baseCat;

  const inferred = inferCanonicalCategoryFromName(productName, baseCat);

  // Chặn tuyệt đối trường hợp nhóm khuyến mãi/Khác/Thịt chứa sai sản phẩm
  if (baseCat === 'Giá Siêu Rẻ' || baseCat === 'Khác') {
    if (inferred !== baseCat) return inferred;
  }

  // Bảo vệ danh mục Thịt - Cá - Hải Sản: chỉ nhận thịt/cá/hải sản thật
  if (baseCat === 'Thịt - Cá - Hải Sản') {
    if (inferred !== 'Thịt - Cá - Hải Sản' && inferred !== 'Khác') {
      return inferred;
    }
    if (!RE_MEAT_SEAFOOD.test(foldedName) && /\b(dau|kem|banh|keo|ca phe|tra|rau|trai|sua|nuoc|giay|mi|gia vi)\b/.test(foldedName)) {
      return inferred !== 'Thịt - Cá - Hải Sản' ? inferred : 'Đồ Dùng Gia Đình';
    }
  }

  // Chống lẫn giấy vệ sinh vào Chăm Sóc Cá Nhân hoặc nước giải khát vào Thực Phẩm Chế Biến
  if (inferred === 'Hóa Phẩm - Tẩy Rửa' && baseCat === 'Chăm Sóc Cá Nhân') {
    return 'Hóa Phẩm - Tẩy Rửa';
  }
  if (inferred === 'Đồ Uống - Giải Khát' && baseCat === 'Thực Phẩm Chế Biến') {
    return 'Đồ Uống - Giải Khát';
  }
  if (inferred === 'Chăm Sóc Cá Nhân' && (baseCat === 'Giá Siêu Rẻ' || baseCat === 'Hóa Phẩm - Tẩy Rửa')) {
    return 'Chăm Sóc Cá Nhân';
  }

  return baseCat;
}

export function auditCatalogCategories(products = []) {
  const mismatches = [];
  for (const p of Array.isArray(products) ? products : []) {
    const rawCat = String(p?.TenLoai ?? p?.tenloai ?? '');
    const name = String(p?.TenSP ?? p?.tensp ?? '');
    const resolved = resolveCanonicalCategory(rawCat, name, p?.NhomBaoQuan);
    const rawMapped = EXACT_CATEGORY_ALIASES[toFoldedCategoryKey(rawCat)] || rawCat;
    if (resolved !== rawMapped) {
      mismatches.push({
        MaSP: p?.MaSP ?? p?.masp ?? '',
        TenSP: name,
        rawCategory: rawCat,
        rawMapped,
        fixedCategory: resolved,
      });
    }
  }
  return mismatches;
}
