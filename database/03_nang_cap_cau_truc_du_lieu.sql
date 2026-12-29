-- ============================================================================
-- HỆ THỐNG QUẢN LÝ CỬA HÀNG TIỆN LỢI WINMART
-- BƯỚC 3: 12 BẢNG MỞ RỘNG (HOÀN THIỆN 27 BẢNG), STORED PROCEDURES & INDEXES
-- Hệ quản trị: Microsoft SQL Server (SSMS / Transact-SQL)
-- Đồng bộ hoàn toàn với: docs_tieuluan/WinMart_ChuanHoa.sql
-- ============================================================================

USE QuanLyWinMart;
GO

-- ============================================================================
-- PHẦN 1: TẠO 12 BẢNG MỞ RỘNG NGHIỆP VỤ THỰC TẾ (ĐỦ 27 BẢNG)
-- ============================================================================

-- 16. CAUHINHKHO: Ngưỡng tồn thấp & số ngày cận date riêng theo từng loại hàng
IF OBJECT_ID('dbo.CAUHINHKHO', 'U') IS NULL
BEGIN
    CREATE TABLE CAUHINHKHO (
        MaLoai            VARCHAR(10)  PRIMARY KEY,
        TenLoai           NVARCHAR(80) NOT NULL,
        NhomBaoQuan       NVARCHAR(50) NOT NULL,
        NguongTonToiThieu INT          NOT NULL DEFAULT 20 CHECK (NguongTonToiThieu >= 0),
        SoNgayCanDate     INT          NOT NULL DEFAULT 3  CHECK (SoNgayCanDate >= 0),
        HanSuDungChuan    INT          NOT NULL DEFAULT 30 CHECK (HanSuDungChuan >= 1),
        NgayCapNhat       DATETIME     NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_CAUHINHKHO_LOAI FOREIGN KEY (MaLoai) REFERENCES LOAISANPHAM(MaLoai)
    );
END
GO

-- 17. LOHANG: Tồn kho theo lô & HSD hỗ trợ xuất kho FEFO
IF OBJECT_ID('dbo.LOHANG', 'U') IS NULL
BEGIN
    CREATE TABLE LOHANG (
        MaLo          VARCHAR(20)   PRIMARY KEY,
        MaSP          VARCHAR(10)   NOT NULL,
        SoLuongTon    INT           NOT NULL DEFAULT 0 CHECK (SoLuongTon >= 0),
        SoLuongGiuCho INT           NOT NULL DEFAULT 0 CHECK (SoLuongGiuCho >= 0),
        GiaNhapLo     DECIMAL(18,2) NOT NULL CHECK (GiaNhapLo >= 0),
        GiaBanLo      DECIMAL(18,2) NOT NULL CHECK (GiaBanLo >= 0),
        NgayNhap      DATE          NOT NULL DEFAULT CAST(GETDATE() AS DATE),
        HSD           DATE          NOT NULL,
        TrangThai     NVARCHAR(30)  NOT NULL DEFAULT N'Đang bán',
        NgayCapNhat   DATETIME      NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_LOHANG_SANPHAM FOREIGN KEY (MaSP) REFERENCES SANPHAM(MaSP)
    );
END
GO

-- 18. BIENDONGKHO: Nhật ký nhập/xuất/hủy/kiểm đếm/điều chỉnh tồn kho
IF OBJECT_ID('dbo.BIENDONGKHO', 'U') IS NULL
BEGIN
    CREATE TABLE BIENDONGKHO (
        MaBienDong     VARCHAR(20)   PRIMARY KEY,
        MaSP           VARCHAR(10)   NOT NULL,
        MaLo           VARCHAR(20)   NULL,
        LoaiBienDong   NVARCHAR(30)  NOT NULL,
        SoLuongThayDoi INT           NOT NULL,
        TonTruoc       INT           NOT NULL DEFAULT 0 CHECK (TonTruoc >= 0),
        TonSau         INT           NOT NULL DEFAULT 0 CHECK (TonSau >= 0),
        DonVi          NVARCHAR(20)  NOT NULL DEFAULT N'Cái',
        HeSoQuyDoi     DECIMAL(10,2) NOT NULL DEFAULT 1,
        LyDo           NVARCHAR(250) NOT NULL,
        MaChungTu      VARCHAR(30)   NULL,
        MaNV           VARCHAR(10)   NULL,
        NgayTao        DATETIME      NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_BIENDONGKHO_SANPHAM  FOREIGN KEY (MaSP) REFERENCES SANPHAM(MaSP),
        CONSTRAINT FK_BIENDONGKHO_LOHANG   FOREIGN KEY (MaLo) REFERENCES LOHANG(MaLo),
        CONSTRAINT FK_BIENDONGKHO_NHANVIEN FOREIGN KEY (MaNV) REFERENCES NHANVIEN(MaNV)
    );
END
GO

