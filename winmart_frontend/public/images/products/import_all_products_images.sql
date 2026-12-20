USE QuanLyWinMart;
GO

IF COL_LENGTH('dbo.SANPHAM', 'HinhAnh') IS NULL
BEGIN
    ALTER TABLE dbo.SANPHAM ADD HinhAnh NVARCHAR(255) NULL;
END
GO

-- [SP001] ba-chi-bo-uc-kiaora-cat-lat-375g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ba-chi-bo-uc-kiaora-cat-lat-375g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ba chi bo%';
-- [SP002] ban-chai-danh-rang-closeup-precision-long-chai-sieu-mem
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ban-chai-danh-rang-closeup-precision-long-chai-sieu-mem.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ban danh rang%';
-- [SP003] banh-bao-chi-tong-hop-300g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-bao-chi-tong-hop-300g.webp' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh bao chi%';
-- [SP004] banh-bao-kim-sa-kitkool-240g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-bao-kim-sa-kitkool-240g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh bao kim%';
-- [SP005] banh-choco-pie-orion-hop-396g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-choco-pie-orion-hop-396g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh choco pie%';
-- [SP006] banh-cracker-dinh-duong-afc-vi-lua-mi-hop-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-cracker-dinh-duong-afc-vi-lua-mi-hop-200g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh cracker dinh%';
-- [SP007] banh-custas-kem-trung-orion-hop-276g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-custas-kem-trung-orion-hop-276g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh custas kem%';
-- [SP008] banh-dau-hoang-gia
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-dau-hoang-gia.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh dau hoang%';
-- [SP009] banh-dau-xanh-hoang-gia-chinh-dao-truong-tho200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-dau-xanh-hoang-gia-chinh-dao-truong-tho200g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh dau xanh%';
-- [SP010] banh-gao-ngot-vi-pho-mai-bap-one-one-goi-118g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-gao-ngot-vi-pho-mai-bap-one-one-goi-118g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh gao ngot%';
-- [SP011] banh-gao-nhat-ichi-vi-mat-ong-kameda-goi-180g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-gao-nhat-ichi-vi-mat-ong-kameda-goi-180g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh gao nhat%';
-- [SP012] banh-kem-xop-phomai-richeese-nabati-cheese-wafer-320g-16gr-x20
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-kem-xop-phomai-richeese-nabati-cheese-wafer-320g-16gr-x20.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh kem xop%';
-- [SP013] banh-mochi-nhan-tong-hop-yuki-love-450g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-mochi-nhan-tong-hop-yuki-love-450g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh mochi nhan%';
-- [SP014] banh-phong-tom-sa-giang-goi-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-phong-tom-sa-giang-goi-100g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh phong tom%';
-- [SP015] banh-que-vi-kem-la-dua-cosy-goi-132g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-que-vi-kem-la-dua-cosy-goi-132g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh que kem%';
-- [SP016] banh-qui-gullon-doradas-al-horno-330g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-qui-gullon-doradas-al-horno-330g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh qui gullon%';
-- [SP017] banh-quy-bo-danisa-hop-454g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-quy-bo-danisa-hop-454g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh quy bo%';
-- [SP018] banh-quy-kem-vani-oreo-goi-264-6g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-quy-kem-vani-oreo-goi-264-6g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh quy kem%';
-- [SP019] banh-quy-maria-khong-duong-400g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-quy-maria-khong-duong-400g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh quy maria%';
-- [SP020] banh-quy-marine-boy-vi-tom-nuong-moi-do-orion-hop-32g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-quy-marine-boy-vi-tom-nuong-moi-do-orion-hop-32g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh quy marine%';
-- [SP021] banh-snack-khoai-tay-tuoi-vi-tao-bien-o-star-goi-90g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-snack-khoai-tay-tuoi-vi-tao-bien-o-star-goi-90g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh snack khoai%';
-- [SP022] banh-trang-mam-ruoc-vi-goi-125g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/banh-trang-mam-ruoc-vi-goi-125g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%banh trang mam%';
-- [SP023] bao-cao-su-durex-invisible-3s
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bao-cao-su-durex-invisible-3s.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bao cao su%';
-- [SP024] bap-cai-tim
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bap-cai-tim.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bap cai tim%';
-- [SP025] bia-333-export-thung-24-lon-x-330ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bia-333-export-thung-24-lon-x-330ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bia export%';
-- [SP026] bia-heineken-abv-5-lon-cao-330ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bia-heineken-abv-5-lon-cao-330ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bia heineken abv%';
-- [SP027] bia-hoi-ha-noi-habeco-abv-4-1-lon-500ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bia-hoi-ha-noi-habeco-abv-4-1-lon-500ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bia hoi ha%';
-- [SP028] bia-huda-abv-4-7-lon-330ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bia-huda-abv-4-7-lon-330ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bia huda abv%';
-- [SP029] bia-sai-gon-special-abv-4-9-lon-sleek-330ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bia-sai-gon-special-abv-4-9-lon-sleek-330ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bia sai gon%';
-- [SP030] bia-tiger-crystal-bac-abv-4-6-lon-330ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bia-tiger-crystal-bac-abv-4-6-lon-330ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bia tiger crystal%';
-- [SP031] bich-6-goi-karo-banh-trung-cha-bong-pho-mai-26g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bich-6-goi-karo-banh-trung-cha-bong-pho-mai-26g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%karo banh trung%';
-- [SP032] binh-xit-con-trung-raid-khong-mui-600ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/binh-xit-con-trung-raid-khong-mui-600ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%binh xit con%';
-- [SP033] binh-xit-ruoi-muoi-ars-chai-600ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/binh-xit-ruoi-muoi-ars-chai-600ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%binh xit ruoi%';
-- [SP034] bo-doi-nuoc-suc-mieng-diet-khuan-listerine-cool-mint-750ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bo-doi-nuoc-suc-mieng-diet-khuan-listerine-cool-mint-750ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bo doi nuoc%';
-- [SP035] bo-kho-vissan-hop-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bo-kho-vissan-hop-200g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bo kho vissan%';
-- [SP036] bot-giat-ariel-dam-me-tui-650g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bot-giat-ariel-dam-me-tui-650g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bot giat ariel%';
-- [SP037] bot-giat-omo-he-bot-thong-minh-tui-3kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bot-giat-omo-he-bot-thong-minh-tui-3kg.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bot giat omo%';
-- [SP038] bo-thuc-vat-cao-cap-meizan-80g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bo-thuc-vat-cao-cap-meizan-80g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bo thuc vat%';
-- [SP039] bot-mi-da-dung-meizan-goi-1kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bot-mi-da-dung-meizan-goi-1kg.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bot mi da%';
-- [SP040] bo-xong-duoi-muoi-jumbo-120g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bo-xong-duoi-muoi-jumbo-120g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bo xong duoi%';
-- [SP041] buoi-hong-da-xanh-mien-tay
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/buoi-hong-da-xanh-mien-tay.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%buoi hong da%';
-- [SP042] bup-mang-tuoi-kim-boi-goi-500g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/bup-mang-tuoi-kim-boi-goi-500g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%bup mang tuoi%';
-- [SP043] ca-basa-khong-dau
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ca-basa-khong-dau.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ca basa khong%';
-- [SP044] ca-chua-beef-globalgap-khay-500g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ca-chua-beef-globalgap-khay-500g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ca chua beef%';
-- [SP045] ca-com-say-gion-an-lien-an-vinh-hop-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ca-com-say-gion-an-lien-an-vinh-hop-100g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ca com say%';
-- [SP046] ca-hoi-uc-nguyen-con
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ca-hoi-uc-nguyen-con.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ca hoi uc%';
-- [SP047] cai-bo-xoi-wineco-goi-300g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/cai-bo-xoi-wineco-goi-300g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%cai bo xoi%';
-- [SP048] cai-cuc-300g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/cai-cuc-300g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%cai cuc%';
-- [SP049] cai-thao
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/cai-thao.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%cai thao%';
-- [SP050] cam-ruot-vang-uc
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/cam-ruot-vang-uc.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%cam ruot vang%';
-- [SP051] ca-phe-hoa-tan-3-trong-1-nescafe-sua-da-hop-200g-10-goi-x-20g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ca-phe-hoa-tan-3-trong-1-nescafe-sua-da-hop-200g-10-goi-x-20g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ca phe hoa%';
-- [SP052] ca-phe-pho-sua-da-maccoffee-24gx10-240g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ca-phe-pho-sua-da-maccoffee-24gx10-240g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ca phe pho%';
-- [SP053] chan-ga-vi-cay-chef-biggy-30g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/chan-ga-vi-cay-chef-biggy-30g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%chan ga cay%';
-- [SP054] chanh-co-hat-250g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/chanh-co-hat-250g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%chanh co hat%';
-- [SP055] chao-thit-bam-vifon-goi-50g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/chao-thit-bam-vifon-goi-50g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%chao thit bam%';
-- [SP056] closeup-kdr-whitenow-bluesapphire-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/closeup-kdr-whitenow-bluesapphire-100g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%closeup kdr whitenow%';
-- [SP057] combo-hanh-la-ngo-ri-50g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/combo-hanh-la-ngo-ri-50g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%combo hanh la%';
-- [SP058] creamer-dac-sua-pha-che-nutimilk-hop-1284g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/creamer-dac-sua-pha-che-nutimilk-hop-1284g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%creamer dac sua%';
-- [SP059] cua-dong-xay
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/cua-dong-xay.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%cua dong xay%';
-- [SP060] cu-nghe-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/cu-nghe-100g.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%cu nghe%';
-- [SP061] dao-cao-rau-gillette-vector
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/dao-cao-rau-gillette-vector.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%dao cao rau%';
-- [SP062] dau-goi-bac-ha-head-shoulders-850ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/dau-goi-bac-ha-head-shoulders-850ml.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%dau bac ha%';
-- [SP063] dau-goi-clear-9-thao-duoc-co-truyen-630g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/dau-goi-clear-9-thao-duoc-co-truyen-630g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%dau clear thao%';
-- [SP064] dau-goi-duong-toc-sieu-muot-enchanteur-charming-650g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/dau-goi-duong-toc-sieu-muot-enchanteur-charming-650g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%dau duong toc%';
-- [SP065] dau-goi-pantene-pro-v-duong-toc-suon-muot-ong-a-650g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/dau-goi-pantene-pro-v-duong-toc-suon-muot-ong-a-650g.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%dau pantene pro%';
-- [SP066] dau-goi-romano-classic-650g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/dau-goi-romano-classic-650g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%dau romano classic%';
-- [SP067] dau-goi-tresemme-keratin-smooth-vao-nep-muot-ma-chai-480g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/dau-goi-tresemme-keratin-smooth-vao-nep-muot-ma-chai-480g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%dau tresemme keratin%';
-- [SP068] dau-goi-x-men-for-boss-perfumed-shampoo-650g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/dau-goi-x-men-for-boss-perfumed-shampoo-650g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%dau men for%';
-- [SP069] dua-chuot-baby-dua-leo-500g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/dua-chuot-baby-dua-leo-500g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%dua chuot baby%';
-- [SP070] dua-luoi-sach-de-vuong-king-size-ruot-cam
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/dua-luoi-sach-de-vuong-king-size-ruot-cam.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%dua luoi sach%';
-- [SP071] dung-dich-xong-duoi-muoi-ars-nomat-p60-45ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/dung-dich-xong-duoi-muoi-ars-nomat-p60-45ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%dung dich xong%';
-- [SP072] gao-ngoc-nuong-st-25-dac-san-3kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/gao-ngoc-nuong-st-25-dac-san-3kg.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%gao ngoc nuong%';
-- [SP073] ga-ta-nguyen-con-3f
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ga-ta-nguyen-con-3f.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ga ta nguyen%';
-- [SP074] gia-do-wineco-300g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/gia-do-wineco-300g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%gia do wineco%';
-- [SP075] giay-ve-sinh-pulppy-10-cuon-mau-xanh-2-lop
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/giay-ve-sinh-pulppy-10-cuon-mau-xanh-2-lop.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%giay ve sinh%';
-- [SP076] hanh-la-wineco-goi-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/hanh-la-wineco-goi-100g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%hanh la wineco%';
-- [SP077] hat-dieu-lua-tuan-dat-hop-450g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/hat-dieu-lua-tuan-dat-hop-450g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%hat dieu lua%';
-- [SP078] hat-lac-nhan-thu-dung-500g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/hat-lac-nhan-thu-dung-500g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%hat lac nhan%';
-- [SP079] hat-sen-thu-dung-goi-500g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/hat-sen-thu-dung-goi-500g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%hat sen thu%';
-- [SP080] hygiene-ng-huong-hoa-mau-don-3l
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/hygiene-ng-huong-hoa-mau-don-3l.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%hygiene ng huong%';
-- [SP081] kem-danh-rang-ps-bao-ve-123-baking-soda-huong-thao-hop-230g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/kem-danh-rang-ps-bao-ve-123-baking-soda-huong-thao-hop-230g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%kem danh rang%';
-- [SP082] kem-rua-mat-trang-hoan-hao-hada-labo-perfect-white-arbutin-cleanser-80g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/kem-rua-mat-trang-hoan-hao-hada-labo-perfect-white-arbutin-cleanser-80g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%kem rua mat%';
-- [SP083] kem-u-danh-cho-toc-phuc-hoi-loreal-200ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/kem-u-danh-cho-toc-phuc-hoi-loreal-200ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%kem u danh%';
-- [SP084] keo-deo-chupa-chups-bites-goi-90g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/keo-deo-chupa-chups-bites-goi-90g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%keo deo chupa%';
-- [SP085] keo-gum-khong-duong-huong-viet-quat-xylitol-hop-145g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/keo-gum-khong-duong-huong-viet-quat-xylitol-hop-145g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%keo gum khong%';
-- [SP086] keo-mem-alpenliebe-huong-trai-cay-87-5g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/keo-mem-alpenliebe-huong-trai-cay-87-5g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%keo mem alpenliebe%';
-- [SP087] keo-mem-huong-trai-cay-sugus-goi-210g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/keo-mem-huong-trai-cay-sugus-goi-210g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%keo mem huong%';
-- [SP088] keo-socola-nhan-dau-phong-m-m-s-goi-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/keo-socola-nhan-dau-phong-m-m-s-goi-100g.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%keo socola nhan%';
-- [SP089] keo-socola-snickers-240g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/keo-socola-snickers-240g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%keo socola snickers%';
-- [SP090] keo-sua-caramen-alpenliebe-goi-120g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/keo-sua-caramen-alpenliebe-goi-120g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%keo sua caramen%';
-- [SP091] khoai-lang-mat
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/khoai-lang-mat.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%khoai lang mat%';
-- [SP092] kho-bo-vi-ca-ry-soi-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/kho-bo-vi-ca-ry-soi-200g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%kho bo ca%';
-- [SP093] kho-ca-com-sua-an-vinh-khay-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/kho-ca-com-sua-an-vinh-khay-200g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%kho ca com%';
-- [SP094] kho-ca-du-sua-hoa-doanh-goi-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/kho-ca-du-sua-hoa-doanh-goi-200g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%kho ca du%';
-- [SP095] la-kim-miwon-tam-gia-vi-22g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/la-kim-miwon-tam-gia-vi-22g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%la kim miwon%';
-- [SP096] la-me-50g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/la-me-50g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%la me%';
-- [SP097] lan-khu-mui-nivea-men-silver-protect-chai-50ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/lan-khu-mui-nivea-men-silver-protect-chai-50ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%lan khu mui%';
-- [SP098] lap-xuong-vissan-mai-que-lo-goi-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/lap-xuong-vissan-mai-que-lo-goi-200g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%lap xuong vissan%';
-- [SP099] loc-4-chai-sua-chua-uong-probi-light-it-duong-130ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/loc-4-chai-sua-chua-uong-probi-light-it-duong-130ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua uong%';
-- [SP100] loc-4-hop-sua-chua-an-meiji-dau-tay-90g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/loc-4-hop-sua-chua-an-meiji-dau-tay-90g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua an%';
-- [SP101] loc-4-hop-sua-chua-uong-cam-co-thach-nuvi-170ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/loc-4-hop-sua-chua-uong-cam-co-thach-nuvi-170ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua uong%';
-- [SP102] loc-4-hop-sua-chua-uong-th-milk-huong-cam-180ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/loc-4-hop-sua-chua-uong-th-milk-huong-cam-180ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua uong%';
-- [SP103] loc-4-hop-sua-chua-uong-vi-cam-yomost-170ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/loc-4-hop-sua-chua-uong-vi-cam-yomost-170ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua uong%';
-- [SP104] loc-4-hop-sua-tuoi-tiet-trung-nutimilk100-co-duong-180ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/loc-4-hop-sua-tuoi-tiet-trung-nutimilk100-co-duong-180ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua tuoi tiet%';
-- [SP105] loc-6-chai-tra-chanh-voi-sa-fuzetea-450ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/loc-6-chai-tra-chanh-voi-sa-fuzetea-450ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%tra chanh voi%';
-- [SP106] mang-ong-kho-nau-ngay-kim-boi-goi-500g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mang-ong-kho-nau-ngay-kim-boi-goi-500g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mang ong kho%';
-- [SP107] mang-tay-xanh-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mang-tay-xanh-200g.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mang tay xanh%';
-- [SP108] mat-na-toc-phuc-hoi-hu-ton-tsubaki-hu-180g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mat-na-toc-phuc-hoi-hu-ton-tsubaki-hu-180g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mat na toc%';
-- [SP109] meatdeli-canh-ga
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/meatdeli-canh-ga.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%meatdeli canh ga%';
-- [SP110] meatdeli-dui-ga-rut-xuong
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/meatdeli-dui-ga-rut-xuong.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%meatdeli dui ga%';
-- [SP111] meatdeli-phi-le-uc-ga
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/meatdeli-phi-le-uc-ga.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%meatdeli phi le%';
-- [SP112] meatdeli-pre-bap-gio-cuon-s
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/meatdeli-pre-bap-gio-cuon-s.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%meatdeli pre bap%';
-- [SP113] meatdeli-pre-suon-st-louis-s
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/meatdeli-pre-suon-st-louis-s.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%meatdeli pre suon%';
-- [SP114] meatdeli-pre-thit-suon-than-suon-non-s
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/meatdeli-pre-thit-suon-than-suon-non-s.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%meatdeli pre thit%';
-- [SP115] meatdeli-thit-ba-roi-heo-s
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/meatdeli-thit-ba-roi-heo-s.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%meatdeli thit ba%';
-- [SP116] meatdeli-thit-dui-heo-s
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/meatdeli-thit-dui-heo-s.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%meatdeli thit dui%';
-- [SP117] meat-dui-toi-ga
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/meat-dui-toi-ga.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%meat dui toi%';
-- [SP118] mi-an-lien-bongoyang-hanil-food-goi-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mi-an-lien-bongoyang-hanil-food-goi-200g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi an lien%';
-- [SP119] mi-hao-hao-mini-handy-tom-chua-cay-47g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mi-hao-hao-mini-handy-tom-chua-cay-47g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi hao hao%';
-- [SP120] mi-khoai-tay-omachi-special-bo-ham-xot-vang-thung-30-goi-x-92g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mi-khoai-tay-omachi-special-bo-ham-xot-vang-thung-30-goi-x-92g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi khoai tay%';
-- [SP121] milo-sua-uong-lua-mach-115ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/milo-sua-uong-lua-mach-115ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%milo sua uong%';
-- [SP122] mi-ly-dai-kokomi-tom-chua-cay-co-thit-90g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mi-ly-dai-kokomi-tom-chua-cay-co-thit-90g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi ly dai%';
-- [SP123] mi-shin-nongshim-ly-75g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mi-shin-nongshim-ly-75g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi shin nongshim%';
-- [SP124] mi-spaghetti-olivoila-soi-n-5-500g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mi-spaghetti-olivoila-soi-n-5-500g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi spaghetti olivoila%';
-- [SP125] mi-vi-bo-cay-paldo-goi-1kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mi-vi-bo-cay-paldo-goi-1kg.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi bo cay%';
-- [SP126] mi-xao-tuong-den-vifon-khay-90g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mi-xao-tuong-den-vifon-khay-90g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi xao tuong%';
-- [SP127] mui-tau-ngo-gai-50g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/mui-tau-ngo-gai-50g.webp' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mui tau ngo%';
-- [SP128] nam-dong-co-nam-huong-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nam-dong-co-nam-huong-200g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nam dong co%';
-- [SP129] nam-hon-hop-300g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nam-hon-hop-300g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nam hon%';
-- [SP130] nam-huong-dong-nam-viet-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nam-huong-dong-nam-viet-200g.webp' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nam huong dong%';
-- [SP131] ngheu-sach-lenger-khay-1-2kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ngheu-sach-lenger-khay-1-2kg.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ngheu sach lenger%';
-- [SP132] ngheu-sach-lenger-khay-600g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ngheu-sach-lenger-khay-600g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ngheu sach lenger%';
-- [SP133] ngu-coc-an-sang-koko-krunch-vi-so-co-la-nestle-hop-330g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ngu-coc-an-sang-koko-krunch-vi-so-co-la-nestle-hop-330g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ngu coc an%';
-- [SP134] ngu-coc-an-sang-milo-nestle-hop-330g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ngu-coc-an-sang-milo-nestle-hop-330g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ngu coc an%';
-- [SP135] ngu-coc-trai-cay-calbee-482g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ngu-coc-trai-cay-calbee-482g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ngu coc trai%';
-- [SP136] nhong-tam
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nhong-tam.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nhong tam%';
-- [SP137] nom-sua-tinh-gia-nhat-minh-goi-350g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nom-sua-tinh-gia-nhat-minh-goi-350g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nom sua tinh%';
-- [SP138] nui-hinh-xoan-meizan-goi-300g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nui-hinh-xoan-meizan-goi-300g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nui hinh xoan%';
-- [SP139] nuoc-giai-khat-co-gas-pepsico-chai-1-5-lit
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-giai-khat-co-gas-pepsico-chai-1-5-lit.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc giai khat%';
-- [SP140] nuoc-giat-dam-dac-essence-dang-chai-1-9l
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-giat-dam-dac-essence-dang-chai-1-9l.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc giat dam%';
-- [SP141] nuoc-giat-downy-huong-oai-tui-3-9kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-giat-downy-huong-oai-tui-3-9kg.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc giat downy%';
-- [SP142] nuoc-giat-huong-nuoc-hoa-surf-tui-3-1kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-giat-huong-nuoc-hoa-surf-tui-3-1kg.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc giat huong%';
-- [SP143] nuoc-giat-quan-ao-em-be-d-nee-lovely-sky-can-3l
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-giat-quan-ao-em-be-d-nee-lovely-sky-can-3l.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc giat quan%';
-- [SP144] nuoc-giat-xa-maxkleen-ultra-kep-huong-hoa-nang-tui-2-4kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-giat-xa-maxkleen-ultra-kep-huong-hoa-nang-tui-2-4kg.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc giat xa%';
-- [SP145] nuoc-lau-kinh-gift-540ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-lau-kinh-gift-540ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc lau kinh%';
-- [SP146] nuoc-lau-san-gift-pink-sakura-can-3-8kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-lau-san-gift-pink-sakura-can-3-8kg.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc lau san%';
-- [SP147] nuoc-lau-san-sunlight-huong-hoa-lily-can-3-6kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-lau-san-sunlight-huong-hoa-lily-can-3-6kg.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc lau san%';
-- [SP148] nuoc-lau-san-sunlight-tinh-dau-thao-moc-huong-hoa-bac-ha-1kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-lau-san-sunlight-tinh-dau-thao-moc-huong-hoa-bac-ha-1kg.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc lau san%';
-- [SP149] nuoc-rua-chen-bat-sunlight-thien-nhien-muoi-khoang-va-lo-hoi-chai-750g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-rua-chen-bat-sunlight-thien-nhien-muoi-khoang-va-lo-hoi-chai-750g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc rua chen%';
-- [SP150] nuoc-rua-chen-sunlight-lo-hoi
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-rua-chen-sunlight-lo-hoi.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc rua chen%';
-- [SP151] nuoc-rua-chen-sunlight-tra-xanh-chai-750g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-rua-chen-sunlight-tra-xanh-chai-750g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc rua chen%';
-- [SP152] nuoc-rua-chen-suzy-huong-bac-ha-chai-2-1kg
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-rua-chen-suzy-huong-bac-ha-chai-2-1kg.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc rua chen%';
-- [SP153] nuoc-rua-tay-lifebuoy-bao-ve-vuot-troi-10-chai-500g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-rua-tay-lifebuoy-bao-ve-vuot-troi-10-chai-500g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc rua tay%';
-- [SP154] nuoc-soda-co-gas-schweppes-thung-24-lon-x-330ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-soda-co-gas-schweppes-thung-24-lon-x-330ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc soda co%';
-- [SP155] nuoc-uong-dong-chai-aquafina-thung-24-chai-x-355ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-uong-dong-chai-aquafina-thung-24-chai-x-355ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc uong dong%';
-- [SP156] nuoc-xa-comfort-nuoc-hoa-thien-nhien-sofia-tui-3-2l
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-xa-comfort-nuoc-hoa-thien-nhien-sofia-tui-3-2l.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc xa comfort%';
-- [SP157] nuoc-xa-vai-comfort-cham-soc-chuyen-sau-1-lan-xa-huong-ban-mai-tui-3-8l
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/nuoc-xa-vai-comfort-cham-soc-chuyen-sau-1-lan-xa-huong-ban-mai-tui-3-8l.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc xa vai%';
-- [SP158] ot-chuong-mau-baby-hfg-250g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/ot-chuong-mau-baby-hfg-250g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%ot chuong mau%';
-- [SP159] pepsi-ngk-c-gaz-v-chanh-k-calo-chai390ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/pepsi-ngk-c-gaz-v-chanh-k-calo-chai390ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%pepsi ngk c%';
-- [SP160] pho-mai-con-bo-cuoi-8m-112g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/pho-mai-con-bo-cuoi-8m-112g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%pho mai con%';
-- [SP161] pho-mai-vinamilk-hop-120g-8-mieng
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/pho-mai-vinamilk-hop-120g-8-mieng.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%pho mai vinamilk%';
-- [SP162] pho-mai-vuong-belcube-vi-sua-con-bo-cuoi-goi-125g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/pho-mai-vuong-belcube-vi-sua-con-bo-cuoi-goi-125g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%pho mai vuong%';
-- [SP163] rockstar-nuoc-tang-luc-250ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/rockstar-nuoc-tang-luc-250ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%rockstar nuoc tang%';
-- [SP164] rong-bien-gion-tron-gia-vi-miwon-30g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/rong-bien-gion-tron-gia-vi-miwon-30g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%rong bien gion%';
-- [SP165] salami-kho-ong-gia-ika-goi-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/salami-kho-ong-gia-ika-goi-100g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%salami kho ong%';
-- [SP166] snach-khoai-tay-lay-s-tom-hum-cay-lon-105-g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/snach-khoai-tay-lay-s-tom-hum-cay-lon-105-g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%snach khoai tay%';
-- [SP167] snack-khoai-tay-lay-s-stax-vi-tu-nhien-lon-110g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/snack-khoai-tay-lay-s-stax-vi-tu-nhien-lon-110g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%snack khoai tay%';
-- [SP168] snack-vi-bo-luc-lac-poca-goi-75g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/snack-vi-bo-luc-lac-poca-goi-75g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%snack bo luc%';
-- [SP169] so-co-la-kitkat-chunky-goi-38g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/so-co-la-kitkat-chunky-goi-38g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%so co la%';
-- [SP170] socola-trung-kinder-joy-be-gai-hop-20g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/socola-trung-kinder-joy-be-gai-hop-20g.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%socola trung kinder%';
-- [SP171] sua-chua-an-loveyogurt-tran-chau-duong-den-hop-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-an-loveyogurt-tran-chau-duong-den-hop-100g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua an%';
-- [SP172] sua-chua-an-tu-nhien-farmers-union-greek-style-500g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-an-tu-nhien-farmers-union-greek-style-500g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua an%';
-- [SP173] sua-chua-an-vinamilk-love-yogurt-green-farm-it-duong-hop-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-an-vinamilk-love-yogurt-green-farm-it-duong-hop-100g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua an%';
-- [SP174] sua-chua-co-duong-nutifood-hop-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-co-duong-nutifood-hop-100g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua co%';
-- [SP175] sua-chua-hoff-vi-nguyen-ban-vi-4-hop-55g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-hoff-vi-nguyen-ban-vi-4-hop-55g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua hoff%';
-- [SP176] sua-chua-nuti-nha-dam-hop-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-nuti-nha-dam-hop-100g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua nuti%';
-- [SP177] sua-chua-uong-kun-vi-kem-dau-thung-24-tui-x-110ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-uong-kun-vi-kem-dau-thung-24-tui-x-110ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua uong%';
-- [SP178] sua-chua-uong-len-men-bentagen-khong-beo-loc-4-85ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-uong-len-men-bentagen-khong-beo-loc-4-85ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua uong%';
-- [SP179] sua-chua-uong-len-men-vi-tu-nhien-betagen-chai-700ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-uong-len-men-vi-tu-nhien-betagen-chai-700ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua uong%';
-- [SP180] sua-chua-uong-men-song-huong-vanilla-tu-nhien-th-true-yogurt-loc-4-hop-x-100ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-uong-men-song-huong-vanilla-tu-nhien-th-true-yogurt-loc-4-hop-x-100ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua uong%';
-- [SP181] sua-chua-uong-susu-huong-cam-goi-110ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-uong-susu-huong-cam-goi-110ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua uong%';
-- [SP182] sua-chua-vi-mam-xoi-movenpick-100g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-chua-vi-mam-xoi-movenpick-100g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua chua mam%';
-- [SP183] sua-dac-co-duong-ong-tho-do-lon-380g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-dac-co-duong-ong-tho-do-lon-380g.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua dac co%';
-- [SP184] sua-dac-co-duong-ong-tho-trang-lon-380g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-dac-co-duong-ong-tho-trang-lon-380g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua dac co%';
-- [SP185] sua-dac-dutch-lady-blue-380g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-dac-dutch-lady-blue-380g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua dac dutch%';
-- [SP186] sua-dau-nanh-hanh-nhan-vinamilk-4-hop-x-180ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-dau-nanh-hanh-nhan-vinamilk-4-hop-x-180ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua dau nanh%';
-- [SP187] sua-dau-nanh-hat-oc-cho-vinamilk-loc-4-hop-x-180ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-dau-nanh-hat-oc-cho-vinamilk-loc-4-hop-x-180ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua dau nanh%';
-- [SP188] sua-rua-mat-dat-set-trang-senka-perfect-whiteclay-120g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-rua-mat-dat-set-trang-senka-perfect-whiteclay-120g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua rua mat%';
-- [SP189] sua-rua-mat-senka-danh-cho-da-mun-100-g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-rua-mat-senka-danh-cho-da-mun-100-g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua rua mat%';
-- [SP190] sua-tiet-trung-fristi-dutch-lady-huong-tao-loc-6-hop-x-80ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-tiet-trung-fristi-dutch-lady-huong-tao-loc-6-hop-x-80ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua tiet trung%';
-- [SP191] sua-tuoi-thanh-trung-dalat-milk-khong-duong-hop-450ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-tuoi-thanh-trung-dalat-milk-khong-duong-hop-450ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua tuoi thanh%';
-- [SP192] sua-tuoi-tiet-trung-devondale-nguyen-chat-6-hop-x-200ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-tuoi-tiet-trung-devondale-nguyen-chat-6-hop-x-200ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua tuoi tiet%';
-- [SP193] sua-tuoi-tiet-trung-nguyen-chat-th-true-milk-hop-1-lit
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-tuoi-tiet-trung-nguyen-chat-th-true-milk-hop-1-lit.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua tuoi tiet%';
-- [SP194] sua-tuoi-tiet-trung-nguyen-chat-th-true-milk-thung-48-goi-x-220ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-tuoi-tiet-trung-nguyen-chat-th-true-milk-thung-48-goi-x-220ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua tuoi tiet%';
-- [SP195] sua-tuoi-tiet-trung-vinamilk-co-duong-hop-1-lit
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sua-tuoi-tiet-trung-vinamilk-co-duong-hop-1-lit.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua tuoi tiet%';
-- [SP196] suon-non-lua-mach-chay-an-nhien-150g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/suon-non-lua-mach-chay-an-nhien-150g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%suon non lua%';
-- [SP197] sup-lo-bong-cai-xanh
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/sup-lo-bong-cai-xanh.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sup lo bong%';
-- [SP198] tao-ambrosia-canada
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/tao-ambrosia-canada.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%tao ambrosia canada%';
-- [SP199] tao-bien-godbawee-goi-3-x-15g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/tao-bien-godbawee-goi-3-x-15g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%tao bien godbawee%';
-- [SP200] thit-ap-chao-ponnie-340g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thit-ap-chao-ponnie-340g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%thit ap chao%';
-- [SP201] thit-bo-new-zealand-hamburger-kiaora-khay-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thit-bo-new-zealand-hamburger-kiaora-khay-200g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%thit bo new%';
-- [SP202] thit-hop-spam-classic-hop-340g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thit-hop-spam-classic-hop-340g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%thit spam classic%';
-- [SP203] thit-than-bo
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thit-than-bo.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%thit than bo%';
-- [SP204] thuc-uong-lua-mach-vi-so-co-la-ovaltine-loc-4-hop-x-180ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thuc-uong-lua-mach-vi-so-co-la-ovaltine-loc-4-hop-x-180ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%thuc uong lua%';
-- [SP205] thung-20-goi-mi-acecook-an-lien-siukay-cay-7-cap-do-vi-hai-san-128g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-20-goi-mi-acecook-an-lien-siukay-cay-7-cap-do-vi-hai-san-128g.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi acecook an%';
-- [SP206] thung-24-chai-nuoc-giai-khat-huong-cam-fanta-chai-390ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-24-chai-nuoc-giai-khat-huong-cam-fanta-chai-390ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc giai khat%';
-- [SP207] thung-24-chai-nuoc-khoang-thien-nhien-vivant-500ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-24-chai-nuoc-khoang-thien-nhien-vivant-500ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc khoang thien%';
-- [SP208] thung-24-chai-nuoc-ngot-coca-390ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-24-chai-nuoc-ngot-coca-390ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc ngot coca%';
-- [SP209] thung-24-chai-nuoc-uong-huong-vi-trai-cay-nhiet-doi-pororo-235ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-24-chai-nuoc-uong-huong-vi-trai-cay-nhiet-doi-pororo-235ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc uong huong%';
-- [SP210] thung-24-chai-nuoc-uong-isotonic-7-up-revive-500ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-24-chai-nuoc-uong-isotonic-7-up-revive-500ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc uong isotonic%';
-- [SP211] thung-24-chai-tea-tra-olong-vi-chanh-455ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-24-chai-tea-tra-olong-vi-chanh-455ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%tea tra olong%';
-- [SP212] thung-24-lon-nuoc-tang-luc-sting-huong-dau-330ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-24-lon-nuoc-tang-luc-sting-huong-dau-330ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%nuoc tang luc%';
-- [SP213] thung-30-goi-mi-an-lien-vi-tom-chua-cay-reeva-goi-65gvvvvvvvvvvvv
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-30-goi-mi-an-lien-vi-tom-chua-cay-reeva-goi-65gvvvvvvvvvvvv.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi an lien%';
-- [SP214] thung-30-goi-mi-khoai-tay-vi-cua-be-rau-ram-cung-dinh-79g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-30-goi-mi-khoai-tay-vi-cua-be-rau-ram-cung-dinh-79g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi khoai tay%';
-- [SP215] thung-30-goi-mi-tom-chua-cay-hao-hao-vina-acecook-75g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-30-goi-mi-tom-chua-cay-hao-hao-vina-acecook-75g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%mi tom chua%';
-- [SP216] thung-30-goi-pho-ga-an-lien-vifon-65g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-30-goi-pho-ga-an-lien-vifon-65g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%pho ga an%';
-- [SP217] thung-36-hop-sua-dau-nanh-fami-canxi-200ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thung-36-hop-sua-dau-nanh-fami-canxi-200ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%sua dau nanh%';
-- [SP218] thuoc-nhuom-nam-bigen-101-mau-den
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/thuoc-nhuom-nam-bigen-101-mau-den.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%thuoc nhuom nam%';
-- [SP219] tinh-chat-chong-nang-hieu-chinh-sac-da-sunplay-skin-aqua-tone-up-uv-essence-spf-50-pa-50g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/tinh-chat-chong-nang-hieu-chinh-sac-da-sunplay-skin-aqua-tone-up-uv-essence-spf-50-pa-50g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%tinh chat chong%';
-- [SP220] tom-su-non-tu-nhien-hdc-hop-200g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/tom-su-non-tu-nhien-hdc-hop-200g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%tom su non%';
-- [SP221] tra-nestea-vi-vai-huong-hoa-lai-144g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/tra-nestea-vi-vai-huong-hoa-lai-144g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%tra nestea vai%';
-- [SP222] tra-sua-go-thai-son-330ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/tra-sua-go-thai-son-330ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%tra sua go%';
-- [SP223] vang-sua-uong-huong-vani-zott-monte-loc-4-chai-x-95ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/vang-sua-uong-huong-vani-zott-monte-loc-4-chai-x-95ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%vang sua uong%';
-- [SP224] vi-4-hop-vang-sua-mixxi-huong-vani-75g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/vi-4-hop-vang-sua-mixxi-huong-vani-75g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%vang sua mixxi%';
-- [SP225] vi-4-hop-vang-sua-monte-so-co-la-55g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/vi-4-hop-vang-sua-monte-so-co-la-55g.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%vang sua monte%';
-- [SP226] wax-tao-kieu-toc-gatsby-mat-hard-75g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/wax-tao-kieu-toc-gatsby-mat-hard-75g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%wax tao kieu%';
-- [SP227] xit-con-trung-jumbo-huong-lai-600ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/xit-con-trung-jumbo-huong-lai-600ml.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%xit con trung%';
-- [SP228] xit-khu-mui-toan-than-romano-force-150ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/xit-khu-mui-toan-than-romano-force-150ml.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%xit khu mui%';
-- [SP229] xit-nuoc-hoa-toan-than-axe-cho-nam-gold-temptation-chai-135ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/xit-nuoc-hoa-toan-than-axe-cho-nam-gold-temptation-chai-135ml.png' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%xit nuoc hoa%';
-- [SP230] xit-toc-sieu-cung-gatsby-160g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/xit-toc-sieu-cung-gatsby-160g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%xit toc sieu%';
-- [SP231] xit-vai-huyen-bi-downy-chai-370ml
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/xit-vai-huyen-bi-downy-chai-370ml.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%xit vai huyen%';
-- [SP232] xoai-cat-chu-chu-chin
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/xoai-cat-chu-chu-chin.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%xoai cat chu%';
-- [SP233] xuc-xich-lac-pho-mai-bap-bo-heo-cao-boi-64g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/xuc-xich-lac-pho-mai-bap-bo-heo-cao-boi-64g.jpeg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%xuc xich lac%';
-- [SP234] yen-mach-dinh-duong-tip-top-an-lien-goi-350g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/yen-mach-dinh-duong-tip-top-an-lien-goi-350g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%yen mach dinh%';
-- [SP235] yen-mach-nguyen-chat-an-lien-nhap-khau-uc-xuan-an-hop-400g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/yen-mach-nguyen-chat-an-lien-nhap-khau-uc-xuan-an-hop-400g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%yen mach nguyen%';
-- [SP236] yen-mach-nguyen-chat-oganic-xuan-an-goi-400g
UPDATE dbo.SANPHAM SET HinhAnh = N'/images/products/yen-mach-nguyen-chat-oganic-xuan-an-goi-400g.jpg' WHERE (HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'') AND TenSP LIKE N'%yen mach nguyen%';

-- Gán ảnh mặc định cho các sản phẩm vẫn còn NULL hoặc rỗng
UPDATE dbo.SANPHAM
SET HinhAnh = N'/images/products/default-product.png'
WHERE HinhAnh IS NULL OR LTRIM(RTRIM(HinhAnh)) = N'';

-- Kiểm tra kết quả
SELECT MaSP, TenSP, HinhAnh FROM dbo.SANPHAM ORDER BY MaSP;
GO
