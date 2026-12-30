-- ============================================================================
-- HỆ THỐNG QUẢN LÝ CỬA HÀNG TIỆN LỢI WINMART
-- CƠ SỞ DỮ LIỆU SQL SERVER CHUẨN HÓA (27 BẢNG THỰC TẾ)
-- Gồm: 15 bảng lõi nghiệp vụ + 12 bảng mở rộng nghiệp vụ thực tế
-- Quy ước đặt tên: Tiếng Việt không dấu nhất quán (Bảng + Thuộc tính)
-- ============================================================================

IF DB_ID('QuanLyWinMart') IS NULL
BEGIN
    CREATE DATABASE QuanLyWinMart;
END
GO

USE QuanLyWinMart;
GO

-- ============================================================================
-- PHẦN 1: TẠO CẤU TRÚC 27 BẢNG (15 BẢNG LÕI + 12 BẢNG MỞ RỘNG)
-- ============================================================================

-- 1. NHANVIEN
CREATE TABLE NHANVIEN (
    MaNV       VARCHAR(10)   PRIMARY KEY,
    HoTen      NVARCHAR(100) NOT NULL,
    NgaySinh   DATE          NOT NULL,
    SoCCCD     VARCHAR(20)   NOT NULL UNIQUE,
    SDT        VARCHAR(15)   NOT NULL,
    DiaChi     NVARCHAR(200) NOT NULL,
    ChucVu     NVARCHAR(50)  NOT NULL,
    SoTKNH     VARCHAR(30)   NOT NULL,
    NgayBatDau DATE          NOT NULL
);
GO

-- 2. TAIKHOAN (Đã sửa NgaySinh -> NgayLap)
CREATE TABLE TAIKHOAN (
    MaTK           VARCHAR(10)  PRIMARY KEY,
    TenTK          VARCHAR(50)  NOT NULL UNIQUE,
    NgayLap        DATE         NOT NULL DEFAULT CAST(GETDATE() AS DATE),
    HopDongLaoDong NVARCHAR(50) NOT NULL,
    MaNV           VARCHAR(10)  NOT NULL UNIQUE,
    CONSTRAINT FK_TAIKHOAN_NHANVIEN FOREIGN KEY (MaNV) REFERENCES NHANVIEN(MaNV)
);
GO

-- 3. CALAMVIEC (Bổ sung NgayLamViec theo nâng cấp vận hành ca)
CREATE TABLE CALAMVIEC (
    MaCa                  VARCHAR(10)  PRIMARY KEY,
    TenCa                 NVARCHAR(50) NOT NULL,
    NgayLamViec           DATE         NOT NULL DEFAULT CAST(GETDATE() AS DATE),
    TienKetDauCa          DECIMAL(18,2) NOT NULL CHECK (TienKetDauCa >= 0),
    DoanhThuTienMatThucTe DECIMAL(18,2) NOT NULL DEFAULT 0 CHECK (DoanhThuTienMatThucTe >= 0),
    MaNV                  VARCHAR(10)  NOT NULL,
    CONSTRAINT FK_CALAMVIEC_NHANVIEN FOREIGN KEY (MaNV) REFERENCES NHANVIEN(MaNV)
);
GO

-- 4. NHACUNGCAP
CREATE TABLE NHACUNGCAP (
    MaNCC     VARCHAR(10)   PRIMARY KEY,
    TenNCC    NVARCHAR(100) NOT NULL,
    DiaChiNCC NVARCHAR(200) NOT NULL,
    SoDT      VARCHAR(15)   NOT NULL,
    Email     VARCHAR(100)  NOT NULL
);
GO

-- 5. LOAISANPHAM
CREATE TABLE LOAISANPHAM (
    MaLoai      VARCHAR(10)  PRIMARY KEY,
    TenLoai     NVARCHAR(50) NOT NULL,
    NhomBaoQuan NVARCHAR(50) NOT NULL,
    ApDungWinX  BIT          NOT NULL DEFAULT 1
);
GO

