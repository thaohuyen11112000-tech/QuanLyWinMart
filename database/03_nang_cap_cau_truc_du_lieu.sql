-- ==========================================================
-- NÂNG CẤP CẤU TRÚC & TỐI ƯU SẮP XẾP DỮ LIỆU (POSTGRESQL)
-- Chạy script này trên CSDL PostgreSQL khi cần nâng cấp schema
-- ==========================================================

-- 1. Bổ sung Mã vạch (Barcode) và Trạng thái kinh doanh cho SANPHAM
--    Giúp quét mã vạch ở POS và ngừng kinh doanh SP đã có hóa đơn thay vì xóa cứng
ALTER TABLE SANPHAM
    ADD COLUMN IF NOT EXISTS MaVach VARCHAR(30) UNIQUE,
    ADD COLUMN IF NOT EXISTS TrangThai VARCHAR(30) NOT NULL DEFAULT 'Đang bán';

-- 2. Tách bảng LOHANG để quản lý nhiều hạn sử dụng (FEFO) cho cùng 1 sản phẩm
--    Tránh phải tạo trùng mã SP khi nhập lô mới có HSD khác nhau
CREATE TABLE IF NOT EXISTS LOHANG (
    MaLo VARCHAR(20) PRIMARY KEY,
    MaSP VARCHAR(10) NOT NULL REFERENCES SANPHAM(MaSP) ON DELETE CASCADE,
    HSD DATE NOT NULL,
    SoLuongTon INT NOT NULL DEFAULT 0 CHECK (SoLuongTon >= 0),
    GiaNhap DECIMAL(18, 2) NOT NULL DEFAULT 0 CHECK (GiaNhap >= 0),
    NgayNhap DATE NOT NULL DEFAULT CURRENT_DATE
);

-- Khởi tạo lô ban đầu từ tồn kho hiện có trong SANPHAM (an toàn khi chạy lại)
INSERT INTO LOHANG (MaLo, MaSP, HSD, SoLuongTon, GiaNhap, NgayNhap)
SELECT
    'LO-' || sp.MaSP || '-01',
    sp.MaSP,
    sp.HSD,
    sp.SoLuongTonKho,
    sp.GiaNhap,
    CURRENT_DATE
FROM SANPHAM sp
ON CONFLICT (MaLo) DO NOTHING;

-- 3. Liên kết Ca làm việc (CALAMVIEC) với Hóa đơn (HOADON)
ALTER TABLE CALAMVIEC
    ADD COLUMN IF NOT EXISTS NgayLamViec DATE NOT NULL DEFAULT CURRENT_DATE;

ALTER TABLE HOADON
    ADD COLUMN IF NOT EXISTS MaCa VARCHAR(10) REFERENCES CALAMVIEC(MaCa);

-- 4. Chỉ mục (Index) tăng tốc truy vấn sắp xếp & thống kê
CREATE INDEX IF NOT EXISTS IDX_SANPHAM_HSD ON SANPHAM (HSD ASC, SoLuongTonKho DESC);
CREATE INDEX IF NOT EXISTS IDX_LOHANG_MASP_HSD ON LOHANG (MaSP, HSD ASC);
CREATE INDEX IF NOT EXISTS IDX_HOADON_NGAYTAO ON HOADON (NgayTao DESC, MaHD DESC);
CREATE INDEX IF NOT EXISTS IDX_HOADON_CA_HTTT ON HOADON (MaNV, HinhThucThanhToan, NgayTao);
CREATE INDEX IF NOT EXISTS IDX_CALAMVIEC_NGAY ON CALAMVIEC (NgayLamViec DESC, MaCa DESC);

-- 5. Làm sạch dữ liệu khuyến mãi sai (Giá KM >= Giá bán) & sản phẩm test nếu có
DELETE FROM APDUNG ad
USING SANPHAM sp
WHERE ad.MaSP = sp.MaSP
  AND ad.GiaKM >= sp.GiaBan;

DELETE FROM SANPHAM
WHERE MaSP = 'SP99'
  AND NOT EXISTS (SELECT 1 FROM GOM WHERE MaSP = 'SP99')
  AND NOT EXISTS (SELECT 1 FROM NHAP WHERE MaSP = 'SP99')
  AND NOT EXISTS (SELECT 1 FROM HUY WHERE MaSP = 'SP99');
