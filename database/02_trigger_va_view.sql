USE QuanLyWinMart;
GO

-- ==========================================================
-- 1. TẠO 3 TRIGGER TỰ ĐỘNG CẬP NHẬT TỒN KHO
-- ==========================================================

-- Trigger 1: Tự động trừ kho khi bán hàng (thêm vào bảng GOM)
CREATE OR ALTER TRIGGER CapNhatTonKho_BanHang
ON GOM
AFTER INSERT
AS
BEGIN
    -- Kiểm tra nếu mua vượt quá số lượng đang có trong kho thì chặn lại
    IF EXISTS (
        SELECT 1 FROM SANPHAM sp
        JOIN inserted i ON sp.MaSP = i.MaSP
        WHERE sp.SoLuongTonKho < i.SoLuong
    )
    BEGIN
        RAISERROR(N'Số lượng tồn kho không đủ để bán!', 16, 1);
        ROLLBACK TRANSACTION;
        RETURN;
    END

    -- Nếu đủ hàng thì trừ tồn kho
    UPDATE sp
    SET sp.SoLuongTonKho = sp.SoLuongTonKho - i.SoLuong
    FROM SANPHAM sp
    JOIN inserted i ON sp.MaSP = i.MaSP;
END;
GO

-- Trigger 2: Tự động cộng kho & cập nhật giá nhập khi nhập hàng (thêm vào bảng NHAP)
CREATE OR ALTER TRIGGER CapNhatTonKho_NhapHang
ON NHAP
AFTER INSERT
AS
BEGIN
    UPDATE sp
    SET sp.SoLuongTonKho = sp.SoLuongTonKho + i.SoLuongNhap,
        sp.GiaNhap = CASE WHEN i.DonGiaNhap > 0 THEN i.DonGiaNhap ELSE sp.GiaNhap END
    FROM SANPHAM sp
    JOIN inserted i ON sp.MaSP = i.MaSP;
END;
GO

-- Trigger 3: Tự động trừ kho khi hủy hàng hết hạn/hỏng (thêm vào bảng HUY)
CREATE OR ALTER TRIGGER CapNhatTonKho_HuyHang
ON HUY
AFTER INSERT
AS
BEGIN
    IF EXISTS (
        SELECT 1 FROM SANPHAM sp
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
    IF EXISTS (
        SELECT 1 FROM inserted i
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

-- ==========================================================
-- 2. TẠO 4 VIEW PHỤC VỤ HIỂN THỊ DỮ LIỆU
-- ==========================================================

-- View 1: Danh sách sản phẩm bán tại quầy (kèm giá khuyến mãi thấp nhất nếu có)
CREATE OR ALTER VIEW SanPhamBanHang AS
SELECT 
    sp.MaSP,
    sp.TenSP,
    sp.GiaBan,
    sp.DonVi,
    sp.SoLuongTonKho,
    sp.HSD,
    lsp.TenLoai,
    lsp.NhomBaoQuan,
    MIN(ad.GiaKM) AS GiaKM
FROM SANPHAM sp
JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
LEFT JOIN APDUNG ad ON sp.MaSP = ad.MaSP
LEFT JOIN CTKHUYENMAI km ON ad.MaKM = km.MaKM 
    AND CAST(GETDATE() AS DATE) BETWEEN km.NgayBD AND km.NgayKT
GROUP BY sp.MaSP, sp.TenSP, sp.GiaBan, sp.DonVi, sp.SoLuongTonKho, sp.HSD, lsp.TenLoai, lsp.NhomBaoQuan;
GO

-- View 2: Lọc sản phẩm cận date (còn hạn sử dụng <= 3 ngày)
CREATE OR ALTER VIEW SanPhamCanDate AS
SELECT 
    sp.MaSP,
    sp.TenSP,
    sp.HSD,
    DATEDIFF(DAY, CAST(GETDATE() AS DATE), sp.HSD) AS SoNgayConLai,
    sp.SoLuongTonKho,
    sp.GiaBan,
    lsp.NhomBaoQuan
FROM SANPHAM sp
JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
WHERE DATEDIFF(DAY, CAST(GETDATE() AS DATE), sp.HSD) <= 3;
GO

-- View 3: Thống kê doanh thu theo ca làm việc
CREATE OR ALTER VIEW DoanhThuTheoCa AS
SELECT 
    ca.MaCa,
    ca.TenCa,
    nv.MaNV,
    nv.HoTen AS TenNhanVien,
    ca.TienKetDauCa,
    ca.DoanhThuTienMatThucTe
FROM CALAMVIEC ca
JOIN NHANVIEN nv ON ca.MaNV = nv.MaNV;
GO

-- View 4: Thông tin nhân sự phục vụ phân ca (ẩn số CCCD và tài khoản ngân hàng)
CREATE OR ALTER VIEW ThongTinNhanSu AS
SELECT 
    nv.MaNV,
    nv.HoTen,
    nv.SDT,
    nv.ChucVu,
    tk.TenTK
FROM NHANVIEN nv
LEFT JOIN TAIKHOAN tk ON nv.MaNV = tk.MaNV;
GO