-- ============================================================================
-- HỆ THỐNG QUẢN LÝ CỬA HÀNG TIỆN LỢI WINMART
-- BƯỚC 2: TRIGGER NGHIỆP VỤ & VIEW BÁO CÁO (SQL SERVER / T-SQL)
-- Đồng bộ với: docs_tieuluan/WinMart_ChuanHoa.sql
-- ============================================================================

USE QuanLyWinMart;
GO

-- ============================================================================
-- 1. CÀI ĐẶT 4 TRIGGER TỰ ĐỘNG KIỂM TRA & CẬP NHẬT KHO / GIÁ KHUYẾN MÃI
-- ============================================================================

-- Trigger 1: Tự động trừ kho khi bán hàng (thêm vào bảng GOM) + chặn hàng hết hạn / ngừng bán
CREATE OR ALTER TRIGGER CapNhatTonKho_BanHang
ON GOM
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1
        FROM SANPHAM sp
        JOIN inserted i ON sp.MaSP = i.MaSP
        WHERE DATEDIFF(DAY, CAST(GETDATE() AS DATE), sp.HSD) < 0
           OR ISNULL(sp.TrangThai, N'Đang bán') = N'Ngừng bán'
    )
    BEGIN
        RAISERROR(N'Sản phẩm đã hết hạn sử dụng hoặc ngừng bán!', 16, 1);
        ROLLBACK TRANSACTION;
        RETURN;
    END

    IF EXISTS (
        SELECT 1
        FROM SANPHAM sp
        JOIN inserted i ON sp.MaSP = i.MaSP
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

-- Trigger 2: Tự động cộng kho & cập nhật giá nhập khi nhập hàng (NHAP)
CREATE OR ALTER TRIGGER CapNhatTonKho_NhapHang
ON NHAP
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE sp
    SET sp.SoLuongTonKho = sp.SoLuongTonKho + i.SoLuongNhap,
        sp.GiaNhap = CASE WHEN i.DonGiaNhap > 0 THEN i.DonGiaNhap ELSE sp.GiaNhap END
    FROM SANPHAM sp
    JOIN inserted i ON sp.MaSP = i.MaSP;
END;
GO

-- Trigger 3: Tự động trừ kho khi xuất hủy hàng hết hạn/hỏng (HUY)
CREATE OR ALTER TRIGGER CapNhatTonKho_HuyHang
ON HUY
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1
        FROM SANPHAM sp
        JOIN inserted i ON sp.MaSP = i.MaSP
        WHERE sp.SoLuongTonKho < i.SoLuongHuy
    )
    BEGIN
        RAISERROR(N'Số lượng tồn kho không đủ để xuất hủy!', 16, 1);
        ROLLBACK TRANSACTION;
        RETURN;
    END

    UPDATE sp
    SET sp.SoLuongTonKho = sp.SoLuongTonKho - i.SoLuongHuy
    FROM SANPHAM sp
    JOIN inserted i ON sp.MaSP = i.MaSP;
END;
GO

-- Trigger 4: Ràng buộc giá khuyến mãi phải nhỏ hơn giá bán niêm yết
CREATE OR ALTER TRIGGER TRG_APDUNG_KIEM_TRA_GIAKM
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

-- ============================================================================
-- 2. CÀI ĐẶT 5 VIEW PHỤC VỤ HIỂN THỊ & ĐỐI SOÁT DỮ LIỆU
-- ============================================================================

-- View 1: Danh sách sản phẩm bán hàng (chỉ lấy giá KM công khai còn hiệu lực & nhỏ hơn giá bán)
CREATE OR ALTER VIEW SanPhamBanHang AS
SELECT
    sp.MaSP,
    sp.TenSP,
    sp.MaVach,
    sp.GiaBan,
    sp.DonVi,
    sp.SoLuongTonKho,
    sp.HSD,
    sp.TrangThai,
    lsp.TenLoai,
    lsp.NhomBaoQuan,
    MIN(
        CASE
            WHEN km.MaKM IS NOT NULL AND km.ChiHoiVien = 0 AND ad.GiaKM > 0 AND ad.GiaKM < sp.GiaBan
            THEN ad.GiaKM
            ELSE NULL
        END
    ) AS GiaKM
