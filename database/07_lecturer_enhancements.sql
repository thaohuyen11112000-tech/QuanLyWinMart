-- ============================================================================
-- HỆ THỐNG QUẢN LÝ CỬA HÀNG TIỆN LỢI WINMART
-- BƯỚC 7: BỔ SUNG VIEW & STORED PROCEDURE THEO 7 GÓP Ý GIẢNG VIÊN (SQL SERVER)
-- ============================================================================

USE QuanLyWinMart;
GO

-- 1. View tổng quan tồn kho theo sản phẩm, loại hàng & nhà cung cấp
CREATE OR ALTER VIEW V_TONGKHO_SANPHAM AS
SELECT
    sp.MaSP,
    sp.TenSP,
    sp.MaLoai,
    lsp.TenLoai,
    lsp.NhomBaoQuan,
    sp.MaNCC,
    ncc.TenNCC,
    ncc.SoDT AS SDTNhaCungCap,
    sp.DonVi,
    sp.GiaNhap,
    sp.GiaBan,
    sp.SoLuongTonKho,
    CAST(sp.SoLuongTonKho * sp.GiaNhap AS DECIMAL(18, 2)) AS GiaTriTonKho,
    sp.HSD,
    DATEDIFF(DAY, CAST(GETDATE() AS DATE), sp.HSD) AS SoNgayConLai,
    ISNULL(sp.TrangThai, N'Đang bán') AS TrangThai
FROM SANPHAM sp
JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
JOIN NHACUNGCAP ncc ON sp.MaNCC = ncc.MaNCC;
GO

-- 2. View Top sản phẩm bán chậm (bao gồm sản phẩm tồn kho > 0 nhưng bán = 0)
CREATE OR ALTER VIEW V_SANPHAM_BAN_CHAM AS
SELECT
    sp.MaSP,
    sp.TenSP,
    sp.MaLoai,
    lsp.TenLoai,
    sp.MaNCC,
    ncc.TenNCC,
    sp.DonVi,
    sp.SoLuongTonKho,
    sp.GiaNhap,
    sp.GiaBan,
    CAST(sp.SoLuongTonKho * sp.GiaNhap AS DECIMAL(18, 2)) AS GiaTriTonKho,
    ISNULL(SUM(CASE
        WHEN ISNULL(hd.TrangThaiThanhToan, N'Đã thanh toán') NOT IN (N'Đã hủy', N'Hủy giao dịch')
        THEN g.SoLuong ELSE 0
    END), 0) AS TongSoLuongBan,
    ISNULL(SUM(CASE
        WHEN ISNULL(hd.TrangThaiThanhToan, N'Đã thanh toán') NOT IN (N'Đã hủy', N'Hủy giao dịch')
        THEN g.SoLuong * g.DonGia ELSE 0
    END), 0) AS DoanhThuBanRa
FROM SANPHAM sp
JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
JOIN NHACUNGCAP ncc ON sp.MaNCC = ncc.MaNCC
LEFT JOIN GOM g ON sp.MaSP = g.MaSP
LEFT JOIN HOADON hd ON g.MaHD = hd.MaHD
WHERE sp.SoLuongTonKho > 0
GROUP BY
    sp.MaSP, sp.TenSP, sp.MaLoai, lsp.TenLoai, sp.MaNCC, ncc.TenNCC,
    sp.DonVi, sp.SoLuongTonKho, sp.GiaNhap, sp.GiaBan;
GO

-- 3. View chi tiết doanh thu từng nhân viên theo tháng để xét thưởng
CREATE OR ALTER VIEW V_DOANHTHU_NHANVIEN_THANG AS
SELECT
    nv.MaNV,
    nv.HoTen,
    nv.ChucVu,
    FORMAT(hd.NgayTao, 'yyyy-MM') AS ThangNam,
    COUNT(DISTINCT hd.MaHD) AS SoHoaDon,
    ISNULL(SUM(hd.TongTien), 0) AS TongDoanhThu,
    ISNULL(SUM(hd.SoTienGiamGia), 0) AS TongChietKhau,
    ISNULL(SUM(CASE WHEN hd.HinhThucThanhToan = N'Tiền mặt' THEN hd.TongTien ELSE 0 END), 0) AS DoanhThuTienMat
FROM NHANVIEN nv
LEFT JOIN HOADON hd
    ON nv.MaNV = hd.MaNV
   AND ISNULL(hd.TrangThaiThanhToan, N'Đã thanh toán') NOT IN (N'Đã hủy', N'Hủy giao dịch')
GROUP BY nv.MaNV, nv.HoTen, nv.ChucVu, FORMAT(hd.NgayTao, 'yyyy-MM');
GO

-- 4. Stored Procedure thống kê quản trị theo khoảng ngày
CREATE OR ALTER PROCEDURE sp_ThongKeQuanTriTheoKhoangNgay
    @TuNgay DATE = NULL,
    @DenNgay DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        COUNT(MaHD) AS TongSoHoaDon,
        ISNULL(SUM(TongTien), 0) AS TongDoanhThu,
        ISNULL(SUM(SoTienGiamGia), 0) AS TongGiamGia,
        CASE WHEN COUNT(MaHD) > 0 THEN ISNULL(SUM(TongTien), 0) / COUNT(MaHD) ELSE 0 END AS GiaTriDonTrungBinh
    FROM HOADON
    WHERE ISNULL(TrangThaiThanhToan, N'Đã thanh toán') NOT IN (N'Đã hủy', N'Hủy giao dịch')
      AND (@TuNgay IS NULL OR CAST(NgayTao AS DATE) >= @TuNgay)
      AND (@DenNgay IS NULL OR CAST(NgayTao AS DATE) <= @DenNgay);

    SELECT
        COUNT(*) AS TongMaSKU,
        ISNULL(SUM(SoLuongTonKho), 0) AS TongSoLuongTonKho,
        ISNULL(SUM(SoLuongTonKho * GiaNhap), 0) AS TongGiaTriTonKho
    FROM SANPHAM;
END;
GO