-- 19. KHUYENMAIPV: Chiến dịch khuyến mãi theo phạm vi
IF OBJECT_ID('dbo.KHUYENMAIPV', 'U') IS NULL
BEGIN
    CREATE TABLE KHUYENMAIPV (
        MaKMPV       VARCHAR(20)   PRIMARY KEY,
        TenChienDich NVARCHAR(150) NOT NULL,
        LoaiGiam     NVARCHAR(30)  NOT NULL,
        GiaTriGiam   DECIMAL(18,2) NOT NULL CHECK (GiaTriGiam >= 0),
        ChiHoiVien   BIT           NOT NULL DEFAULT 0,
        DoUuTien     INT           NOT NULL DEFAULT 10,
        NgayBD       DATETIME      NOT NULL,
        NgayKT       DATETIME      NOT NULL,
        TrangThai    NVARCHAR(30)  NOT NULL DEFAULT N'Đang áp dụng',
        CONSTRAINT CHK_KMPV_NGAY CHECK (NgayKT >= NgayBD)
    );
END
GO

-- 20. PHAMVIKM: Phạm vi áp dụng khuyến mãi (Ngành hàng / Thương hiệu / Sản phẩm)
IF OBJECT_ID('dbo.PHAMVIKM', 'U') IS NULL
BEGIN
    CREATE TABLE PHAMVIKM (
        MaPhamVi     VARCHAR(20)   PRIMARY KEY,
        MaKMPV       VARCHAR(20)   NOT NULL,
        LoaiPhamVi   NVARCHAR(30)  NOT NULL,
        GiaTriPhamVi NVARCHAR(80)  NOT NULL,
        MaLoai       VARCHAR(10)   NULL,
        MaSP         VARCHAR(10)   NULL,
        MucGiamRieng DECIMAL(18,2) NULL,
        CONSTRAINT FK_PHAMVIKM_KHUYENMAIPV FOREIGN KEY (MaKMPV) REFERENCES KHUYENMAIPV(MaKMPV),
        CONSTRAINT FK_PHAMVIKM_LOAISANPHAM FOREIGN KEY (MaLoai) REFERENCES LOAISANPHAM(MaLoai),
        CONSTRAINT FK_PHAMVIKM_SANPHAM     FOREIGN KEY (MaSP)   REFERENCES SANPHAM(MaSP)
    );
END
GO

-- Đảm bảo đồng bộ khóa ngoại MaLoai & MaSP nếu PHAMVIKM đã tồn tại từ bản cũ
IF COL_LENGTH('dbo.PHAMVIKM', 'MaLoai') IS NULL
    ALTER TABLE dbo.PHAMVIKM ADD MaLoai VARCHAR(10) NULL;
IF COL_LENGTH('dbo.PHAMVIKM', 'MaSP') IS NULL
    ALTER TABLE dbo.PHAMVIKM ADD MaSP VARCHAR(10) NULL;
GO

UPDATE pv
SET pv.MaLoai = pv.GiaTriPhamVi
FROM dbo.PHAMVIKM pv
JOIN dbo.LOAISANPHAM l ON l.MaLoai = pv.GiaTriPhamVi
WHERE pv.LoaiPhamVi = N'Loại sản phẩm' AND pv.MaLoai IS NULL;

UPDATE pv
SET pv.MaSP = pv.GiaTriPhamVi
FROM dbo.PHAMVIKM pv
JOIN dbo.SANPHAM s ON s.MaSP = pv.GiaTriPhamVi
WHERE pv.LoaiPhamVi = N'Mã sản phẩm' AND pv.MaSP IS NULL;

IF OBJECT_ID('dbo.FK_PHAMVIKM_LOAISANPHAM', 'F') IS NULL
    ALTER TABLE dbo.PHAMVIKM ADD CONSTRAINT FK_PHAMVIKM_LOAISANPHAM FOREIGN KEY (MaLoai) REFERENCES dbo.LOAISANPHAM(MaLoai);
IF OBJECT_ID('dbo.FK_PHAMVIKM_SANPHAM', 'F') IS NULL
    ALTER TABLE dbo.PHAMVIKM ADD CONSTRAINT FK_PHAMVIKM_SANPHAM FOREIGN KEY (MaSP) REFERENCES dbo.SANPHAM(MaSP);
GO

-- 21. LICHSUGIA: Lịch sử điều chỉnh giá bán
IF OBJECT_ID('dbo.LICHSUGIA', 'U') IS NULL
BEGIN
    CREATE TABLE LICHSUGIA (
        MaLSGia      VARCHAR(20)   PRIMARY KEY,
        MaSP         VARCHAR(10)   NOT NULL,
        GiaCu        DECIMAL(18,2) NOT NULL CHECK (GiaCu >= 0),
        GiaMoi       DECIMAL(18,2) NOT NULL CHECK (GiaMoi >= 0),
        LyDoDoiGia   NVARCHAR(200) NOT NULL,
        LoaiPhamVi   NVARCHAR(30)  NOT NULL,
        GiaTriPhamVi NVARCHAR(80)  NOT NULL,
        MaNV         VARCHAR(10)   NULL,
        NgaySua      DATETIME      NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_LICHSUGIA_SANPHAM  FOREIGN KEY (MaSP) REFERENCES SANPHAM(MaSP),
        CONSTRAINT FK_LICHSUGIA_NHANVIEN FOREIGN KEY (MaNV) REFERENCES NHANVIEN(MaNV)
    );