-- 6. SANPHAM (Gồm MaVach, TrangThai từ nâng cấp quản lý kệ/quầy)
CREATE TABLE SANPHAM (
    MaSP          VARCHAR(10)   PRIMARY KEY,
    TenSP         NVARCHAR(100) NOT NULL,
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
GO

-- 7. KHACHHANG
CREATE TABLE KHACHHANG (
    MaKH        VARCHAR(10)   PRIMARY KEY,
    TenKH       NVARCHAR(100) NOT NULL,
    DiemTichLuy INT           NOT NULL DEFAULT 0 CHECK (DiemTichLuy >= 0),
    MaNV        VARCHAR(10)   NULL,
    CONSTRAINT FK_KHACHHANG_NHANVIEN FOREIGN KEY (MaNV) REFERENCES NHANVIEN(MaNV)
);
GO

-- 8. HOADON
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
GO

-- 9. GOM (Chi tiết hóa đơn tại quầy)
CREATE TABLE GOM (
    MaHD    VARCHAR(10)   NOT NULL,
    MaSP    VARCHAR(10)   NOT NULL,
    SoLuong INT           NOT NULL CHECK (SoLuong > 0),
    DonGia  DECIMAL(18,2) NOT NULL CHECK (DonGia >= 0),
    PRIMARY KEY (MaHD, MaSP),
    CONSTRAINT FK_GOM_HOADON  FOREIGN KEY (MaHD) REFERENCES HOADON(MaHD),
    CONSTRAINT FK_GOM_SANPHAM FOREIGN KEY (MaSP) REFERENCES SANPHAM(MaSP)
);
GO

-- 10. PHIEUNHAPHANG (Đã sửa DEFAULT CAST(GETDATE() AS DATE))
CREATE TABLE PHIEUNHAPHANG (
    MaPhieu          VARCHAR(10)  PRIMARY KEY,
    NgayGiao         DATE         NOT NULL DEFAULT CAST(GETDATE() AS DATE),
    TrangThaiKiemTra NVARCHAR(50) NOT NULL,
    MaNCC            VARCHAR(10)  NOT NULL,
    CONSTRAINT FK_PHIEUNHAPHANG_NCC FOREIGN KEY (MaNCC) REFERENCES NHACUNGCAP(MaNCC)
);
GO

-- 11. NHAP (Chi tiết phiếu nhập)
CREATE TABLE NHAP (
    MaPhieu    VARCHAR(10)   NOT NULL,
    MaSP       VARCHAR(10)   NOT NULL,
    SoLuongNhap INT          NOT NULL CHECK (SoLuongNhap > 0),
    DonGiaNhap DECIMAL(18,2) NOT NULL CHECK (DonGiaNhap >= 0),
    PRIMARY KEY (MaPhieu, MaSP),
    CONSTRAINT FK_NHAP_PHIEUNHAPHANG FOREIGN KEY (MaPhieu) REFERENCES PHIEUNHAPHANG(MaPhieu),
    CONSTRAINT FK_NHAP_SANPHAM       FOREIGN KEY (MaSP)    REFERENCES SANPHAM(MaSP)
);
GO

-- 12. PHIEUHUYHANG (Đã sửa DEFAULT CAST(GETDATE() AS DATE))
CREATE TABLE PHIEUHUYHANG (
    MaPhieuHuy   VARCHAR(10)   PRIMARY KEY,
    NgayHuy      DATE          NOT NULL DEFAULT CAST(GETDATE() AS DATE),
    LyDoHuy      NVARCHAR(200) NOT NULL,
    HinhThucXuLy NVARCHAR(100) NOT NULL
);
GO

-- 13. HUY (Chi tiết phiếu hủy)
CREATE TABLE HUY (
    MaPhieuHuy VARCHAR(10) NOT NULL,
    MaSP       VARCHAR(10) NOT NULL,
    SoLuongHuy INT         NOT NULL CHECK (SoLuongHuy > 0),
    PRIMARY KEY (MaPhieuHuy, MaSP),
    CONSTRAINT FK_HUY_PHIEUHUYHANG FOREIGN KEY (MaPhieuHuy) REFERENCES PHIEUHUYHANG(MaPhieuHuy),
    CONSTRAINT FK_HUY_SANPHAM      FOREIGN KEY (MaSP)       REFERENCES SANPHAM(MaSP)
);
GO

-- 14. CTKHUYENMAI (Thống nhất tên bảng CTKHUYENMAI)
CREATE TABLE CTKHUYENMAI (
    MaKM       VARCHAR(10)   PRIMARY KEY,
    TenCTKM    NVARCHAR(100) NOT NULL,
    LoaiKM     NVARCHAR(50)  NOT NULL,
    MucGiam    DECIMAL(18,2) NOT NULL CHECK (MucGiam >= 0),
    NgayBD     DATE          NOT NULL,
    NgayKT     DATE          NOT NULL,
    ChiHoiVien BIT           NOT NULL DEFAULT 0,
    CONSTRAINT CHK_CTKHUYENMAI_NGAY CHECK (NgayKT >= NgayBD)
);
GO

-- 15. APDUNG (Đồng bộ MaKM VARCHAR(10))
CREATE TABLE APDUNG (
    MaSP  VARCHAR(10)   NOT NULL,
    MaKM  VARCHAR(10)   NOT NULL,
    GiaKM DECIMAL(18,2) NOT NULL CHECK (GiaKM >= 0),
    PRIMARY KEY (MaSP, MaKM),
    CONSTRAINT FK_APDUNG_SANPHAM     FOREIGN KEY (MaSP) REFERENCES SANPHAM(MaSP),
    CONSTRAINT FK_APDUNG_CTKHUYENMAI FOREIGN KEY (MaKM) REFERENCES CTKHUYENMAI(MaKM)
);
GO

-- ============================================================================
-- PHẦN 2: 12 BẢNG MỞ RỘNG NGHIỆP VỤ THỰC TẾ (ĐẶT TÊN TIẾNG VIỆT ĐỒNG BỘ)
-- ============================================================================

-- 16. CAUHINHKHO
CREATE TABLE CAUHINHKHO (
    MaLoai            VARCHAR(10)  PRIMARY KEY,
    TenLoai           NVARCHAR(80) NOT NULL,
    NhomBaoQuan       NVARCHAR(50) NOT NULL,
    NguongTonToiThieu INT          NOT NULL DEFAULT 20 CHECK (NguongTonToiThieu >= 0),
    SoNgayCanDate     INT          NOT NULL DEFAULT 3 CHECK (SoNgayCanDate >= 0),
    HanSuDungChuan    INT          NOT NULL DEFAULT 30 CHECK (HanSuDungChuan >= 1),
    NgayCapNhat       DATETIME     NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_CAUHINHKHO_LOAI FOREIGN KEY (MaLoai) REFERENCES LOAISANPHAM(MaLoai)
);
GO

-- 17. LOHANG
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
GO

-- 18. BIENDONGKHO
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
GO

-- 19. KHUYENMAIPV
CREATE TABLE KHUYENMAIPV (
    MaKMPV      VARCHAR(20)   PRIMARY KEY,
    TenChienDich NVARCHAR(150) NOT NULL,
    LoaiGiam    NVARCHAR(30)  NOT NULL,
    GiaTriGiam  DECIMAL(18,2) NOT NULL CHECK (GiaTriGiam >= 0),
    ChiHoiVien  BIT           NOT NULL DEFAULT 0,
    DoUuTien    INT           NOT NULL DEFAULT 10,
    NgayBD      DATETIME      NOT NULL,
    NgayKT      DATETIME      NOT NULL,
    TrangThai   NVARCHAR(30)  NOT NULL DEFAULT N'Đang áp dụng',
    CONSTRAINT CHK_KMPV_NGAY CHECK (NgayKT >= NgayBD)
);
GO

-- 20. PHAMVIKM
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
GO

-- 21. LICHSUGIA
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
GO

-- 22. TAIKHOANDIEM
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
GO

-- 24. HOADONDIENTU (Tạo trước GIAODICHDIEM để tham chiếu khóa ngoại)
CREATE TABLE HOADONDIENTU (
    MaHDDT        VARCHAR(20)   PRIMARY KEY,
    KenhBan       NVARCHAR(30)  NOT NULL,
    TrangThai     NVARCHAR(30)  NOT NULL,
    MaKH          VARCHAR(10)   NULL,
    MaNV          VARCHAR(10)   NULL,
    DiaChiGiao    NVARCHAR(250) NULL,
    DonViVanChuyen NVARCHAR(80) NULL,
    KhungGioGiao  NVARCHAR(80)  NULL,
    TamTinh       DECIMAL(18,2) NOT NULL DEFAULT 0,
    TienGiamKM    DECIMAL(18,2) NOT NULL DEFAULT 0,
    DiemSuDung    INT           NOT NULL DEFAULT 0,
    TienGiamDiem  DECIMAL(18,2) NOT NULL DEFAULT 0,
    DiemCong      INT           NOT NULL DEFAULT 0,
    TongThanhToan DECIMAL(18,2) NOT NULL DEFAULT 0 CHECK (TongThanhToan >= 0),
    MaChongTrung  VARCHAR(60)   NOT NULL UNIQUE,
    NgayTao       DATETIME      NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_HDDT_KHACHHANG FOREIGN KEY (MaKH) REFERENCES KHACHHANG(MaKH),
    CONSTRAINT FK_HDDT_NHANVIEN  FOREIGN KEY (MaNV) REFERENCES NHANVIEN(MaNV)
);
GO

-- 23. GIAODICHDIEM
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
GO

-- 25. CHITIETHDDT
CREATE TABLE CHITIETHDDT (
    MaCTHDDT     VARCHAR(20)   PRIMARY KEY,
    MaHDDT       VARCHAR(20)   NOT NULL,
    MaSP         VARCHAR(10)   NOT NULL,
    TenSPLucMua  NVARCHAR(120) NOT NULL,
    DonViLucMua  NVARCHAR(20)  NOT NULL,
    SoLuong      INT           NOT NULL CHECK (SoLuong > 0),
    GiaGoc       DECIMAL(18,2) NOT NULL CHECK (GiaGoc >= 0),
    GiaBanThuc   DECIMAL(18,2) NOT NULL CHECK (GiaBanThuc >= 0),
    ThanhTien    DECIMAL(18,2) NOT NULL CHECK (ThanhTien >= 0),
    CONSTRAINT FK_CTHDDT_HDDT    FOREIGN KEY (MaHDDT) REFERENCES HOADONDIENTU(MaHDDT),
    CONSTRAINT FK_CTHDDT_SANPHAM FOREIGN KEY (MaSP)   REFERENCES SANPHAM(MaSP)
);
GO

-- 26. PHANBOLO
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
GO

-- 27. THANHTOANDT
CREATE TABLE THANHTOANDT (
    MaTT          VARCHAR(20)   PRIMARY KEY,
    MaHDDT        VARCHAR(20)   NOT NULL,
    HinhThucTT    NVARCHAR(50)  NOT NULL,
    TrangThaiTT   NVARCHAR(30)  NOT NULL,
    SoTienTT      DECIMAL(18,2) NOT NULL CHECK (SoTienTT >= 0),
    NganHang      NVARCHAR(50)  NULL,
    NoiDungCK     NVARCHAR(150) NULL,
    DuLieuQR      NVARCHAR(500) NULL,
    NgayThanhToan DATETIME      NULL,
    CONSTRAINT FK_THANHTOANDT_HDDT FOREIGN KEY (MaHDDT) REFERENCES HOADONDIENTU(MaHDDT)
);
GO

-- ============================================================================
-- PHẦN 3: DỮ LIỆU MẪU (10 BẢN GHI MỖI BẢNG PHỤC VỤ KIỂM THỬ THỰC TẾ)
-- ============================================================================

INSERT INTO NHANVIEN VALUES
('NV01', N'Nguyễn Văn An',   '1990-05-12', '046090001122', '0905111221', N'12 Lê Lợi, TP. Huế',        N'Cửa hàng trưởng', '190012345601', '2022-01-10'),
('NV02', N'Trần Thị Bình',   '1996-08-20', '046196002233', '0905111222', N'45 Hùng Vương, TP. Huế',    N'Thu ngân',        '190012345602', '2023-03-15'),
('NV03', N'Lê Minh Cường',   '1995-11-03', '046095003344', '0905111223', N'78 Nguyễn Huệ, TP. Huế',    N'Nhân viên kho',   '190012345603', '2023-05-01'),
('NV04', N'Phạm Thị Dung',   '1998-02-14', '046198004455', '0905111224', N'19 Đống Đa, TP. Huế',       N'Thu ngân',        '190012345604', '2023-08-20'),
('NV05', N'Hoàng Quốc Đạt',  '1994-09-25', '046094005566', '0905111225', N'33 Bến Nghé, TP. Huế',      N'Nhân viên kho',   '190012345605', '2024-01-05'),
('NV06', N'Võ Thị Em',       '1999-07-19', '046199006677', '0905111226', N'88 Bà Triệu, TP. Huế',      N'Thu ngân',        '190012345606', '2024-02-12'),
('NV07', N'Đặng Quang Huy',  '1993-12-08', '046093007788', '0905111227', N'102 Hai Bà Trưng, TP. Huế', N'Quản lý ca',      '190012345607', '2024-03-18'),
('NV08', N'Bùi Ngọc Khánh',  '2000-04-30', '046100008899', '0905111228', N'05 Mai Thúc Loan, TP. Huế', N'Thu ngân',        '190012345608', '2024-06-01'),
('NV09', N'Đỗ Thanh Long',   '1997-01-22', '046097009900', '0905111229', N'56 Phan Chu Trinh, TP. Huế',N'Nhân viên kho',   '190012345609', '2024-09-10'),
('NV10', N'Ngô Thị Mai',     '2001-06-17', '046101001010', '0905111230', N'27 Điện Biên Phủ, TP. Huế', N'Thu ngân',        '190012345610', '2025-01-15');
GO

INSERT INTO TAIKHOAN (MaTK, TenTK, NgayLap, HopDongLaoDong, MaNV) VALUES
('TK01', 'an_nv01',    '2022-01-10', N'HĐ Không thời hạn', 'NV01'),
('TK02', 'binh_nv02',  '2023-03-15', N'HĐ 24 tháng',       'NV02'),
('TK03', 'cuong_nv03', '2023-05-01', N'HĐ 24 tháng',       'NV03'),
('TK04', 'dung_nv04',  '2023-08-20', N'HĐ 12 tháng',       'NV04'),
('TK05', 'dat_nv05',   '2024-01-05', N'HĐ 12 tháng',       'NV05'),
('TK06', 'em_nv06',    '2024-02-12', N'HĐ 12 tháng',       'NV06'),
('TK07', 'huy_nv07',   '2024-03-18', N'HĐ Không thời hạn', 'NV07'),
('TK08', 'khanh_nv08', '2024-06-01', N'HĐ 12 tháng',       'NV08'),
('TK09', 'long_nv09',  '2024-09-10', N'HĐ 12 tháng',       'NV09'),
('TK10', 'mai_nv10',   '2025-01-15', N'HĐ Thử việc',       'NV10');
GO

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
GO

INSERT INTO NHACUNGCAP VALUES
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
GO

INSERT INTO LOAISANPHAM VALUES
('LSP01', N'Thịt sạch & Hải sản',      N'Hàng mát',        1),
('LSP02', N'Rau củ quả tươi WinEco',   N'Hàng mát',        1),
('LSP03', N'Sữa & Chế phẩm từ sữa',    N'Hàng mát',        1),
('LSP04', N'Thực phẩm đông lạnh',      N'Đông lạnh',       1),
('LSP05', N'Đồ uống & Giải khát',      N'Nhiệt độ thường', 0),
('LSP06', N'Mì ăn liền & Lương khô',   N'Nhiệt độ thường', 0),
('LSP07', N'Gia vị & Nước chấm',       N'Nhiệt độ thường', 0),
('LSP08', N'Bánh kẹo & Đồ ăn vặt',     N'Nhiệt độ thường', 0),
('LSP09', N'Hóa mỹ phẩm & Chăm sóc',   N'Nhiệt độ thường', 0),
('LSP10', N'Đồ dùng gia đình',         N'Nhiệt độ thường', 0);
GO

INSERT INTO SANPHAM (MaSP, TenSP, MaVach, HSD, GiaNhap, GiaBan, DonVi, SoLuongTonKho, TrangThai, MaNCC, MaLoai) VALUES
('SP01', N'Thịt ba rọi heo MEATDeli 400g',   '8936071190011', '2026-04-20',  72000,  89000, N'Khay', 45, N'Đang bán', 'NCC01', 'LSP01'),
('SP02', N'Cà chua bi WinEco 300g',          '8936071190028', '2026-04-18',  18000,  25000, N'Hộp',  38, N'Đang bán', 'NCC02', 'LSP02'),
('SP03', N'Sữa tươi Vinamilk ít đường 1L',   '8934673100115', '2026-07-15',  29000,  36000, N'Hộp', 120, N'Đang bán', 'NCC03', 'LSP03'),
('SP04', N'Sữa chua ăn TH true YOGURT vỉ 4', '8935217400221', '2026-05-10',  22000,  29000, N'Vỉ',   65, N'Đang bán', 'NCC04', 'LSP03'),
('SP05', N'Há cảo thịt CJ Cầu Tre 500g',     '8936011770052', '2026-12-20',  41000,  54000, N'Gói',  30, N'Đang bán', 'NCC10', 'LSP04'),
('SP06', N'Trà Ô Long Tea+ 450ml',           '8934588843054', '2026-11-30',   7500,  10500, N'Chai',180, N'Đang bán', 'NCC06', 'LSP05'),
('SP07', N'Mì Omachi sườn hầm ngũ quả',      '8936017360141', '2026-09-25',   6500,   9000, N'Gói', 210, N'Đang bán', 'NCC05', 'LSP06'),
('SP08', N'Nước mắm Nam Ngư 750ml',          '8936017361025', '2027-06-15',  34000,  45000, N'Chai', 95, N'Đang bán', 'NCC05', 'LSP07'),
('SP09', N'Bánh quy bơ Hải Hà 200g',         '8934601010110', '2026-10-12',  21000,  29000, N'Hộp',  74, N'Đang bán', 'NCC07', 'LSP08'),
('SP10', N'Nước rửa chén Sunlight 750g',     '8934868140118', '2028-01-10',  23000,  31000, N'Chai', 88, N'Đang bán', 'NCC08', 'LSP09'),
('SP11', N'Pate gan Hạ Long hộp 170g',       '8934572100119', '2027-08-15',  24000,  32000, N'Hộp',  52, N'Đang bán', 'NCC09', 'LSP06'),
('SP12', N'Nạc vai heo xay MEATDeli 300g',   '8936071190080', '2026-04-19',  52000,  65000, N'Khay', 28, N'Đang bán', 'NCC01', 'LSP01');
GO

INSERT INTO KHACHHANG VALUES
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
GO

INSERT INTO HOADON (MaHD, NgayTao, HinhThucThanhToan, TongTien, SoTienGiamGia, MaKH, MaNV, MaCa) VALUES
('HD01', '2026-04-01 08:15:00', N'Tiền mặt',   154000, 10000, 'KH01', 'NV02', 'CA01'),
('HD02', '2026-04-01 09:42:00', N'Mã QR',      225000, 15000, 'KH02', 'NV02', 'CA01'),
('HD03', '2026-04-01 16:20:00', N'Thẻ ngân hàng',189000, 0,   'KH03', 'NV04', 'CA02'),
('HD04', '2026-04-02 10:05:00', N'Ví điện tử', 112000,  5000, 'KH04', 'NV06', 'CA03'),
('HD05', '2026-04-02 18:30:00', N'Tiền mặt',   318000, 20000, 'KH05', 'NV08', 'CA04'),
('HD06', '2026-04-03 11:12:00', N'Mã QR',      145000, 10000, 'KH06', 'NV02', 'CA05'),
('HD07', '2026-04-03 19:45:00', N'Tiền mặt',   276000, 12000, 'KH07', 'NV10', 'CA06'),
('HD08', '2026-04-04 08:50:00', N'Thẻ ngân hàng',198000, 8000,'KH08', 'NV04', 'CA07'),
('HD09', '2026-04-04 17:10:00', N'Mã QR',      164000,  6000, 'KH09', 'NV06', 'CA08'),
('HD10', '2026-04-05 20:05:00', N'Ví điện tử', 290000, 15000, 'KH10', 'NV02', 'CA10');
GO

INSERT INTO GOM VALUES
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
GO

INSERT INTO PHIEUNHAPHANG VALUES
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
GO

INSERT INTO NHAP VALUES
('PN01', 'SP01', 50, 72000),
('PN02', 'SP02', 45, 18000),
('PN03', 'SP03', 80, 29000),
('PN04', 'SP04', 60, 22000),
('PN05', 'SP07',100,  6500),
('PN06', 'SP06',120,  7500),
('PN07', 'SP09', 50, 21000),
('PN08', 'SP10', 60, 23000),
('PN09', 'SP11', 40, 24000),
('PN10', 'SP05', 35, 41000);
GO

INSERT INTO PHIEUHUYHANG VALUES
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
GO

INSERT INTO HUY VALUES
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
GO

INSERT INTO CTKHUYENMAI VALUES
('KM01', N'Đặc quyền Hội viên WiN',     N'Phần trăm',   20, '2026-04-01', '2026-04-30', 1),
('KM02', N'Giá sốc cuối tuần',          N'Tiền mặt',  9000, '2026-04-01', '2026-04-15', 0),
('KM03', N'Combo bữa sáng dinh dưỡng',  N'Phần trăm',   15, '2026-04-01', '2026-04-20', 0),
('KM04', N'Giải nhiệt mùa hè',          N'Tiền mặt',  2000, '2026-04-01', '2026-05-01', 0),
('KM05', N'Chăm sóc gia đình tiết kiệm',N'Phần trăm',   10, '2026-04-01', '2026-04-30', 0),
('KM06', N'Ưu đãi thực phẩm đông lạnh', N'Tiền mặt',  6000, '2026-04-01', '2026-04-25', 1),
('KM07', N'Bánh ngon mỗi ngày',         N'Phần trăm',   12, '2026-04-01', '2026-04-30', 0),
('KM08', N'Thịt tươi sạch giá tốt',     N'Tiền mặt',  8000, '2026-04-01', '2026-04-18', 1),
('KM09', N'Rau sạch WinEco mỗi ngày',   N'Phần trăm',   20, '2026-04-01', '2026-04-22', 1),
('KM10', N'Nước mắm truyền thống ưu đãi',N'Tiền mặt', 5000, '2026-04-01', '2026-04-30', 0);
GO

INSERT INTO APDUNG VALUES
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
GO

-- Dữ liệu mẫu 12 bảng mở rộng
INSERT INTO CAUHINHKHO (MaLoai, TenLoai, NhomBaoQuan, NguongTonToiThieu, SoNgayCanDate, HanSuDungChuan) VALUES
('LSP01', N'Thịt sạch & Hải sản',      N'Hàng mát',        12, 2,   7),
('LSP02', N'Rau củ quả tươi WinEco',   N'Hàng mát',        15, 2,   5),
('LSP03', N'Sữa & Chế phẩm từ sữa',    N'Hàng mát',        20, 7,  60),
('LSP04', N'Thực phẩm đông lạnh',      N'Đông lạnh',       15, 14, 180),
('LSP05', N'Đồ uống & Giải khát',      N'Nhiệt độ thường', 30, 30, 240),
('LSP06', N'Mì ăn liền & Lương khô',   N'Nhiệt độ thường', 35, 30, 180),
('LSP07', N'Gia vị & Nước chấm',       N'Nhiệt độ thường', 20, 45, 365),
('LSP08', N'Bánh kẹo & Đồ ăn vặt',     N'Nhiệt độ thường', 25, 30, 210),
('LSP09', N'Hóa mỹ phẩm & Chăm sóc',   N'Nhiệt độ thường', 15, 60, 730),
('LSP10', N'Đồ dùng gia đình',         N'Nhiệt độ thường', 10, 90, 999);
GO

INSERT INTO LOHANG (MaLo, MaSP, SoLuongTon, SoLuongGiuCho, GiaNhapLo, GiaBanLo, NgayNhap, HSD, TrangThai) VALUES
('LO-SP01-01', 'SP01', 20, 0, 72000, 89000, '2026-03-25', '2026-04-16', N'Đang bán'),
('LO-SP01-02', 'SP01', 25, 0, 72000, 89000, '2026-04-01', '2026-04-20', N'Đang bán'),
('LO-SP02-01', 'SP02', 38, 0, 18000, 25000, '2026-03-26', '2026-04-18', N'Đang bán'),
('LO-SP03-01', 'SP03',120, 2, 29000, 36000, '2026-03-27', '2026-07-15', N'Đang bán'),
('LO-SP04-01', 'SP04', 65, 0, 22000, 29000, '2026-03-28', '2026-05-10', N'Đang bán'),
('LO-SP05-01', 'SP05', 30, 0, 41000, 54000, '2026-04-03', '2026-12-20', N'Đang bán'),
('LO-SP06-01', 'SP06',180, 0,  7500, 10500, '2026-03-30', '2026-11-30', N'Đang bán'),
('LO-SP08-01', 'SP08', 95, 0, 34000, 45000, '2026-03-29', '2027-06-15', N'Đang bán'),
('LO-SP09-01', 'SP09', 74, 0, 21000, 29000, '2026-03-31', '2026-10-12', N'Đang bán'),
('LO-SP10-01', 'SP10', 88, 0, 23000, 31000, '2026-04-01', '2028-01-10', N'Đang bán'),
('LO-SP12-01', 'SP12', 28, 0, 52000, 65000, '2026-03-25', '2026-04-19', N'Đang bán');
GO

INSERT INTO BIENDONGKHO (MaBienDong, MaSP, MaLo, LoaiBienDong, SoLuongThayDoi, TonTruoc, TonSau, DonVi, HeSoQuyDoi, LyDo, MaChungTu, MaNV) VALUES
('BD01', 'SP01', 'LO-SP01-01', N'Nhập kho',   25,  0, 25, N'Khay', 1, N'Nhập lô hàng MEATDeli',       'PN01', 'NV03'),
('BD02', 'SP01', 'LO-SP01-01', N'Xuất hủy',   -2, 25, 23, N'Khay', 1, N'Hủy hàng hết hạn',           'PH01', 'NV03'),
('BD03', 'SP01', 'LO-SP01-01', N'Xuất bán',   -3, 23, 20, N'Khay', 1, N'Xuất bán theo hóa đơn POS',   'HD01', 'NV02'),
('BD04', 'SP02', 'LO-SP02-01', N'Nhập kho',   45,  0, 45, N'Hộp',  1, N'Nhập rau sạch WinEco',         'PN02', 'NV05'),
('BD05', 'SP02', 'LO-SP02-01', N'Xuất hủy',   -7, 45, 38, N'Hộp',  1, N'Hủy rau dập nát & quá hạn',    'PH02', 'NV05'),
('BD06', 'SP03', 'LO-SP03-01', N'Nhập kho',  124,  0,124, N'Hộp',  1, N'Nhập sữa Vinamilk 1L',         'PN03', 'NV03'),
('BD07', 'SP03', 'LO-SP03-01', N'Xuất hủy',   -4,124,120, N'Hộp',  1, N'Biến dạng hộp sữa',            'PH10', 'NV09'),
('BD08', 'SP04', 'LO-SP04-01', N'Nhập kho',   68,  0, 68, N'Vỉ',   1, N'Nhập sữa chua TH',             'PN04', 'NV05'),
('BD09', 'SP04', 'LO-SP04-01', N'Xuất hủy',   -3, 68, 65, N'Vỉ',   1, N'Hỏng bảo quản lạnh',           'PH05', 'NV05'),
('BD10', 'SP05', 'LO-SP05-01', N'Nhập kho',   30,  0, 30, N'Gói',  1, N'Nhập há cảo CJ Cầu Tre',       'PN10', 'NV09');
GO

INSERT INTO KHUYENMAIPV VALUES
('KMPV01', N'Tuần lễ Hội viên WinX',      N'Phần trăm', 20, 1,  1, '2026-04-01', '2026-04-30', N'Đang áp dụng'),
('KMPV02', N'Giảm giá Sữa tươi Vinamilk', N'Phần trăm', 15, 0,  5, '2026-04-01', '2026-04-20', N'Đang áp dụng'),
('KMPV03', N'Xả kho Thực phẩm đông lạnh', N'Tiền mặt', 6000,1,  8, '2026-04-01', '2026-04-25', N'Đang áp dụng'),
('KMPV04', N'Đồng giá đồ uống giải khát', N'Đồng giá', 8500,0, 10, '2026-04-01', '2026-05-01', N'Đang áp dụng'),
('KMPV05', N'Thịt sạch cuối ngày',        N'Phần trăm', 25, 0,  3, '2026-04-01', '2026-04-30', N'Đang áp dụng'),
('KMPV06', N'Gia vị bếp Việt',            N'Tiền mặt', 5000,0, 12, '2026-04-01', '2026-04-30', N'Đang áp dụng'),
('KMPV07', N'Chăm sóc nhà cửa Unilever',  N'Phần trăm', 10, 0, 15, '2026-04-01', '2026-04-30', N'Đang áp dụng'),
('KMPV08', N'Hải Hà ngọt ngào',           N'Phần trăm', 12, 0, 16, '2026-04-01', '2026-04-30', N'Đang áp dụng'),
('KMPV09', N'Rau sạch chuẩn VietGAP',     N'Phần trăm', 20, 1,  4, '2026-04-01', '2026-04-22', N'Đang áp dụng'),
('KMPV10', N'Combo ăn nhanh văn phòng',   N'Phần trăm', 10, 0, 20, '2026-04-01', '2026-04-30', N'Đang áp dụng');
GO

INSERT INTO PHAMVIKM (MaPhamVi, MaKMPV, LoaiPhamVi, GiaTriPhamVi, MaLoai, MaSP, MucGiamRieng) VALUES
('PV01', 'KMPV01', N'Loại sản phẩm', N'LSP01',    'LSP01', NULL,   20),
('PV02', 'KMPV01', N'Loại sản phẩm', N'LSP02',    'LSP02', NULL,   20),
('PV03', 'KMPV02', N'Thương hiệu',   N'Vinamilk', NULL,    NULL,   15),
('PV04', 'KMPV03', N'Loại sản phẩm', N'LSP04',    'LSP04', NULL,   6000),
('PV05', 'KMPV04', N'Mã sản phẩm',   N'SP06',     NULL,    'SP06', 8500),
('PV06', 'KMPV05', N'Thương hiệu',   N'MEATDeli', NULL,    NULL,   25),
('PV07', 'KMPV06', N'Mã sản phẩm',   N'SP08',     NULL,    'SP08', 5000),
('PV08', 'KMPV07', N'Loại sản phẩm', N'LSP09',    'LSP09', NULL,   10),
('PV09', 'KMPV08', N'Mã sản phẩm',   N'SP09',     NULL,    'SP09', 12),
('PV10', 'KMPV10', N'Loại sản phẩm', N'LSP06',    'LSP06', NULL,   10);
GO

INSERT INTO LICHSUGIA (MaLSGia, MaSP, GiaCu, GiaMoi, LyDoDoiGia, LoaiPhamVi, GiaTriPhamVi, MaNV) VALUES
('LS01', 'SP01', 92000, 89000, N'Điều chỉnh theo bảng giá tuần mới', N'Mã sản phẩm',   'SP01',  'NV01'),
('LS02', 'SP02', 28000, 25000, N'Khuyến khích tiêu thụ rau trong ngày', N'Loại sản phẩm', 'LSP02', 'NV01'),
('LS03', 'SP03', 38000, 36000, N'Đồng bộ giá khuyến mãi Vinamilk',   N'Thương hiệu',   N'Vinamilk','NV01'),
('LS04', 'SP04', 31000, 29000, N'Cập nhật giá nhập lô mới',          N'Mã sản phẩm',   'SP04',  'NV07'),
('LS05', 'SP05', 56000, 54000, N'Kích cầu thực phẩm đông lạnh',      N'Loại sản phẩm', 'LSP04', 'NV01'),
('LS06', 'SP06', 11000, 10500, N'Điều chỉnh giá bán cạnh tranh',     N'Loại sản phẩm', 'LSP05', 'NV07'),
('LS07', 'SP07',  9500,  9000, N'Chiến dịch bình ổn giá mì gói',     N'Mã sản phẩm',   'SP07',  'NV01'),
('LS08', 'SP08', 47000, 45000, N'Ưu đãi mặt hàng thiết yếu',         N'Mã sản phẩm',   'SP08',  'NV01'),
('LS09', 'SP09', 30000, 29000, N'Điều chỉnh biên lợi nhuận',         N'Mã sản phẩm',   'SP09',  'NV07'),
('LS10', 'SP10', 33000, 31000, N'Hỗ trợ giá hóa phẩm gia đình',      N'Loại sản phẩm', 'LSP09', 'NV01');
GO

INSERT INTO TAIKHOANDIEM (MaKH, TenKH, SDT, SoDuDiem, DiemTichLuy, HangTV, PhienBan) VALUES
('KH01', N'Lê Thị Hồng Nhung', '0912345601', 420, 1250, N'Vàng',       1),
('KH02', N'Nguyễn Hữu Phước',  '0912345602', 185,  540, N'Bạc',        1),
('KH03', N'Trần Quốc Bảo',     '0912345603', 860, 2900, N'Kim cương',  1),
('KH04', N'Phạm Ngọc Anh',     '0912345604', 120,  220, N'Thành viên', 1),
('KH05', N'Hoàng Văn Thành',   '0912345605', 540, 1680, N'Vàng',       1),
('KH06', N'Võ Minh Tuấn',      '0912345606',  95,  195, N'Thành viên', 1),
('KH07', N'Đặng Thị Kim Chi',  '0912345607', 310,  910, N'Bạc',        1),
('KH08', N'Bùi Anh Khoa',      '0912345608', 715, 2400, N'Kim cương',  1),
('KH09', N'Đỗ Thị Thảo Vy',    '0912345609', 240,  720, N'Bạc',        1),
('KH10', N'Ngô Gia Huy',       '0912345610',  60,  120, N'Thành viên', 1);
GO

INSERT INTO HOADONDIENTU VALUES
('HDDT01', N'Tại quầy', N'Hoàn tất',      'KH01', 'NV02', NULL,                            NULL,              NULL,              161000,  7000, 10, 10000, 14, 144000, 'LOCK-HDDT01', '2026-04-01 08:15:00'),
('HDDT02', N'Trực tuyến', N'Đã thanh toán','KH02', NULL, N'25 Lê Quý Đôn, TP. Huế',       N'WinMart Giao nhanh', N'08:00 - 10:00', 225000, 15000,  0,     0, 21, 210000, 'LOCK-HDDT02', '2026-04-01 09:45:00'),
('HDDT03', N'Tại quầy', N'Hoàn tất',      'KH03', 'NV04', NULL,                            NULL,              NULL,              188000,     0,  0,     0, 18, 188000, 'LOCK-HDDT03', '2026-04-01 16:22:00'),
('HDDT04', N'Trực tuyến', N'Đang giao',   'KH04', NULL, N'102 Nguyễn Sinh Cung, TP. Huế',N'WinMart Giao nhanh', N'14:00 - 16:00', 117000,  5000,  5,  5000, 10, 107000, 'LOCK-HDDT04', '2026-04-02 10:10:00'),
('HDDT05', N'Tại quầy', N'Hoàn tất',      'KH05', 'NV08', NULL,                            NULL,              NULL,              318000, 20000, 10, 10000, 28, 288000, 'LOCK-HDDT05', '2026-04-02 18:35:00'),
('HDDT06', N'Trực tuyến', N'Đã thanh toán','KH06', NULL, N'14 Trần Phú, TP. Huế',        N'WinMart Giao nhanh', N'16:00 - 18:00', 145000, 10000,  0,     0, 13, 135000, 'LOCK-HDDT06', '2026-04-03 11:18:00'),
('HDDT07', N'Tại quầy', N'Hoàn tất',      'KH07', 'NV10', NULL,                            NULL,              NULL,              276000, 12000,  0,     0, 26, 264000, 'LOCK-HDDT07', '2026-04-03 19:50:00'),
('HDDT08', N'Trực tuyến', N'Chờ xác nhận', 'KH08', NULL, N'79 Lý Thường Kiệt, TP. Huế',  N'WinMart Giao nhanh', N'10:00 - 12:00', 198000,  8000,  0,     0, 19, 190000, 'LOCK-HDDT08', '2026-04-04 08:55:00'),
('HDDT09', N'Tại quầy', N'Hoàn tất',      'KH09', 'NV06', NULL,                            NULL,              NULL,              164000,  6000,  0,     0, 15, 158000, 'LOCK-HDDT09', '2026-04-04 17:15:00'),
('HDDT10', N'Trực tuyến', N'Hoàn tất',      'KH10', NULL, N'38 Hoàng Hoa Thám, TP. Huế',   N'WinMart Giao nhanh', N'18:00 - 20:00', 290000, 15000,  0,     0, 27, 275000, 'LOCK-HDDT10', '2026-04-05 20:10:00');
GO

INSERT INTO GIAODICHDIEM VALUES
('GD01', 'KH01', 'HDDT01', N'Tiêu điểm',  -10, 10000, 410, 'IDEMP-GD01', N'Trừ điểm vào hóa đơn HDDT01', '2026-04-01 08:15:00'),
('GD02', 'KH01', 'HDDT01', N'Tích điểm',   14, 14000, 424, 'IDEMP-GD02', N'Tích điểm đơn HDDT01',         '2026-04-01 08:15:01'),
('GD03', 'KH02', 'HDDT02', N'Tích điểm',   21, 21000, 206, 'IDEMP-GD03', N'Tích điểm đơn online HDDT02',  '2026-04-01 09:45:00'),
('GD04', 'KH03', 'HDDT03', N'Tích điểm',   18, 18000, 878, 'IDEMP-GD04', N'Tích điểm đơn HDDT03',         '2026-04-01 16:22:00'),
('GD05', 'KH04', 'HDDT04', N'Tiêu điểm',   -5,  5000, 115, 'IDEMP-GD05', N'Trừ điểm vào hóa đơn HDDT04',  '2026-04-02 10:10:00'),
('GD06', 'KH04', 'HDDT04', N'Tích điểm',   10, 10000, 125, 'IDEMP-GD06', N'Tích điểm đơn HDDT04',         '2026-04-02 10:10:01'),
('GD07', 'KH05', 'HDDT05', N'Tiêu điểm',  -10, 10000, 530, 'IDEMP-GD07', N'Trừ điểm vào hóa đơn HDDT05',  '2026-04-02 18:35:00'),
('GD08', 'KH06', 'HDDT06', N'Tích điểm',   13, 13000, 108, 'IDEMP-GD08', N'Tích điểm đơn HDDT06',         '2026-04-03 11:18:00'),
('GD09', 'KH07', 'HDDT07', N'Tích điểm',   26, 26000, 336, 'IDEMP-GD09', N'Tích điểm đơn HDDT07',         '2026-04-03 19:50:00'),
('GD10', 'KH10', 'HDDT10', N'Tích điểm',   27, 27000,  87, 'IDEMP-GD10', N'Tích điểm đơn HDDT10',         '2026-04-05 20:10:00');
GO

INSERT INTO CHITIETHDDT VALUES
('CTHD01', 'HDDT01', 'SP01', N'Thịt ba rọi heo MEATDeli 400g',   N'Khay', 1, 89000, 82000,  82000),
('CTHD02', 'HDDT01', 'SP03', N'Sữa tươi Vinamilk ít đường 1L',   N'Hộp',  2, 36000, 36000,  72000),
('CTHD03', 'HDDT02', 'SP05', N'Há cảo thịt CJ Cầu Tre 500g',     N'Gói',  3, 54000, 49000, 147000),
('CTHD04', 'HDDT02', 'SP08', N'Nước mắm Nam Ngư 750ml',          N'Chai', 1, 45000, 45000,  45000),
('CTHD05', 'HDDT03', 'SP12', N'Nạc vai heo xay MEATDeli 300g',   N'Khay', 2, 65000, 65000, 130000),
('CTHD06', 'HDDT03', 'SP04', N'Sữa chua ăn TH true YOGURT vỉ 4', N'Vỉ',   2, 29000, 29000,  58000),
('CTHD07', 'HDDT04', 'SP06', N'Trà Ô Long Tea+ 450ml',           N'Chai', 6, 10500, 10500,  63000),
('CTHD08', 'HDDT05', 'SP01', N'Thịt ba rọi heo MEATDeli 400g',   N'Khay', 3, 89000, 89000, 267000),
('CTHD09', 'HDDT06', 'SP09', N'Bánh quy bơ Hải Hà 200g',         N'Hộp',  4, 29000, 29000, 116000),
('CTHD10', 'HDDT07', 'SP10', N'Nước rửa chén Sunlight 750g',     N'Chai', 5, 31000, 31000, 155000);
GO

INSERT INTO PHANBOLO VALUES
('PB01', 'HDDT01', 'CTHD01', 'LO-SP01-01', 'SP01', 1),
('PB02', 'HDDT01', 'CTHD02', 'LO-SP03-01', 'SP03', 2),
('PB03', 'HDDT02', 'CTHD03', 'LO-SP05-01', 'SP05', 3),
('PB04', 'HDDT02', 'CTHD04', 'LO-SP08-01', 'SP08', 1),
('PB05', 'HDDT03', 'CTHD05', 'LO-SP12-01', 'SP12', 2),
('PB06', 'HDDT03', 'CTHD06', 'LO-SP04-01', 'SP04', 2),
('PB07', 'HDDT04', 'CTHD07', 'LO-SP06-01', 'SP06', 6),
('PB08', 'HDDT05', 'CTHD08', 'LO-SP01-02', 'SP01', 3),
('PB09', 'HDDT06', 'CTHD09', 'LO-SP09-01', 'SP09', 4),
('PB10', 'HDDT07', 'CTHD10', 'LO-SP10-01', 'SP10', 5);
GO

INSERT INTO THANHTOANDT VALUES
('TT01', 'HDDT01', N'Tiền mặt',      N'Đã thanh toán', 144000, NULL,          NULL,                     NULL,                         '2026-04-01 08:15:00'),
('TT02', 'HDDT02', N'VNPAY QR',      N'Đã thanh toán', 210000, N'Vietcombank', N'WINMART HDDT02 210000',   'VNPAYQR|HDDT02|210000',      '2026-04-01 09:46:00'),
('TT03', 'HDDT03', N'Thẻ ngân hàng', N'Đã thanh toán', 188000, N'BIDV',        N'POS-HDDT03',              NULL,                         '2026-04-01 16:22:00'),
('TT04', 'HDDT04', N'VNPAY QR',      N'Đã thanh toán', 107000, N'VietinBank',  N'WINMART HDDT04 107000',   'VNPAYQR|HDDT04|107000',      '2026-04-02 10:12:00'),
('TT05', 'HDDT05', N'Tiền mặt',      N'Đã thanh toán', 288000, NULL,          NULL,                     NULL,                         '2026-04-02 18:35:00'),
('TT06', 'HDDT06', N'Ví điện tử',    N'Đã thanh toán', 135000, N'MoMo',        N'WINMART HDDT06 135000',   'VNPAYQR|HDDT06|135000',      '2026-04-03 11:19:00'),
('TT07', 'HDDT07', N'Tiền mặt',      N'Đã thanh toán', 264000, NULL,          NULL,                     NULL,                         '2026-04-03 19:50:00'),
('TT08', 'HDDT08', N'VNPAY QR',      N'Chờ thanh toán',190000, N'Techcombank', N'WINMART HDDT08 190000',   'VNPAYQR|HDDT08|190000',      NULL),
('TT09', 'HDDT09', N'Mã QR',         N'Đã thanh toán', 158000, N'ACB',         N'WINMART HDDT09 158000',   'VNPAYQR|HDDT09|158000',      '2026-04-04 17:15:00'),
('TT10', 'HDDT10', N'VNPAY QR',      N'Đã thanh toán', 275000, N'MBBank',      N'WINMART HDDT10 275000',   'VNPAYQR|HDDT10|275000',      '2026-04-05 20:11:00');
GO

-- ============================================================================
-- PHẦN 4: 4 TRIGGERS, 5 VIEWS, 5 STORED PROCEDURES, 8 INDEXES & 10 TRUY VẤN
-- ============================================================================

CREATE TRIGGER TRG_GOM_TRU_KHO
ON GOM
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1
        FROM inserted i
        JOIN SANPHAM sp ON i.MaSP = sp.MaSP
        WHERE sp.SoLuongTonKho < i.SoLuong
    )
    BEGIN
        RAISERROR(N'Số lượng tồn kho không đủ để bán!', 16, 1);
        ROLLBACK TRANSACTION;
        RETURN;
    END

    UPDATE sp
    SET sp.SoLuongTonKho = sp.SoLuongTonKho - i.SoLuong
    FROM SANPHAM sp
    JOIN inserted i ON sp.MaSP = i.MaSP;
