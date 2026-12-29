-- ============================================================================
-- SEED MẪU CHO MODULE BÁN LẺ & TÀI KHOẢN POSTGRESQL (AN TOÀN KHI CHẠY LẠI)
-- Đồng bộ với: winmart_backend/retail_core.py, auth_core.py & frontend catalog
-- ============================================================================

-- 1. Cấu hình ngưỡng tồn thấp & cận date theo từng ngành hàng chuẩn hóa
INSERT INTO category_inventory_configs (category_code, category_name, storage_group, min_stock_threshold, near_expiry_days, default_shelf_life_days)
VALUES
    ('L01',        'Thực phẩm tươi sống & MeatDeli', 'COOL',   12,  3,  10),
    ('L02',        'Hải sản & Đồ đông lạnh',         'FROZEN',  8,  7, 180),
    ('L03',        'Rau củ quả WinEco',              'COOL',   12,  2,   7),
    ('L04',        'Sữa tươi & Sữa chua',            'COOL',   12,  5,  45),
    ('L05',        'Đồ khô, Mì & Gia vị',            'DRY',    15, 14, 270),
    ('CAT_MEAT',   'Thịt - Cá - Hải Sản',            'COOL',   12,  2,   7),
    ('CAT_VEG',    'Rau - Củ - Trái Cây',            'COOL',   12,  2,   5),
    ('CAT_DAIRY',  'Sữa & Chế Phẩm Sữa',             'COOL',   12,  5,  45),
    ('CAT_FROZEN', 'Thực Phẩm Đông Lạnh',            'FROZEN',  8, 14, 180),
    ('CAT_BEV',    'Đồ Uống - Giải Khát',            'DRY',    15, 30, 240),
    ('CAT_ALC',    'Đồ Uống Có Cồn',                 'DRY',    12, 30, 365),
    ('CAT_SNACK',  'Bánh Kẹo',                       'DRY',    15, 30, 210),
    ('CAT_INST',   'Mì - Thực Phẩm Ăn Liền',         'DRY',    15, 30, 180),
    ('CAT_SPICE',  'Gia Vị & Dầu Ăn',                'DRY',    15, 45, 365),
    ('CAT_CHEM',   'Hóa Phẩm - Tẩy Rửa',             'DRY',    10, 60, 730)
ON CONFLICT (category_code) DO UPDATE
SET category_name       = EXCLUDED.category_name,
    storage_group       = EXCLUDED.storage_group,
    min_stock_threshold = EXCLUDED.min_stock_threshold,
    near_expiry_days    = EXCLUDED.near_expiry_days;

-- 2. Khởi tạo Lô hàng FEFO từ bảng SANPHAM hiện có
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
    ('KM_MEATDELI_15', 'Ưu đãi thịt mát MeatDeli giảm 15%',            'percent', 15,   FALSE, 20, CURRENT_DATE - INTERVAL '7 days', CURRENT_DATE + INTERVAL '60 days', TRUE),
    ('KM_VIP_FROZEN_10','Đặc quyền Hội viên WiN Đồ đông lạnh -10%',     'percent', 10,   TRUE,  15, CURRENT_DATE - INTERVAL '7 days', CURRENT_DATE + INTERVAL '90 days', TRUE),
    ('KM_WINECO_5K',   'Rau WinEco đồng giảm 5.000đ',                   'amount',  5000, FALSE, 10, CURRENT_DATE - INTERVAL '3 days', CURRENT_DATE + INTERVAL '45 days', TRUE)
ON CONFLICT (promotion_code) DO NOTHING;