END
GO

-- 22. TAIKHOANDIEM: Ví điểm hội viên WinX / WinClub
IF OBJECT_ID('dbo.TAIKHOANDIEM', 'U') IS NULL
BEGIN
    CREATE TABLE TAIKHOANDIEM (
        MaKH        VARCHAR(10)   PRIMARY KEY,
        TenKH       NVARCHAR(100) NOT NULL,
        SDT         VARCHAR(15)   NOT NULL UNIQUE,
        SoDuDiem    INT           NOT NULL DEFAULT 0 CHECK (SoDuDiem >= 0),
        DiemTichLuy INT           NOT NULL DEFAULT 0 CHECK (DiemTichLuy >= 0),
        HangTV      NVARCHAR(30)  NOT NULL DEFAULT N'Thành viên',
        PhienBan    INT           NOT NULL DEFAULT 1,
        NgayCapNhat DATETIME      NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_TAIKHOANDIEM_KHACHHANG FOREIGN KEY (MaKH) REFERENCES KHACHHANG(MaKH)
    );
END
GO

-- 23. HOADONDIENTU: Hóa đơn điện tử snapshot (POS + Online)
IF OBJECT_ID('dbo.HOADONDIENTU', 'U') IS NULL
BEGIN
    CREATE TABLE HOADONDIENTU (
        MaHDDT         VARCHAR(20)   PRIMARY KEY,
        KenhBan        NVARCHAR(30)  NOT NULL,
        TrangThai      NVARCHAR(30)  NOT NULL,
        MaKH           VARCHAR(10)   NULL,
        MaNV           VARCHAR(10)   NULL,
        DiaChiGiao     NVARCHAR(250) NULL,
        DonViVanChuyen NVARCHAR(80)  NULL,
        KhungGioGiao   NVARCHAR(80)  NULL,
        TamTinh        DECIMAL(18,2) NOT NULL DEFAULT 0,
        TienGiamKM     DECIMAL(18,2) NOT NULL DEFAULT 0,
        DiemSuDung     INT           NOT NULL DEFAULT 0,
        TienGiamDiem   DECIMAL(18,2) NOT NULL DEFAULT 0,
        DiemCong       INT           NOT NULL DEFAULT 0,
        TongThanhToan  DECIMAL(18,2) NOT NULL DEFAULT 0 CHECK (TongThanhToan >= 0),
        MaChongTrung   VARCHAR(60)   NOT NULL UNIQUE,
        NgayTao        DATETIME      NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_HDDT_KHACHHANG FOREIGN KEY (MaKH) REFERENCES KHACHHANG(MaKH),
        CONSTRAINT FK_HDDT_NHANVIEN  FOREIGN KEY (MaNV) REFERENCES NHANVIEN(MaNV)
    );
END
GO

-- 24. GIAODICHDIEM: Sổ cái tích / tiêu / hoàn điểm có MaChongTrung
IF OBJECT_ID('dbo.GIAODICHDIEM', 'U') IS NULL
BEGIN
    CREATE TABLE GIAODICHDIEM (
        MaGD         VARCHAR(20)   PRIMARY KEY,
        MaKH         VARCHAR(10)   NOT NULL,
        MaHDDT       VARCHAR(20)   NULL,
        LoaiGD       NVARCHAR(30)  NOT NULL,
        DiemThayDoi  INT           NOT NULL,
        GiaTriQuyDoi DECIMAL(18,2) NOT NULL DEFAULT 0,
        SoDuSau      INT           NOT NULL CHECK (SoDuSau >= 0),
        MaChongTrung VARCHAR(60)   NOT NULL UNIQUE,
        GhiChu       NVARCHAR(200) NULL,
        NgayTao      DATETIME      NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_GIAODICHDIEM_TKDIEM FOREIGN KEY (MaKH)   REFERENCES TAIKHOANDIEM(MaKH),
        CONSTRAINT FK_GIAODICHDIEM_HDDT   FOREIGN KEY (MaHDDT) REFERENCES HOADONDIENTU(MaHDDT)
    );
END
GO

