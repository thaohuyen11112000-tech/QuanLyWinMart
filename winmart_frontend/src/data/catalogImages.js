import { WINMART_CATALOG } from './winmart_catalog.generated.js';

const RAW_PRODUCT_FILES = [
  'ba-chi-bo-uc-kiaora-cat-lat-375g.jpg',
  'ban-chai-danh-rang-closeup-precision-long-chai-sieu-mem.png',
  'banh-bao-chi-tong-hop-300g.webp',
  'banh-bao-kim-sa-kitkool-240g.jpg',
  'banh-choco-pie-orion-hop-396g.jpg',
  'banh-cracker-dinh-duong-afc-vi-lua-mi-hop-200g.png',
  'banh-custas-kem-trung-orion-hop-276g.png',
  'banh-dau-hoang-gia.jpg',
  'banh-dau-xanh-hoang-gia-chinh-dao-truong-tho-200g.jpg',
  'banh-gao-ngot-vi-pho-mai-bap-one-one-goi-118g.jpg',
  'banh-gao-nhat-ichi-vi-mat-ong-kameda-goi-180g.jpg',
  'banh-kem-xop-phomai-richeese-nabati-cheese-wafer-320g-16gr-x20.png',
  'banh-mochi-nhan-tong-hop-yuki-love-450g.jpg',
  'banh-phong-tom-sa-giang-goi-100g.jpg',
  'banh-que-vi-kem-la-dua-cosy-goi-132g.png',
  'banh-qui-gullon-doradas-al-horno-330g.jpg',
  'banh-quy-bo-danisa-hop-454g.jpg',
  'banh-quy-kem-vani-oreo-goi-264-6g.png',
  'banh-quy-maria-khong-duong-400g.jpg',
  'banh-quy-marine-boy-vi-tom-nuong-moi-do-orion-hop-32g.png',
  'banh-snack-khoai-tay-tuoi-vi-tao-bien-o-star-goi-90g.png',
  'banh-trang-mam-ruoc-vi-goi-125g.jpg',
  'bao-cao-su-durex-invisible-3s.jpg',
  'bap-cai-tim.jpg',
  'bia-333-export-thung-24-lon-x-330ml.jpg',
  'bia-heineken-abv-5-lon-cao-330ml.jpg',
  'bia-hoi-ha-noi-habeco-abv-4-1-lon-500ml.jpg',
  'bia-huda-abv-4-7-lon-330ml.png',
  'bia-sai-gon-special-abv-4-9-lon-sleek-330ml.jpg',
  'bia-tiger-crystal-bac-abv-4-6-lon-330ml.jpg',
  'bich-6-goi-karo-banh-trung-cha-bong-pho-mai-26g.jpg',
  'binh-xit-con-trung-raid-khong-mui-600ml.jpg',
  'binh-xit-ruoi-muoi-ars-chai-600ml.jpg',
  'bo-doi-nuoc-suc-mieng-diet-khuan-listerine-cool-mint-750ml.jpg',
  'bo-kho-vissan-hop-200g.jpg',
  'bo-thuc-vat-cao-cap-meizan-80g.png',
  'bo-xong-duoi-muoi-jumbo-120g.png',
  'bot-giat-ariel-dam-me-tui-650g.png',
  'bot-giat-omo-he-bot-thong-minh-tui-3kg.jpg',
  'bot-mi-da-dung-meizan-goi-1kg.png',
  'buoi-hong-da-xanh-mien-tay.png',
  'bup-mang-tuoi-kim-boi-goi-500g.jpg',
  'ca-basa-khong-dau.jpg',
  'ca-chua-beef-globalgap-khay-500g.png',
  'ca-com-say-gion-an-lien-an-vinh-hop-100g.jpg',
  'ca-hoi-uc-nguyen-con.jpg',
  'ca-phe-hoa-tan-3-trong-1-nescafe-sua-da-hop-200g-10-goi-x-20g.png',
  'ca-phe-pho-sua-da-maccoffee-24gx10-240g.png',
  'cai-bo-xoi-wineco-goi-300g.jpg',
  'cai-cuc-300g.jpg',
  'cai-thao.jpg',
  'cam-ruot-vang-uc.jpg',
  'chan-ga-vi-cay-chef-biggy-30g.jpg',
  'chanh-co-hat-250g.jpg',
  'chao-thit-bam-vifon-goi-50g.jpg',
  'closeup-kdr-whitenow-bluesapphire-100g.png',
  'combo-hanh-la-ngo-ri-50g.jpg',
  'creamer-dac-sua-pha-che-nutimilk-hop-1284g.jpg',
  'cu-nghe-100g.jpeg',
  'cua-dong-xay.jpg',
  'dao-cao-rau-gillette-vector.jpeg',
  'dau-goi-bac-ha-head-shoulders-850ml.jpeg',
  'dau-goi-clear-9-thao-duoc-co-truyen-630g.jpg',
  'dau-goi-duong-toc-sieu-muot-enchanteur-charming-650g.png',
  'dau-goi-pantene-pro-v-duong-toc-suon-muot-ong-a-650g.jpeg',
  'dau-goi-romano-classic-650g.png',
  'dau-goi-tresemme-keratin-smooth-vao-nep-muot-ma-chai-480g.png',
  'dau-goi-x-men-for-boss-perfumed-shampoo-650g.png',
  'dua-chuot-baby-dua-leo-500g.png',
  'dua-luoi-sach-de-vuong-king-size-ruot-cam.jpg',
  'dung-dich-xong-duoi-muoi-ars-nomat-p60-45ml.jpg',
  'ga-ta-nguyen-con-3f.jpeg',
  'gao-ngoc-nuong-st-25-dac-san-3kg.png',
  'gia-do-wineco-300g.jpg',
  'giay-ve-sinh-pulppy-10-cuon-mau-xanh-2-lop.jpg',
  'hanh-la-wineco-goi-100g.jpg',
  'hat-dieu-lua-tuan-dat-hop-450g.jpg',
  'hat-lac-nhan-thu-dung-500g.jpg',
  'hat-sen-thu-dung-goi-500g.jpg',
  'hygiene-ng-huong-hoa-mau-don-3l.png',
  'kem-danh-rang-ps-bao-ve-123-baking-soda-huong-thao-hop-230g.jpg',
  'kem-rua-mat-trang-hoan-hao-hada-labo-perfect-white-arbutin-cleanser-80g.png',
  'kem-u-danh-cho-toc-phuc-hoi-loreal-200ml.png',
  'keo-deo-chupa-chups-bites-goi-90g.jpg',
  'keo-gum-khong-duong-huong-viet-quat-xylitol-hop-145g.jpg',
  'keo-mem-alpenliebe-huong-trai-cay-87-5g.jpg',
  'keo-mem-huong-trai-cay-sugus-goi-210g.jpg',
  'keo-socola-nhan-dau-phong-m-m-s-goi-100g.jpeg',
  'keo-socola-snickers-240g.jpg',
  'keo-sua-caramen-alpenliebe-goi-120g.jpg',
  'kho-bo-vi-ca-ry-soi-200g.jpg',
  'kho-ca-com-sua-an-vinh-khay-200g.jpg',
  'kho-ca-du-sua-hoa-doanh-goi-200g.jpg',
  'khoai-lang-mat.jpg',
  'la-kim-miwon-tam-gia-vi-22g.jpg',
  'la-me-50g.jpg',
  'lan-khu-mui-nivea-men-silver-protect-chai-50ml.jpg',
  'lap-xuong-vissan-mai-que-lo-goi-200g.jpg',
  'loc-4-chai-sua-chua-uong-probi-light-it-duong-130ml.jpg',
  'loc-4-hop-sua-chua-an-meiji-dau-tay-90g.jpg',
  'loc-4-hop-sua-chua-uong-cam-co-thach-nuvi-170ml.jpg',
  'loc-4-hop-sua-chua-uong-th-milk-huong-cam-180ml.jpg',
  'loc-4-hop-sua-chua-uong-vi-cam-yomost-170ml.png',
  'loc-4-hop-sua-tuoi-tiet-trung-nutimilk100-co-duong-180ml.jpg',
  'loc-6-chai-tra-chanh-voi-sa-fuzetea-450ml.png',
  'mang-ong-kho-nau-ngay-kim-boi-goi-500g.jpg',
  'mang-tay-xanh-200g.jpeg',
  'mat-na-toc-phuc-hoi-hu-ton-tsubaki-hu-180g.png',
  'meat-dui-toi-ga.jpg',
  'meatdeli-canh-ga.jpg',
  'meatdeli-dui-ga-rut-xuong.jpg',
  'meatdeli-phi-le-uc-ga.jpg',
  'meatdeli-pre-bap-gio-cuon-s.jpg',
  'meatdeli-pre-suon-st-louis-s.jpg',
  'meatdeli-pre-thit-suon-than-suon-non-s.jpg',
  'meatdeli-thit-ba-roi-heo-s.jpg',
  'meatdeli-thit-dui-heo-s.jpg',
  'mi-an-lien-bongoyang-hanil-food-goi-200g.jpg',
  'mi-hao-hao-mini-handy-tom-chua-cay-47g.jpg',
  'mi-khoai-tay-omachi-special-bo-ham-xot-vang-thung-30-goi-x-92g.png',
  'mi-ly-dai-kokomi-tom-chua-cay-co-thit-90g.png',
  'mi-shin-nongshim-ly-75g.jpg',
  'mi-spaghetti-olivoila-soi-n-5-500g.png',
  'mi-vi-bo-cay-paldo-goi-1kg.jpg',
  'mi-xao-tuong-den-vifon-khay-90g.jpg',
  'milo-sua-uong-lua-mach-115ml.jpg',
  'mui-tau-ngo-gai-50g.webp',
  'nam-dong-co-nam-huong-200g.jpg',
  'nam-hon-hop-300g.jpg',
  'nam-huong-dong-nam-viet-200g.webp',
  'ngheu-sach-lenger-khay-1-2kg.jpg',
  'ngheu-sach-lenger-khay-600g.jpg',
  'ngu-coc-an-sang-koko-krunch-vi-so-co-la-nestle-hop-330g.jpg',
  'ngu-coc-an-sang-milo-nestle-hop-330g.jpg',
  'ngu-coc-trai-cay-calbee-482g.jpg',
  'nhong-tam.jpg',
  'nom-sua-tinh-gia-nhat-minh-goi-350g.jpg',
  'nui-hinh-xoan-meizan-goi-300g.png',
  'nuoc-giai-khat-co-gas-pepsico-chai-1-5-lit.png',
  'nuoc-giat-dam-dac-essence-dang-chai-1-9l.jpg',
  'nuoc-giat-downy-huong-oai-tui-3-9kg.png',
  'nuoc-giat-huong-nu-hoa-surf-tui-3-1kg.png',
  'nuoc-giat-quan-ao-em-be-d-nee-lovely-sky-can-3l.jpeg',
  'nuoc-giat-xa-maxkleen-ultra-kep-huong-hoa-nang-tui-2-4kg.png',
  'nuoc-lau-kinh-gift-540ml.jpg',
  'nuoc-lau-san-gift-pink-sakura-can-3-8kg.jpg',
  'nuoc-lau-san-sunlight-huong-hoa-lily-can-3-6kg.png',
  'nuoc-lau-san-sunlight-tinh-dau-thao-moc-huong-hoa-bac-ha-1kg.png',
  'nuoc-rua-chen-bat-sunlight-thien-nhien-muoi-khoang-va-lo-hoi-chai-750g.jpg',
  'nuoc-rua-chen-sunlight-lo-hoi.jpg',
  'nuoc-rua-chen-sunlight-tra-xanh-chai-750g.jpg',
  'nuoc-rua-chen-suzy-huong-bac-ha-chai-2-1kg.jpg',
  'nuoc-rua-tay-lifebuoy-bao-ve-vuot-troi-10-chai-500g.jpg',
  'nuoc-soda-co-gas-schweppes-thung-24-lon-x-330ml.jpg',
  'nuoc-uong-dong-chai-aquafina-thung-24-chai-x-355ml.png',
  'nuoc-xa-comfort-nuoc-hoa-thien-nhien-sofia-tui-3-2l.jpg',
  'nuoc-xa-vai-comfort-cham-soc-chuyen-sau-1-lan-xa-huong-ban-mai-tui-3-8l.jpg',
  'ot-chuong-mau-baby-hfg-250g.jpg',
  'pepsi-ngk-c-gaz-v-chanh-k-calo-chai390ml.png',
  'pho-mai-con-bo-cuoi-8m-112g.jpg',
  'pho-mai-vinamilk-hop-120g-8-mieng.png',
  'pho-mai-vuong-belcube-vi-sua-con-bo-cuoi-goi-125g.jpg',
  'rockstar-nuoc-tang-luc-250ml.png',
  'rong-bien-gion-tron-gia-vi-miwon-30g.png',
  'salami-kho-ong-gia-ika-goi-100g.jpg',
  'snach-khoai-tay-lay-s-tom-hum-cay-lon-105-g.jpg',
  'snack-khoai-tay-lay-s-stax-vi-tu-nhien-lon-110g.jpg',
  'snack-vi-bo-luc-lac-poca-goi-75g.jpg',
  'so-co-la-kitkat-chunky-goi-38g.jpg',
  'socola-trung-kinder-joy-be-gai-hop-20g.jpeg',
  'sua-chua-an-loveyogurt-tran-chau-duong-den-hop-100g.png',
  'sua-chua-an-tu-nhien-farmers-union-greek-style-500g.jpg',
  'sua-chua-an-vinamilk-love-yogurt-green-farm-it-duong-hop-100g.jpg',
  'sua-chua-co-duong-nutifood-hop-100g.jpg',
  'sua-chua-hoff-vi-nguyen-ban-vi-4-hop-55g.jpg',
  'sua-chua-nuti-nha-dam-hop-100g.jpg',
  'sua-chua-uong-kun-vi-kem-dau-thung-24-tui-x-110ml.jpg',
  'sua-chua-uong-len-men-bentagen-khong-beo-loc-4-85ml.jpg',
  'sua-chua-uong-len-men-vi-tu-nhien-betagen-chai-700ml.png',
  'sua-chua-uong-men-song-huong-vanilla-tu-nhien-th-true-yogurt-loc-4-hop-x-100ml.jpg',
  'sua-chua-uong-susu-huong-cam-goi-110ml.jpg',
  'sua-chua-vi-mam-xoi-movenpick-100g.jpg',
  'sua-dac-co-duong-ong-tho-do-lon-380g.jpeg',
  'sua-dac-co-duong-ong-tho-trang-lon-380g.jpg',
  'sua-dac-dutch-lady-blue-380g.png',
  'sua-dau-nanh-hanh-nhan-vinamilk-4-hop-x-180ml.jpg',
  'sua-dau-nanh-hat-oc-cho-vinamilk-loc-4-hop-x-180ml.png',
  'sua-rua-mat-dat-set-trang-senka-perfect-whiteclay-120g.jpg',
  'sua-rua-mat-senka-danh-cho-da-mun-100-g.jpg',
  'sua-tiet-trung-fristi-dutch-lady-huong-tao-loc-6-hop-x-80ml.png',
  'sua-tuoi-thanh-trung-dalat-milk-khong-duong-hop-450ml.jpg',
  'sua-tuoi-tiet-trung-devondale-nguyen-chat-6-hop-x-200ml.jpg',
  'sua-tuoi-tiet-trung-nguyen-chat-th-true-milk-hop-1-lit.jpg',
  'sua-tuoi-tiet-trung-nguyen-chat-th-true-milk-thung-48-goi-x-220ml.jpg',
  'sua-tuoi-tiet-trung-vinamilk-co-duong-hop-1-lit.jpg',
  'suon-non-lua-mach-chay-an-nhien-150g.jpg',
  'sup-lo-bong-cai-xanh.jpg',
  'tao-ambrosia-canada.png',
  'tao-bien-godbawee-goi-3-x-15g.jpg',
  'thit-ap-chao-ponnie-340g.png',
  'thit-bo-new-zealand-hamburger-kiaora-khay-200g.jpg',
  'thit-hop-spam-classic-hop-340g.jpg',
  'thit-than-bo.jpg',
  'thuc-uong-lua-mach-vi-so-co-la-ovaltine-loc-4-hop-x-180ml.png',
  'thung-20-goi-mi-acecook-an-lien-siukay-cay-7-cap-do-vi-hai-san-128g.jpeg',
  'thung-24-chai-nuoc-giai-khat-huong-cam-fanta-chai-390ml.jpg',
  'thung-24-chai-nuoc-khoang-thien-nhien-vivant-500ml.png',
  'thung-24-chai-nuoc-ngot-coca-390ml.jpg',
  'thung-24-chai-nuoc-uong-huong-vi-trai-cay-nhiet-doi-pororo-235ml.jpg',
  'thung-24-chai-nuoc-uong-isotonic-7-up-revive-500ml.png',
  'thung-24-chai-tea-tra-olong-vi-chanh-455ml.png',
  'thung-24-lon-nuoc-tang-luc-sting-huong-dau-330ml.png',
  'thung-30-goi-mi-an-lien-vi-tom-chua-cay-reeva-goi-65gvvvvvvvvvvvv.jpg',
  'thung-30-goi-mi-khoai-tay-vi-cua-be-rau-ram-cung-dinh-79g.jpg',
  'thung-30-goi-mi-tom-chua-cay-hao-hao-vina-acecook-75g.jpg',
  'thung-30-goi-pho-ga-an-lien-vifon-65g.jpg',
  'thung-36-hop-sua-dau-nanh-fami-canxi-200ml.png',
  'thuoc-nhuom-nam-bigen-101-mau-den.jpg',
  'tinh-chat-chong-nang-hieu-chinh-sac-da-sunplay-skin-aqua-tone-up-uv-essence-spf-50-pa-50g.jpg',
  'tom-su-non-tu-nhien-hdc-hop-200g.jpg',
  'tra-nestea-vi-vai-huong-hoa-lai-144g.jpg',
  'tra-sua-go-thai-son-330ml.jpg',
  'vang-sua-uong-huong-vani-zott-monte-loc-4-chai-x-95ml.jpg',
  'vi-4-hop-vang-sua-mixxi-huong-vani-75g.jpg',
  'vi-4-hop-vang-sua-monte-so-co-la-55g.png',
  'wax-tao-kieu-toc-gatsby-mat-hard-75g.jpg',
  'xit-con-trung-jumbo-huong-lai-600ml.jpeg',
  'xit-khu-mui-toan-than-romano-force-150ml.jpg',
  'xit-nuoc-hoa-toan-than-axe-cho-nam-gold-temptation-chai-135ml.png',
  'xit-toc-sieu-cung-gatsby-160g.jpg',
  'xit-vai-huyen-bi-downy-chai-370ml.jpeg',
  'xoai-cat-chu-chu-chin.jpg',
  'xuc-xich-lac-pho-mai-bap-bo-heo-cao-boi-64g.jpeg',
  'yen-mach-dinh-duong-tip-top-an-lien-goi-350g.jpg',
  'yen-mach-nguyen-chat-an-lien-nhap-khau-uc-xuan-an-hop-400g.jpg',
  'yen-mach-nguyen-chat-oganic-xuan-an-goi-400g.jpg',
];

