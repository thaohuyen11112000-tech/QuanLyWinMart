USE QuanLyWinMart;
GO

IF COL_LENGTH('dbo.NHACUNGCAP', 'HinhAnhBrand') IS NULL
BEGIN
    ALTER TABLE dbo.NHACUNGCAP ADD HinhAnhBrand NVARCHAR(255) NULL;
END
GO

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC01')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'acecook', HinhAnhBrand = N'/images/brands/acecook.png' WHERE MaNCC = 'NCC01';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC01', N'acecook', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/acecook.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC02')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'acnes1', HinhAnhBrand = N'/images/brands/acnes1.jpg' WHERE MaNCC = 'NCC02';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC02', N'acnes1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/acnes1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC03')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'alpenliebe1', HinhAnhBrand = N'/images/brands/alpenliebe1.jpg' WHERE MaNCC = 'NCC03';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC03', N'alpenliebe1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/alpenliebe1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC04')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'anchor', HinhAnhBrand = N'/images/brands/anchor.png' WHERE MaNCC = 'NCC04';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC04', N'anchor', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/anchor.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC05')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'aquafresh', HinhAnhBrand = N'/images/brands/aquafresh.png' WHERE MaNCC = 'NCC05';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC05', N'aquafresh', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/aquafresh.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC06')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'axe', HinhAnhBrand = N'/images/brands/axe.jpg' WHERE MaNCC = 'NCC06';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC06', N'axe', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/axe.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC07')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'bia-333', HinhAnhBrand = N'/images/brands/bia-333.jpg' WHERE MaNCC = 'NCC07';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC07', N'bia-333', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/bia-333.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC08')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'cal-cheese', HinhAnhBrand = N'/images/brands/cal-cheese.jpg' WHERE MaNCC = 'NCC08';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC08', N'cal-cheese', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/cal-cheese.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC09')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'cau-tre', HinhAnhBrand = N'/images/brands/cau-tre.png' WHERE MaNCC = 'NCC09';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC09', N'cau-tre', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/cau-tre.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC10')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'chinsu', HinhAnhBrand = N'/images/brands/chinsu.png' WHERE MaNCC = 'NCC10';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC10', N'chinsu', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/chinsu.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC11')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'chupa-chups', HinhAnhBrand = N'/images/brands/chupa-chups.png' WHERE MaNCC = 'NCC11';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC11', N'chupa-chups', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/chupa-chups.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC12')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'cif', HinhAnhBrand = N'/images/brands/cif.jpg' WHERE MaNCC = 'NCC12';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC12', N'cif', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/cif.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC13')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'clear', HinhAnhBrand = N'/images/brands/clear.jpg' WHERE MaNCC = 'NCC13';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC13', N'clear', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/clear.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC14')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'closeup', HinhAnhBrand = N'/images/brands/closeup.jpg' WHERE MaNCC = 'NCC14';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC14', N'closeup', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/closeup.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC15')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'coca-cola', HinhAnhBrand = N'/images/brands/coca-cola.png' WHERE MaNCC = 'NCC15';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC15', N'coca-cola', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/coca-cola.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC16')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'colgate', HinhAnhBrand = N'/images/brands/colgate.png' WHERE MaNCC = 'NCC16';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC16', N'colgate', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/colgate.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC17')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'cosy', HinhAnhBrand = N'/images/brands/cosy.jpg' WHERE MaNCC = 'NCC17';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC17', N'cosy', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/cosy.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC18')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'dalatmilk', HinhAnhBrand = N'/images/brands/dalatmilk.jpg' WHERE MaNCC = 'NCC18';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC18', N'dalatmilk', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/dalatmilk.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC19')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'dove', HinhAnhBrand = N'/images/brands/dove.jpg' WHERE MaNCC = 'NCC19';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC19', N'dove', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/dove.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC20')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'downy', HinhAnhBrand = N'/images/brands/downy.jpg' WHERE MaNCC = 'NCC20';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC20', N'downy', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/downy.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC21')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'dutch-lady1', HinhAnhBrand = N'/images/brands/dutch-lady1.jpg' WHERE MaNCC = 'NCC21';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC21', N'dutch-lady1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/dutch-lady1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC22')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'fanta', HinhAnhBrand = N'/images/brands/fanta.jpg' WHERE MaNCC = 'NCC22';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC22', N'fanta', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/fanta.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC23')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'fristi1', HinhAnhBrand = N'/images/brands/fristi1.jpg' WHERE MaNCC = 'NCC23';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC23', N'fristi1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/fristi1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC24')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'heniken', HinhAnhBrand = N'/images/brands/heniken.jpg' WHERE MaNCC = 'NCC24';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC24', N'heniken', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/heniken.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC25')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'hoan-hao', HinhAnhBrand = N'/images/brands/hoan-hao.jpg' WHERE MaNCC = 'NCC25';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC25', N'hoan-hao', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/hoan-hao.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC26')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'jumbo', HinhAnhBrand = N'/images/brands/jumbo.jpg' WHERE MaNCC = 'NCC26';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC26', N'jumbo', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/jumbo.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC27')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'kinh-do', HinhAnhBrand = N'/images/brands/kinh-do.jpg' WHERE MaNCC = 'NCC27';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC27', N'kinh-do', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/kinh-do.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC28')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'kokomi', HinhAnhBrand = N'/images/brands/kokomi.jpg' WHERE MaNCC = 'NCC28';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC28', N'kokomi', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/kokomi.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC29')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'kun', HinhAnhBrand = N'/images/brands/kun.jpg' WHERE MaNCC = 'NCC29';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC29', N'kun', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/kun.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC30')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'larue', HinhAnhBrand = N'/images/brands/larue.jpg' WHERE MaNCC = 'NCC30';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC30', N'larue', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/larue.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC31')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'la-vie-06042021245', HinhAnhBrand = N'/images/brands/la-vie-06042021245.jpg' WHERE MaNCC = 'NCC31';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC31', N'la-vie-06042021245', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/la-vie-06042021245.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC32')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'lay_s', HinhAnhBrand = N'/images/brands/lay-s.jpg' WHERE MaNCC = 'NCC32';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC32', N'lay_s', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/lay-s.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC33')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'lifebouy', HinhAnhBrand = N'/images/brands/lifebouy.jpg' WHERE MaNCC = 'NCC33';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC33', N'lifebouy', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/lifebouy.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC34')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'lix', HinhAnhBrand = N'/images/brands/lix.jpg' WHERE MaNCC = 'NCC34';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC34', N'lix', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/lix.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC35')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'logo-wineco-1', HinhAnhBrand = N'/images/brands/logo-wineco-1.png' WHERE MaNCC = 'NCC35';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC35', N'logo-wineco-1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/logo-wineco-1.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC36')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'lothamilk', HinhAnhBrand = N'/images/brands/lothamilk.jpg' WHERE MaNCC = 'NCC36';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC36', N'lothamilk', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/lothamilk.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC37')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'maxkleen', HinhAnhBrand = N'/images/brands/maxkleen.jpg' WHERE MaNCC = 'NCC37';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC37', N'maxkleen', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/maxkleen.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC38')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'meadow-fresh', HinhAnhBrand = N'/images/brands/meadow-fresh.jpg' WHERE MaNCC = 'NCC38';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC38', N'meadow-fresh', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/meadow-fresh.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC39')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'meat-deli', HinhAnhBrand = N'/images/brands/meat-deli.jpg' WHERE MaNCC = 'NCC39';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC39', N'meat-deli', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/meat-deli.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC40')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'meiji', HinhAnhBrand = N'/images/brands/meiji.png' WHERE MaNCC = 'NCC40';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC40', N'meiji', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/meiji.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC41')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'meizan', HinhAnhBrand = N'/images/brands/meizan.jpg' WHERE MaNCC = 'NCC41';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC41', N'meizan', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/meizan.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC42')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'milo1', HinhAnhBrand = N'/images/brands/milo1.jpg' WHERE MaNCC = 'NCC42';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC42', N'milo1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/milo1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC43')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'natur-fish', HinhAnhBrand = N'/images/brands/natur-fish.png' WHERE MaNCC = 'NCC43';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC43', N'natur-fish', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/natur-fish.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC44')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'nescafe', HinhAnhBrand = N'/images/brands/nescafe.png' WHERE MaNCC = 'NCC44';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC44', N'nescafe', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/nescafe.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC45')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'nestle', HinhAnhBrand = N'/images/brands/nestle.png' WHERE MaNCC = 'NCC45';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC45', N'nestle', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/nestle.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC46')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'Nước tăng lực RedBull chai 150ml', HinhAnhBrand = N'/images/brands/nuoc-tang-luc-redbull-chai-150ml.jpg' WHERE MaNCC = 'NCC46';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC46', N'Nước tăng lực RedBull chai 150ml', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/nuoc-tang-luc-redbull-chai-150ml.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC47')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'nutifood-2', HinhAnhBrand = N'/images/brands/nutifood-2.png' WHERE MaNCC = 'NCC47';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC47', N'nutifood-2', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/nutifood-2.png');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC48')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'omachi', HinhAnhBrand = N'/images/brands/omachi.jpg' WHERE MaNCC = 'NCC48';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC48', N'omachi', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/omachi.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC49')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'omo1', HinhAnhBrand = N'/images/brands/omo1.jpg' WHERE MaNCC = 'NCC49';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC49', N'omo1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/omo1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC50')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'ong-tho1', HinhAnhBrand = N'/images/brands/ong-tho1.jpg' WHERE MaNCC = 'NCC50';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC50', N'ong-tho1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/ong-tho1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC51')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'orion1', HinhAnhBrand = N'/images/brands/orion1.jpg' WHERE MaNCC = 'NCC51';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC51', N'orion1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/orion1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC52')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'ovaltine1', HinhAnhBrand = N'/images/brands/ovaltine1.jpg' WHERE MaNCC = 'NCC52';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC52', N'ovaltine1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/ovaltine1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC53')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'phuc-long1', HinhAnhBrand = N'/images/brands/phuc-long1.jpg' WHERE MaNCC = 'NCC53';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC53', N'phuc-long1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/phuc-long1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC54')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'red-bull1', HinhAnhBrand = N'/images/brands/red-bull1.jpg' WHERE MaNCC = 'NCC54';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC54', N'red-bull1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/red-bull1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC55')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'simply', HinhAnhBrand = N'/images/brands/simply.jpg' WHERE MaNCC = 'NCC55';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC55', N'simply', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/simply.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC56')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'sprite', HinhAnhBrand = N'/images/brands/sprite.jpg' WHERE MaNCC = 'NCC56';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC56', N'sprite', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/sprite.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC57')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'th-true-milk1', HinhAnhBrand = N'/images/brands/th-true-milk1.jpg' WHERE MaNCC = 'NCC57';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC57', N'th-true-milk1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/th-true-milk1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC58')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'tiger', HinhAnhBrand = N'/images/brands/tiger.jpg' WHERE MaNCC = 'NCC58';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC58', N'tiger', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/tiger.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC59')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'tuong-an1', HinhAnhBrand = N'/images/brands/tuong-an1.jpg' WHERE MaNCC = 'NCC59';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC59', N'tuong-an1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/tuong-an1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC60')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'vaseline1', HinhAnhBrand = N'/images/brands/vaseline1.jpg' WHERE MaNCC = 'NCC60';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC60', N'vaseline1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/vaseline1.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC61')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'vim', HinhAnhBrand = N'/images/brands/vim.jpg' WHERE MaNCC = 'NCC61';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC61', N'vim', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/vim.jpg');

IF EXISTS (SELECT 1 FROM dbo.NHACUNGCAP WHERE MaNCC = 'NCC62')
    UPDATE dbo.NHACUNGCAP SET TenNCC = N'vinamilk1', HinhAnhBrand = N'/images/brands/vinamilk1.jpg' WHERE MaNCC = 'NCC62';
ELSE
    INSERT INTO dbo.NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email, HinhAnhBrand)
    VALUES ('NCC62', N'vinamilk1', N'Việt Nam', '0900000000', 'lienhe@winmart.vn', N'/images/brands/vinamilk1.jpg');

SELECT MaNCC, TenNCC, HinhAnhBrand FROM dbo.NHACUNGCAP ORDER BY MaNCC;
GO