END;
GO

CREATE TRIGGER TRG_NHAP_CONG_KHO
ON NHAP
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE sp
    SET sp.SoLuongTonKho = sp.SoLuongTonKho + i.SoLuongNhap,
        sp.GiaNhap       = i.DonGiaNhap
    FROM SANPHAM sp
    JOIN inserted i ON sp.MaSP = i.MaSP;
END;
GO

CREATE TRIGGER TRG_HUY_TRU_KHO
ON HUY
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1
        FROM inserted i
        JOIN SANPHAM sp ON i.MaSP = sp.MaSP
        WHERE sp.SoLuongTonKho < i.SoLuongHuy
    )
    BEGIN
        RAISERROR(N'Số lượng hủy vượt quá tồn kho hiện tại!', 16, 1);
        ROLLBACK TRANSACTION;
        RETURN;
    END

    UPDATE sp
    SET sp.SoLuongTonKho = sp.SoLuongTonKho - i.SoLuongHuy
    FROM SANPHAM sp
    JOIN inserted i ON sp.MaSP = i.MaSP;
END;
GO

CREATE TRIGGER TRG_APDUNG_KIEM_TRA_GIAKM
ON APDUNG
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1
        FROM inserted i
        JOIN SANPHAM sp ON i.MaSP = sp.MaSP
        WHERE i.GiaKM >= sp.GiaBan
    )
    BEGIN
        RAISERROR(N'Giá khuyến mãi phải nhỏ hơn giá bán niêm yết!', 16, 1);
        ROLLBACK TRANSACTION;
        RETURN;
    END