export const WINMART_CATEGORIES = [
  { id: 'gia-sieu-re', name: 'Giá Siêu Rẻ', kind: 'promo' },
  { id: 'uu-dai-hoi-vien', name: 'Ưu Đãi Hội Viên', kind: 'member' },
  { id: 'sua-che-pham-sua', name: 'Sữa & Chế Phẩm Sữa', kind: 'category' },
  { id: 'rau-cu-trai-cay', name: 'Rau - Củ - Trái Cây', kind: 'category' },
  { id: 'hoa-pham-tay-rua', name: 'Hóa Phẩm - Tẩy Rửa', kind: 'category' },
  { id: 'cham-soc-ca-nhan', name: 'Chăm Sóc Cá Nhân', kind: 'category' },
  { id: 'thit-ca-hai-san', name: 'Thịt - Cá - Hải Sản', kind: 'category' },
  { id: 'banh-keo', name: 'Bánh Kẹo', kind: 'category' },
  { id: 'do-uong-co-con', name: 'Đồ Uống Có Cồn', kind: 'category' },
  { id: 'do-uong-giai-khat', name: 'Đồ Uống - Giải Khát', kind: 'category' },
  { id: 'mi-thuc-pham-an-lien', name: 'Mì - Thực Phẩm Ăn Liền', kind: 'category' },
  { id: 'thuc-pham-kho', name: 'Thực Phẩm Khô', kind: 'category' },
  { id: 'thuc-pham-che-bien', name: 'Thực Phẩm Chế Biến', kind: 'category' },
  { id: 'gia-vi', name: 'Gia vị', kind: 'category' },
  { id: 'thuc-pham-dong-lanh', name: 'Thực Phẩm Đông Lạnh', kind: 'category' },
  { id: 'do-dung-gia-dinh', name: 'Đồ Dùng Gia Đình', kind: 'category' },
];