-- 25. CHITIETHDDT: Chi tiết dòng hàng snapshot trên hóa đơn điện tử
IF OBJECT_ID('dbo.CHITIETHDDT', 'U') IS NULL
BEGIN
    CREATE TABLE CHITIETHDDT (
        MaCTHDDT    VARCHAR(20)   PRIMARY KEY,
        MaHDDT      VARCHAR(20)   NOT NULL,
        MaSP        VARCHAR(10)   NOT NULL,
        TenSPLucMua NVARCHAR(120) NOT NULL,
        DonViLucMua NVARCHAR(20)  NOT NULL,
        SoLuong     INT           NOT NULL CHECK (SoLuong > 0),
        GiaGoc      DECIMAL(18,2) NOT NULL CHECK (GiaGoc >= 0),
        GiaBanThuc  DECIMAL(18,2) NOT NULL CHECK (GiaBanThuc >= 0),
        ThanhTien   DECIMAL(18,2) NOT NULL CHECK (ThanhTien >= 0),
        CONSTRAINT FK_CTHDDT_HDDT    FOREIGN KEY (MaHDDT) REFERENCES HOADONDIENTU(MaHDDT),
        CONSTRAINT FK_CTHDDT_SANPHAM FOREIGN KEY (MaSP)   REFERENCES SANPHAM(MaSP)
    );
END
GO

-- 26. PHANBOLO: Truy vết xuất kho theo lô FEFO cho từng dòng hóa đơn
IF OBJECT_ID('dbo.PHANBOLO', 'U') IS NULL
BEGIN
    CREATE TABLE PHANBOLO (
        MaPhanBo    VARCHAR(20) PRIMARY KEY,
        MaHDDT      VARCHAR(20) NOT NULL,
        MaCTHDDT    VARCHAR(20) NOT NULL,
        MaLo        VARCHAR(20) NOT NULL,
        MaSP        VARCHAR(10) NOT NULL,
        SoLuongXuat INT         NOT NULL CHECK (SoLuongXuat > 0),
        CONSTRAINT FK_PHANBOLO_HDDT    FOREIGN KEY (MaHDDT)   REFERENCES HOADONDIENTU(MaHDDT),
        CONSTRAINT FK_PHANBOLO_CTHDDT  FOREIGN KEY (MaCTHDDT) REFERENCES CHITIETHDDT(MaCTHDDT),
        CONSTRAINT FK_PHANBOLO_LOHANG  FOREIGN KEY (MaLo)     REFERENCES LOHANG(MaLo),
        CONSTRAINT FK_PHANBOLO_SANPHAM FOREIGN KEY (MaSP)     REFERENCES SANPHAM(MaSP)
    );
END
GO

-- 27. THANHTOANDT: Chứng từ thanh toán điện tử (Tiền mặt, VNPAY QR, Thẻ, Ví)
IF OBJECT_ID('dbo.THANHTOANDT', 'U') IS NULL
BEGIN
    CREATE TABLE THANHTOANDT (
        MaTT           VARCHAR(20)   PRIMARY KEY,
        MaHDDT         VARCHAR(20)   NOT NULL,
        HinhThucTT     NVARCHAR(50)  NOT NULL,
        TrangThaiTT    NVARCHAR(30)  NOT NULL,
        SoTienTT       DECIMAL(18,2) NOT NULL CHECK (SoTienTT >= 0),
        NganHang       NVARCHAR(60)  NULL,
        NoiDungCK      NVARCHAR(150) NULL,
        DuLieuQR       NVARCHAR(500) NULL,
        ThoiGianTT     DATETIME      NULL,
        CONSTRAINT FK_THANHTOANDT_HDDT FOREIGN KEY (MaHDDT) REFERENCES HOADONDIENTU(MaHDDT)
    );
END
GO

-- ============================================================================
-- PHẦN 2: DỮ LIỆU MẪU CHO 12 BẢNG MỞ RỘNG (IDEMPOTENT)
-- ============================================================================

IF NOT EXISTS (SELECT 1 FROM CAUHINHKHO WHERE MaLoai = 'LSP01')
BEGIN
    INSERT INTO CAUHINHKHO (MaLoai, TenLoai, NhomBaoQuan, NguongTonToiThieu, SoNgayCanDate, HanSuDungChuan) VALUES
    ('LSP01', N'Thịt - Cá - Hải Sản',      N'Hàng mát',        12, 2,   7),
    ('LSP02', N'Rau - Củ - Trái Cây',      N'Hàng mát',        15, 2,   5),
    ('LSP03', N'Sữa & Chế Phẩm Sữa',       N'Hàng mát',        20, 7,  60),
    ('LSP04', N'Thực Phẩm Đông Lạnh',      N'Đông lạnh',       15, 14, 180),
    ('LSP05', N'Đồ Uống - Giải Khát',      N'Nhiệt độ thường', 30, 30, 240),
    ('LSP06', N'Mì - Thực Phẩm Ăn Liền',   N'Nhiệt độ thường', 35, 30, 180),
    ('LSP07', N'Gia Vị & Dầu Ăn',          N'Nhiệt độ thường', 20, 45, 365),
    ('LSP08', N'Bánh Kẹo',                 N'Nhiệt độ thường', 25, 30, 210),
    ('LSP09', N'Hóa Phẩm - Tẩy Rửa',       N'Nhiệt độ thường', 15, 60, 730),
    ('LSP10', N'Đồ Dùng Gia Đình',         N'Nhiệt độ thường', 10, 90, 999);