END;
GO

-- 5 VIEWS NGHIỆP VỤ
CREATE VIEW VW_CanhBaoTonKhoVaHSD AS
SELECT sp.MaSP, sp.TenSP, lsp.TenLoai, lsp.NhomBaoQuan,
       sp.SoLuongTonKho, ch.NguongTonToiThieu, sp.HSD,
       DATEDIFF(DAY, CAST(GETDATE() AS DATE), sp.HSD) AS SoNgayConLai,
       CASE
           WHEN sp.HSD < CAST(GETDATE() AS DATE) THEN N'Đã quá hạn'
           WHEN DATEDIFF(DAY, CAST(GETDATE() AS DATE), sp.HSD) <= ISNULL(ch.SoNgayCanDate, 3) THEN N'Cận date'
           ELSE N'Còn hạn'
       END AS TrangThaiHSD
FROM SANPHAM sp
JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
LEFT JOIN CAUHINHKHO ch ON lsp.MaLoai = ch.MaLoai;
GO

CREATE VIEW VW_SanPhamDangKhuyenMai AS
SELECT sp.MaSP, sp.TenSP, sp.GiaBan, ad.GiaKM,
       km.TenCTKM, km.NgayBD, km.NgayKT, km.ChiHoiVien
FROM SANPHAM sp
JOIN APDUNG ad ON sp.MaSP = ad.MaSP
JOIN CTKHUYENMAI km ON ad.MaKM = km.MaKM
WHERE CAST(GETDATE() AS DATE) BETWEEN km.NgayBD AND km.NgayKT;
GO