const CATEGORY_RULES = [
  {
    test: /(?:^|-)(bia|ruou|vang|cider|abv)(?:-|$)/,
    category: 'Đồ Uống Có Cồn',
    storage: 'Ướp lạnh 6–10°C, tránh ánh nắng trực tiếp',
    packageType: 'can',
    liquidColor: '#F5B027',
  },
  {
    test: /(?:^|-)(bot-giat|nuoc-giat|nuoc-xa|nuoc-lau|nuoc-rua|xit-vai|giay-ve-sinh|xit-con-trung|binh-xit|bo-xong|dung-dich-xong|hygiene)(?:-|$)/,
    category: 'Hóa Phẩm - Tẩy Rửa',
    storage: 'Nơi khô ráo, tránh ánh nắng trực tiếp',
    packageType: 'pack',
    liquidColor: '#60A5FA',
  },
  {
    test: /(?:^|-)(dau-goi|kem-danh-rang|nuoc-suc-mieng|ban-chai|closeup|kem-rua-mat|sua-rua-mat|kem-u|mat-na|lan-khu-mui|dao-cao|xit-khu-mui|xit-nuoc-hoa|xit-toc|wax|thuoc-nhuom|tinh-chat-chong-nang|bao-cao-su)(?:-|$)/,
    category: 'Chăm Sóc Cá Nhân',
    storage: 'Nhiệt độ phòng, đậy kín nắp sau dùng',
    packageType: 'box',
    liquidColor: '#E0F2FE',
  },
  {
    test: /(?:^|-)(lap-xuong|salami|thit-hop|thit-ap-chao|cha-bong|xuc-xich)(?:-|$)/,
    category: 'Thực Phẩm Chế Biến',
    storage: 'Giữ lạnh 2–6°C sau khi mở bao bì',
    packageType: 'tray',
    liquidColor: null,
  },
  {
    test: /(?:^|-)(banh-bao|mochi)(?:-|$)/,
    category: 'Thực Phẩm Đông Lạnh',
    storage: 'Bảo quản đông -18°C, hấp nóng trước khi dùng',
    packageType: 'tray',
    liquidColor: null,
  },
  {
    test: /(?:^|-)(mi|chao|pho|bun|hu-tieu)(?:-|$)/,
    category: 'Mì - Thực Phẩm Ăn Liền',
    storage: 'Nơi khô ráo, thoáng mát, tránh ẩm',
    packageType: 'pouch',
    liquidColor: '#D97706',
  },
  {
    test: /(?:^|-)(nuoc-giai-khat|nuoc-soda|nuoc-uong|nuoc-khoang|nuoc-tang-luc|tra|ca-phe|milo|rockstar|pepsi|aquafina|fuzetea|schweppes|thuc-uong-lua-mach)(?:-|$)/,
    category: 'Đồ Uống - Giải Khát',
    storage: 'Ngon hơn khi ướp lạnh 4–10°C',
    packageType: 'bottle',
    liquidColor: '#7C2D12',
  },
  {
    test: /(?:^|-)(sua-chua|pho-mai|vang-sua|bo-thuc-vat|creamer|sua-tuoi|sua-dac|sua-dau-nanh|sua-tiet-trung)(?:-|$)/,
    category: 'Sữa & Chế Phẩm Sữa',
    storage: 'Bảo quản mát 2–8°C sau khi mở',
    packageType: 'carton',
    liquidColor: '#FFFBEB',
  },
  {
    test: /(?:^|-)(banh|keo|snack|snach|so-co-la|socola|ngu-coc|hat|rong-bien|chan-ga)(?:-|$)/,
    category: 'Bánh Kẹo',
    storage: 'Nơi thoáng mát, tránh ẩm mốc',
    packageType: 'pouch',
    liquidColor: null,
  },
  {
    test: /(?:^|-)(gao|bot-mi|yen-mach|bo-kho|kho|la-kim|chay-an-nhien)(?:-|$)/,
    category: 'Thực Phẩm Khô',
    storage: 'Nơi khô ráo, kín gió',
    packageType: 'pouch',
    liquidColor: null,
  },
  {
    test: /(?:^|-)(meat|meatdeli|ga|ca|tom|ngheu|cua|nhong|ba-chi-bo|thit-bo|thit-than-bo)(?:-|$)/,
    category: 'Thịt - Cá - Hải Sản',
    storage: 'Giữ lạnh 0–4°C, chế biến trong ngày',
    packageType: 'tray',
    liquidColor: null,
  },
  {
    test: /(?:^|-)(cai|bap-cai|buoi|cam|chanh|ca-chua|dua-chuot|dua-luoi|ot|khoai|mang|nam|gia-do|hanh|mui|combo|la-me|cu-nghe|sup-lo|tao|xoai)(?:-|$)/,
    category: 'Rau - Củ - Trái Cây',
    storage: 'Bảo quản mát 5–10°C, dùng sớm',
    packageType: 'tray',
    liquidColor: null,
  },
];

