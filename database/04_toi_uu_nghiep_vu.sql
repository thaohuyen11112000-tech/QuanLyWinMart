-- ============================================================================
-- MỞ RỘNG BẢNG LÕI TRÊN POSTGRESQL (TƯƠNG THÍCH winmart_backend/main_online.py)
-- An toàn khi chạy lại nhiều lần (Idempotent)
-- ============================================================================

-- 1. Mở rộng SANPHAM (Mã vạch & Trạng thái bán hàng)
ALTER TABLE SANPHAM
    ADD COLUMN IF NOT EXISTS MaVach VARCHAR(32),
    ADD COLUMN IF NOT EXISTS TrangThai VARCHAR(30) NOT NULL DEFAULT 'Đang bán';

-- 2. Mở rộng CALAMVIEC (Ngày làm việc)
ALTER TABLE CALAMVIEC
    ADD COLUMN IF NOT EXISTS NgayLamViec DATE NOT NULL DEFAULT CURRENT_DATE;

-- 3. Mở rộng HOADON cho POS & Hóa đơn điện tử (kênh bán, vận chuyển, QR, điểm & chống trùng)
ALTER TABLE HOADON
    ADD COLUMN IF NOT EXISTS MaCa VARCHAR(10),
    ADD COLUMN IF NOT EXISTS MaChongTrung VARCHAR(120),
    ADD COLUMN IF NOT EXISTS KenhBanHang VARCHAR(30) NOT NULL DEFAULT 'Tại quầy',
    ADD COLUMN IF NOT EXISTS DiaChiGiaoHang TEXT,
    ADD COLUMN IF NOT EXISTS DonViVanChuyen VARCHAR(80),
    ADD COLUMN IF NOT EXISTS ThoiGianGiaoHang VARCHAR(80),
    ADD COLUMN IF NOT EXISTS TrangThaiThanhToan VARCHAR(40) NOT NULL DEFAULT 'Đã thanh toán',
    ADD COLUMN IF NOT EXISTS DiemSuDung INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS TienGiamTuDiem DECIMAL(18, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS DiemCong INT NOT NULL DEFAULT 0;

-- 4. Mở rộng LOAISANPHAM với ngưỡng tồn kho & cận date theo từng nhóm bảo quản
ALTER TABLE LOAISANPHAM
    ADD COLUMN IF NOT EXISTS NguongTonToiThieu INT NOT NULL DEFAULT 15,
    ADD COLUMN IF NOT EXISTS SoNgayCanDate INT NOT NULL DEFAULT 3;

UPDATE LOAISANPHAM
SET NguongTonToiThieu = CASE
        WHEN LOWER(NhomBaoQuan) LIKE '%đông%' OR LOWER(NhomBaoQuan) LIKE '%dong%' THEN 8
        WHEN LOWER(NhomBaoQuan) LIKE '%mát%'  OR LOWER(NhomBaoQuan) LIKE '%mat%'  THEN 12
        ELSE 15
    END,
    SoNgayCanDate = CASE
        WHEN LOWER(NhomBaoQuan) LIKE '%đông%' OR LOWER(NhomBaoQuan) LIKE '%dong%' THEN 7
        WHEN LOWER(NhomBaoQuan) LIKE '%mát%'  OR LOWER(NhomBaoQuan) LIKE '%mat%'  THEN 3
        ELSE 14
    END
WHERE NguongTonToiThieu = 15 AND SoNgayCanDate = 3;

-- 5. Làm sạch khuyến mãi không hợp lệ (Giá KM >= Giá bán)
DELETE FROM APDUNG ad
USING SANPHAM sp
WHERE ad.MaSP = sp.MaSP
  AND ad.GiaKM >= sp.GiaBan;

-- 6. Chỉ mục tăng tốc truy vấn danh mục, HSD, hóa đơn & chốt ca
CREATE INDEX IF NOT EXISTS IDX_SANPHAM_MALOAI  ON SANPHAM (MaLoai);
CREATE INDEX IF NOT EXISTS IDX_SANPHAM_HSD     ON SANPHAM (HSD ASC, SoLuongTonKho DESC);
CREATE INDEX IF NOT EXISTS IDX_HOADON_NGAYTAO  ON HOADON (NgayTao DESC, MaHD DESC);
CREATE INDEX IF NOT EXISTS IDX_HOADON_KENH_NGAY ON HOADON (KenhBanHang, NgayTao DESC);
CREATE INDEX IF NOT EXISTS IDX_HOADON_CA_HTTT  ON HOADON (MaNV, HinhThucThanhToan, NgayTao);
CREATE INDEX IF NOT EXISTS IDX_CALAMVIEC_NGAY  ON CALAMVIEC (NgayLamViec DESC, MaCa DESC);
