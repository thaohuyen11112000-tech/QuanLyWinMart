export const MEGA_MENU_GROUPS = [
  {
    title: 'Ưu đãi & Hội viên',
    items: [
      { label: 'Khuyến mãi / Giá tốt', mode: 'PROMO' },
      { label: 'Ưu đãi Hội viên WiN', mode: 'MEMBER' },
    ],
  },
  {
    title: 'Thực phẩm tươi sống & Đông lạnh',
    items: [
      { label: 'Thịt sạch MeatDeli', mode: 'CAT', category: 'Thịt sạch MeatDeli' },
      { label: 'Rau củ quả tươi WinEco', mode: 'CAT', category: 'Rau củ quả tươi WinEco' },
      { label: 'Thực phẩm đông lạnh', mode: 'CAT', category: 'Thực phẩm đông lạnh' },
      { label: 'Trái cây nhập khẩu & Nội địa', mode: 'CAT', category: 'Trái cây nhập khẩu & Nội địa' },
    ],
  },
  {
    title: 'Sữa, Đồ uống & Bánh kẹo',
    items: [
      { label: 'Sữa tươi & Sữa chua', mode: 'CAT', category: 'Sữa tươi & Sữa chua' },
      { label: 'Nước giải khát & Trà', mode: 'CAT', category: 'Nước giải khát & Trà' },
      { label: 'Bánh kẹo & Đồ ăn vặt', mode: 'CAT', category: 'Bánh kẹo & Đồ ăn vặt' },
      { label: 'Đồ uống có cồn & Bia', mode: 'CAT', category: 'Đồ uống có cồn & Bia' },
    ],
  },
  {
    title: 'Đồ khô, Gia vị & Nhu yếu phẩm',
    items: [
      { label: 'Mì ăn liền & Đồ khô', mode: 'CAT', category: 'Mì ăn liền & Đồ khô' },
      { label: 'Gia vị & Nước chấm', mode: 'CAT', category: 'Gia vị & Nước chấm' },
    ],
  },
  {
    title: 'Chăm sóc cá nhân & Gia dụng',
    items: [
      { label: 'Hóa mỹ phẩm & Chăm sóc cá nhân', mode: 'CAT', category: 'Hóa mỹ phẩm & Chăm sóc cá nhân' },
      { label: 'Giặt tẩy & Vệ sinh nhà cửa', mode: 'CAT', category: 'Giặt tẩy & Vệ sinh nhà cửa' },
    ],
  },
];

export const CATEGORY_GROUPS = MEGA_MENU_GROUPS.filter((g) => g.items.every((i) => i.mode === 'CAT'));

/**
 * Chuẩn hóa chuỗi tiếng Việt (bỏ dấu, đ -> d, lowercase) để tìm kiếm không dấu chính xác.
 */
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

const CATEGORY_VISUALS = {
  'Thịt sạch MeatDeli': { icon: '🥩', bg: '#fef2f2', color: '#b91c1c' },
  'Rau củ quả tươi WinEco': { icon: '🥬', bg: '#f0fdf4', color: '#15803d' },
  'Thực phẩm đông lạnh': { icon: '❄️', bg: '#eff6ff', color: '#1d4ed8' },
  'Trái cây nhập khẩu & Nội địa': { icon: '🍎', bg: '#fff7ed', color: '#c2410c' },
  'Sữa tươi & Sữa chua': { icon: '🥛', bg: '#f0f9ff', color: '#0369a1' },
  'Nước giải khát & Trà': { icon: '🥤', bg: '#ecfeff', color: '#0e7490' },
  'Bánh kẹo & Đồ ăn vặt': { icon: '🍪', bg: '#fefce8', color: '#a16207' },
  'Đồ uống có cồn & Bia': { icon: '🍺', bg: '#fffbeb', color: '#b45309' },
  'Mì ăn liền & Đồ khô': { icon: '🍜', bg: '#fff7ed', color: '#c2410c' },
  'Gia vị & Nước chấm': { icon: '🧂', bg: '#faf5ff', color: '#7e22ce' },
  'Hóa mỹ phẩm & Chăm sóc cá nhân': { icon: '🧴', bg: '#fdf2f8', color: '#be185d' },
  'Giặt tẩy & Vệ sinh nhà cửa': { icon: '🧽', bg: '#f0fdfa', color: '#0f766e' },
};

export function getCategoryVisual(tenLoai, nhomBaoQuan) {
  if (CATEGORY_VISUALS[tenLoai]) return CATEGORY_VISUALS[tenLoai];
  const n = normalizeVietnamese(nhomBaoQuan);
  if (n.includes('dong')) return { icon: '❄️', bg: '#eff6ff', color: '#1d4ed8' };
  if (n.includes('mat')) return { icon: '🧊', bg: '#f0f9ff', color: '#0369a1' };
  return { icon: '🛒', bg: '#f9fafb', color: '#4b5563' };
}