const DEFAULT_PRICE_BY_CATEGORY = {
  'Đồ Uống Có Cồn': { cost: 16000, price: 22000, stock: 48, days: 180 },
  'Hóa Phẩm - Tẩy Rửa': { cost: 68000, price: 89000, stock: 36, days: 365 },
  'Chăm Sóc Cá Nhân': { cost: 54000, price: 75000, stock: 40, days: 365 },
  'Đồ Uống - Giải Khát': { cost: 14000, price: 19000, stock: 60, days: 180 },
  'Sữa & Chế Phẩm Sữa': { cost: 26000, price: 35000, stock: 32, days: 21 },
  'Bánh Kẹo': { cost: 18000, price: 26000, stock: 50, days: 120 },
  'Mì - Thực Phẩm Ăn Liền': { cost: 9000, price: 14000, stock: 70, days: 180 },
  'Thực Phẩm Khô': { cost: 32000, price: 45000, stock: 45, days: 240 },
  'Thực Phẩm Chế Biến': { cost: 48000, price: 66000, stock: 28, days: 14 },
  'Thực Phẩm Đông Lạnh': { cost: 52000, price: 72000, stock: 24, days: 30 },
  'Thịt - Cá - Hải Sản': { cost: 72000, price: 98000, stock: 18, days: 3 },
  'Rau - Củ - Trái Cây': { cost: 16000, price: 24000, stock: 24, days: 4 },
};

