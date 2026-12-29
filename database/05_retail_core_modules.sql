-- ============================================================================
-- MODULE CSDL BÁN LẺ & BẢO MẬT CHUẨN POSTGRESQL: WINMART POS & STORE MANAGEMENT
-- Đồng bộ 100% với: winmart_backend/retail_core.py & winmart_backend/auth_core.py
-- Bao gồm:
--   1. Cấu hình danh mục & Tồn kho theo lô FEFO + Sổ biến động kho (12 bảng nghiệp vụ)
--   2. Khuyến mãi theo phạm vi & Lịch sử đổi giá
--   3. Sổ cái tích điểm chống trừ trùng
--   4. Hóa đơn điện tử snapshot (POS & Online + Thanh toán VNPAY QR)
--   5. Xác thực PBKDF2, tài khoản Khách hàng, cấu hình cá nhân & nhật ký kiểm toán (5 bảng Auth)
--   6. Views tổng hợp doanh thu & biến động kho cho API biểu đồ
-- ============================================================================

-- 1. CẤU HÌNH DANH MỤC, TỒN KHO THEO LÔ (FEFO) & SỔ BIẾN ĐỘNG KHO
CREATE TABLE IF NOT EXISTS category_inventory_configs (
    category_code VARCHAR(20) PRIMARY KEY,
    category_name VARCHAR(120) NOT NULL,
    storage_group VARCHAR(30) NOT NULL DEFAULT 'DRY', -- FROZEN | COOL | DRY
    min_stock_threshold INT NOT NULL DEFAULT 15 CHECK (min_stock_threshold >= 0),
    near_expiry_days INT NOT NULL DEFAULT 3 CHECK (near_expiry_days >= 0),
    default_shelf_life_days INT NOT NULL DEFAULT 90 CHECK (default_shelf_life_days > 0),
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inventory_lots (
    id SERIAL PRIMARY KEY,
    lot_code VARCHAR(50) NOT NULL UNIQUE,
    product_code VARCHAR(20) NOT NULL,
    product_name VARCHAR(180) NOT NULL,
    category_code VARCHAR(20) NOT NULL,
    brand_line VARCHAR(80) NOT NULL DEFAULT 'WinMart Standard',
    unit VARCHAR(30) NOT NULL DEFAULT 'SP',
    quantity_on_hand INT NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
    reserved_qty INT NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
    cost_price NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
    sale_price NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
    received_at DATE NOT NULL DEFAULT CURRENT_DATE,
    expires_at DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active', -- active | expired | depleted
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_lots_fefo
    ON inventory_lots (product_code, expires_at ASC, received_at ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_lots_category_exp
    ON inventory_lots (category_code, expires_at ASC);

CREATE TABLE IF NOT EXISTS inventory_movements (
    id SERIAL PRIMARY KEY,
    movement_code VARCHAR(40) NOT NULL UNIQUE,
    product_code VARCHAR(20) NOT NULL,
    product_name VARCHAR(180) NOT NULL DEFAULT '',
    lot_code VARCHAR(50),
    expires_at VARCHAR(20),
    movement_type VARCHAR(25) NOT NULL, -- IMPORT | SALE | SALE_RETURN | DISPOSE | STOCKTAKE | ADJUSTMENT | TRANSFER
    qty_delta INT NOT NULL,
    qty_before INT NOT NULL DEFAULT 0,
    qty_after INT NOT NULL DEFAULT 0,
    unit VARCHAR(30) NOT NULL DEFAULT 'SP',
    unit_factor INT NOT NULL DEFAULT 1,
    location_from VARCHAR(60),
    location_to VARCHAR(60),
    reason VARCHAR(255) NOT NULL DEFAULT '',
    ref_code VARCHAR(50),
    actor_code VARCHAR(40) NOT NULL DEFAULT 'SYSTEM',
    actor_name VARCHAR(120) NOT NULL DEFAULT 'Hệ thống',
    actor_role VARCHAR(40) NOT NULL DEFAULT 'staff',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_inv_mov_prod_time
    ON inventory_movements (product_code, created_at DESC);

-- 2. KHUYẾN MÃI THEO PHẠM VI & LỊCH SỬ ĐỔI GIÁ
CREATE TABLE IF NOT EXISTS promotions (
    id SERIAL PRIMARY KEY,
    promotion_code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(180) NOT NULL,
    discount_type VARCHAR(20) NOT NULL DEFAULT 'percent', -- percent | amount | fixed_price
    discount_value NUMERIC(18, 2) NOT NULL CHECK (discount_value > 0),
    member_only BOOLEAN NOT NULL DEFAULT FALSE,
    priority INT NOT NULL DEFAULT 10,
    starts_at DATE NOT NULL,
    ends_at DATE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_promotions_dates CHECK (ends_at >= starts_at)
);

CREATE TABLE IF NOT EXISTS promotion_scopes (
    id SERIAL PRIMARY KEY,
    promotion_id INT NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
    scope_type VARCHAR(20) NOT NULL CHECK (scope_type IN ('category', 'brand_line', 'product')),
    scope_value VARCHAR(80) NOT NULL,
    category_code VARCHAR(20) REFERENCES category_inventory_configs(category_code),
    product_code VARCHAR(20),
    override_discount_value NUMERIC(18, 2),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_promotion_scope UNIQUE (promotion_id, scope_type, scope_value)
);

ALTER TABLE promotion_scopes
    ADD COLUMN IF NOT EXISTS category_code VARCHAR(20) REFERENCES category_inventory_configs(category_code),
    ADD COLUMN IF NOT EXISTS product_code VARCHAR(20);

CREATE INDEX IF NOT EXISTS idx_promo_scopes_lookup
    ON promotion_scopes (scope_type, scope_value);

CREATE TABLE IF NOT EXISTS price_change_history (
    id SERIAL PRIMARY KEY,
    product_code VARCHAR(20) NOT NULL,
    old_price NUMERIC(18, 2) NOT NULL CHECK (old_price >= 0),
    new_price NUMERIC(18, 2) NOT NULL CHECK (new_price > 0),
    change_reason VARCHAR(200) NOT NULL,
    scope_type VARCHAR(20) NOT NULL DEFAULT 'product',
    scope_value VARCHAR(80) NOT NULL DEFAULT '',
    changed_by VARCHAR(50) NOT NULL DEFAULT 'SYSTEM',
    changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_price_history_product
    ON price_change_history (product_code, changed_at DESC);

-- 3. SỔ CÁI TÍCH ĐIỂM (CHỐNG TRỪ TRÙNG & HOÀN ĐIỂM KHI HỦY)
CREATE TABLE IF NOT EXISTS loyalty_accounts (
    customer_code VARCHAR(30) PRIMARY KEY,
    customer_name VARCHAR(120) NOT NULL,
    phone VARCHAR(25) UNIQUE,
    points_balance INT NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
    lifetime_points INT NOT NULL DEFAULT 0 CHECK (lifetime_points >= 0),
    tier VARCHAR(30) NOT NULL DEFAULT 'Thành viên',
    version INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS loyalty_transactions (
    id SERIAL PRIMARY KEY,
    customer_code VARCHAR(30) NOT NULL REFERENCES loyalty_accounts(customer_code),
    invoice_code VARCHAR(30),
    tx_type VARCHAR(20) NOT NULL CHECK (tx_type IN ('EARN', 'REDEEM', 'REFUND', 'CLAWBACK', 'ADJUST')),
    points_delta INT NOT NULL,
    vnd_equivalent NUMERIC(18, 2) NOT NULL DEFAULT 0,
    balance_after INT NOT NULL CHECK (balance_after >= 0),
    idempotency_key VARCHAR(120) NOT NULL UNIQUE,
    note VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_loyalty_tx_customer
    ON loyalty_transactions (customer_code, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_loyalty_tx_invoice
    ON loyalty_transactions (invoice_code);

-- 4. HÓA ĐƠN ĐIỆN TỬ SNAPSHOT (INVOICES + ITEMS + LOT ALLOCATIONS + PAYMENTS)
CREATE TABLE IF NOT EXISTS invoices (
    id SERIAL PRIMARY KEY,
    invoice_code VARCHAR(30) NOT NULL UNIQUE,
    sales_channel VARCHAR(20) NOT NULL DEFAULT 'in_store' CHECK (sales_channel IN ('in_store', 'online')),
    status VARCHAR(25) NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'pending_payment', 'cancelled')),
    customer_code VARCHAR(30),
    customer_name_snapshot VARCHAR(120),
    customer_phone_snapshot VARCHAR(25),
    cashier_code VARCHAR(30) NOT NULL DEFAULT 'SYSTEM',
    cashier_name_snapshot VARCHAR(120) NOT NULL DEFAULT 'Thu ngân WinMart',
    delivery_address TEXT,
    shipping_carrier VARCHAR(80),
    delivery_window VARCHAR(80),
    subtotal_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
    promo_discount_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (promo_discount_amount >= 0),
    points_used INT NOT NULL DEFAULT 0 CHECK (points_used >= 0),
    points_discount_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (points_discount_amount >= 0),
    points_earned INT NOT NULL DEFAULT 0 CHECK (points_earned >= 0),
    total_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    idempotency_key VARCHAR(120) UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    cancelled_at TIMESTAMP,
    cancel_reason VARCHAR(255)
);

CREATE INDEX IF NOT EXISTS idx_invoices_created_channel
    ON invoices (created_at DESC, sales_channel, status);

CREATE TABLE IF NOT EXISTS invoice_items (
    id SERIAL PRIMARY KEY,
    invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    product_code VARCHAR(20) NOT NULL,
    product_name_snapshot VARCHAR(180) NOT NULL,
    category_code_snapshot VARCHAR(20) NOT NULL DEFAULT '',
    unit_snapshot VARCHAR(30) NOT NULL DEFAULT 'SP',
    qty INT NOT NULL CHECK (qty > 0),
    original_price_snapshot NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (original_price_snapshot >= 0),
    unit_price_snapshot NUMERIC(18, 2) NOT NULL CHECK (unit_price_snapshot >= 0),
    line_total NUMERIC(18, 2) NOT NULL CHECK (line_total >= 0)
);

CREATE TABLE IF NOT EXISTS invoice_item_lots (
    id SERIAL PRIMARY KEY,
    invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    invoice_item_id INT NOT NULL REFERENCES invoice_items(id) ON DELETE CASCADE,
    lot_id INT NOT NULL REFERENCES inventory_lots(id),
    product_code VARCHAR(20) NOT NULL,
    qty_deducted INT NOT NULL CHECK (qty_deducted > 0)
);

CREATE TABLE IF NOT EXISTS invoice_payments (
    id SERIAL PRIMARY KEY,
    invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    payment_method VARCHAR(50) NOT NULL,
    payment_status VARCHAR(25) NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'pending', 'refunded')),
    amount NUMERIC(18, 2) NOT NULL CHECK (amount >= 0),
    bank_bin VARCHAR(20),
    bank_account VARCHAR(40),
    bank_account_name VARCHAR(120),
    transfer_content VARCHAR(120),
    qr_payload TEXT,
    qr_url TEXT,
    paid_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. HỆ THỐNG ĐĂNG NHẬP HỢP NHẤT, BẢO MẬT & TÙY CHỈNH CÁ NHÂN (auth_core.py)
CREATE TABLE IF NOT EXISTS user_account_security (
    ten_tk VARCHAR(60) PRIMARY KEY,
    ma_nv VARCHAR(20),
    password_hash VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at TIMESTAMP,
    password_updated_at TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_preferences (
    ten_tk VARCHAR(60) PRIMARY KEY,
    language VARCHAR(16) NOT NULL DEFAULT 'vi-VN',
    date_format VARCHAR(20) NOT NULL DEFAULT 'DD/MM/YYYY',
    pos_scan_sound BOOLEAN NOT NULL DEFAULT TRUE,
    compact_table BOOLEAN NOT NULL DEFAULT FALSE,
    auto_lock_minutes INT NOT NULL DEFAULT 15,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS password_reset_requests (
    id SERIAL PRIMARY KEY,
    ten_tk VARCHAR(60) NOT NULL,
    reason VARCHAR(255) NOT NULL DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    resolved_by VARCHAR(60),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS account_audit_logs (
    id SERIAL PRIMARY KEY,
    actor_ten_tk VARCHAR(60) NOT NULL,
    actor_name VARCHAR(120) NOT NULL DEFAULT '',
    target_ten_tk VARCHAR(60) NOT NULL,
    action VARCHAR(60) NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS customer_auth_accounts (
    ten_tk VARCHAR(60) PRIMARY KEY,
    ma_kh VARCHAR(30) NOT NULL UNIQUE,
    ho_ten VARCHAR(120) NOT NULL,
    sdt VARCHAR(25) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. VIEW TỔNG HỢP DOANH THU, KÊNH BÁN & BIẾN ĐỘNG KHO (CHUẨN POSTGRESQL)
CREATE OR REPLACE VIEW vw_revenue_summary_daily AS
SELECT
    CAST(i.created_at AS DATE) AS summary_date,
    COUNT(*) AS total_orders,
    COUNT(*) FILTER (WHERE i.status <> 'cancelled') AS completed_orders,
    COUNT(*) FILTER (WHERE i.status = 'cancelled') AS cancelled_orders,
    COALESCE(SUM(i.subtotal_amount) FILTER (WHERE i.status <> 'cancelled'), 0) AS gross_revenue,
    COALESCE(SUM(i.promo_discount_amount) FILTER (WHERE i.status <> 'cancelled'), 0) AS promo_discount_total,
    COALESCE(SUM(i.points_discount_amount) FILTER (WHERE i.status <> 'cancelled'), 0) AS points_discount_total,
    COALESCE(SUM(i.total_amount) FILTER (WHERE i.status <> 'cancelled'), 0) AS net_revenue,
    COALESCE(SUM(i.total_amount) FILTER (WHERE i.status = 'cancelled'), 0) AS cancelled_amount,
    COALESCE(ROUND(AVG(i.total_amount) FILTER (WHERE i.status <> 'cancelled'), 0), 0) AS avg_order_value
FROM invoices i
GROUP BY CAST(i.created_at AS DATE)
ORDER BY summary_date DESC;

CREATE OR REPLACE VIEW vw_revenue_by_channel_category AS
SELECT
    CAST(i.created_at AS DATE) AS summary_date,
    i.sales_channel,
    ii.category_code_snapshot AS category_code,
    COALESCE(cfg.category_name, ii.category_code_snapshot) AS category_name,
    COUNT(DISTINCT i.id) AS order_count,
    COALESCE(SUM(ii.qty), 0) AS qty_sold,
    COALESCE(SUM(ii.line_total), 0) AS revenue
FROM invoice_items ii
JOIN invoices i ON i.id = ii.invoice_id
LEFT JOIN category_inventory_configs cfg ON cfg.category_code = ii.category_code_snapshot
WHERE i.status <> 'cancelled'
GROUP BY CAST(i.created_at AS DATE), i.sales_channel, ii.category_code_snapshot, cfg.category_name;

CREATE OR REPLACE VIEW vw_inventory_movements_summary AS
SELECT
    movement_type,
    COUNT(*) AS movement_count,
    COALESCE(SUM(qty_delta), 0) AS net_qty_delta,
    MAX(created_at) AS last_movement_at
FROM inventory_movements
GROUP BY movement_type;
