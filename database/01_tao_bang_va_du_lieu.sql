-- ============================================================================
-- HỆ THỐNG QUẢN LÝ CỬA HÀNG TIỆN LỢI WINMART
-- BƯỚC 1: KHỞI TẠO 15 BẢNG LÕI & DỮ LIỆU MẪU CHUẨN HÓA (SQL SERVER / T-SQL)
-- Đồng bộ với: docs_tieuluan/WinMart_ChuanHoa.sql & winmart_backend
-- ============================================================================

IF DB_ID('QuanLyWinMart') IS NULL
BEGIN
    CREATE DATABASE QuanLyWinMart;
END
GO

USE QuanLyWinMart;
GO

-- ============================================================================
-- PHẦN 1: CÁC BẢNG THỰC THỂ ĐỘC LẬP (KHÔNG CÓ KHÓA NGOẠI)
-- ============================================================================

-- 1. NHÂN VIÊN
IF OBJECT_ID('dbo.NHANVIEN', 'U') IS NULL
BEGIN
    CREATE TABLE NHANVIEN (
        MaNV       VARCHAR(10)   PRIMARY KEY,
        HoTen      NVARCHAR(100) NOT NULL,
        NgaySinh   DATE          NOT NULL,
        SoCCCD     VARCHAR(20)   UNIQUE NOT NULL,
        SDT        VARCHAR(15)   UNIQUE NOT NULL,
        DiaChi     NVARCHAR(255) NOT NULL,
        ChucVu     NVARCHAR(50)  NOT NULL,
        SoTKNH     VARCHAR(30)   NOT NULL,
        NgayBatDau DATE          NOT NULL
    );
END
GO

-- 2. NHÀ CUNG CẤP
IF OBJECT_ID('dbo.NHACUNGCAP', 'U') IS NULL
BEGIN
    CREATE TABLE NHACUNGCAP (
        MaNCC     VARCHAR(10)   PRIMARY KEY,
        TenNCC    NVARCHAR(150) NOT NULL,
        DiaChiNCC NVARCHAR(255) NOT NULL,
        SoDT      VARCHAR(15)   NOT NULL,
        Email     VARCHAR(100)  NOT NULL
    );
END
GO

-- 3. LOẠI SẢN PHẨM
IF OBJECT_ID('dbo.LOAISANPHAM', 'U') IS NULL
BEGIN
    CREATE TABLE LOAISANPHAM (
        MaLoai      VARCHAR(10)   PRIMARY KEY,
        TenLoai     NVARCHAR(100) NOT NULL,
        NhomBaoQuan NVARCHAR(50)  NOT NULL,
        ApDungWinX  BIT           NOT NULL DEFAULT 1
    );
END
GO

-- 4. PHIẾU HỦY HÀNG
IF OBJECT_ID('dbo.PHIEUHUYHANG', 'U') IS NULL
BEGIN
    CREATE TABLE PHIEUHUYHANG (
        MaPhieuHuy   VARCHAR(10)   PRIMARY KEY,
        NgayHuy      DATE          NOT NULL DEFAULT CAST(GETDATE() AS DATE),
        LyDoHuy      NVARCHAR(255) NOT NULL,
        HinhThucXuLy NVARCHAR(100) NOT NULL
    );
END
GO

-- 5. CHƯƠNG TRÌNH KHUYẾN MÃI
IF OBJECT_ID('dbo.CTKHUYENMAI', 'U') IS NULL
BEGIN
    CREATE TABLE CTKHUYENMAI (
        MaKM       VARCHAR(10)   PRIMARY KEY,
        TenCTKM    NVARCHAR(150) NOT NULL,
        LoaiKM     NVARCHAR(50)  NOT NULL,
        MucGiam    DECIMAL(18,2) NOT NULL CHECK (MucGiam >= 0),
        NgayBD     DATE          NOT NULL,
        NgayKT     DATE          NOT NULL,
        ChiHoiVien BIT           NOT NULL DEFAULT 0,
        CONSTRAINT CHK_CTKHUYENMAI_NGAY CHECK (NgayKT >= NgayBD)
    );
END
GO

-- ============================================================================
-- PHẦN 2: CÁC BẢNG CÓ KHÓA NGOẠI (1-1, 1-N)
-- ============================================================================

-- 6. TÀI KHOẢN (Cột NgayLap chuẩn hóa thay NgaySinh)
IF OBJECT_ID('dbo.TAIKHOAN', 'U') IS NULL
BEGIN
    CREATE TABLE TAIKHOAN (
        MaTK           VARCHAR(10)  PRIMARY KEY,
        TenTK          VARCHAR(50)  UNIQUE NOT NULL,
        NgayLap        DATE         NOT NULL DEFAULT CAST(GETDATE() AS DATE),
        HopDongLaoDong NVARCHAR(50) NOT NULL,
        MaNV           VARCHAR(10)  UNIQUE NOT NULL,
        CONSTRAINT FK_TAIKHOAN_NHANVIEN FOREIGN KEY (MaNV) REFERENCES NHANVIEN(MaNV)
    );