END
GO

IF NOT EXISTS (SELECT 1 FROM LOHANG WHERE MaLo = 'LO-SP01-01')
BEGIN
    INSERT INTO LOHANG (MaLo, MaSP, SoLuongTon, SoLuongGiuCho, GiaNhapLo, GiaBanLo, NgayNhap, HSD, TrangThai) VALUES
    ('LO-SP01-01', 'SP01',  20, 0, 72000, 89000, '2026-03-25', '2026-12-30', N'Đang bán'),
    ('LO-SP01-02', 'SP01',  25, 0, 72000, 89000, '2026-04-01', '2026-12-31', N'Đang bán'),
    ('LO-SP02-01', 'SP02',  38, 0, 18000, 25000, '2026-03-26', '2026-12-31', N'Đang bán'),
    ('LO-SP03-01', 'SP03', 120, 2, 29000, 36000, '2026-03-27', '2027-06-15', N'Đang bán'),
    ('LO-SP04-01', 'SP04',  65, 0, 22000, 29000, '2026-03-28', '2027-03-10', N'Đang bán'),
    ('LO-SP05-01', 'SP05',  30, 0, 41000, 54000, '2026-04-03', '2027-08-20', N'Đang bán'),
    ('LO-SP06-01', 'SP06', 180, 0,  7500, 10500, '2026-03-30', '2027-11-30', N'Đang bán'),
    ('LO-SP08-01', 'SP08',  95, 0, 34000, 45000, '2026-03-29', '2028-06-15', N'Đang bán'),
    ('LO-SP09-01', 'SP09',  74, 0, 21000, 29000, '2026-03-31', '2027-10-12', N'Đang bán'),
    ('LO-SP10-01', 'SP10',  88, 0, 23000, 31000, '2026-04-01', '2028-01-10', N'Đang bán');
END
GO

IF NOT EXISTS (SELECT 1 FROM BIENDONGKHO WHERE MaBienDong = 'BD01')
BEGIN
    INSERT INTO BIENDONGKHO (MaBienDong, MaSP, MaLo, LoaiBienDong, SoLuongThayDoi, TonTruoc, TonSau, DonVi, HeSoQuyDoi, LyDo, MaChungTu, MaNV) VALUES
    ('BD01', 'SP01', 'LO-SP01-01', N'Nhập kho',  25,   0,  25, N'Khay', 1, N'Nhập lô hàng MEATDeli',      'PN01', 'NV03'),
    ('BD02', 'SP01', 'LO-SP01-01', N'Xuất hủy',  -2,  25,  23, N'Khay', 1, N'Hủy hàng hết hạn',          'PH01', 'NV03'),
    ('BD03', 'SP01', 'LO-SP01-01', N'Xuất bán',  -3,  23,  20, N'Khay', 1, N'Xuất bán theo hóa đơn POS',  'HD01', 'NV02'),
    ('BD04', 'SP02', 'LO-SP02-01', N'Nhập kho',  45,   0,  45, N'Hộp',  1, N'Nhập rau sạch WinEco',        'PN02', 'NV05'),
    ('BD05', 'SP02', 'LO-SP02-01', N'Xuất hủy',  -7,  45,  38, N'Hộp',  1, N'Hủy rau dập nát & quá hạn',   'PH02', 'NV05');
END
GO

IF NOT EXISTS (SELECT 1 FROM KHUYENMAIPV WHERE MaKMPV = 'KMPV01')
BEGIN
    INSERT INTO KHUYENMAIPV (MaKMPV, TenChienDich, LoaiGiam, GiaTriGiam, ChiHoiVien, DoUuTien, NgayBD, NgayKT, TrangThai) VALUES
    ('KMPV01', N'Tuần lễ Hội viên WinX',      N'Phần trăm',   20, 1, 1, '2026-04-01', '2026-12-31', N'Đang áp dụng'),
    ('KMPV02', N'Giảm giá Sữa tươi Vinamilk', N'Phần trăm',   15, 0, 5, '2026-04-01', '2026-12-31', N'Đang áp dụng'),
    ('KMPV03', N'Xả kho Thực phẩm đông lạnh', N'Tiền mặt',  6000, 1, 8, '2026-04-01', '2026-12-31', N'Đang áp dụng');
END
GO

