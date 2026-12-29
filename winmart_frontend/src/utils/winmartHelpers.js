export const POS_TREE = [
  {
    id: 'PROMO_GROUP',
    title: 'Ưu đãi & Chương trình WiN',
    subtitle: 'Khuyến mãi giá sốc, đặc quyền hội viên & hàng xả kho cận date',
    accent: '#D32F2F',
    children: [
      { id: 'PROMO_ACTIVE', title: 'Giá Siêu Rẻ (Đang KM)', mode: 'PROMO' },
      { id: 'PROMO_MEMBER', title: 'Đặc quyền Hội viên WiN', mode: 'MEMBER' },
      { id: 'PROMO_NEARDATE', title: 'Hàng xả kho cận date', mode: 'NEAR_DATE' },
    ],
  },
  {
    id: 'FRESH_FROZEN',
    title: 'Thực phẩm tươi sống & Đông lạnh',
    subtitle: 'Thịt sạch MeatDeli, rau WinEco, trái cây & đồ đông lạnh',
    accent: '#15803d',
    children: [
      { id: 'Thịt sạch MeatDeli', title: 'Thịt sạch MeatDeli', mode: 'CAT', category: 'Thịt sạch MeatDeli' },
      { id: 'Rau củ quả tươi WinEco', title: 'Rau củ quả tươi WinEco', mode: 'CAT', category: 'Rau củ quả tươi WinEco' },
      { id: 'Trái cây nhập khẩu & Nội địa', title: 'Trái cây', mode: 'CAT', category: 'Trái cây nhập khẩu & Nội địa' },
      { id: 'Thực phẩm đông lạnh', title: 'Thực phẩm đông lạnh', mode: 'CAT', category: 'Thực phẩm đông lạnh' },
    ],
  },
  {
    id: 'DAIRY_DRINK_SNACK',
    title: 'Sữa, Đồ uống & Bánh kẹo',
    subtitle: 'Sữa tươi, sữa chua, nước giải khát, bia & bánh kẹo',
    accent: '#D32F2F',
    children: [
      { id: 'Sữa tươi & Sữa chua', title: 'Sữa tươi & Sữa chua', mode: 'CAT', category: 'Sữa tươi & Sữa chua' },
      { id: 'Nước giải khát & Trà', title: 'Nước giải khát & Trà', mode: 'CAT', category: 'Nước giải khát & Trà' },
      { id: 'Đồ uống có cồn & Bia', title: 'Đồ uống có cồn & Bia', mode: 'CAT', category: 'Đồ uống có cồn & Bia' },
      { id: 'Bánh kẹo & Đồ ăn vặt', title: 'Bánh kẹo & Đồ ăn vặt', mode: 'CAT', category: 'Bánh kẹo & Đồ ăn vặt' },
    ],
  },
  {
    id: 'DRY_GROCERY_HOME',
    title: 'Đồ khô, Gia vị & Nhu yếu phẩm',
    subtitle: 'Mì ăn liền, gia vị, hóa mỹ phẩm & giặt tẩy gia đình',
    accent: '#374151',
    children: [
      { id: 'Mì ăn liền & Đồ khô', title: 'Mì ăn liền & Đồ khô', mode: 'CAT', category: 'Mì ăn liền & Đồ khô' },
      { id: 'Gia vị & Nước chấm', title: 'Gia vị & Nước chấm', mode: 'CAT', category: 'Gia vị & Nước chấm' },
      { id: 'Hóa mỹ phẩm & Chăm sóc cá nhân', title: 'Hóa mỹ phẩm', mode: 'CAT', category: 'Hóa mỹ phẩm & Chăm sóc cá nhân' },
      { id: 'Giặt tẩy & Vệ sinh nhà cửa', title: 'Giặt tẩy & Vệ sinh', mode: 'CAT', category: 'Giặt tẩy & Vệ sinh nhà cửa' },
    ],
  },
];

export const MEGA_MENU_GROUPS = POS_TREE.map((g) => ({
  id: g.id,
  title: g.title,
  items: g.children.map((c) => ({
    id: c.id,
    label: c.title,
    mode: c.mode,
    category: c.category,
    level1Id: g.id,
    level2Id: c.id,
  })),
}));

export const CATEGORY_GROUPS = POS_TREE.filter((g) => g.id !== 'PROMO_GROUP').map((g) => ({
  title: g.title,
  items: g.children,
}));