const TITLE_REPLACEMENTS = [
  ['snach', 'snack'],
  ['oganic', 'organic'],
  ['goi-65gvvvvvvvvvvvv', 'goi-65g'],
  ['truong-tho200g', 'truong-tho-200g'],
];

const UPPERCASE_TOKENS = new Set(['st', 'uv', 'spf', 'pa', 'abv', 'ngk', 'p60', '3f', '3l', '1l']);
const SVG_PLACEHOLDER_IMG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" viewBox="0 0 240 180"><rect width="240" height="180" fill="#F3F4F6"/><text x="120" y="96" text-anchor="middle" fill="#6B7280" font-family="Arial,sans-serif" font-size="13">WinMart</text></svg>'
  );
const PLACEHOLDER_IMG = SVG_PLACEHOLDER_IMG;

function toPlainSlug(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function isHttpUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function normalizeLocalPath(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed.startsWith('blob:') || isHttpUrl(trimmed) || trimmed.startsWith('data:')) {
    return '';
  }
  const clean = trimmed.replace(/^\/public/, '');
  return clean.startsWith('/') ? clean : `/images/products/${clean}`;
}

function buildWinmartImageIndex() {
  const byCode = new Map();
  const bySlug = new Map();
  const byUrlSlug = new Map();

  for (const item of Array.isArray(WINMART_CATALOG) ? WINMART_CATALOG : []) {
    const img = item?.sourceImageUrl?.trim();
    if (!isHttpUrl(img)) continue;

    if (item.MaSP) byCode.set(String(item.MaSP).toUpperCase(), img);

    const nameSlug = toPlainSlug(item.TenSP || '');
    if (nameSlug && !bySlug.has(nameSlug)) bySlug.set(nameSlug, img);

    const urlSlug = toPlainSlug(item.sourceUrl || '');
    if (urlSlug && !byUrlSlug.has(urlSlug)) byUrlSlug.set(urlSlug, img);
  }

  return { byCode, bySlug, byUrlSlug };
}