IF NOT EXISTS (SELECT 1 FROM PHAMVIKM WHERE MaPhamVi = 'PV01')
BEGIN
    INSERT INTO PHAMVIKM (MaPhamVi, MaKMPV, LoaiPhamVi, GiaTriPhamVi, MaLoai, MaSP, MucGiamRieng) VALUES
    ('PV01', 'KMPV01', N'Loại sản phẩm', N'LSP01',    'LSP01', NULL,   20),
    ('PV02', 'KMPV01', N'Loại sản phẩm', N'LSP02',    'LSP02', NULL,   20),
    ('PV03', 'KMPV02', N'Thương hiệu',   N'Vinamilk', NULL,    NULL,   15),
    ('PV04', 'KMPV03', N'Loại sản phẩm', N'LSP04',    'LSP04', NULL,   6000),
    ('PV05', 'KMPV04', N'Mã sản phẩm',   N'SP06',     NULL,    'SP06', 8500);
END
GO

IF NOT EXISTS (SELECT 1 FROM LICHSUGIA WHERE MaLSGia = 'LS01')
BEGIN
    INSERT INTO LICHSUGIA (MaLSGia, MaSP, GiaCu, GiaMoi, LyDoDoiGia, LoaiPhamVi, GiaTriPhamVi, MaNV) VALUES
    ('LS01', 'SP01', 92000, 89000, N'Điều chỉnh theo bảng giá tuần mới',   N'Mã sản phẩm',   'SP01',  'NV01'),
    ('LS02', 'SP02', 28000, 25000, N'Khuyến khích tiêu thụ rau trong ngày', N'Loại sản phẩm', 'LSP02', 'NV01'),
    ('LS03', 'SP03', 38000, 36000, N'Đồng bộ giá khuyến mãi Vinamilk',     N'Thương hiệu',   N'Vinamilk','NV01');
END
GO

IF NOT EXISTS (SELECT 1 FROM TAIKHOANDIEM WHERE MaKH = 'KH01')
BEGIN
    INSERT INTO TAIKHOANDIEM (MaKH, TenKH, SDT, SoDuDiem, DiemTichLuy, HangTV, PhienBan) VALUES
    ('KH01', N'Lê Thị Hồng Nhung', '0912345601', 420, 1250, N'Vàng',       1),
    ('KH02', N'Nguyễn Hữu Phước',  '0912345602', 185,  540, N'Bạc',        1),
    ('KH03', N'Trần Quốc Bảo',     '0912345603', 860, 2900, N'Kim cương',  1),
    ('KH04', N'Phạm Ngọc Anh',     '0912345604', 120,  220, N'Thành viên', 1),
    ('KH05', N'Hoàng Văn Thành',   '0912345605', 540, 1680, N'Vàng',       1);
END
GO

IF NOT EXISTS (SELECT 1 FROM HOADONDIENTU WHERE MaHDDT = 'HDDT01')
BEGIN
    INSERT INTO HOADONDIENTU (MaHDDT, KenhBan, TrangThai, MaKH, MaNV, DiaChiGiao, DonViVanChuyen, KhungGioGiao, TamTinh, TienGiamKM, DiemSuDung, TienGiamDiem, DiemCong, TongThanhToan, MaChongTrung, NgayTao) VALUES
    ('HDDT01', N'Tại quầy',   N'Hoàn tất',      'KH01', 'NV02', NULL,                         NULL,                  NULL,              161000,  7000, 10, 10000, 14, 144000, 'LOCK-HDDT01', '2026-04-01 08:15:00'),
    ('HDDT02', N'Trực tuyến', N'Đã thanh toán', 'KH02', NULL,   N'25 Lê Quý Đôn, TP. Huế',    N'WinMart Giao nhanh', N'08:00 - 10:00', 225000, 15000,  0,     0, 21, 210000, 'LOCK-HDDT02', '2026-04-01 09:45:00');
END
GO

IF NOT EXISTS (SELECT 1 FROM GIAODICHDIEM WHERE MaGD = 'GD01')
BEGIN
    INSERT INTO GIAODICHDIEM (MaGD, MaKH, MaHDDT, LoaiGD, DiemThayDoi, GiaTriQuyDoi, SoDuSau, MaChongTrung, GhiChu, NgayTao) VALUES
    ('GD01', 'KH01', 'HDDT01', N'Tiêu điểm', -10, 10000, 410, 'IDEMP-GD01', N'Trừ điểm vào hóa đơn HDDT01', '2026-04-01 08:15:00'),
    ('GD02', 'KH01', 'HDDT01', N'Tích điểm',  14, 14000, 424, 'IDEMP-GD02', N'Tích điểm đơn HDDT01',         '2026-04-01 08:15:01'),
    ('GD03', 'KH02', 'HDDT02', N'Tích điểm',  21, 21000, 206, 'IDEMP-GD03', N'Tích điểm đơn online HDDT02',  '2026-04-01 09:45:00');
END
GO