END
GO

-- 7. KHÁCH HÀNG
IF OBJECT_ID('dbo.KHACHHANG', 'U') IS NULL
BEGIN
    CREATE TABLE KHACHHANG (
        MaKH        VARCHAR(10)   PRIMARY KEY,
        TenKH       NVARCHAR(100) NOT NULL,
        DiemTichLuy INT           NOT NULL DEFAULT 0 CHECK (DiemTichLuy >= 0),
        MaNV        VARCHAR(10)   NULL,
        CONSTRAINT FK_KHACHHANG_NHANVIEN FOREIGN KEY (MaNV) REFERENCES NHANVIEN(MaNV)
    );
END
GO

-- 8. SẢN PHẨM (Kèm MaVach, TrangThai, CHK_SANPHAM_GIA)
IF OBJECT_ID('dbo.SANPHAM', 'U') IS NULL
BEGIN
    CREATE TABLE SANPHAM (
        MaSP          VARCHAR(10)   PRIMARY KEY,
        TenSP         NVARCHAR(150) NOT NULL,
        MaVach        VARCHAR(32)   NULL,
        HSD           DATE          NOT NULL,
        GiaNhap       DECIMAL(18,2) NOT NULL CHECK (GiaNhap >= 0),
        GiaBan        DECIMAL(18,2) NOT NULL CHECK (GiaBan >= 0),
        DonVi         NVARCHAR(20)  NOT NULL,
        SoLuongTonKho INT           NOT NULL DEFAULT 0 CHECK (SoLuongTonKho >= 0),
        TrangThai     NVARCHAR(30)  NOT NULL DEFAULT N'Đang bán',
        MaNCC         VARCHAR(10)   NOT NULL,
        MaLoai        VARCHAR(10)   NOT NULL,
        CONSTRAINT CHK_SANPHAM_GIA CHECK (GiaBan >= GiaNhap),
        CONSTRAINT FK_SANPHAM_NCC  FOREIGN KEY (MaNCC)  REFERENCES NHACUNGCAP(MaNCC),
        CONSTRAINT FK_SANPHAM_LOAI FOREIGN KEY (MaLoai) REFERENCES LOAISANPHAM(MaLoai)
    );
END
GO

-- 9. CA LÀM VIỆC (Bổ sung NgayLamViec đối soát theo ngày)
IF OBJECT_ID('dbo.CALAMVIEC', 'U') IS NULL
BEGIN
    CREATE TABLE CALAMVIEC (
        MaCa                  VARCHAR(10)   PRIMARY KEY,
        TenCa                 NVARCHAR(50)  NOT NULL,
        NgayLamViec           DATE          NOT NULL DEFAULT CAST(GETDATE() AS DATE),
        TienKetDauCa          DECIMAL(18,2) NOT NULL CHECK (TienKetDauCa >= 0),
        DoanhThuTienMatThucTe DECIMAL(18,2) NOT NULL DEFAULT 0 CHECK (DoanhThuTienMatThucTe >= 0),
        MaNV                  VARCHAR(10)   NOT NULL,
        CONSTRAINT FK_CALAMVIEC_NHANVIEN FOREIGN KEY (MaNV) REFERENCES NHANVIEN(MaNV)
    );
END
GO

-- 10. HÓA ĐƠN (Gắn MaCa để đối soát thu ngân)
IF OBJECT_ID('dbo.HOADON', 'U') IS NULL
BEGIN
    CREATE TABLE HOADON (
        MaHD              VARCHAR(10)   PRIMARY KEY,
        NgayTao           DATETIME      NOT NULL DEFAULT GETDATE(),
        HinhThucThanhToan NVARCHAR(50)  NOT NULL,
        TongTien          DECIMAL(18,2) NOT NULL DEFAULT 0 CHECK (TongTien >= 0),
        SoTienGiamGia     DECIMAL(18,2) NOT NULL DEFAULT 0 CHECK (SoTienGiamGia >= 0),
        MaKH              VARCHAR(10)   NULL,
        MaNV              VARCHAR(10)   NOT NULL,
        MaCa              VARCHAR(10)   NULL,
        CONSTRAINT FK_HOADON_KHACHHANG FOREIGN KEY (MaKH) REFERENCES KHACHHANG(MaKH),
        CONSTRAINT FK_HOADON_NHANVIEN  FOREIGN KEY (MaNV) REFERENCES NHANVIEN(MaNV),
        CONSTRAINT FK_HOADON_CALAMVIEC FOREIGN KEY (MaCa) REFERENCES CALAMVIEC(MaCa)
    );
END
GO