const WINMART_IMAGE_INDEX = buildWinmartImageIndex();

export function resolveRemoteProductImage(productOrFile) {
  if (!productOrFile) return '';

  if (typeof productOrFile === 'object') {
    if (isHttpUrl(productOrFile.sourceImageUrl)) {
      return productOrFile.sourceImageUrl.trim();
    }
    const code = String(productOrFile.MaSP || '').toUpperCase();
    if (code && WINMART_IMAGE_INDEX.byCode.has(code)) {
      return WINMART_IMAGE_INDEX.byCode.get(code);
    }
    const urlSlug = toPlainSlug(productOrFile.sourceUrl || '');
    if (urlSlug && WINMART_IMAGE_INDEX.byUrlSlug.has(urlSlug)) {
      return WINMART_IMAGE_INDEX.byUrlSlug.get(urlSlug);
    }
    const nameSlug = toPlainSlug(productOrFile.TenSP || '');
    if (nameSlug && WINMART_IMAGE_INDEX.bySlug.has(nameSlug)) {
      return WINMART_IMAGE_INDEX.bySlug.get(nameSlug);
    }
  }

  const rawFile =
    typeof productOrFile === 'string'
      ? productOrFile
      : productOrFile.fileName || productOrFile.HinhAnh || '';
  const slug = normalizeSlug(rawFile.split('/').pop() || '');
  if (slug && WINMART_IMAGE_INDEX.bySlug.has(slug)) {
    return WINMART_IMAGE_INDEX.bySlug.get(slug);
  }

  return '';
}