CREATE VIEW VW_DoanhThuTheoNgayVaKenh AS
SELECT CAST(NgayTao AS DATE) AS NgayBan,
       KenhBan,
       COUNT(*) AS SoHoaDon,
       SUM(TongThanhToan) AS TongDoanhThu,
       SUM(TienGiamKM + TienGiamDiem) AS TongGiamGia
FROM HOADONDIENTU
WHERE TrangThai <> N'Đã hủy'
GROUP BY CAST(NgayTao AS DATE), KenhBan;
GO

CREATE VIEW VW_DoiSoatCaLamViec AS
SELECT ca.MaCa, ca.TenCa, ca.NgayLamViec, nv.HoTen AS ThuNgan,
       ca.TienKetDauCa, ca.DoanhThuTienMatThucTe,
       ISNULL(SUM(hd.TongTien), 0) AS DoanhThuTrenHeThong
FROM CALAMVIEC ca
JOIN NHANVIEN nv ON ca.MaNV = nv.MaNV
LEFT JOIN HOADON hd ON ca.MaCa = hd.MaCa AND hd.HinhThucThanhToan = N'Tiền mặt'
GROUP BY ca.MaCa, ca.TenCa, ca.NgayLamViec, nv.HoTen, ca.TienKetDauCa, ca.DoanhThuTienMatThucTe;
GO