INSERT INTO promotion_scopes (promotion_id, scope_type, scope_value, category_code, product_code)
SELECT p.id, v.scope_type, v.scope_value, v.category_code, v.product_code
FROM promotions p
JOIN (
    VALUES
        ('KM_MEATDELI_15',  'brand_line', 'MeatDeli',   NULL,         NULL),
        ('KM_VIP_FROZEN_10','category',   'CAT_FROZEN', 'CAT_FROZEN', NULL),
        ('KM_WINECO_5K',    'brand_line', 'WinEco',     NULL,         NULL)
) AS v(promo_code, scope_type, scope_value, category_code, product_code) ON p.promotion_code = v.promo_code
ON CONFLICT (promotion_id, scope_type, scope_value) DO UPDATE
SET category_code = EXCLUDED.category_code,
    product_code  = EXCLUDED.product_code;

-- 4. Đồng bộ Sổ cái hội viên từ KHACHHANG & Tài khoản khách hàng đăng nhập (khachhang01, kh01)
INSERT INTO loyalty_accounts (customer_code, customer_name, phone, points_balance, lifetime_points, tier, version)
SELECT
    kh.MaKH,
    kh.TenKH,
    CASE WHEN kh.MaKH ~ '^0[0-9]{8,11}$' THEN kh.MaKH ELSE NULL END,
    kh.DiemTichLuy,
    kh.DiemTichLuy,
    CASE
        WHEN kh.DiemTichLuy >= 1000 THEN 'Kim cương'
        WHEN kh.DiemTichLuy >= 500  THEN 'Vàng'
        WHEN kh.DiemTichLuy >= 150  THEN 'Bạc'
        ELSE 'Thành viên'
    END,
    0
FROM KHACHHANG kh
ON CONFLICT (customer_code) DO NOTHING;

INSERT INTO loyalty_accounts (customer_code, customer_name, phone, points_balance, lifetime_points, tier, version)
VALUES
    ('KH_ONLINE_01', 'Nguyễn Minh Anh',  '0912345678', 120, 420, 'Đồng (WiN)', 1),
    ('KH01',         'Lê Thị Hồng Nhung','0912345601', 420,1250, 'Vàng',       1)
ON CONFLICT (customer_code) DO NOTHING;

INSERT INTO customer_auth_accounts (ten_tk, ma_kh, ho_ten, sdt)
VALUES
    ('khachhang01', 'KH_ONLINE_01', 'Nguyễn Minh Anh',   '0912345678'),
    ('kh01',        'KH01',         'Lê Thị Hồng Nhung', '0912345601')
ON CONFLICT (ten_tk) DO NOTHING;

-- 5. Khởi tạo tùy chỉnh cá nhân & ghi nhận biến động kho mẫu
INSERT INTO user_preferences (ten_tk, language, date_format, pos_scan_sound, compact_table, auto_lock_minutes)
VALUES
    ('thu.ntm_cht', 'vi-VN', 'DD/MM/YYYY', TRUE,  FALSE, 15),
    ('an_nv01',     'vi-VN', 'DD/MM/YYYY', TRUE,  FALSE, 15),
    ('binh_nv02',   'vi-VN', 'DD/MM/YYYY', TRUE,  TRUE,  10),
    ('khachhang01', 'vi-VN', 'DD/MM/YYYY', FALSE, FALSE, 30)
ON CONFLICT (ten_tk) DO NOTHING;

INSERT INTO inventory_movements (movement_code, product_code, product_name, lot_code, expires_at, movement_type, qty_delta, qty_before, qty_after, unit, unit_factor, location_to, reason, ref_code, actor_code, actor_name, actor_role)
VALUES
    ('MV-SEED-001', 'SP01', 'Thịt ba rọi heo MEATDeli 400g', 'LOT-SP01-01', TO_CHAR(CURRENT_DATE + INTERVAL '15 days', 'YYYY-MM-DD'), 'IMPORT', 25, 0, 25, 'Khay', 1, 'Quầy mát M01', 'Khởi tạo dữ liệu lô hàng mẫu', 'PN01', 'an_nv01', 'Nguyễn Văn An', 'Cửa hàng trưởng')
ON CONFLICT (movement_code) DO NOTHING;