FROM SANPHAM sp
JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
LEFT JOIN APDUNG ad ON sp.MaSP = ad.MaSP
LEFT JOIN CTKHUYENMAI km ON ad.MaKM = km.MaKM
    AND CAST(GETDATE() AS DATE) BETWEEN km.NgayBD AND km.NgayKT
WHERE ISNULL(sp.TrangThai, N'Đang bán') <> N'Ngừng bán'
GROUP BY
    sp.MaSP, sp.TenSP, sp.MaVach, sp.GiaBan, sp.DonVi,
    sp.SoLuongTonKho, sp.HSD, sp.TrangThai, lsp.TenLoai, lsp.NhomBaoQuan;
GO

-- View 2: Sản phẩm cận date / quá hạn
CREATE OR ALTER VIEW SanPhamCanDate AS
SELECT
    sp.MaSP,
    sp.TenSP,
    sp.HSD,
    DATEDIFF(DAY, CAST(GETDATE() AS DATE), sp.HSD) AS SoNgayConLai,
    sp.SoLuongTonKho,
    sp.GiaBan,
    lsp.TenLoai,
    lsp.NhomBaoQuan
FROM SANPHAM sp
JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
WHERE DATEDIFF(DAY, CAST(GETDATE() AS DATE), sp.HSD) <= 3;
GO

-- View 3: Thống kê doanh thu theo ca làm việc (tách tiền mặt vs chuyển khoản/QR)
CREATE OR ALTER VIEW DoanhThuTheoCa AS
SELECT
    ca.MaCa,
    ca.TenCa,
    ca.NgayLamViec,
    nv.MaNV,
    nv.HoTen AS TenNhanVien,
    ca.TienKetDauCa,
    ca.DoanhThuTienMatThucTe,
    ISNULL(SUM(CASE WHEN hd.HinhThucThanhToan = N'Tiền mặt' THEN hd.TongTien ELSE 0 END), 0) AS DoanhThuTienMatHeThong,
    ISNULL(SUM(CASE WHEN hd.HinhThucThanhToan <> N'Tiền mặt' THEN hd.TongTien ELSE 0 END), 0) AS DoanhThuChuyenKhoanQR
FROM CALAMVIEC ca
JOIN NHANVIEN nv ON ca.MaNV = nv.MaNV
LEFT JOIN HOADON hd ON ca.MaCa = hd.MaCa
GROUP BY
    ca.MaCa, ca.TenCa, ca.NgayLamViec, nv.MaNV, nv.HoTen,
    ca.TienKetDauCa, ca.DoanhThuTienMatThucTe;
GO

-- View 4: Thông tin nhân sự phục vụ phân ca (ẩn số CCCD và tài khoản ngân hàng)
CREATE OR ALTER VIEW ThongTinNhanSu AS
SELECT
    nv.MaNV,
    nv.HoTen,
    nv.SDT,
    nv.ChucVu,
    tk.TenTK,
    tk.NgayLap,
    tk.HopDongLaoDong
FROM NHANVIEN nv
LEFT JOIN TAIKHOAN tk ON nv.MaNV = tk.MaNV;
GO

-- View 5: Doanh thu theo ngày từ bảng HOADON
CREATE OR ALTER VIEW Vw_DoanhThuTheoNgay AS
SELECT
    CAST(NgayTao AS DATE) AS NgayBan,
    COUNT(*) AS SoHoaDon,
    SUM(TongTien) AS TongDoanhThu,
    SUM(SoTienGiamGia) AS TongGiamGia
FROM HOADON
GROUP BY CAST(NgayTao AS DATE);
GO