-- 11. PHIẾU NHẬP HÀNG
IF OBJECT_ID('dbo.PHIEUNHAPHANG', 'U') IS NULL
BEGIN
    CREATE TABLE PHIEUNHAPHANG (
        MaPhieu          VARCHAR(10)  PRIMARY KEY,
        NgayGiao         DATE         NOT NULL DEFAULT CAST(GETDATE() AS DATE),
        TrangThaiKiemTra NVARCHAR(50) NOT NULL,
        MaNCC            VARCHAR(10)  NOT NULL,
        CONSTRAINT FK_PHIEUNHAPHANG_NCC FOREIGN KEY (MaNCC) REFERENCES NHACUNGCAP(MaNCC)
    );
END
GO

-- ============================================================================
-- PHẦN 3: CÁC BẢNG CHI TIẾT (QUAN HỆ N-N)
-- ============================================================================

-- 12. GỒM (Chi tiết hóa đơn)
IF OBJECT_ID('dbo.GOM', 'U') IS NULL
BEGIN
    CREATE TABLE GOM (
        MaHD    VARCHAR(10)   NOT NULL,
        MaSP    VARCHAR(10)   NOT NULL,
        SoLuong INT           NOT NULL CHECK (SoLuong > 0),
        DonGia  DECIMAL(18,2) NOT NULL CHECK (DonGia >= 0),
        PRIMARY KEY (MaHD, MaSP),
        CONSTRAINT FK_GOM_HOADON  FOREIGN KEY (MaHD) REFERENCES HOADON(MaHD),
        CONSTRAINT FK_GOM_SANPHAM FOREIGN KEY (MaSP) REFERENCES SANPHAM(MaSP)
    );
END
GO

-- 13. NHẬP (Chi tiết phiếu nhập)
IF OBJECT_ID('dbo.NHAP', 'U') IS NULL
BEGIN
    CREATE TABLE NHAP (
        MaPhieu     VARCHAR(10)   NOT NULL,
        MaSP        VARCHAR(10)   NOT NULL,
        SoLuongNhap INT           NOT NULL CHECK (SoLuongNhap > 0),
        DonGiaNhap  DECIMAL(18,2) NOT NULL CHECK (DonGiaNhap >= 0),
        PRIMARY KEY (MaPhieu, MaSP),
        CONSTRAINT FK_NHAP_PHIEUNHAPHANG FOREIGN KEY (MaPhieu) REFERENCES PHIEUNHAPHANG(MaPhieu),
        CONSTRAINT FK_NHAP_SANPHAM       FOREIGN KEY (MaSP)    REFERENCES SANPHAM(MaSP)
    );
END
GO

-- 14. HỦY (Chi tiết phiếu hủy)
IF OBJECT_ID('dbo.HUY', 'U') IS NULL
BEGIN
    CREATE TABLE HUY (
        MaPhieuHuy VARCHAR(10) NOT NULL,
        MaSP       VARCHAR(10) NOT NULL,
        SoLuongHuy INT         NOT NULL CHECK (SoLuongHuy > 0),
        PRIMARY KEY (MaPhieuHuy, MaSP),
        CONSTRAINT FK_HUY_PHIEUHUYHANG FOREIGN KEY (MaPhieuHuy) REFERENCES PHIEUHUYHANG(MaPhieuHuy),
        CONSTRAINT FK_HUY_SANPHAM      FOREIGN KEY (MaSP)       REFERENCES SANPHAM(MaSP)
    );
END
GO

-- 15. ÁP DỤNG (MaKM đồng bộ VARCHAR(10))
IF OBJECT_ID('dbo.APDUNG', 'U') IS NULL
BEGIN
    CREATE TABLE APDUNG (
        MaSP  VARCHAR(10)   NOT NULL,
        MaKM  VARCHAR(10)   NOT NULL,
        GiaKM DECIMAL(18,2) NOT NULL CHECK (GiaKM >= 0),
        PRIMARY KEY (MaSP, MaKM),
        CONSTRAINT FK_APDUNG_SANPHAM     FOREIGN KEY (MaSP) REFERENCES SANPHAM(MaSP),
        CONSTRAINT FK_APDUNG_CTKHUYENMAI FOREIGN KEY (MaKM) REFERENCES CTKHUYENMAI(MaKM)
    );
END
GO

-- ============================================================================
-- PHẦN 4: DỮ LIỆU MẪU CHUẨN HÓA (AN TOÀN KHI CHẠY LẠI)
-- ============================================================================

