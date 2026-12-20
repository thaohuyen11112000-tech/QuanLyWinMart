USE QuanLyWinMart;
GO

IF COL_LENGTH('dbo.NHACUNGCAP', 'HinhAnhBanner') IS NULL
BEGIN
    ALTER TABLE dbo.NHACUNGCAP ADD HinhAnhBanner NVARCHAR(255) NULL;
END
GO

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC01')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'944x300-heineken-20261207043136', HinhAnhBanner = N'/images/banners/944x300-heineken-20261207043136.png' WHERE MaNCC = 'NCC01';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBanner)
    VALUES ('NCC01', N'944x300-heineken-20261207043136', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/banners/944x300-heineken-20261207043136.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC02')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'banner_omachi', HinhAnhBanner = N'/images/banners/banner-omachi.jpg' WHERE MaNCC = 'NCC02';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBanner)
    VALUES ('NCC02', N'banner_omachi', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/banners/banner-omachi.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC03')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'category_banner_omc_hth_2-20261208073934', HinhAnhBanner = N'/images/banners/category-banner-omc-hth-2-20261208073934.jpg' WHERE MaNCC = 'NCC03';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBanner)
    VALUES ('NCC03', N'category_banner_omc_hth_2-20261208073934', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/banners/category-banner-omc-hth-2-20261208073934.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC04')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'category-banner-4x-20260428012116', HinhAnhBanner = N'/images/banners/category-banner-4x-20260428012116.png' WHERE MaNCC = 'NCC04';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBanner)
    VALUES ('NCC04', N'category-banner-4x-20260428012116', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/banners/category-banner-4x-20260428012116.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC05')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'category-banner-944x300-20260930094839', HinhAnhBanner = N'/images/banners/category-banner-944x300-20260930094839.jpg' WHERE MaNCC = 'NCC05';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBanner)
    VALUES ('NCC05', N'category-banner-944x300-20260930094839', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/banners/category-banner-944x300-20260930094839.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC06')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'category-page-20261113110923', HinhAnhBanner = N'/images/banners/category-page-20261113110923.jpg' WHERE MaNCC = 'NCC06';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBanner)
    VALUES ('NCC06', N'category-page-20261113110923', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/banners/category-page-20261113110923.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC07')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'homepage-meatdeli_category-banner_944-x-300-20260203213906', HinhAnhBanner = N'/images/banners/homepage-meatdeli-category-banner-944-x-300-20260203213906.png' WHERE MaNCC = 'NCC07';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBanner)
    VALUES ('NCC07', N'homepage-meatdeli_category-banner_944-x-300-20260203213906', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/banners/homepage-meatdeli-category-banner-944-x-300-20260203213906.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC08')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'sensodyse-cat-banner-20260930094238', HinhAnhBanner = N'/images/banners/sensodyse-cat-banner-20260930094238.jpg' WHERE MaNCC = 'NCC08';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBanner)
    VALUES ('NCC08', N'sensodyse-cat-banner-20260930094238', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/banners/sensodyse-cat-banner-20260930094238.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC09')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'website_944x300px-20260806015348', HinhAnhBanner = N'/images/banners/website-944x300px-20260806015348.png' WHERE MaNCC = 'NCC09';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBanner)
    VALUES ('NCC09', N'website_944x300px-20260806015348', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/banners/website-944x300px-20260806015348.png');

SELECT MaNCC, TenNCC, HinhAnhBanner FROM dbo.NHACUNGCAP ORDER BY MaNCC;
GO