IF NOT EXISTS (SELECT 1 FROM CHITIETHDDT WHERE MaCTHDDT = 'CTHD01')
BEGIN
    INSERT INTO CHITIETHDDT (MaCTHDDT, MaHDDT, MaSP, TenSPLucMua, DonViLucMua, SoLuong, GiaGoc, GiaBanThuc, ThanhTien) VALUES
    ('CTHD01', 'HDDT01', 'SP01', N'Thịt ba rọi heo MEATDeli 400g', N'Khay', 1, 89000, 82000,  82000),
    ('CTHD02', 'HDDT01', 'SP03', N'Sữa tươi Vinamilk ít đường 1L', N'Hộp',  2, 36000, 36000,  72000),
    ('CTHD03', 'HDDT02', 'SP05', N'Há cảo thịt CJ Cầu Tre 500g',   N'Gói',  3, 54000, 49000, 147000);
END
GO

IF NOT EXISTS (SELECT 1 FROM PHANBOLO WHERE MaPhanBo = 'PB01')
BEGIN
    INSERT INTO PHANBOLO (MaPhanBo, MaHDDT, MaCTHDDT, MaLo, MaSP, SoLuongXuat) VALUES
    ('PB01', 'HDDT01', 'CTHD01', 'LO-SP01-01', 'SP01', 1),
    ('PB02', 'HDDT01', 'CTHD02', 'LO-SP03-01', 'SP03', 2),
    ('PB03', 'HDDT02', 'CTHD03', 'LO-SP05-01', 'SP05', 3);
END
GO

IF NOT EXISTS (SELECT 1 FROM THANHTOANDT WHERE MaTT = 'TT01')
BEGIN
    INSERT INTO THANHTOANDT (MaTT, MaHDDT, HinhThucTT, TrangThaiTT, SoTienTT, NganHang, NoiDungCK, DuLieuQR, ThoiGianTT) VALUES
    ('TT01', 'HDDT01', N'Tiền mặt',  N'Đã thanh toán', 144000, NULL,           NULL,                    NULL,                    '2026-04-01 08:15:00'),
    ('TT02', 'HDDT02', N'VNPAY QR',  N'Đã thanh toán', 210000, N'Vietcombank', N'WINMART HDDT02 210000',  'VNPAYQR|HDDT02|210000', '2026-04-01 09:46:00');
END
GO

-- ============================================================================
-- PHẦN 3: STORED PROCEDURES (TRANSACTION) & 8 INDEXES TỐI ƯU HIỆU NĂNG
-- ============================================================================

CREATE OR ALTER PROCEDURE SP_ThemHoaDonBanHang
    @MaHD VARCHAR(10),
    @HinhThucThanhToan NVARCHAR(50),
    @SoTienGiamGia DECIMAL(18,2),
    @MaKH VARCHAR(10) = NULL,
    @MaNV VARCHAR(10),
    @MaCa VARCHAR(10) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRANSACTION;
    BEGIN TRY
        INSERT INTO HOADON (MaHD, HinhThucThanhToan, TongTien, SoTienGiamGia, MaKH, MaNV, MaCa)
        VALUES (@MaHD, @HinhThucThanhToan, 0, @SoTienGiamGia, @MaKH, @MaNV, @MaCa);
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE SP_ThanhToanOnlineFEFO
    @MaHDDT VARCHAR(20),
    @MaKH VARCHAR(10),
    @DiaChiGiao NVARCHAR(250),
    @DonViVanChuyen NVARCHAR(80),
    @KhungGioGiao NVARCHAR(80),
    @DiemSuDung INT = 0,
    @MaChongTrung VARCHAR(60)
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRANSACTION;
    BEGIN TRY
        IF EXISTS (SELECT 1 FROM HOADONDIENTU WHERE MaChongTrung = @MaChongTrung)
        BEGIN
            COMMIT TRANSACTION;
            RETURN;
        END

        DECLARE @SoDuHienTai INT = 0;
        SELECT @SoDuHienTai = SoDuDiem FROM TAIKHOANDIEM WITH (UPDLOCK) WHERE MaKH = @MaKH;
        IF @DiemSuDung > @SoDuHienTai
        BEGIN
            RAISERROR(N'Số dư điểm hội viên không đủ!', 16, 1);
            ROLLBACK TRANSACTION;
            RETURN;
        END

        INSERT INTO HOADONDIENTU (MaHDDT, KenhBan, TrangThai, MaKH, DiaChiGiao, DonViVanChuyen, KhungGioGiao, DiemSuDung, TienGiamDiem, MaChongTrung)
        VALUES (@MaHDDT, N'Trực tuyến', N'Chờ xác nhận', @MaKH, @DiaChiGiao, @DonViVanChuyen, @KhungGioGiao, @DiemSuDung, @DiemSuDung * 100, @MaChongTrung);

        IF @DiemSuDung > 0
        BEGIN
            UPDATE TAIKHOANDIEM SET SoDuDiem = SoDuDiem - @DiemSuDung, PhienBan = PhienBan + 1 WHERE MaKH = @MaKH;
            INSERT INTO GIAODICHDIEM (MaGD, MaKH, MaHDDT, LoaiGD, DiemThayDoi, GiaTriQuyDoi, SoDuSau, MaChongTrung, GhiChu)
            VALUES (CONCAT('GD-', @MaHDDT), @MaKH, @MaHDDT, N'Tiêu điểm', -@DiemSuDung, @DiemSuDung * 100, @SoDuHienTai - @DiemSuDung, CONCAT('DIEM-', @MaChongTrung), N'Quy đổi điểm hóa đơn online');
        END
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE SP_CapNhatGiaTheoLoai
    @MaLoai VARCHAR(10),
    @TiLeDieuChinh DECIMAL(5,2),
    @LyDo NVARCHAR(200),
    @MaNV VARCHAR(10)
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRANSACTION;
    BEGIN TRY
        INSERT INTO LICHSUGIA (MaLSGia, MaSP, GiaCu, GiaMoi, LyDoDoiGia, LoaiPhamVi, GiaTriPhamVi, MaNV)
        SELECT CONCAT('LS-', MaSP, '-', FORMAT(GETDATE(),'HHmmss')), MaSP, GiaBan, ROUND(GiaBan * (1 + @TiLeDieuChinh / 100.0), -2),
               @LyDo, N'Loại sản phẩm', @MaLoai, @MaNV
        FROM SANPHAM WHERE MaLoai = @MaLoai;

        UPDATE SANPHAM
        SET GiaBan = ROUND(GiaBan * (1 + @TiLeDieuChinh / 100.0), -2)
        WHERE MaLoai = @MaLoai AND ROUND(GiaBan * (1 + @TiLeDieuChinh / 100.0), -2) >= GiaNhap;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE SP_ChotCaThuNgan
    @MaCa VARCHAR(10),
    @DoanhThuThucTe DECIMAL(18,2)
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE CALAMVIEC
    SET DoanhThuTienMatThucTe = @DoanhThuThucTe
    WHERE MaCa = @MaCa;