IF NOT EXISTS (SELECT 1 FROM NHANVIEN WHERE MaNV = 'NV01')
BEGIN
    INSERT INTO NHANVIEN (MaNV, HoTen, NgaySinh, SoCCCD, SDT, DiaChi, ChucVu, SoTKNH, NgayBatDau) VALUES
    ('NV01', N'Nguyễn Văn An',       '1990-05-12', '046090001122', '0905111221', N'12 Lê Lợi, TP. Huế',        N'Cửa hàng trưởng', '190012345601', '2022-01-10'),
    ('NV02', N'Trần Thị Bình',       '1996-08-20', '046196002233', '0905111222', N'45 Hùng Vương, TP. Huế',    N'Thu ngân',        '190012345602', '2023-03-15'),
    ('NV03', N'Lê Minh Cường',       '1995-11-03', '046095003344', '0905111223', N'78 Nguyễn Huệ, TP. Huế',    N'Nhân viên kho',   '190012345603', '2023-05-01'),
    ('NV04', N'Phạm Thị Dung',       '1998-02-14', '046198004455', '0905111224', N'19 Đống Đa, TP. Huế',       N'Thu ngân',        '190012345604', '2023-08-20'),
    ('NV05', N'Hoàng Quốc Đạt',      '1994-09-25', '046094005566', '0905111225', N'33 Bến Nghé, TP. Huế',      N'Nhân viên kho',   '190012345605', '2024-01-05'),
    ('NV06', N'Võ Thị Em',           '1999-07-19', '046199006677', '0905111226', N'88 Bà Triệu, TP. Huế',      N'Thu ngân',        '190012345606', '2024-02-12'),
    ('NV07', N'Đặng Quang Huy',      '1993-12-08', '046093007788', '0905111227', N'102 Hai Bà Trưng, TP. Huế', N'Quản lý ca',      '190012345607', '2024-03-18'),
    ('NV08', N'Bùi Ngọc Khánh',      '2000-04-30', '046100008899', '0905111228', N'05 Mai Thúc Loan, TP. Huế', N'Thu ngân',        '190012345608', '2024-06-01'),
    ('NV09', N'Đỗ Thanh Long',       '1997-01-22', '046097009900', '0905111229', N'56 Phan Chu Trinh, TP. Huế',N'Nhân viên kho',   '190012345609', '2024-09-10'),
    ('NV10', N'Ngô Thị Mai',         '2001-06-17', '046101001010', '0905111230', N'27 Điện Biên Phủ, TP. Huế', N'Thu ngân',        '190012345610', '2025-01-15'),
    ('NV11', N'Nguyễn Thị Minh Thư', '1992-03-10', '046192001111', '0905111231', N'01 Hà Nội, TP. Huế',        N'Cửa hàng trưởng', '190012345611', '2022-05-01'),
    ('NV12', N'Hoàng Ngọc Thanh',    '1999-10-15', '046199001112', '0905111232', N'15 Nguyễn Tri Phương, Huế', N'Thu ngân',        '190012345612', '2023-07-01');
END
GO

IF NOT EXISTS (SELECT 1 FROM TAIKHOAN WHERE MaTK = 'TK01')
BEGIN
    INSERT INTO TAIKHOAN (MaTK, TenTK, NgayLap, HopDongLaoDong, MaNV) VALUES
    ('TK01', 'an_nv01',      '2022-01-10', N'HĐ Không thời hạn', 'NV01'),
    ('TK02', 'binh_nv02',    '2023-03-15', N'HĐ 24 tháng',       'NV02'),
    ('TK03', 'cuong_nv03',   '2023-05-01', N'HĐ 24 tháng',       'NV03'),
    ('TK04', 'dung_nv04',    '2023-08-20', N'HĐ 12 tháng',       'NV04'),
    ('TK05', 'dat_nv05',     '2024-01-05', N'HĐ 12 tháng',       'NV05'),
    ('TK06', 'em_nv06',      '2024-02-12', N'HĐ 12 tháng',       'NV06'),
    ('TK07', 'huy_nv07',     '2024-03-18', N'HĐ Không thời hạn', 'NV07'),
    ('TK08', 'khanh_nv08',   '2024-06-01', N'HĐ 12 tháng',       'NV08'),
    ('TK09', 'long_nv09',    '2024-09-10', N'HĐ 12 tháng',       'NV09'),
    ('TK10', 'mai_nv10',     '2025-01-15', N'HĐ Thử việc',       'NV10'),
    ('TK11', 'thu.ntm_cht',  '2022-05-01', N'HĐ Không thời hạn', 'NV11'),
    ('TK12', 'thanh.hnt_ft', '2023-07-01', N'HĐ 24 tháng',       'NV12');
END
GO

IF NOT EXISTS (SELECT 1 FROM CALAMVIEC WHERE MaCa = 'CA01')
BEGIN
    INSERT INTO CALAMVIEC (MaCa, TenCa, NgayLamViec, TienKetDauCa, DoanhThuTienMatThucTe, MaNV) VALUES
    ('CA01', N'Ca 1 (06:00 - 14:00)', '2026-04-01', 2000000, 14500000, 'NV02'),
    ('CA02', N'Ca 2 (14:00 - 22:30)', '2026-04-01', 2000000, 18250000, 'NV04'),
    ('CA03', N'Ca 1 (06:00 - 14:00)', '2026-04-02', 2000000, 13800000, 'NV06'),
    ('CA04', N'Ca 2 (14:00 - 22:30)', '2026-04-02', 2000000, 19400000, 'NV08'),
    ('CA05', N'Ca 1 (06:00 - 14:00)', '2026-04-03', 2500000, 16120000, 'NV02'),
    ('CA06', N'Ca 2 (14:00 - 22:30)', '2026-04-03', 2500000, 21350000, 'NV10'),
    ('CA07', N'Ca 1 (06:00 - 14:00)', '2026-04-04', 2000000, 15200000, 'NV04'),
    ('CA08', N'Ca 2 (14:00 - 22:30)', '2026-04-04', 2000000, 17900000, 'NV06'),
    ('CA09', N'Ca 1 (06:00 - 14:00)', '2026-04-05', 2500000, 16750000, 'NV08'),
    ('CA10', N'Ca 2 (14:00 - 22:30)', '2026-04-05', 2500000, 22480000, 'NV02');