CREATE VIEW VW_LichSuTichTieuDiem AS
SELECT tk.MaKH, tk.TenKH, tk.SDT, tk.HangTV, tk.SoDuDiem,
       gd.MaGD, gd.LoaiGD, gd.DiemThayDoi, gd.SoDuSau, gd.NgayTao
FROM TAIKHOANDIEM tk
JOIN GIAODICHDIEM gd ON tk.MaKH = gd.MaKH;
GO

-- 5 STORED PROCEDURES (CÓ TRANSACTION)
CREATE PROCEDURE SP_ThemHoaDonBanHang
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

CREATE PROCEDURE SP_ThanhToanOnlineFEFO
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
        VALUES (@MaHDDT, N'Trực tuyến', N'Chờ xác nhận', @MaKH, @DiaChiGiao, @DonViVanChuyen, @KhungGioGiao, @DiemSuDung, @DiemSuDung * 1000, @MaChongTrung);

        IF @DiemSuDung > 0
        BEGIN
            UPDATE TAIKHOANDIEM SET SoDuDiem = SoDuDiem - @DiemSuDung, PhienBan = PhienBan + 1 WHERE MaKH = @MaKH;
            INSERT INTO GIAODICHDIEM (MaGD, MaKH, MaHDDT, LoaiGD, DiemThayDoi, GiaTriQuyDoi, SoDuSau, MaChongTrung, GhiChu)
            VALUES (CONCAT('GD-', @MaHDDT), @MaKH, @MaHDDT, N'Tiêu điểm', -@DiemSuDung, @DiemSuDung * 1000, @SoDuHienTai - @DiemSuDung, CONCAT('DIEM-', @MaChongTrung), N'Quy đổi điểm hóa đơn online');
        END
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

