-- ============================================================================
-- SEED MẪU CHO MODULE CSDL BÁN LẺ (AN TOÀN KHI CHẠY LẠI - IDEMPOTENT)
-- ============================================================================

-- 1. Đồng bộ cấu hình danh mục từ LOAISANPHAM (nếu có) + mẫu chuẩn
INSERT INTO category_inventory_configs (category_code, category_name, storage_group, min_stock_threshold, near_expiry_days, default_shelf_life_days)
VALUES
    ('L01', 'Thực phẩm tươi sống & MeatDeli', 'COOL', 12, 3, 10),
    ('L02', 'Hải sản & Đồ đông lạnh', 'FROZEN', 10, 7, 180),
    ('L03', 'Rau củ quả WinEco', 'COOL', 15, 2, 7),
    ('L04', 'Sữa tươi & Sữa chua', 'COOL', 15, 5, 45),
    ('L05', 'Đồ khô, Mì & Gia vị', 'DRY', 25, 14, 270)
ON CONFLICT (category_code) DO UPDATE
SET category_name = EXCLUDED.category_name;

-- 2. Khởi tạo Lô hàng FEFO từ bảng SANPHAM hiện có (nếu tồn tại) + bổ sung lô mẫu có nhiều HSD
INSERT INTO inventory_lots (lot_code, product_code, product_name, category_code, brand_line, unit, quantity_on_hand, cost_price, sale_price, received_at, expires_at, status)
SELECT
    'LOT-' || sp.MaSP || '-01',
    sp.MaSP,
    sp.TenSP,
    sp.MaLoai,
    'WinMart Core',
    sp.DonVi,
    sp.SoLuongTonKho,
    sp.GiaNhap,
    sp.GiaBan,
    CURRENT_DATE - INTERVAL '5 days',
    sp.HSD,
    CASE WHEN sp.HSD < CURRENT_DATE THEN 'expired' WHEN sp.SoLuongTonKho = 0 THEN 'depleted' ELSE 'active' END
FROM SANPHAM sp
ON CONFLICT (lot_code) DO NOTHING;

-- 3. Khuyến mãi theo phạm vi (category, brand_line, product)
INSERT INTO promotions (promotion_code, name, discount_type, discount_value, member_only, priority, starts_at, ends_at, is_active)
VALUES
    ('KM_MEATDELI_15', 'Ưu đãi thịt mát MeatDeli giảm 15%', 'percent', 15, FALSE, 20, CURRENT_DATE - INTERVAL '7 days', CURRENT_DATE + INTERVAL '30 days', TRUE),
    ('KM_VIP_FROZEN_10', 'Đặc quyền Hội viên WiN Đồ đông lạnh -10%', 'percent', 10, TRUE, 15, CURRENT_DATE - INTERVAL '7 days', CURRENT_DATE + INTERVAL '60 days', TRUE),
    ('KM_WINECO_5K', 'Rau WinEco đồng giảm 5.000đ', 'amount', 5000, FALSE, 10, CURRENT_DATE - INTERVAL '3 days', CURRENT_DATE + INTERVAL '15 days', TRUE)
ON CONFLICT (promotion_code) DO NOTHING;

INSERT INTO promotion_scopes (promotion_id, scope_type, scope_value)
SELECT p.id, v.scope_type, v.scope_value
FROM promotions p
JOIN (
    VALUES
        ('KM_MEATDELI_15', 'brand_line', 'MeatDeli'),
        ('KM_VIP_FROZEN_10', 'category', 'L02'),
        ('KM_WINECO_5K', 'brand_line', 'WinEco')
) AS v(promo_code, scope_type, scope_value) ON p.promotion_code = v.promo_code
ON CONFLICT (promotion_id, scope_type, scope_value) DO NOTHING;

-- 4. Đồng bộ Sổ cái hội viên từ KHACHHANG
INSERT INTO loyalty_accounts (customer_code, customer_name, phone, points_balance, lifetime_points, tier, version)
SELECT
    kh.MaKH,
    kh.TenKH,
    kh.MaKH,
    kh.DiemTichLuy,
    kh.DiemTichLuy,
    CASE
        WHEN kh.DiemTichLuy >= 1000 THEN 'Kim cương'
        WHEN kh.DiemTichLuy >= 500 THEN 'Vàng'
        WHEN kh.DiemTichLuy >= 150 THEN 'Bạc'
        ELSE 'Thành viên'
    END,
    0
FROM KHACHHANG kh
ON CONFLICT (customer_code) DO NOTHING;