END
GO

IF NOT EXISTS (SELECT 1 FROM NHACUNGCAP WHERE MaNCC = 'NCC01')
BEGIN
    INSERT INTO NHACUNGCAP (MaNCC, TenNCC, DiaChiNCC, SoDT, Email) VALUES
    ('NCC01', N'Công ty TNHH MEATDeli',         N'KCN Đồng Văn, Hà Nam',        '02263581111', 'contact@meatdeli.vn'),
    ('NCC02', N'Công ty Nông nghiệp WinEco',    N'Tam Đảo, Vĩnh Phúc',          '02113892222', 'info@wineco.vn'),
    ('NCC03', N'Công ty CP Sữa Việt Nam',       N'10 Tân Trào, Q.7, TP.HCM',    '02854155555', 'vinamilk@vinamilk.com.vn'),
    ('NCC04', N'Tập đoàn TH true MILK',         N'Nghĩa Đàn, Nghệ An',          '02383883333', 'cskh@thmilk.vn'),
    ('NCC05', N'Công ty CP Hàng tiêu dùng Masan',N'23 Lê Duẩn, Q.1, TP.HCM',    '02862555660', 'masan@masanconsumer.com'),
    ('NCC06', N'Công ty TNHH Suntory PepsiCo',  N'88 Đồng Khởi, Q.1, TP.HCM',   '02838219437', 'care@pepsico.vn'),
    ('NCC07', N'Công ty CP Bánh kẹo Hải Hà',    N'25 Trương Định, Hà Nội',      '02438632956', 'sales@haihaco.com.vn'),
    ('NCC08', N'Công ty TNHH Unilever VN',      N'KCN Tây Bắc Củ Chi, TP.HCM',  '02838236651', 'support@unilever.vn'),
    ('NCC09', N'Công ty CP Đồ hộp Hạ Long',     N'71 Lê Lai, Ngô Quyền, Hải Phòng','02253836692','canfoco@canfoco.vn'),
    ('NCC10', N'Công ty TNHH Thực phẩm CJ',     N'Lô EA2-7 KCN Hiệp Phước, HCM','02837818500', 'cjfoods@cj.net');
END
GO

IF NOT EXISTS (SELECT 1 FROM LOAISANPHAM WHERE MaLoai = 'LSP01')
BEGIN
    INSERT INTO LOAISANPHAM (MaLoai, TenLoai, NhomBaoQuan, ApDungWinX) VALUES
    ('LSP01', N'Thịt - Cá - Hải Sản',      N'Hàng mát',        1),
    ('LSP02', N'Rau - Củ - Trái Cây',      N'Hàng mát',        1),
    ('LSP03', N'Sữa & Chế Phẩm Sữa',       N'Hàng mát',        1),
    ('LSP04', N'Thực Phẩm Đông Lạnh',      N'Đông lạnh',       1),
    ('LSP05', N'Đồ Uống - Giải Khát',      N'Nhiệt độ thường', 0),
    ('LSP06', N'Mì - Thực Phẩm Ăn Liền',   N'Nhiệt độ thường', 0),
    ('LSP07', N'Gia Vị & Dầu Ăn',          N'Nhiệt độ thường', 0),
    ('LSP08', N'Bánh Kẹo',                 N'Nhiệt độ thường', 0),
    ('LSP09', N'Hóa Phẩm - Tẩy Rửa',       N'Nhiệt độ thường', 0),
    ('LSP10', N'Đồ Dùng Gia Đình',         N'Nhiệt độ thường', 0);
END
GO

