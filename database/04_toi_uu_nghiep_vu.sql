-- ==========================================================
-- NÂNG CẤP NGHIỆP VỤ POS, KHO HÀNG LOẠT, TÍCH ĐIỂM & HÓA ĐƠN ĐIỆN TỬ
-- Chạy script này trên PostgreSQL (an toàn khi chạy lại nhiều lần)
-- ==========================================================

-- 1. Mở rộng bảng HOADON cho Hóa đơn điện tử (kênh bán, giao hàng, trừ điểm)
ALTER TABLE HOADON
    ADD COLUMN IF NOT EXISTS KenhBanHang VARCHAR(30) NOT NULL DEFAULT 'Tại quầy',
    ADD COLUMN IF NOT EXISTS DiaChiGiaoHang TEXT,
    ADD COLUMN IF NOT EXISTS DonViVanChuyen VARCHAR(80),
    ADD COLUMN IF NOT EXISTS ThoiGianGiaoHang VARCHAR(80),
    ADD COLUMN IF NOT EXISTS TrangThaiThanhToan VARCHAR(40) NOT NULL DEFAULT 'Đã thanh toán',
    ADD COLUMN IF NOT EXISTS DiemSuDung INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS TienGiamTuDiem DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS DiemCong INT NOT NULL DEFAULT 0;

-- 2. Mở rộng LOAISANPHAM với ngưỡng tồn kho & cận date khuyến nghị theo từng nhóm hàng
ALTER TABLE LOAISANPHAM
    ADD COLUMN IF NOT EXISTS NguongTonToiThieu INT NOT NULL DEFAULT 15,
    ADD COLUMN IF NOT EXISTS SoNgayCanDate INT NOT NULL DEFAULT 3;

UPDATE LOAISANPHAM
SET NguongTonToiThieu = CASE
        WHEN LOWER(NhomBaoQuan) LIKE '%đông%' OR LOWER(NhomBaoQuan) LIKE '%dong%' THEN 10
        WHEN LOWER(NhomBaoQuan) LIKE '%mát%' OR LOWER(NhomBaoQuan) LIKE '%mat%' THEN 12
        ELSE 20
    END,
    SoNgayCanDate = CASE
        WHEN LOWER(NhomBaoQuan) LIKE '%đông%' OR LOWER(NhomBaoQuan) LIKE '%dong%' THEN 7
        WHEN LOWER(NhomBaoQuan) LIKE '%mát%' OR LOWER(NhomBaoQuan) LIKE '%mat%' THEN 3
        ELSE 14
    END
WHERE NguongTonToiThieu = 15 AND SoNgayCanDate = 3;

-- 3. Chỉ mục tăng tốc truy vấn theo loại hàng, kênh bán & thời gian
CREATE INDEX IF NOT EXISTS IDX_SANPHAM_MALOAI ON SANPHAM (MaLoai);
CREATE INDEX IF NOT EXISTS IDX_HOADON_KENH_NGAY ON HOADON (KenhBanHang, NgayTao DESC);