function getLocalFallbackSrc(product) {
  if (!product || typeof product !== 'object') return '';
  return (
    normalizeLocalPath(product.localImage) ||
    (product.fileName ? `/images/products/${String(product.fileName).trim()}` : '') ||
    normalizeLocalPath(product.HinhAnh) ||
    ''
  );
}

export function getProductImageSrc(product) {
  const remote = resolveRemoteProductImage(product);
  if (remote) return remote;

  const local = getLocalFallbackSrc(product);
  if (local) return local;

  const directImg = String(product?.HinhAnh || '').trim();
  if (isHttpUrl(directImg) || directImg.startsWith('data:image/')) return directImg;

  return PLACEHOLDER_IMG;
}

export function handleProductImageError(event, product) {
  const img = event?.currentTarget;
  if (!img) return;

  const local = getLocalFallbackSrc(product);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const localFull = local ? `${origin}${local}` : '';

  if (local && img.dataset.triedLocal !== '1' && img.src !== localFull) {
    img.dataset.triedLocal = '1';
    img.src = local;
    return;
  }

  if (img.dataset.triedPlaceholder !== '1') {
    img.dataset.triedPlaceholder = '1';
    img.src = PLACEHOLDER_IMG;
    return;
  }

  img.onerror = null;
}

function normalizeSlug(filename) {
  let base = filename.replace(/\.(jpe?g|png|webp)$/i, '').toLowerCase();
  for (const [wrong, right] of TITLE_REPLACEMENTS) {
    base = base.replaceAll(wrong, right);
  }
  return base;
}

function inferRule(slug) {
  for (const rule of CATEGORY_RULES) {
    if (rule.test.test(slug)) return rule;
  }
  return {
    category: 'Đồ Dùng Gia Đình',
    storage: 'Bảo quản nơi khô ráo, thoáng mát',
    packageType: 'box',
    liquidColor: null,
  };
}

function inferUnit(slug) {
  if (slug.startsWith('thung-')) return 'Thùng';
  if (slug.startsWith('loc-')) return 'Lốc';
  if (slug.startsWith('vi-')) return 'Vỉ';
  if (slug.includes('-hop-') || slug.startsWith('hop-')) return 'Hộp';
  if (slug.includes('-chai-') || slug.startsWith('chai-')) return 'Chai';
  if (slug.includes('-lon-') || slug.startsWith('lon-')) return 'Lon';
  if (slug.includes('-can-') || slug.startsWith('can-')) return 'Can';
  if (slug.includes('-khay-')) return 'Khay';
  if (slug.includes('-cuon-')) return 'Cuộn';
  if (slug.includes('-goi-') || slug.includes('-tui-') || slug.includes('-bich-')) return 'Gói';
  return 'SP';
}