IF NOT EXISTS (SELECT 1 FROM SANPHAM WHERE MaSP = 'SP01')
BEGIN
    INSERT INTO SANPHAM (MaSP, TenSP, MaVach, HSD, GiaNhap, GiaBan, DonVi, SoLuongTonKho, TrangThai, MaNCC, MaLoai) VALUES
    ('SP01', N'Thịt ba rọi heo MEATDeli 400g',   '8936071190011', '2026-12-31',  72000,  89000, N'Khay', 45, N'Đang bán', 'NCC01', 'LSP01'),
    ('SP02', N'Cà chua bi WinEco 300g',          '8936071190028', '2026-12-31',  18000,  25000, N'Hộp',  38, N'Đang bán', 'NCC02', 'LSP02'),
    ('SP03', N'Sữa tươi Vinamilk ít đường 1L',   '8934673100115', '2027-06-15',  29000,  36000, N'Hộp', 120, N'Đang bán', 'NCC03', 'LSP03'),
    ('SP04', N'Sữa chua ăn TH true YOGURT vỉ 4', '8935217400221', '2027-03-10',  22000,  29000, N'Vỉ',   65, N'Đang bán', 'NCC04', 'LSP03'),
    ('SP05', N'Há cảo thịt CJ Cầu Tre 500g',     '8936011770052', '2027-08-20',  41000,  54000, N'Gói',  30, N'Đang bán', 'NCC10', 'LSP04'),
    ('SP06', N'Trà Ô Long Tea+ 450ml',           '8934588843054', '2027-11-30',   7500,  10500, N'Chai',180, N'Đang bán', 'NCC06', 'LSP05'),
    ('SP07', N'Mì Omachi sườn hầm ngũ quả',      '8936017360141', '2027-09-25',   6500,   9000, N'Gói', 210, N'Đang bán', 'NCC05', 'LSP06'),
    ('SP08', N'Nước mắm Nam Ngư 750ml',          '8936017361025', '2028-06-15',  34000,  45000, N'Chai', 95, N'Đang bán', 'NCC05', 'LSP07'),
    ('SP09', N'Bánh quy bơ Hải Hà 200g',         '8934601010110', '2027-10-12',  21000,  29000, N'Hộp',  74, N'Đang bán', 'NCC07', 'LSP08'),
    ('SP10', N'Nước rửa chén Sunlight 750g',     '8934868140118', '2028-01-10',  23000,  31000, N'Chai', 88, N'Đang bán', 'NCC08', 'LSP09'),
    ('SP11', N'Pate gan Hạ Long hộp 170g',       '8934572100119', '2027-08-15',  24000,  32000, N'Hộp',  52, N'Đang bán', 'NCC09', 'LSP06'),
    ('SP12', N'Nạc vai heo xay MEATDeli 300g',   '8936071190080', '2026-12-31',  52000,  65000, N'Khay', 28, N'Đang bán', 'NCC01', 'LSP01');
END
GO

IF NOT EXISTS (SELECT 1 FROM KHACHHANG WHERE MaKH = 'KH01')
BEGIN
    INSERT INTO KHACHHANG (MaKH, TenKH, DiemTichLuy, MaNV) VALUES
    ('KH01', N'Lê Thị Hồng Nhung', 420, 'NV02'),
    ('KH02', N'Nguyễn Hữu Phước',  185, 'NV02'),
    ('KH03', N'Trần Quốc Bảo',     860, 'NV04'),
    ('KH04', N'Phạm Ngọc Anh',     120, 'NV04'),
    ('KH05', N'Hoàng Văn Thành',   540, 'NV06'),
    ('KH06', N'Võ Minh Tuấn',       95, 'NV08'),
    ('KH07', N'Đặng Thị Kim Chi',  310, 'NV02'),
    ('KH08', N'Bùi Anh Khoa',      715, 'NV10'),
    ('KH09', N'Đỗ Thị Thảo Vy',    240, 'NV06'),
    ('KH10', N'Ngô Gia Huy',        60, 'NV08');
END
GO

IF NOT EXISTS (SELECT 1 FROM HOADON WHERE MaHD = 'HD01')
BEGIN
    INSERT INTO HOADON (MaHD, NgayTao, HinhThucThanhToan, TongTien, SoTienGiamGia, MaKH, MaNV, MaCa) VALUES
    ('HD01', '2026-04-01 08:15:00', N'Tiền mặt',      154000, 10000, 'KH01', 'NV02', 'CA01'),
    ('HD02', '2026-04-01 09:42:00', N'Mã QR',         225000, 15000, 'KH02', 'NV02', 'CA01'),
    ('HD03', '2026-04-01 16:20:00', N'Thẻ ngân hàng', 189000,     0, 'KH03', 'NV04', 'CA02'),
    ('HD04', '2026-04-02 10:05:00', N'Ví điện tử',    112000,  5000, 'KH04', 'NV06', 'CA03'),
    ('HD05', '2026-04-02 18:30:00', N'Tiền mặt',      318000, 20000, 'KH05', 'NV08', 'CA04'),
    ('HD06', '2026-04-03 11:12:00', N'Mã QR',         145000, 10000, 'KH06', 'NV02', 'CA05'),
    ('HD07', '2026-04-03 19:45:00', N'Tiền mặt',      276000, 12000, 'KH07', 'NV10', 'CA06'),
    ('HD08', '2026-04-04 08:50:00', N'Thẻ ngân hàng', 198000,  8000, 'KH08', 'NV04', 'CA07'),
    ('HD09', '2026-04-04 17:10:00', N'Mã QR',         164000,  6000, 'KH09', 'NV06', 'CA08'),
    ('HD10', '2026-04-05 20:05:00', N'Ví điện tử',    290000, 15000, 'KH10', 'NV02', 'CA10');
