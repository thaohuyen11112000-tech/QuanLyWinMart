export const WINMART_CATEGORIES = [
  { id: 'gia-sieu-re', name: 'Giá Siêu Rẻ', kind: 'promo' },
  { id: 'uu-dai-hoi-vien', name: 'Ưu Đãi Hội Viên', kind: 'member' },
  { id: 'sua-cac-loai', name: 'Sữa các loại', kind: 'category' },
  { id: 'rau-cu-trai-cay', name: 'Rau - Củ - Trái Cây', kind: 'category' },
  { id: 'hoa-pham-tay-rua', name: 'Hóa Phẩm - Tẩy rửa', kind: 'category' },
  { id: 'cham-soc-ca-nhan', name: 'Chăm Sóc Cá Nhân', kind: 'category' },
  { id: 'thit-hai-san-tuoi', name: 'Thịt - Hải Sản Tươi', kind: 'category' },
  { id: 'banh-keo', name: 'Bánh Kẹo', kind: 'category' },
  { id: 'do-uong-co-con', name: 'Đồ uống có cồn', kind: 'category' },
  { id: 'do-uong-giai-khat', name: 'Đồ Uống - Giải Khát', kind: 'category' },
  { id: 'mi-thuc-pham-an-lien', name: 'Mì - Thực Phẩm Ăn Liền', kind: 'category' },
  { id: 'thuc-pham-kho', name: 'Thực Phẩm Khô', kind: 'category' },
  { id: 'thuc-pham-che-bien', name: 'Thực Phẩm Chế Biến', kind: 'category' },
  { id: 'gia-vi', name: 'Gia vị', kind: 'category' },
  { id: 'thuc-pham-dong-lanh', name: 'Thực Phẩm Đông Lạnh', kind: 'category' },
  { id: 'trung-dau-hu', name: 'Trứng - Đậu Hũ', kind: 'category' },
  { id: 'cham-soc-be', name: 'Chăm Sóc Bé', kind: 'category' },
  { id: 'do-dung-gia-dinh', name: 'Đồ Dùng Gia Đình', kind: 'category' },
  { id: 'dien-gia-dung', name: 'Điện Gia Dụng', kind: 'category' },
  { id: 'van-phong-pham-do-choi', name: 'Văn Phòng Phẩm - Đồ Chơi', kind: 'category' },
];

export const LEGACY_CATEGORY_TO_WINMART = {
  'Chăm sóc nhà cửa': 'Hóa Phẩm - Tẩy rửa',
  'Chăm sóc cá nhân': 'Chăm Sóc Cá Nhân',
  'Đồ uống': 'Đồ Uống - Giải Khát',
  'Sữa & chế phẩm': 'Sữa các loại',
  'Bánh kẹo & ăn vặt': 'Bánh Kẹo',
  'Thực phẩm khô': 'Thực Phẩm Khô',
  'Thịt, cá & hải sản': 'Thịt - Hải Sản Tươi',
  'Rau củ & trái cây': 'Rau - Củ - Trái Cây',
  'Khác': 'Đồ Dùng Gia Đình',
};

export const WINMART_CATEGORY_RULES = [
  {
    test: /(?:^|-)(bia|ruou|vang|cider|abv)(?:-|$)/,
    category: 'Đồ uống có cồn',
  },
  {
    test: /(?:^|-)(bot-giat|nuoc-giat|nuoc-xa|nuoc-lau|nuoc-rua|xit-vai|giay-ve-sinh|xit-con-trung|binh-xit|bo-xong|dung-dich-xong|hygiene)(?:-|$)/,
    category: 'Hóa Phẩm - Tẩy rửa',
  },
  {
    test: /(?:^|-)(dau-goi|kem-danh-rang|nuoc-suc-mieng|ban-chai|closeup|kem-rua-mat|sua-rua-mat|kem-u|mat-na|lan-khu-mui|dao-cao|xit-khu-mui|xit-nuoc-hoa|xit-toc|wax|thuoc-nhuom|tinh-chat-chong-nang|bao-cao-su)(?:-|$)/,
    category: 'Chăm Sóc Cá Nhân',
  },
  {
    test: /(?:^|-)(nuoc-giai-khat|nuoc-soda|nuoc-uong|nuoc-khoang|nuoc-tang-luc|tra|ca-phe|milo|rockstar|pepsi|aquafina|fuzetea|schweppes|thuc-uong-lua-mach)(?:-|$)/,
    category: 'Đồ Uống - Giải Khát',
  },
  {
    test: /(?:^|-)(sua-chua|pho-mai|vang-sua|bo-thuc-vat|creamer|sua-tuoi|sua-dac|sua-dau-nanh|sua-tiet-trung)(?:-|$)/,
    category: 'Sữa các loại',
  },
  {
    test: /(?:^|-)(banh|keo|snack|snach|so-co-la|socola|ngu-coc|hat|rong-bien|chan-ga)(?:-|$)/,
    category: 'Bánh Kẹo',
  },
  {
    test: /(?:^|-)(mi|chao|pho|bun|hu-tieu)(?:-|$)/,
    category: 'Mì - Thực Phẩm Ăn Liền',
  },
  {
    test: /(?:^|-)(gao|bot-mi|yen-mach|bo-kho|kho|la-kim|chay-an-nhien)(?:-|$)/,
    category: 'Thực Phẩm Khô',
  },
  {
    test: /(?:^|-)(lap-xuong|salami|thit-hop|thit-ap-chao|cha-bong|xuc-xich)(?:-|$)/,
    category: 'Thực Phẩm Chế Biến',
  },
  {
    test: /(?:^|-)(nuoc-mam|nuoc-tuong|tuong-ot|tuong-ca|hat-nem|bot-ngot|duong|muoi|tieu|dau-an|gia-vi)(?:-|$)/,
    category: 'Gia vị',
  },
  {
    test: /(?:^|-)(dong-lanh|vien-tha-lau|nem-ran|banh-bao|mochi)(?:-|$)/,
    category: 'Thực Phẩm Đông Lạnh',
  },
  {
    test: /(?:^|-)(trung|dau-hu|dau-phu)(?:-|$)/,
    category: 'Trứng - Đậu Hũ',
  },
  {
    test: /(?:^|-)(ta-bim|khan-uot|sua-bot|bot-an-dam|do-choi-tre-em)(?:-|$)/,
    category: 'Chăm Sóc Bé',
  },
  {
    test: /(?:^|-)(meat|meatdeli|ga|ca|tom|ngheu|cua|nhong|ba-chi-bo|thit-bo|thit-than-bo)(?:-|$)/,
    category: 'Thịt - Hải Sản Tươi',
  },
  {
    test: /(?:^|-)(cai|bap-cai|buoi|cam|chanh|ca-chua|dua-chuot|dua-luoi|ot|khoai|mang|nam|gia-do|hanh|mui|combo|la-me|cu-nghe|sup-lo|tao|xoai)(?:-|$)/,
    category: 'Rau - Củ - Trái Cây',
  },
];

export function mapToWinmartCategory(rawCategory = '', slug = '') {
  const cleanSlug = String(slug || '').toLowerCase();
  for (const rule of WINMART_CATEGORY_RULES) {
    if (cleanSlug && rule.test.test(cleanSlug)) return rule.category;
  }
  if (LEGACY_CATEGORY_TO_WINMART[rawCategory]) {
    return LEGACY_CATEGORY_TO_WINMART[rawCategory];
  }
  const matched = WINMART_CATEGORIES.find(
    (item) => item.name.toLowerCase() === String(rawCategory || '').trim().toLowerCase()
  );
  return matched ? matched.name : 'Đồ Dùng Gia Đình';
}