function inferPackCount(slug, unit) {
  const thungMatch = slug.match(/thung-(\d+)/);
  if (thungMatch) return Number(thungMatch[1]);
  const locMatch = slug.match(/loc-(\d+)/);
  if (locMatch) return Number(locMatch[1]);
  const viMatch = slug.match(/vi-(\d+)/);
  if (viMatch) return Number(viMatch[1]);
  const bichMatch = slug.match(/bich-(\d+)/);
  if (bichMatch) return Number(bichMatch[1]);
  const innerMatch = slug.match(/x-(\d+)|(\d+)-goi/);
  if (innerMatch) return Number(innerMatch[1] || innerMatch[2]);
  if (unit === 'Thùng') return 24;
  if (unit === 'Lốc') return 4;
  return 1;
}

function inferLiquidColor(slug, fallbackColor) {
  if (slug.includes('tra-xanh') || slug.includes('lo-hoi') || slug.includes('chanh')) return '#84CC16';
  if (slug.includes('cam') || slug.includes('fanta') || slug.includes('mirinda')) return '#F97316';
  if (slug.includes('dau') || slug.includes('sting')) return '#EF4444';
  if (slug.includes('ca-phe') || slug.includes('milo') || slug.includes('ovaltine')) return '#5C3A21';
  if (slug.includes('pepsi') || slug.includes('coca')) return '#3B1C14';
  if (slug.includes('aquafina') || slug.includes('vivant') || slug.includes('soda')) return '#BAE6FD';
  return fallbackColor;
}

function inferCapacity(slug) {
  const match = slug.match(/(\d+(?:[.-]\d+)?\s?(?:kg|g|gr|ml|l|lit|cuon|lon|chai|hop|goi))/i);
  return match ? match[1].replace('-', '.') : 'Tiêu chuẩn';
}

function inferPricing(category, unit) {
  const base = DEFAULT_PRICE_BY_CATEGORY[category] || {
    cost: 35000,
    price: 49000,
    stock: 30,
    days: 180,
  };
  let multiplier = 1;
  if (unit === 'Thùng') multiplier = 6.5;
  else if (unit === 'Lốc') multiplier = 2.2;
  else if (unit === 'Vỉ' || unit === 'Khay' || unit === 'Can') multiplier = 1.6;
  else if (unit === 'Hộp') multiplier = 1.25;

  const cost = Math.round((base.cost * multiplier) / 1000) * 1000;
  const price = Math.max(cost + 3000, Math.round((base.price * multiplier) / 1000) * 1000);
  const stock = unit === 'Thùng' ? Math.max(6, Math.round(base.stock / 3)) : base.stock;
  const hsd = new Date(Date.now() + base.days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  return { cost, price, stock, hsd, daysLeft: base.days };
}

function slugToTitle(filename) {
  const base = normalizeSlug(filename);
  const parts = base.split('-').filter(Boolean);
  return parts
    .map((word, idx) => {
      if (UPPERCASE_TOKENS.has(word)) return word.toUpperCase();
      if (idx === 0) return word.charAt(0).toUpperCase() + word.slice(1);
      return word;
    })
    .join(' ');
}

export const CATALOG_IMAGE_PRODUCTS = RAW_PRODUCT_FILES.map((file, index) => {
  const code = `SP${String(index + 1).padStart(3, '0')}`;
  const slug = normalizeSlug(file);
  const rule = inferRule(slug);
  const unit = inferUnit(slug);
  const packCount = inferPackCount(slug, unit);
  const liquidColor = inferLiquidColor(slug, rule.liquidColor);
  const capacity = inferCapacity(slug);
  const pricing = inferPricing(rule.category, unit);
  const title = slugToTitle(file);
  const localSrc = `/images/products/${file}`;
  const remoteSrc = resolveRemoteProductImage({ fileName: file, TenSP: title, HinhAnh: localSrc });

  return {
    MaSP: code,
    TenSP: title,
    TenLoai: rule.category,
    DonVi: unit,
    QuyCach: capacity,
    PackCount: packCount,
    LiquidColor: liquidColor,
    MoTa: `${title} · Quy cách ${capacity} · ${packCount > 1 ? `${packCount} phần/quy cách` : unit}.`,
    NhomBaoQuan: rule.storage,
    PackageType: rule.packageType,
    GiaNhap: pricing.cost,
    GiaBan: pricing.price,
    GiaKM: null,
    SoLuongTon: pricing.stock,
    SoLuongTonKho: pricing.stock,
    HSD: pricing.hsd,
    HanSuDung: pricing.hsd,
    SoNgayConLai: pricing.daysLeft,
    HinhAnh: remoteSrc || localSrc,
    localImage: localSrc,
    sourceImageUrl: remoteSrc,
    fileName: file,
  };
});