END
GO

IF NOT EXISTS (SELECT 1 FROM GOM WHERE MaHD = 'HD01' AND MaSP = 'SP01')
BEGIN
    INSERT INTO GOM (MaHD, MaSP, SoLuong, DonGia) VALUES
    ('HD01', 'SP01', 1, 89000),
    ('HD01', 'SP03', 2, 36000),
    ('HD02', 'SP05', 3, 54000),
    ('HD02', 'SP08', 1, 45000),
    ('HD03', 'SP12', 2, 65000),
    ('HD03', 'SP04', 2, 29000),
    ('HD04', 'SP06', 6, 10500),
    ('HD05', 'SP01', 3, 89000),
    ('HD06', 'SP09', 4, 29000),
    ('HD07', 'SP10', 5, 31000);
END
GO

IF NOT EXISTS (SELECT 1 FROM PHIEUNHAPHANG WHERE MaPhieu = 'PN01')
BEGIN
    INSERT INTO PHIEUNHAPHANG (MaPhieu, NgayGiao, TrangThaiKiemTra, MaNCC) VALUES
    ('PN01', '2026-03-25', N'Đã đạt', 'NCC01'),
    ('PN02', '2026-03-26', N'Đã đạt', 'NCC02'),
    ('PN03', '2026-03-27', N'Đã đạt', 'NCC03'),
    ('PN04', '2026-03-28', N'Đã đạt', 'NCC04'),
    ('PN05', '2026-03-29', N'Đã đạt', 'NCC05'),
    ('PN06', '2026-03-30', N'Đã đạt', 'NCC06'),
    ('PN07', '2026-03-31', N'Đã đạt', 'NCC07'),
    ('PN08', '2026-04-01', N'Đã đạt', 'NCC08'),
    ('PN09', '2026-04-02', N'Đã đạt', 'NCC09'),
    ('PN10', '2026-04-03', N'Đã đạt', 'NCC10');
END
GO

IF NOT EXISTS (SELECT 1 FROM NHAP WHERE MaPhieu = 'PN01' AND MaSP = 'SP01')
BEGIN
    INSERT INTO NHAP (MaPhieu, MaSP, SoLuongNhap, DonGiaNhap) VALUES
    ('PN01', 'SP01',  50, 72000),
    ('PN02', 'SP02',  45, 18000),
    ('PN03', 'SP03',  80, 29000),
    ('PN04', 'SP04',  60, 22000),
    ('PN05', 'SP07', 100,  6500),
    ('PN06', 'SP06', 120,  7500),
    ('PN07', 'SP09',  50, 21000),
    ('PN08', 'SP10',  60, 23000),
    ('PN09', 'SP11',  40, 24000),
    ('PN10', 'SP05',  35, 41000);
END
GO

IF NOT EXISTS (SELECT 1 FROM PHIEUHUYHANG WHERE MaPhieuHuy = 'PH01')
BEGIN
    INSERT INTO PHIEUHUYHANG (MaPhieuHuy, NgayHuy, LyDoHuy, HinhThucXuLy) VALUES
    ('PH01', '2026-03-28', N'Quá hạn sử dụng',      N'Tiêu hủy tại chỗ'),
    ('PH02', '2026-03-29', N'Dập nát vận chuyển',   N'Trả về nhà cung cấp'),
    ('PH03', '2026-03-30', N'Rách bao bì đóng gói', N'Tiêu hủy tại chỗ'),
    ('PH04', '2026-03-31', N'Cận date không đạt',   N'Tiêu hủy tại chỗ'),
    ('PH05', '2026-04-01', N'Hỏng bảo quản lạnh',   N'Tiêu hủy tại chỗ'),
    ('PH06', '2026-04-01', N'Lỗi nhãn từ NCC',      N'Trả về nhà cung cấp'),
    ('PH07', '2026-04-02', N'Bể chai thủy tinh',    N'Tiêu hủy tại chỗ'),
    ('PH08', '2026-04-03', N'Mốc bao bì ngoài',     N'Tiêu hủy tại chỗ'),
    ('PH09', '2026-04-04', N'Quá hạn sử dụng',      N'Tiêu hủy tại chỗ'),
    ('PH10', '2026-04-05', N'Biến dạng hộp sữa',    N'Trả về nhà cung cấp');
END
GO

IF NOT EXISTS (SELECT 1 FROM HUY WHERE MaPhieuHuy = 'PH01' AND MaSP = 'SP01')
BEGIN
    INSERT INTO HUY (MaPhieuHuy, MaSP, SoLuongHuy) VALUES
    ('PH01', 'SP01', 2),
    ('PH02', 'SP02', 4),
    ('PH03', 'SP07', 5),
    ('PH04', 'SP12', 2),
    ('PH05', 'SP04', 3),
    ('PH06', 'SP09', 2),
    ('PH07', 'SP08', 1),
    ('PH08', 'SP11', 2),
    ('PH09', 'SP02', 3),
    ('PH10', 'SP03', 4);