CREATE PROCEDURE SP_CapNhatGiaTheoLoai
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

CREATE PROCEDURE SP_ChotCaThuNgan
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

CREATE PROCEDURE SP_ThongKeDoanhThuTheoKhoangNgay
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

-- 8 INDEXES TỐI ƯU HIỆU NĂNG
CREATE NONCLUSTERED INDEX IDX_SANPHAM_LOAI ON SANPHAM(MaLoai);
CREATE NONCLUSTERED INDEX IDX_SANPHAM_HSD  ON SANPHAM(HSD);
CREATE NONCLUSTERED INDEX IDX_LOHANG_FEFO  ON LOHANG(MaSP, HSD) INCLUDE (SoLuongTon, TrangThai);
CREATE NONCLUSTERED INDEX IDX_HOADON_NGAY  ON HOADON(NgayTao DESC);
CREATE NONCLUSTERED INDEX IDX_HDDT_KH_NGAY ON HOADONDIENTU(MaKH, NgayTao DESC);
CREATE NONCLUSTERED INDEX IDX_BIENDONG_SP  ON BIENDONGKHO(MaSP, NgayTao DESC);
CREATE NONCLUSTERED INDEX IDX_GIAODICH_KH  ON GIAODICHDIEM(MaKH, NgayTao DESC);
CREATE NONCLUSTERED INDEX IDX_CTHDDT_SP    ON CHITIETHDDT(MaSP);
GO