export function normalizeVietnamese(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function matchesAccentInsensitive(haystack, query) {
  const q = normalizeVietnamese(query);
  if (!q) return true;
  return normalizeVietnamese(haystack).includes(q);
}

export function formatDateVN(raw) {
  if (!raw) return '-';
  const s = String(raw).slice(0, 10);
  const parts = s.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return s;
}

const CANONICAL_POS_GROUP_ALIAS = {
  'Thịt - Cá - Hải Sản': 'Thịt sạch MeatDeli',
  'Rau - Củ - Trái Cây': 'Rau củ quả tươi WinEco',
  'Thực Phẩm Đông Lạnh': 'Thực phẩm đông lạnh',
  'Sữa & Chế Phẩm Sữa': 'Sữa tươi & Sữa chua',
  'Đồ Uống - Giải Khát': 'Nước giải khát & Trà',
  'Đồ Uống Có Cồn': 'Đồ uống có cồn & Bia',
  'Bánh Kẹo': 'Bánh kẹo & Đồ ăn vặt',
  'Mì - Thực Phẩm Ăn Liền': 'Mì ăn liền & Đồ khô',
  'Thực Phẩm Khô': 'Mì ăn liền & Đồ khô',
  'Gia Vị & Dầu Ăn': 'Gia vị & Nước chấm',
  'Chăm Sóc Cá Nhân': 'Hóa mỹ phẩm & Chăm sóc cá nhân',
  'Chăm Sóc Bé': 'Hóa mỹ phẩm & Chăm sóc cá nhân',
  'Hóa Phẩm - Tẩy Rửa': 'Giặt tẩy & Vệ sinh nhà cửa',
  'Đồ Dùng Gia Đình': 'Giặt tẩy & Vệ sinh nhà cửa',
};

export function findPosPathForCategory(tenLoai) {
  const mappedTarget = CANONICAL_POS_GROUP_ALIAS[tenLoai] || tenLoai;
  for (const g of POS_TREE) {
    const child = g.children.find(
      (c) => c.category === mappedTarget || c.id === mappedTarget || c.category === tenLoai || c.id === tenLoai
    );
    if (child) return { level1: g, level2: child };
  }
  return {
    level1: { id: 'OTHER', title: 'Ngành hàng khác' },
    level2: { id: tenLoai || 'Khác', title: tenLoai || 'Khác' },
  };
}

export const STORAGE_GROUPS = [
  {
    id: 'COOL',
    title: 'Hàng Mát (Bảo quản lạnh 0–4°C)',
    shortTitle: 'Hàng Mát',
    accent: '#D32F2F',
    match: (nhom) => normalizeVietnamese(nhom).includes('mat'),
  },
  {
    id: 'FROZEN',
    title: 'Hàng Đông Lạnh (Bảo quản âm sâu)',
    shortTitle: 'Hàng Đông Lạnh',
    accent: '#B71C1C',
    match: (nhom) => normalizeVietnamese(nhom).includes('dong'),
  },
  {
    id: 'DRY',
    title: 'Hàng Nhiệt Độ Thường (Kệ khô)',
    shortTitle: 'Hàng Nhiệt Độ Thường',
    accent: '#374151',
    match: (nhom) => {
      const n = normalizeVietnamese(nhom);
      return !n.includes('mat') && !n.includes('dong');
    },
  },
];

export function classifyStorageGroup(nhomBaoQuan) {
  return STORAGE_GROUPS.find((g) => g.match(nhomBaoQuan)) || STORAGE_GROUPS[2];
}

export const STAFF_DEPARTMENTS = [
  {
    id: 'MANAGEMENT',
    title: 'Ban Quản Lý Cửa Hàng',
    subtitle: 'Cửa hàng trưởng / Quản lý điều hành',
    accent: '#D32F2F',
  },
  {
    id: 'CASHIER_CS',
    title: 'Khối Thu Ngân & Dịch Vụ Khách Hàng',
    subtitle: 'Thu ngân, nhân viên bán hàng & chăm sóc WinClub',
    accent: '#B71C1C',
  },
  {
    id: 'WAREHOUSE_LOGISTICS',
    title: 'Khối Kho Vận & Tiếp Nhận Hàng',
    subtitle: 'Nhân viên kho, kiểm nhận & xử lý cận date',
    accent: '#374151',
  },
];

export function classifyStaffDepartment(chucVu) {
  const n = normalizeVietnamese(chucVu);
  if (n.includes('truong') || n.includes('quan ly')) return STAFF_DEPARTMENTS[0];
  if (n.includes('kho') || n.includes('tiep nhan')) return STAFF_DEPARTMENTS[2];
  return STAFF_DEPARTMENTS[1];
}

const CATEGORY_VISUALS = {
  'Thịt - Cá - Hải Sản': { label: 'Thịt & Hải sản', bg: '#fef2f2', color: '#b91c1c' },
  'Thịt sạch MeatDeli': { label: 'Thịt tươi', bg: '#fef2f2', color: '#b91c1c' },
  'Rau - Củ - Trái Cây': { label: 'Rau củ & Trái cây', bg: '#f0fdf4', color: '#15803d' },
  'Rau củ quả tươi WinEco': { label: 'Rau củ WinEco', bg: '#f0fdf4', color: '#15803d' },
  'Thực Phẩm Đông Lạnh': { label: 'Đông lạnh', bg: '#fef2f2', color: '#991b1b' },
  'Thực phẩm đông lạnh': { label: 'Đông lạnh', bg: '#fef2f2', color: '#991b1b' },
  'Trái cây nhập khẩu & Nội địa': { label: 'Trái cây', bg: '#fff7ed', color: '#c2410c' },
  'Sữa & Chế Phẩm Sữa': { label: 'Sữa & Sữa chua', bg: '#f9fafb', color: '#374151' },
  'Sữa tươi & Sữa chua': { label: 'Sữa & Sữa chua', bg: '#f9fafb', color: '#374151' },
  'Đồ Uống - Giải Khát': { label: 'Giải khát', bg: '#f9fafb', color: '#374151' },
  'Nước giải khát & Trà': { label: 'Giải khát', bg: '#f9fafb', color: '#374151' },
  'Bánh Kẹo': { label: 'Bánh kẹo', bg: '#fefce8', color: '#a16207' },
  'Bánh kẹo & Đồ ăn vặt': { label: 'Bánh kẹo', bg: '#fefce8', color: '#a16207' },
  'Đồ Uống Có Cồn': { label: 'Đồ uống', bg: '#fffbeb', color: '#b45309' },
  'Đồ uống có cồn & Bia': { label: 'Đồ uống', bg: '#fffbeb', color: '#b45309' },
  'Mì - Thực Phẩm Ăn Liền': { label: 'Mì & Ăn liền', bg: '#fff7ed', color: '#c2410c' },
  'Thực Phẩm Khô': { label: 'Đồ khô', bg: '#fff7ed', color: '#c2410c' },
  'Mì ăn liền & Đồ khô': { label: 'Đồ khô', bg: '#fff7ed', color: '#c2410c' },
  'Gia Vị & Dầu Ăn': { label: 'Gia vị', bg: '#f9fafb', color: '#374151' },
  'Gia vị & Nước chấm': { label: 'Gia vị', bg: '#f9fafb', color: '#374151' },
  'Chăm Sóc Cá Nhân': { label: 'Chăm sóc CN', bg: '#fdf2f8', color: '#be185d' },
  'Hóa mỹ phẩm & Chăm sóc cá nhân': { label: 'Chăm sóc CN', bg: '#fdf2f8', color: '#be185d' },
  'Hóa Phẩm - Tẩy Rửa': { label: 'Tẩy rửa', bg: '#f9fafb', color: '#374151' },
  'Giặt tẩy & Vệ sinh nhà cửa': { label: 'Gia dụng', bg: '#f9fafb', color: '#374151' },
  'Chăm Sóc Bé': { label: 'Mẹ & Bé', bg: '#fdf2f8', color: '#be185d' },
  'Đồ Dùng Gia Đình': { label: 'Gia dụng', bg: '#f9fafb', color: '#374151' },
  'Điện Gia Dụng': { label: 'Điện gia dụng', bg: '#f9fafb', color: '#374151' },
  'Văn Phòng Phẩm - Đồ Chơi': { label: 'VPP & Đồ chơi', bg: '#f9fafb', color: '#374151' },
  'Trứng - Đậu Hũ': { label: 'Trứng & Đậu hũ', bg: '#fefce8', color: '#a16207' },
  'Thực Phẩm Chế Biến': { label: 'Chế biến', bg: '#fef2f2', color: '#991b1b' },
};

export function getCategoryVisual(tenLoai, nhomBaoQuan) {
  if (CATEGORY_VISUALS[tenLoai]) return CATEGORY_VISUALS[tenLoai];
  const n = normalizeVietnamese(nhomBaoQuan);
  if (n.includes('dong')) return { label: 'Đông lạnh', bg: '#fef2f2', color: '#991b1b' };
  if (n.includes('mat')) return { label: 'Hàng mát', bg: '#fff5f5', color: '#b91c1c' };
  return { label: tenLoai || 'Sản phẩm', bg: '#f9fafb', color: '#4b5563' };
}