END
GO

IF NOT EXISTS (SELECT 1 FROM CTKHUYENMAI WHERE MaKM = 'KM01')
BEGIN
    INSERT INTO CTKHUYENMAI (MaKM, TenCTKM, LoaiKM, MucGiam, NgayBD, NgayKT, ChiHoiVien) VALUES
    ('KM01', N'Đặc quyền Hội viên WiN',      N'Phần trăm',   20, '2026-04-01', '2026-12-31', 1),
    ('KM02', N'Giá sốc cuối tuần',           N'Tiền mặt',  9000, '2026-04-01', '2026-12-31', 0),
    ('KM03', N'Combo bữa sáng dinh dưỡng',   N'Phần trăm',   15, '2026-04-01', '2026-12-31', 0),
    ('KM04', N'Giải nhiệt mùa hè',           N'Tiền mặt',  2000, '2026-04-01', '2026-12-31', 0),
    ('KM05', N'Chăm sóc gia đình tiết kiệm', N'Phần trăm',   10, '2026-04-01', '2026-12-31', 0),
    ('KM06', N'Ưu đãi thực phẩm đông lạnh',  N'Tiền mặt',  6000, '2026-04-01', '2026-12-31', 1),
    ('KM07', N'Bánh ngon mỗi ngày',          N'Phần trăm',   12, '2026-04-01', '2026-12-31', 0),
    ('KM08', N'Thịt tươi sạch giá tốt',      N'Tiền mặt',  8000, '2026-04-01', '2026-12-31', 1),
    ('KM09', N'Rau sạch WinEco mỗi ngày',    N'Phần trăm',   20, '2026-04-01', '2026-12-31', 1),
    ('KM10', N'Nước mắm truyền thống ưu đãi',N'Tiền mặt',  5000, '2026-04-01', '2026-12-31', 0);
END
GO

IF NOT EXISTS (SELECT 1 FROM APDUNG WHERE MaSP = 'SP01' AND MaKM = 'KM01')
BEGIN
    INSERT INTO APDUNG (MaSP, MaKM, GiaKM) VALUES
    ('SP01', 'KM01', 71200),
    ('SP02', 'KM09', 20000),
    ('SP03', 'KM03', 30600),
    ('SP04', 'KM03', 24650),
    ('SP05', 'KM06', 48000),
    ('SP06', 'KM04',  8500),
    ('SP08', 'KM10', 40000),
    ('SP09', 'KM07', 25520),
    ('SP10', 'KM05', 27900),
    ('SP12', 'KM08', 57000);
END
GO

-- Dữ liệu mẫu mở rộng (nhân sự chưa cấp TK, sản phẩm bán chậm tồn cao, hóa đơn bổ sung)
IF NOT EXISTS (SELECT 1 FROM NHANVIEN WHERE MaNV = 'NV13')
BEGIN
    INSERT INTO NHANVIEN (MaNV, HoTen, NgaySinh, SoCCCD, SDT, DiaChi, ChucVu, SoTKNH, NgayBatDau) VALUES
    ('NV13', N'Trần Hữu Nghĩa',  '2002-05-19', '046002001313', '0905111233', N'14 Phan Bội Châu, TP. Huế', N'Nhân viên kho',      '190012345613', '2026-11-15'),
    ('NV14', N'Nguyễn Thảo Vy',  '2003-08-22', '046103001414', '0905111234', N'61 Hùng Vương, TP. Huế',    N'Thu ngân part-time', '190012345614', '2026-12-01');
END
GO

IF NOT EXISTS (SELECT 1 FROM SANPHAM WHERE MaSP = 'SP13')
BEGIN
    INSERT INTO SANPHAM (MaSP, TenSP, MaVach, HSD, GiaNhap, GiaBan, DonVi, SoLuongTonKho, TrangThai, MaNCC, MaLoai) VALUES
    ('SP13', N'Dầu ăn Simply đậu nành 1L',         '8934988010011', '2027-11-20',  48000,  62000, N'Chai',  92, N'Đang bán', 'NCC05', 'LSP07'),
    ('SP14', N'Nước giặt OMO Comfort 3.6kg',       '8934868140996', '2028-02-15', 145000, 189000, N'Túi',   75, N'Đang bán', 'NCC08', 'LSP09'),
    ('SP15', N'Hộp thủy tinh Lock&Lock 800ml',     '8803733110801', '2029-12-31',  82000, 119000, N'Hộp',   64, N'Đang bán', 'NCC08', 'LSP10'),
    ('SP16', N'Cà phê hòa tan Nescafe 3in1 200g',  '8934804021129', '2027-09-30',  41000,  55000, N'Hộp',   84, N'Đang bán', 'NCC07', 'LSP05');
END
GO