-- 10 TRUY VẤN T-SQL NGHIỆP VỤ
-- Q1: Sản phẩm sắp hết hạn hoặc tồn thấp theo cấu hình từng loại hàng
SELECT sp.MaSP, sp.TenSP, lsp.TenLoai, sp.SoLuongTonKho, ch.NguongTonToiThieu, sp.HSD
FROM SANPHAM sp
JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
JOIN CAUHINHKHO ch ON lsp.MaLoai = ch.MaLoai
WHERE sp.SoLuongTonKho <= ch.NguongTonToiThieu
   OR DATEDIFF(DAY, CAST(GETDATE() AS DATE), sp.HSD) <= ch.SoNgayCanDate;
GO

-- Q2: Top sản phẩm bán chạy nhất trên kênh POS & Trực tuyến
SELECT sp.MaSP, sp.TenSP, SUM(ct.SoLuong) AS TongSoLuongBan, SUM(ct.ThanhTien) AS TongDoanhThu
FROM CHITIETHDDT ct
JOIN SANPHAM sp ON ct.MaSP = sp.MaSP
GROUP BY sp.MaSP, sp.TenSP
ORDER BY TongDoanhThu DESC;
GO

-- Q3: Thống kê doanh thu theo loại sản phẩm
SELECT lsp.MaLoai, lsp.TenLoai, COUNT(DISTINCT ct.MaHDDT) AS SoDonChuaLoai, SUM(ct.ThanhTien) AS DoanhThu
FROM LOAISANPHAM lsp
JOIN SANPHAM sp ON lsp.MaLoai = sp.MaLoai
JOIN CHITIETHDDT ct ON sp.MaSP = ct.MaSP
GROUP BY lsp.MaLoai, lsp.TenLoai
HAVING SUM(ct.ThanhTien) > 0
ORDER BY DoanhThu DESC;
GO

-- Q4: Lịch sử giao dịch điểm của hội viên có số dư cao hơn mức trung bình
SELECT tk.MaKH, tk.TenKH, tk.HangTV, tk.SoDuDiem
FROM TAIKHOANDIEM tk
WHERE tk.SoDuDiem > (SELECT AVG(CAST(SoDuDiem AS FLOAT)) FROM TAIKHOANDIEM)
ORDER BY tk.SoDuDiem DESC;
GO

-- Q5: Tổng giá trị nhập kho và xuất hủy theo từng nhà cung cấp
SELECT ncc.MaNCC, ncc.TenNCC,
       ISNULL(SUM(nh.SoLuongNhap * nh.DonGiaNhap), 0) AS TongGiaTriNhap
FROM NHACUNGCAP ncc
LEFT JOIN PHIEUNHAPHANG pn ON ncc.MaNCC = pn.MaNCC
LEFT JOIN NHAP nh ON pn.MaPhieu = nh.MaPhieu
GROUP BY ncc.MaNCC, ncc.TenNCC;
GO

-- Q6: Cơ cấu thanh toán theo phương thức (Tiền mặt, VNPAY QR, Thẻ ngân hàng, Ví điện tử)
SELECT HinhThucTT, COUNT(*) AS SoGiaoDich, SUM(SoTienTT) AS TongTien
FROM THANHTOANDT
WHERE TrangThaiTT = N'Đã thanh toán'
GROUP BY HinhThucTT;
GO

-- Q7: Đối chiếu lô hàng còn tồn theo thứ tự FEFO (Hạn dùng gần nhất xếp trước)
SELECT lh.MaLo, sp.TenSP, lh.NgayNhap, lh.HSD, lh.SoLuongTon
FROM LOHANG lh
JOIN SANPHAM sp ON lh.MaSP = sp.MaSP
WHERE lh.SoLuongTon > 0
ORDER BY lh.HSD ASC;
GO

-- Q8: Doanh thu và số hóa đơn xử lý bởi từng thu ngân
SELECT nv.MaNV, nv.HoTen, COUNT(hd.MaHD) AS SoHoaDon, ISNULL(SUM(hd.TongTien), 0) AS TongTienThu
FROM NHANVIEN nv
LEFT JOIN HOADON hd ON nv.MaNV = hd.MaNV
WHERE nv.ChucVu IN (N'Thu ngân', N'Quản lý ca')
GROUP BY nv.MaNV, nv.HoTen
ORDER BY TongTienThu DESC;
GO

-- Q9: Biến động lịch sử điều chỉnh giá bán sản phẩm
SELECT ls.MaLSGia, sp.TenSP, ls.GiaCu, ls.GiaMoi, (ls.GiaMoi - ls.GiaCu) AS ChenhLech, ls.LyDoDoiGia, ls.NgaySua
FROM LICHSUGIA ls
JOIN SANPHAM sp ON ls.MaSP = sp.MaSP
ORDER BY ls.NgaySua DESC;
GO

-- Q10: Danh sách khuyến mãi theo phạm vi đang còn hiệu lực
SELECT km.MaKMPV, km.TenChienDich, km.LoaiGiam, km.GiaTriGiam, pv.LoaiPhamVi, pv.GiaTriPhamVi
FROM KHUYENMAIPV km
JOIN PHAMVIKM pv ON km.MaKMPV = pv.MaKMPV
WHERE km.TrangThai = N'Đang áp dụng'
ORDER BY km.DoUuTien ASC;
GO

-- Q11: Thống kê sản phẩm bán chậm (số lượng bán <= 1) và giá trị tồn vốn
SELECT sp.MaSP, sp.TenSP, sp.SoLuongTonKho,
       ISNULL(SUM(g.SoLuong), 0) AS DaBan,
       CAST(sp.SoLuongTonKho * sp.GiaNhap AS DECIMAL(18, 0)) AS GiaTriTonVon
FROM SANPHAM sp
LEFT JOIN GOM g ON sp.MaSP = g.MaSP
GROUP BY sp.MaSP, sp.TenSP, sp.SoLuongTonKho, sp.GiaNhap
HAVING ISNULL(SUM(g.SoLuong), 0) <= 1
ORDER BY DaBan ASC, sp.SoLuongTonKho DESC;
GO