END;
GO

CREATE OR ALTER PROCEDURE SP_ThongKeDoanhThuTheoKhoangNgay
    @TuNgay DATE,
    @DenNgay DATE
AS
BEGIN
    SET NOCOUNT ON;
    SELECT CAST(NgayTao AS DATE) AS NgayBan,
           COUNT(MaHDDT) AS SoHoaDon,
           SUM(TongThanhToan) AS TongDoanhThu,
           AVG(TongThanhToan) AS GiaTriTrungBinh
    FROM HOADONDIENTU
    WHERE CAST(NgayTao AS DATE) BETWEEN @TuNgay AND @DenNgay
      AND TrangThai <> N'Đã hủy'
    GROUP BY CAST(NgayTao AS DATE)
    ORDER BY NgayBan;
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IDX_SANPHAM_LOAI' AND object_id = OBJECT_ID('dbo.SANPHAM'))
    CREATE NONCLUSTERED INDEX IDX_SANPHAM_LOAI ON SANPHAM(MaLoai);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IDX_SANPHAM_HSD' AND object_id = OBJECT_ID('dbo.SANPHAM'))
    CREATE NONCLUSTERED INDEX IDX_SANPHAM_HSD  ON SANPHAM(HSD);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IDX_LOHANG_FEFO' AND object_id = OBJECT_ID('dbo.LOHANG'))
    CREATE NONCLUSTERED INDEX IDX_LOHANG_FEFO  ON LOHANG(MaSP, HSD) INCLUDE (SoLuongTon, TrangThai);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IDX_HOADON_NGAY' AND object_id = OBJECT_ID('dbo.HOADON'))
    CREATE NONCLUSTERED INDEX IDX_HOADON_NGAY  ON HOADON(NgayTao DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IDX_HDDT_KH_NGAY' AND object_id = OBJECT_ID('dbo.HOADONDIENTU'))
    CREATE NONCLUSTERED INDEX IDX_HDDT_KH_NGAY ON HOADONDIENTU(MaKH, NgayTao DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IDX_BIENDONG_SP' AND object_id = OBJECT_ID('dbo.BIENDONGKHO'))
    CREATE NONCLUSTERED INDEX IDX_BIENDONG_SP  ON BIENDONGKHO(MaSP, NgayTao DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IDX_GIAODICH_KH' AND object_id = OBJECT_ID('dbo.GIAODICHDIEM'))
    CREATE NONCLUSTERED INDEX IDX_GIAODICH_KH  ON GIAODICHDIEM(MaKH, NgayTao DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IDX_CTHDDT_SP' AND object_id = OBJECT_ID('dbo.CHITIETHDDT'))
    CREATE NONCLUSTERED INDEX IDX_CTHDDT_SP    ON CHITIETHDDT(MaSP);
GO
