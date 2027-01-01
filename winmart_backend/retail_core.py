import os
import random
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import quote


def now_utc() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

try:
    from auth_core import require_optional_roles, require_roles, require_roles_with_claims
except ImportError:
    try:
        from winmart_backend.auth_core import require_optional_roles, require_roles, require_roles_with_claims
    except ImportError:
        def require_optional_roles(*_args, **_kwargs):
            return None

        def require_roles(*_args, **_kwargs):
            return "manager"

        def require_roles_with_claims(*_args, **_kwargs):
            return {"role": "manager", "ten_tk": "", "ma_nv": ""}
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    Numeric,
    String,
    Table,
    Text,
    UniqueConstraint,
    and_,
    case,
    event,
    func,
    inspect,
    select,
    text,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

BANK_BIN = os.environ.get("WINMART_QR_BANK_BIN", "970415")
BANK_ACCOUNT = os.environ.get("WINMART_QR_ACCOUNT_NO", "108866889999")
BANK_ACCOUNT_NAME = os.environ.get("WINMART_QR_ACCOUNT_NAME", "WINMART STORE HUE")
POINT_VALUE_VND = 100
EARN_SPEND_PER_POINT = 10000

retail_metadata = MetaData()

category_inventory_configs = Table(
    "category_inventory_configs",
    retail_metadata,
    Column("category_code", String(20), primary_key=True),
    Column("category_name", String(120), nullable=False),
    Column("storage_group", String(30), nullable=False, server_default="DRY"),
    Column("min_stock_threshold", Integer, nullable=False, server_default="15"),
    Column("near_expiry_days", Integer, nullable=False, server_default="3"),
    Column("default_shelf_life_days", Integer, nullable=False, server_default="90"),
    Column("updated_at", DateTime, nullable=False, default=now_utc),
)

inventory_lots = Table(
    "inventory_lots",
    retail_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("lot_code", String(50), nullable=False, unique=True),
    Column("product_code", String(20), nullable=False),
    Column("product_name", String(180), nullable=False),
    Column("category_code", String(20), nullable=False),
    Column("brand_line", String(80), nullable=False, default="WinMart Standard"),
    Column("unit", String(30), nullable=False, default="SP"),
    Column("quantity_on_hand", Integer, nullable=False, default=0),
    Column("reserved_qty", Integer, nullable=False, default=0),
    Column("cost_price", Numeric(18, 2), nullable=False, default=0),
    Column("sale_price", Numeric(18, 2), nullable=False, default=0),
    Column("received_at", Date, nullable=False, default=date.today),
    Column("expires_at", Date, nullable=False),
    Column("status", String(20), nullable=False, default="active"),
    Column("updated_at", DateTime, nullable=False, default=now_utc),
    CheckConstraint("quantity_on_hand >= 0", name="ck_lots_qty_nonneg"),
    CheckConstraint("reserved_qty >= 0", name="ck_lots_reserved_nonneg"),
    Index("idx_lots_fefo_py", "product_code", "expires_at", "received_at", "id"),
)

promotions_tbl = Table(
    "promotions",
    retail_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("promotion_code", String(30), nullable=False, unique=True),
    Column("name", String(180), nullable=False),
    Column("discount_type", String(20), nullable=False, default="percent"),
    Column("discount_value", Numeric(18, 2), nullable=False),
    Column("member_only", Boolean, nullable=False, default=False),
    Column("priority", Integer, nullable=False, default=10),
    Column("starts_at", Date, nullable=False),
    Column("ends_at", Date, nullable=False),
    Column("is_active", Boolean, nullable=False, default=True),
    Column("created_at", DateTime, nullable=False, default=now_utc),
)

promotion_scopes_tbl = Table(
    "promotion_scopes",
    retail_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("promotion_id", Integer, ForeignKey("promotions.id", ondelete="CASCADE"), nullable=False),
    Column("scope_type", String(20), nullable=False),
    Column("scope_value", String(80), nullable=False),
    Column("override_discount_value", Numeric(18, 2), nullable=True),
    Column("created_at", DateTime, nullable=False, default=now_utc),
    UniqueConstraint("promotion_id", "scope_type", "scope_value", name="uq_promo_scope_py"),
)

price_change_history_tbl = Table(
    "price_change_history",
    retail_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("product_code", String(20), nullable=False),
    Column("old_price", Numeric(18, 2), nullable=False),
    Column("new_price", Numeric(18, 2), nullable=False),
    Column("change_reason", String(200), nullable=False),
    Column("scope_type", String(20), nullable=False, default="product"),
    Column("scope_value", String(80), nullable=False, default=""),
    Column("changed_by", String(50), nullable=False, default="SYSTEM"),
    Column("changed_at", DateTime, nullable=False, default=now_utc),
)

loyalty_accounts_tbl = Table(
    "loyalty_accounts",
    retail_metadata,
    Column("customer_code", String(30), primary_key=True),
    Column("customer_name", String(120), nullable=False),
    Column("phone", String(25), unique=True, nullable=True),
    Column("points_balance", Integer, nullable=False, default=0),
    Column("lifetime_points", Integer, nullable=False, default=0),
    Column("tier", String(30), nullable=False, default="Thành viên"),
    Column("version", Integer, nullable=False, default=0),
    Column("updated_at", DateTime, nullable=False, default=now_utc),
    CheckConstraint("points_balance >= 0", name="ck_loyalty_balance_nonneg"),
)

loyalty_transactions_tbl = Table(
    "loyalty_transactions",
    retail_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("customer_code", String(30), ForeignKey("loyalty_accounts.customer_code"), nullable=False),
    Column("invoice_code", String(30), nullable=True),
    Column("tx_type", String(20), nullable=False),
    Column("points_delta", Integer, nullable=False),
    Column("vnd_equivalent", Numeric(18, 2), nullable=False, default=0),
    Column("balance_after", Integer, nullable=False),
    Column("idempotency_key", String(120), nullable=False, unique=True),
    Column("note", String(255), nullable=False, default=""),
    Column("created_at", DateTime, nullable=False, default=now_utc),
)

invoices_tbl = Table(
    "invoices",
    retail_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("invoice_code", String(30), nullable=False, unique=True),
    Column("sales_channel", String(20), nullable=False, default="in_store"),
    Column("status", String(25), nullable=False, default="completed"),
    Column("customer_code", String(30), nullable=True),
    Column("customer_name_snapshot", String(120), nullable=True),
    Column("customer_phone_snapshot", String(25), nullable=True),
    Column("cashier_code", String(30), nullable=False, default="SYSTEM"),
    Column("cashier_name_snapshot", String(120), nullable=False, default="Thu ngân WinMart"),
    Column("delivery_address", Text, nullable=True),
    Column("shipping_carrier", String(80), nullable=True),
    Column("delivery_window", String(80), nullable=True),
    Column("subtotal_amount", Numeric(18, 2), nullable=False, default=0),
    Column("promo_discount_amount", Numeric(18, 2), nullable=False, default=0),
    Column("points_used", Integer, nullable=False, default=0),
    Column("points_discount_amount", Numeric(18, 2), nullable=False, default=0),
    Column("points_earned", Integer, nullable=False, default=0),
    Column("total_amount", Numeric(18, 2), nullable=False, default=0),
    Column("idempotency_key", String(120), nullable=True, unique=True),
    Column("created_at", DateTime, nullable=False, default=now_utc),
    Column("cancelled_at", DateTime, nullable=True),
    Column("cancel_reason", String(255), nullable=True),
)

invoice_items_tbl = Table(
    "invoice_items",
    retail_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("invoice_id", Integer, ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False),
    Column("product_code", String(20), nullable=False),
    Column("product_name_snapshot", String(180), nullable=False),
    Column("category_code_snapshot", String(20), nullable=False, default=""),
    Column("unit_snapshot", String(30), nullable=False, default="SP"),
    Column("qty", Integer, nullable=False),
    Column("original_price_snapshot", Numeric(18, 2), nullable=False, default=0),
    Column("unit_price_snapshot", Numeric(18, 2), nullable=False),
    Column("line_total", Numeric(18, 2), nullable=False),
)

invoice_item_lots_tbl = Table(
    "invoice_item_lots",
    retail_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("invoice_id", Integer, ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False),
    Column("invoice_item_id", Integer, ForeignKey("invoice_items.id", ondelete="CASCADE"), nullable=False),
    Column("lot_id", Integer, ForeignKey("inventory_lots.id"), nullable=False),
    Column("product_code", String(20), nullable=False),
    Column("qty_deducted", Integer, nullable=False),
)

invoice_payments_tbl = Table(
    "invoice_payments",
    retail_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("invoice_id", Integer, ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False),
    Column("payment_method", String(50), nullable=False),
    Column("payment_status", String(25), nullable=False, default="paid"),
    Column("amount", Numeric(18, 2), nullable=False),
    Column("bank_bin", String(20), nullable=True),
    Column("bank_account", String(40), nullable=True),
    Column("bank_account_name", String(120), nullable=True),
    Column("transfer_content", String(120), nullable=True),
    Column("qr_payload", Text, nullable=True),
    Column("qr_url", Text, nullable=True),
    Column("paid_at", DateTime, nullable=True),
    Column("created_at", DateTime, nullable=False, default=now_utc),
)

inventory_movements_tbl = Table(
    "inventory_movements",
    retail_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("movement_code", String(40), nullable=False, unique=True),
    Column("product_code", String(20), nullable=False),
    Column("product_name", String(180), nullable=False, default=""),
    Column("lot_code", String(50), nullable=True),
    Column("expires_at", String(20), nullable=True),
    Column("movement_type", String(25), nullable=False),  # IMPORT | SALE | SALE_RETURN | DISPOSE | STOCKTAKE | ADJUSTMENT | TRANSFER
    Column("qty_delta", Integer, nullable=False),
    Column("qty_before", Integer, nullable=False, default=0),
    Column("qty_after", Integer, nullable=False, default=0),
    Column("unit", String(30), nullable=False, default="SP"),
    Column("unit_factor", Integer, nullable=False, default=1),
    Column("location_from", String(60), nullable=True),
    Column("location_to", String(60), nullable=True),
    Column("reason", String(255), nullable=False, default=""),
    Column("ref_code", String(50), nullable=True),
    Column("actor_code", String(40), nullable=False, default="SYSTEM"),
    Column("actor_name", String(120), nullable=False, default="Hệ thống"),
    Column("actor_role", String(40), nullable=False, default="staff"),
    Column("created_at", DateTime, nullable=False, default=now_utc),
    Index("idx_inv_mov_prod_time", "product_code", "created_at"),
)


def enable_sqlite_fk(engine) -> None:
    if engine.dialect.name == "sqlite":
        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()


def ensure_retail_core_schema(bind) -> None:
    retail_metadata.create_all(bind=bind)


def build_qr_data(invoice_code: str, amount: float) -> Dict[str, str]:
    safe_amount = max(0, int(round(float(amount or 0))))
    transfer_content = f"WINMART {invoice_code}"
    qr_url = (
        f"https://img.vietqr.io/image/{BANK_BIN}-{BANK_ACCOUNT}-compact2.png"
        f"?amount={safe_amount}&addInfo={quote(transfer_content)}&accountName={quote(BANK_ACCOUNT_NAME)}"
    )
    qr_payload = f"VIETQR|BIN={BANK_BIN}|ACC={BANK_ACCOUNT}|NAME={BANK_ACCOUNT_NAME}|AMT={safe_amount}|INFO={transfer_content}"
    return {
        "bank_bin": BANK_BIN,
        "bank_account": BANK_ACCOUNT,
        "bank_account_name": BANK_ACCOUNT_NAME,
        "transfer_content": transfer_content,
        "qr_url": qr_url,
        "qr_payload": qr_payload,
    }


def _resolve_tier(lifetime_points: int) -> str:
    if lifetime_points >= 1000:
        return "Kim cương"
    if lifetime_points >= 500:
        return "Vàng"
    if lifetime_points >= 150:
        return "Bạc"
    return "Thành viên"


def _compute_discounted_price(base_price: float, cost_price: float, discount_type: str, discount_value: float) -> float:
    dtype = (discount_type or "percent").lower()
    if dtype == "percent":
        candidate = round(base_price * (1.0 - float(discount_value) / 100.0), 0)
    elif dtype == "amount":
        candidate = round(base_price - float(discount_value), 0)
    else:
        candidate = round(float(discount_value), 0)
    floor_price = max(100.0, float(cost_price))
    candidate = max(floor_price, candidate)
    return float(min(base_price, candidate))


# ---------------------------------------------------------------------------
# SCHEMAS
# ---------------------------------------------------------------------------

class ScopeInput(BaseModel):
    scope_type: str = Field(..., pattern="^(category|brand_line|product)$")
    scope_value: str
    override_discount_value: Optional[float] = None


class ScopedPromotionCreate(BaseModel):
    promotion_code: str
    name: str
    discount_type: str = "percent"  # percent | amount | fixed_price
    discount_value: float
    member_only: bool = False
    priority: int = 10
    starts_at: str
    ends_at: str
    scopes: List[ScopeInput] = Field(default_factory=list)


class BulkScopedPriceRequest(BaseModel):
    scope_type: str = Field(..., pattern="^(category|brand_line|product)$")
    scope_value: str
    price_mode: str = Field(..., pattern="^(SET|PERCENT|DELTA)$")
    price_value: float
    change_reason: str = "Điều chỉnh giá hàng loạt theo phạm vi"
    changed_by: str = "MANAGER"


class BulkLotStockExpiryRequest(BaseModel):
    category_code: Optional[str] = None
    storage_group: Optional[str] = None
    lot_codes: Optional[List[str]] = None
    stock_mode: Optional[str] = None  # SET | DELTA
    stock_value: Optional[int] = None
    expiry_mode: Optional[str] = None  # SET | SHIFT_DAYS
    expiry_value: Optional[str] = None
    min_stock_threshold: Optional[int] = None
    near_expiry_days: Optional[int] = None


class CheckoutItemInput(BaseModel):
    product_code: str
    qty: int
    unit_price: Optional[float] = None


class CreateInvoiceInput(BaseModel):
    invoice_code: Optional[str] = None
    sales_channel: str = "in_store"  # in_store | online
    customer_code: Optional[str] = None
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    cashier_code: str = "NV01"
    cashier_name: str = "Thu ngân WinMart"
    payment_method: str = "Tiền mặt"
    delivery_address: Optional[str] = None
    shipping_carrier: Optional[str] = None
    delivery_window: Optional[str] = None
    points_to_use: int = 0
    payment_status: Optional[str] = None
    idempotency_key: Optional[str] = None
    items: List[CheckoutItemInput]
    today_override: Optional[str] = None


class CancelInvoiceInput(BaseModel):
    reason: str = "Khách hàng / Quản lý yêu cầu hủy đơn"


class StockMovementInput(BaseModel):
    product_code: str
    movement_type: str = Field(..., pattern="^(IMPORT|DISPOSE|STOCKTAKE|ADJUSTMENT|TRANSFER)$")
    qty_delta: Optional[int] = None
    counted_qty: Optional[int] = None
    unit: Optional[str] = None
    unit_factor: int = 1
    lot_code: Optional[str] = None
    expires_at: Optional[str] = None
    location_from: Optional[str] = None
    location_to: Optional[str] = None
    reason: str = ""
    ref_code: Optional[str] = None
    actor_code: str = "MANAGER"
    actor_name: str = "Cửa hàng trưởng"
    actor_role: str = "manager"


# ---------------------------------------------------------------------------
# CORE TRANSACTIONAL SERVICES
# ---------------------------------------------------------------------------

def seed_retail_core_data(db: Session, ref_date: Optional[date] = None) -> Dict[str, int]:
    ensure_retail_core_schema(db.get_bind())
    today = ref_date or date.today()

    existing_cfg = db.execute(select(func.count()).select_from(category_inventory_configs)).scalar() or 0
    if existing_cfg == 0:
        db.execute(
            category_inventory_configs.insert(),
            [
                {
                    "category_code": "L01",
                    "category_name": "Thịt sạch & Hàng mát",
                    "storage_group": "COOL",
                    "min_stock_threshold": 12,
                    "near_expiry_days": 3,
                    "default_shelf_life_days": 10,
                },
                {
                    "category_code": "L02",
                    "category_name": "Hải sản & Đồ đông lạnh",
                    "storage_group": "FROZEN",
                    "min_stock_threshold": 10,
                    "near_expiry_days": 7,
                    "default_shelf_life_days": 180,
                },
                {
                    "category_code": "L03",
                    "category_name": "Rau củ quả WinEco",
                    "storage_group": "COOL",
                    "min_stock_threshold": 15,
                    "near_expiry_days": 2,
                    "default_shelf_life_days": 7,
                },
                {
                    "category_code": "L04",
                    "category_name": "Đồ khô & Nhu yếu phẩm",
                    "storage_group": "DRY",
                    "min_stock_threshold": 25,
                    "near_expiry_days": 14,
                    "default_shelf_life_days": 270,
                },
            ],
        )

    # Sync SANPHAM -> inventory_lots nếu chạy trên DB PostgreSQL có sẵn SANPHAM
    insp = inspect(db.connection())
    table_names_lower = {t.lower() for t in insp.get_table_names()}
    if "sanpham" in table_names_lower and (db.execute(select(func.count()).select_from(inventory_lots)).scalar() or 0) == 0:
        rows = db.execute(
            text("""
                SELECT sp.MaSP, sp.TenSP, sp.MaLoai, sp.DonVi, sp.SoLuongTonKho, sp.GiaNhap, sp.GiaBan, sp.HSD
                FROM SANPHAM sp
            """)
        ).mappings().all()
        for r in rows:
            d = dict(r)
            masp = str(d.get("MaSP") or d.get("masp") or "")
            hsd_val = d.get("HSD") or d.get("hsd") or (today + timedelta(days=30))
            if isinstance(hsd_val, str):
                hsd_val = date.fromisoformat(hsd_val[:10])
            qty = int(d.get("SoLuongTonKho") or d.get("soluongtonkho") or 0)
            db.execute(
                inventory_lots.insert().values(
                    lot_code=f"LOT-{masp}-01",
                    product_code=masp,
                    product_name=str(d.get("TenSP") or d.get("tensp") or masp),
                    category_code=str(d.get("MaLoai") or d.get("maloai") or "L04"),
                    brand_line="WinMart Core",
                    unit=str(d.get("DonVi") or d.get("donvi") or "SP"),
                    quantity_on_hand=qty,
                    cost_price=float(d.get("GiaNhap") or d.get("gianhap") or 0),
                    sale_price=float(d.get("GiaBan") or d.get("giaban") or 0),
                    received_at=today - timedelta(days=3),
                    expires_at=hsd_val,
                    status="expired" if hsd_val < today else ("depleted" if qty == 0 else "active"),
                )
            )
    elif (db.execute(select(func.count()).select_from(inventory_lots)).scalar() or 0) == 0:
        db.execute(
            inventory_lots.insert(),
            [
                {
                    "lot_code": "LOT-SP01-A",
                    "product_code": "SP01",
                    "product_name": "Ba rọi heo MeatDeli 400g",
                    "category_code": "L01",
                    "brand_line": "MeatDeli",
                    "unit": "Khay",
                    "quantity_on_hand": 4,
                    "cost_price": 55000,
                    "sale_price": 79000,
                    "received_at": today - timedelta(days=5),
                    "expires_at": today + timedelta(days=2),
                    "status": "active",
                },
                {
                    "lot_code": "LOT-SP01-B",
                    "product_code": "SP01",
                    "product_name": "Ba rọi heo MeatDeli 400g",
                    "category_code": "L01",
                    "brand_line": "MeatDeli",
                    "unit": "Khay",
                    "quantity_on_hand": 10,
                    "cost_price": 55000,
                    "sale_price": 79000,
                    "received_at": today - timedelta(days=1),
                    "expires_at": today + timedelta(days=8),
                    "status": "active",
                },
                {
                    "lot_code": "LOT-SP_EXP-01",
                    "product_code": "SP_EXP",
                    "product_name": "Sữa thanh trùng cận hạn test",
                    "category_code": "L01",
                    "brand_line": "WinMart Dairy",
                    "unit": "Chai",
                    "quantity_on_hand": 12,
                    "cost_price": 22000,
                    "sale_price": 35000,
                    "received_at": today - timedelta(days=10),
                    "expires_at": today - timedelta(days=1),
                    "status": "expired",
                },
                {
                    "lot_code": "LOT-SP02-A",
                    "product_code": "SP02",
                    "product_name": "Cá hồi cắt lát đông lạnh 300g",
                    "category_code": "L02",
                    "brand_line": "Ocean Fresh",
                    "unit": "Gói",
                    "quantity_on_hand": 20,
                    "cost_price": 90000,
                    "sale_price": 145000,
                    "received_at": today - timedelta(days=15),
                    "expires_at": today + timedelta(days=120),
                    "status": "active",
                },
            ],
        )

    if "khachhang" in table_names_lower and (db.execute(select(func.count()).select_from(loyalty_accounts_tbl)).scalar() or 0) == 0:
        kh_rows = db.execute(text("SELECT MaKH, TenKH, DiemTichLuy FROM KHACHHANG")).mappings().all()
        for kr in kh_rows:
            kd = dict(kr)
            pts = int(kd.get("DiemTichLuy") or kd.get("diemtichluy") or 0)
            code = str(kd.get("MaKH") or kd.get("makh") or "")
            db.execute(
                loyalty_accounts_tbl.insert().values(
                    customer_code=code,
                    customer_name=str(kd.get("TenKH") or kd.get("tenkh") or code),
                    phone=code,
                    points_balance=pts,
                    lifetime_points=pts,
                    tier=_resolve_tier(pts),
                    version=0,
                )
            )
    elif (db.execute(select(func.count()).select_from(loyalty_accounts_tbl)).scalar() or 0) == 0:
        db.execute(
            loyalty_accounts_tbl.insert(),
            [
                {
                    "customer_code": "0905111222",
                    "customer_name": "Nguyễn Thị Minh Thu",
                    "phone": "0905111222",
                    "points_balance": 250,
                    "lifetime_points": 600,
                    "tier": "Vàng",
                    "version": 0,
                },
                {
                    "customer_code": "0912333444",
                    "customer_name": "Trần Văn An",
                    "phone": "0912333444",
                    "points_balance": 30,
                    "lifetime_points": 30,
                    "tier": "Thành viên",
                    "version": 0,
                },
            ],
        )

    db.commit()
    return {
        "lots": int(db.execute(select(func.count()).select_from(inventory_lots)).scalar() or 0),
        "accounts": int(db.execute(select(func.count()).select_from(loyalty_accounts_tbl)).scalar() or 0),
    }


def _matching_lots_condition(scope_type: str, scope_value: str):
    clean = scope_value.strip()
    if scope_type == "category":
        return inventory_lots.c.category_code == clean
    if scope_type == "brand_line":
        return func.lower(inventory_lots.c.brand_line) == clean.lower()
    return inventory_lots.c.product_code == clean


def resolve_effective_unit_price(
    db: Session,
    product_code: str,
    category_code: str,
    brand_line: str,
    base_price: float,
    cost_price: float,
    is_member: bool,
    today: date,
) -> float:
    promo_rows = db.execute(
        select(
            promotions_tbl.c.discount_type,
            promotions_tbl.c.discount_value,
            promotions_tbl.c.member_only,
            promotions_tbl.c.priority,
            promotion_scopes_tbl.c.override_discount_value,
        )
        .select_from(
            promotions_tbl.join(
                promotion_scopes_tbl, promotions_tbl.c.id == promotion_scopes_tbl.c.promotion_id
            )
        )
        .where(
            promotions_tbl.c.is_active.is_(True),
            promotions_tbl.c.starts_at <= today,
            promotions_tbl.c.ends_at >= today,
            (
                and_(promotion_scopes_tbl.c.scope_type == "product", promotion_scopes_tbl.c.scope_value == product_code)
                | and_(promotion_scopes_tbl.c.scope_type == "category", promotion_scopes_tbl.c.scope_value == category_code)
                | and_(promotion_scopes_tbl.c.scope_type == "brand_line", func.lower(promotion_scopes_tbl.c.scope_value) == (brand_line or "").lower())
            ),
        )
        .order_by(promotions_tbl.c.priority.desc())
    ).mappings().all()

    best = float(base_price)
    for pr in promo_rows:
        if pr["member_only"] and not is_member:
            continue
        val = float(pr["override_discount_value"] if pr["override_discount_value"] is not None else pr["discount_value"])
        cand = _compute_discounted_price(float(base_price), float(cost_price), pr["discount_type"], val)
        if cand < best:
            best = cand
    return best


def create_scoped_promotion_tx(db: Session, req: ScopedPromotionCreate) -> Dict[str, Any]:
    if req.discount_value <= 0:
        raise HTTPException(status_code=400, detail="Mức giảm giá phải lớn hơn 0.")
    if req.discount_type == "percent" and req.discount_value > 100:
        raise HTTPException(status_code=400, detail="Giảm theo phần trăm không được vượt quá 100%.")
    if req.ends_at < req.starts_at:
        raise HTTPException(status_code=400, detail="Ngày kết thúc không được nhỏ hơn ngày bắt đầu.")
    if not req.scopes:
        raise HTTPException(status_code=400, detail="Cần chọn ít nhất một phạm vi áp dụng (category / brand_line / product).")

    try:
        res = db.execute(
            promotions_tbl.insert().values(
                promotion_code=req.promotion_code.strip(),
                name=req.name.strip(),
                discount_type=req.discount_type,
                discount_value=req.discount_value,
                member_only=req.member_only,
                priority=req.priority,
                starts_at=date.fromisoformat(req.starts_at[:10]),
                ends_at=date.fromisoformat(req.ends_at[:10]),
                is_active=True,
            )
        )
        promo_id = res.inserted_primary_key[0]
        for sc in req.scopes:
            db.execute(
                promotion_scopes_tbl.insert().values(
                    promotion_id=promo_id,
                    scope_type=sc.scope_type,
                    scope_value=sc.scope_value.strip(),
                    override_discount_value=sc.override_discount_value,
                )
            )
        db.commit()
        return {"message": "Đã tạo khuyến mãi theo phạm vi thành công.", "promotion_id": promo_id, "promotion_code": req.promotion_code}
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Mã khuyến mãi '{req.promotion_code}' đã tồn tại.")


def bulk_update_scoped_price_tx(db: Session, req: BulkScopedPriceRequest) -> Dict[str, Any]:
    cond = _matching_lots_condition(req.scope_type, req.scope_value)
    rows = db.execute(select(inventory_lots).where(cond)).mappings().all()
    if not rows:
        raise HTTPException(status_code=404, detail="Không tìm thấy lô/sản phẩm thuộc phạm vi đã chọn.")

    updated_products: Dict[str, float] = {}
    try:
        seen_history = set()
        for row in rows:
            pcode = row["product_code"]
            old_price = float(row["sale_price"])
            cost_price = float(row["cost_price"])
            if req.price_mode == "SET":
                new_price = float(req.price_value)
            elif req.price_mode == "PERCENT":
                new_price = round(old_price * (1.0 + float(req.price_value) / 100.0), 0)
            else:
                new_price = round(old_price + float(req.price_value), 0)

            if new_price <= 0 or new_price < cost_price:
                raise HTTPException(
                    status_code=400,
                    detail=f"Giá mới của {pcode} ({new_price:,.0f}đ) không hợp lệ hoặc thấp hơn giá vốn ({cost_price:,.0f}đ).",
                )

            db.execute(
                inventory_lots.update()
                .where(inventory_lots.c.id == row["id"])
                .values(sale_price=new_price, updated_at=now_utc())
            )
            updated_products[pcode] = new_price

            if pcode not in seen_history and new_price != old_price:
                seen_history.add(pcode)
                db.execute(
                    price_change_history_tbl.insert().values(
                        product_code=pcode,
                        old_price=old_price,
                        new_price=new_price,
                        change_reason=req.change_reason.strip(),
                        scope_type=req.scope_type,
                        scope_value=req.scope_value.strip(),
                        changed_by=req.changed_by.strip() or "MANAGER",
                    )
                )

        # Đồng bộ ngược về bảng SANPHAM nếu chạy trên PostgreSQL WinMart
        insp = inspect(db.connection())
        if "sanpham" in {t.lower() for t in insp.get_table_names()}:
            for pcode, new_p in updated_products.items():
                db.execute(
                    text("UPDATE SANPHAM SET GiaBan = :new_p WHERE MaSP = :pcode AND GiaNhap <= :new_p"),
                    {"new_p": new_p, "pcode": pcode},
                )

        db.commit()
        return {
            "message": f"Đã cập nhật giá hàng loạt cho {len(updated_products)} sản phẩm & ghi lịch sử đổi giá.",
            "updated_products": updated_products,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Lỗi cập nhật giá hàng loạt: {exc}")


def record_inventory_movement_tx(
    db: Session,
    *,
    product_code: str,
    product_name: str = "",
    movement_type: str,
    qty_delta: int,
    qty_before: int,
    qty_after: int,
    unit: str = "SP",
    unit_factor: int = 1,
    lot_code: Optional[str] = None,
    expires_at: Optional[str] = None,
    location_from: Optional[str] = None,
    location_to: Optional[str] = None,
    reason: str = "",
    ref_code: Optional[str] = None,
    actor_code: str = "SYSTEM",
    actor_name: str = "Hệ thống",
    actor_role: str = "staff",
) -> str:
    """Append an immutable stock movement entry inside the current DB transaction."""
    mov_code = f"MV{now_utc().strftime('%y%m%d%H%M%S')}{uuid.uuid4().hex[:8].upper()}"
    db.execute(
        inventory_movements_tbl.insert().values(
            movement_code=mov_code,
            product_code=str(product_code).strip(),
            product_name=str(product_name or product_code).strip()[:180],
            lot_code=str(lot_code).strip()[:50] if lot_code else None,
            expires_at=str(expires_at).strip()[:20] if expires_at else None,
            movement_type=str(movement_type).strip().upper(),
            qty_delta=int(qty_delta),
            qty_before=int(qty_before),
            qty_after=int(qty_after),
            unit=str(unit or "SP").strip()[:30],
            unit_factor=max(1, int(unit_factor or 1)),
            location_from=str(location_from).strip()[:60] if location_from else None,
            location_to=str(location_to).strip()[:60] if location_to else None,
            reason=str(reason or "").strip()[:255],
            ref_code=str(ref_code).strip()[:50] if ref_code else None,
            actor_code=str(actor_code or "SYSTEM").strip()[:40],
            actor_name=str(actor_name or "Hệ thống").strip()[:120],
            actor_role=str(actor_role or "staff").strip()[:40],
            created_at=now_utc(),
        )
    )
    return mov_code


def adjust_or_stocktake_tx(db: Session, req: StockMovementInput) -> Dict[str, Any]:
    ensure_retail_core_schema(db.get_bind())
    pcode = req.product_code.strip()
    mtype = req.movement_type.strip().upper()
    if mtype != "TRANSFER" and (not req.reason or not req.reason.strip()):
        raise HTTPException(status_code=400, detail="Mọi phiếu điều chỉnh/kiểm đếm/nhập xuất phải có lý do ghi nhận.")

    is_pg = db.get_bind().dialect.name == "postgresql"
    today = date.today()
    factor = max(1, int(req.unit_factor or 1))

    try:
        stmt_lots = (
            select(inventory_lots)
            .where(inventory_lots.c.product_code == pcode)
            .order_by(inventory_lots.c.expires_at.asc(), inventory_lots.c.received_at.asc(), inventory_lots.c.id.asc())
        )
        if is_pg:
            stmt_lots = stmt_lots.with_for_update()
        lots = db.execute(stmt_lots).mappings().all()

        insp = inspect(db.connection())
        has_sanpham = "sanpham" in {t.lower() for t in insp.get_table_names()}
        sp_row = None
        if has_sanpham:
            sp_row = db.execute(
                text("SELECT MaSP, TenSP, DonVi, SoLuongTonKho, HSD, GiaNhap, GiaBan, MaLoai FROM SANPHAM WHERE MaSP = :ma_sp"),
                {"ma_sp": pcode},
            ).mappings().first()

        if not lots and not sp_row:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy sản phẩm {pcode} trong kho.")

        if not lots and sp_row:
            sp_d = dict(sp_row)
            sp_hsd_raw = sp_d.get("HSD") or sp_d.get("hsd")
            sp_hsd = sp_hsd_raw if isinstance(sp_hsd_raw, date) else date.fromisoformat(str(sp_hsd_raw or (today + timedelta(days=180)))[:10])
            init_qty = int(sp_d.get("SoLuongTonKho") or sp_d.get("soluongtonkho") or 0)
            db.execute(
                inventory_lots.insert().values(
                    lot_code=f"LOT-{pcode}-01",
                    product_code=pcode,
                    product_name=str(sp_d.get("TenSP") or sp_d.get("tensp") or pcode),
                    category_code=str(sp_d.get("MaLoai") or sp_d.get("maloai") or "L01"),
                    brand_line="WinMart Standard",
                    unit=str(sp_d.get("DonVi") or sp_d.get("donvi") or "SP"),
                    quantity_on_hand=max(0, init_qty),
                    cost_price=float(sp_d.get("GiaNhap") or sp_d.get("gianhap") or 0),
                    sale_price=float(sp_d.get("GiaBan") or sp_d.get("giaban") or 0),
                    received_at=today,
                    expires_at=sp_hsd,
                    status="expired" if sp_hsd < today else ("depleted" if init_qty <= 0 else "active"),
                )
            )
            lots = db.execute(stmt_lots).mappings().all()

        lead = lots[0]
        qty_before = sum(int(l["quantity_on_hand"]) for l in lots)
        unit_label = req.unit or lead["unit"] or "SP"
        pname = lead["product_name"]

        if mtype == "STOCKTAKE":
            if req.counted_qty is None or req.counted_qty < 0:
                raise HTTPException(status_code=400, detail="Số lượng đếm thực tế không được âm.")
            target_after = int(req.counted_qty) * factor
            delta = target_after - qty_before
        elif mtype == "TRANSFER":
            delta = 0
        else:
            if req.qty_delta is None or int(req.qty_delta) == 0:
                raise HTTPException(status_code=400, detail="Số lượng biến động phải khác 0.")
            raw_delta = int(req.qty_delta) * factor
            if mtype == "DISPOSE":
                delta = -abs(raw_delta)
            elif mtype == "IMPORT":
                delta = abs(raw_delta)
            else:
                delta = raw_delta

        qty_after = qty_before + delta
        if qty_after < 0:
            raise HTTPException(status_code=400, detail=f"Tồn kho sau điều chỉnh của {pcode} ({qty_after}) không được âm.")

        target_lot_code = req.lot_code.strip() if req.lot_code and req.lot_code.strip() else lead["lot_code"]
        target_exp = req.expires_at[:10] if req.expires_at else lead["expires_at"].isoformat()

        if delta > 0:
            matched = next((l for l in lots if l["lot_code"] == target_lot_code), None)
            if matched:
                new_lot_qty = int(matched["quantity_on_hand"]) + delta
                exp_d = date.fromisoformat(target_exp)
                db.execute(
                    inventory_lots.update()
                    .where(inventory_lots.c.id == matched["id"])
                    .values(
                        quantity_on_hand=new_lot_qty,
                        expires_at=exp_d,
                        status="expired" if exp_d < today else "active",
                        updated_at=now_utc(),
                    )
                )
            else:
                exp_d = date.fromisoformat(target_exp)
                db.execute(
                    inventory_lots.insert().values(
                        lot_code=target_lot_code,
                        product_code=pcode,
                        product_name=pname,
                        category_code=lead["category_code"],
                        brand_line=lead["brand_line"],
                        unit=lead["unit"],
                        quantity_on_hand=delta,
                        cost_price=lead["cost_price"],
                        sale_price=lead["sale_price"],
                        received_at=today,
                        expires_at=exp_d,
                        status="expired" if exp_d < today else "active",
                    )
                )
        elif delta < 0:
            rem = abs(delta)
            ordered_lots = sorted(
                [l for l in lots if int(l["quantity_on_hand"]) > 0],
                key=lambda x: (0 if x["lot_code"] == req.lot_code else 1, x["expires_at"], x["id"]),
            )
            for l in ordered_lots:
                if rem <= 0:
                    break
                take = min(rem, int(l["quantity_on_hand"]))
                nlq = int(l["quantity_on_hand"]) - take
                nst = "expired" if l["expires_at"] < today else ("depleted" if nlq == 0 else "active")
                db.execute(
                    inventory_lots.update()
                    .where(inventory_lots.c.id == l["id"])
                    .values(quantity_on_hand=nlq, status=nst, updated_at=now_utc())
                )
                rem -= take

        if has_sanpham and sp_row:
            db.execute(
                text("UPDATE SANPHAM SET SoLuongTonKho = :q WHERE MaSP = :ma_sp"),
                {"q": qty_after, "ma_sp": pcode},
            )

        mov_code = record_inventory_movement_tx(
            db,
            product_code=pcode,
            product_name=pname,
            movement_type=mtype,
            qty_delta=delta,
            qty_before=qty_before,
            qty_after=qty_after,
            unit=unit_label,
            unit_factor=factor,
            lot_code=target_lot_code,
            expires_at=target_exp,
            location_from=req.location_from,
            location_to=req.location_to,
            reason=req.reason,
            ref_code=req.ref_code,
            actor_code=req.actor_code,
            actor_name=req.actor_name,
            actor_role=req.actor_role,
        )
        db.commit()
        return {
            "message": f"Đã ghi nhận biến động {mtype} cho {pcode} ({qty_before} -> {qty_after}).",
            "movement_code": mov_code,
            "product_code": pcode,
            "qty_before": qty_before,
            "qty_delta": delta,
            "qty_after": qty_after,
            "lot_code": target_lot_code,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Lỗi ghi nhận biến động kho: {exc}")


def bulk_update_category_lots_tx(db: Session, req: BulkLotStockExpiryRequest) -> Dict[str, Any]:
    conds = []
    if req.lot_codes:
        conds.append(inventory_lots.c.lot_code.in_([c.strip() for c in req.lot_codes if c.strip()]))
    elif req.category_code:
        conds.append(inventory_lots.c.category_code == req.category_code.strip())
    elif req.storage_group:
        cfgs = db.execute(
            select(category_inventory_configs.c.category_code).where(
                category_inventory_configs.c.storage_group == req.storage_group.strip().upper()
            )
        ).scalars().all()
        if not cfgs:
            raise HTTPException(status_code=404, detail="Không tìm thấy danh mục cho nhóm bảo quản này.")
        conds.append(inventory_lots.c.category_code.in_(cfgs))
    else:
        raise HTTPException(status_code=400, detail="Cần chọn category_code, storage_group hoặc lot_codes.")

    rows = db.execute(select(inventory_lots).where(*conds)).mappings().all()
    if not rows:
        raise HTTPException(status_code=404, detail="Không có lô hàng nào phù hợp.")

    today = date.today()
    try:
        if req.category_code and (req.min_stock_threshold is not None or req.near_expiry_days is not None):
            upd_cfg = {"updated_at": now_utc()}
            if req.min_stock_threshold is not None:
                upd_cfg["min_stock_threshold"] = max(0, int(req.min_stock_threshold))
            if req.near_expiry_days is not None:
                upd_cfg["near_expiry_days"] = max(0, int(req.near_expiry_days))
            db.execute(
                category_inventory_configs.update()
                .where(category_inventory_configs.c.category_code == req.category_code.strip())
                .values(**upd_cfg)
            )

        updated_count = 0
        for row in rows:
            new_qty = int(row["quantity_on_hand"])
            if req.stock_mode and req.stock_value is not None:
                if req.stock_mode.upper() == "SET":
                    new_qty = int(req.stock_value)
                elif req.stock_mode.upper() == "DELTA":
                    new_qty += int(req.stock_value)
                if new_qty < 0:
                    raise HTTPException(status_code=400, detail=f"Tồn kho lô {row['lot_code']} không được âm.")

            new_exp = row["expires_at"]
            if req.expiry_mode and req.expiry_value:
                if req.expiry_mode.upper() == "SET":
                    new_exp = date.fromisoformat(req.expiry_value[:10])
                elif req.expiry_mode.upper() == "SHIFT_DAYS":
                    new_exp = new_exp + timedelta(days=int(req.expiry_value))

            new_status = "expired" if new_exp < today else ("depleted" if new_qty == 0 else "active")
            db.execute(
                inventory_lots.update()
                .where(inventory_lots.c.id == row["id"])
                .values(
                    quantity_on_hand=new_qty,
                    expires_at=new_exp,
                    status=new_status,
                    updated_at=now_utc(),
                )
            )
            old_qty = int(row["quantity_on_hand"])
            if new_qty != old_qty:
                record_inventory_movement_tx(
                    db,
                    product_code=row["product_code"],
                    product_name=row["product_name"],
                    movement_type="ADJUSTMENT",
                    qty_delta=new_qty - old_qty,
                    qty_before=old_qty,
                    qty_after=new_qty,
                    unit=row["unit"],
                    lot_code=row["lot_code"],
                    expires_at=new_exp.isoformat(),
                    reason="Điều chỉnh tồn kho hàng loạt theo lô/danh mục",
                    actor_code="MANAGER",
                    actor_name="Cửa hàng trưởng",
                    actor_role="manager",
                )
            updated_count += 1

        db.commit()
        return {"message": f"Đã cập nhật {updated_count} lô hàng thành công.", "updated_lots": updated_count}
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Lỗi cập nhật lô hàng: {exc}")


def _sync_legacy_pg_checkout(db: Session, invoice_dict: Dict[str, Any], ma_nv: str, ma_kh: Optional[str]) -> None:
    insp = inspect(db.connection())
    tbls = {t.lower() for t in insp.get_table_names()}
    if not {"hoadon", "gom", "sanpham"}.issubset(tbls):
        return
    try:
        with db.begin_nested():
            db.execute(
                text("""
                    INSERT INTO HOADON (
                        MaHD, HinhThucThanhToan, TongTien, SoTienGiamGia, MaKH, MaNV, MaChongTrung,
                        KenhBanHang, DiaChiGiaoHang, DonViVanChuyen, ThoiGianGiaoHang,
                        TrangThaiThanhToan, DiemSuDung, TienGiamTuDiem, DiemCong
                    )
                    VALUES (
                        :ma_hd, :httt, :tong_tien, :giam_gia, :ma_kh, :ma_nv, :ma_chong_trung,
                        :kenh_ban, :dia_chi, :dvvc, :tg_giao,
                        :tt_tt, :diem_dung, :tien_diem, :diem_cong
                    )
                """),
                {
                    "ma_hd": invoice_dict["invoice_code"],
                    "httt": invoice_dict["payment"]["payment_method"],
                    "tong_tien": invoice_dict["total_amount"],
                    "giam_gia": invoice_dict["promo_discount_amount"] + invoice_dict["points_discount_amount"],
                    "ma_kh": ma_kh,
                    "ma_nv": ma_nv,
                    "ma_chong_trung": invoice_dict.get("idempotency_key"),
                    "kenh_ban": "Online" if invoice_dict["sales_channel"] == "online" else "Tại quầy",
                    "dia_chi": invoice_dict["delivery_address"],
                    "dvvc": invoice_dict["shipping_carrier"],
                    "tg_giao": invoice_dict["delivery_window"],
                    "tt_tt": "Đã thanh toán" if invoice_dict["payment"]["payment_status"] == "paid" else "Chờ thanh toán",
                    "diem_dung": invoice_dict["points_used"],
                    "tien_diem": invoice_dict["points_discount_amount"],
                    "diem_cong": invoice_dict["points_earned"],
                },
            )
            for item in invoice_dict["items"]:
                db.execute(
                    text("INSERT INTO GOM (MaHD, MaSP, SoLuong, DonGia) VALUES (:hd, :sp, :sl, :dg)"),
                    {"hd": invoice_dict["invoice_code"], "sp": item["product_code"], "sl": item["qty"], "dg": item["unit_price_snapshot"]},
                )
                db.execute(
                    text("UPDATE SANPHAM SET SoLuongTonKho = GREATEST(0, SoLuongTonKho - :sl) WHERE MaSP = :sp"),
                    {"sl": item["qty"], "sp": item["product_code"]},
                )
            if ma_kh:
                db.execute(
                    text("UPDATE KHACHHANG SET DiemTichLuy = GREATEST(0, DiemTichLuy - :used + :earned) WHERE MaKH = :kh"),
                    {"used": invoice_dict["points_used"], "earned": invoice_dict["points_earned"], "kh": ma_kh},
                )
    except Exception:
        pass


def create_invoice_atomic_tx(db: Session, req: CreateInvoiceInput) -> Dict[str, Any]:
    if not req.items:
        raise HTTPException(status_code=400, detail="Giỏ hàng đang trống.")

    channel = (req.sales_channel or "in_store").strip().lower()
    if channel not in ("in_store", "online"):
        raise HTTPException(status_code=400, detail="Kênh bán phải là 'in_store' hoặc 'online'.")
    if channel == "online" and not (req.delivery_address and req.delivery_address.strip()):
        raise HTTPException(status_code=400, detail="Đơn hàng Online bắt buộc có địa chỉ giao hàng.")

    points_to_use = max(0, int(req.points_to_use or 0))
    customer_code = req.customer_code.strip() if req.customer_code and req.customer_code.strip() else None
    if points_to_use > 0 and not customer_code:
        raise HTTPException(status_code=400, detail="Cần có hội viên (customer_code) mới được sử dụng điểm tích lũy.")

    # Kiểm tra khóa chống trùng lặp nếu client gửi idempotency_key
    if req.idempotency_key:
        existed_inv = db.execute(
            select(invoices_tbl).where(invoices_tbl.c.idempotency_key == req.idempotency_key.strip())
        ).mappings().first()
        if existed_inv:
            return get_invoice_snapshot(db, existed_inv["invoice_code"])

    today = date.fromisoformat(req.today_override[:10]) if req.today_override else date.today()
    invoice_code = (req.invoice_code or f"HD{random.randint(100000, 999999)}").strip()
    is_pg = db.get_bind().dialect.name == "postgresql"

    try:
        # 1. Lấy và khóa bản ghi khách hàng nếu có
        loyalty_row = None
        if customer_code:
            stmt_acc = select(loyalty_accounts_tbl).where(loyalty_accounts_tbl.c.customer_code == customer_code)
            if is_pg:
                stmt_acc = stmt_acc.with_for_update()
            loyalty_row = db.execute(stmt_acc).mappings().first()
            if not loyalty_row:
                raise HTTPException(status_code=404, detail=f"Không tìm thấy sổ cái hội viên {customer_code}.")
            avail_pts = int(loyalty_row["points_balance"])
            if points_to_use > avail_pts:
                raise HTTPException(
                    status_code=400,
                    detail=f"Số điểm tích lũy không đủ (yêu cầu {points_to_use} điểm, hiện có {avail_pts} điểm).",
                )

        # 2. Kiểm tra tồn kho FEFO và chuẩn bị snapshot sản phẩm + phân bổ lô
        subtotal = 0.0
        promo_discount = 0.0
        prepared_items: List[Dict[str, Any]] = []

        for item in req.items:
            if item.qty <= 0:
                raise HTTPException(status_code=400, detail=f"Số lượng sản phẩm {item.product_code} phải lớn hơn 0.")
            pcode = item.product_code.strip()

            stmt_lots = (
                select(inventory_lots)
                .where(inventory_lots.c.product_code == pcode, inventory_lots.c.quantity_on_hand > 0)
                .order_by(inventory_lots.c.expires_at.asc(), inventory_lots.c.received_at.asc(), inventory_lots.c.id.asc())
            )
            if is_pg:
                stmt_lots = stmt_lots.with_for_update()
            all_lots = db.execute(stmt_lots).mappings().all()

            if not all_lots:
                raise HTTPException(status_code=400, detail=f"Sản phẩm {pcode} không còn tồn kho trong bất kỳ lô nào.")

            valid_lots = [lot for lot in all_lots if lot["expires_at"] >= today]
            if not valid_lots:
                raise HTTPException(
                    status_code=400,
                    detail=f"Sản phẩm {all_lots[0]['product_name']} ({pcode}) đã hết hạn sử dụng — không thể xuất bán.",
                )

            total_valid_qty = sum(int(l["quantity_on_hand"]) for l in valid_lots)
            if total_valid_qty < item.qty:
                raise HTTPException(
                    status_code=400,
                    detail=f"Sản phẩm {pcode} không đủ tồn kho còn hạn (cần {item.qty}, còn hạn {total_valid_qty}).",
                )

            lead_lot = valid_lots[0]
            base_price = float(lead_lot["sale_price"])
            cost_price = float(lead_lot["cost_price"])
            resolved_price = resolve_effective_unit_price(
                db,
                pcode,
                lead_lot["category_code"],
                lead_lot["brand_line"],
                base_price,
                cost_price,
                bool(loyalty_row),
                today,
            )
            if item.unit_price is not None:
                client_price = float(item.unit_price)
                if client_price <= 0 or client_price < max(cost_price, round(resolved_price * 0.9, 0)):
                    raise HTTPException(
                        status_code=400,
                        detail=f"Đơn giá sản phẩm {pcode} không khớp giá niêm yết hoặc vi phạm giá sàn.",
                    )
                effective_price = resolved_price
            else:
                effective_price = resolved_price

            line_original = round(base_price * item.qty, 2)
            line_total = round(effective_price * item.qty, 2)
            subtotal += line_original
            if line_original > line_total:
                promo_discount += round(line_original - line_total, 2)

            # Phân bổ trừ kho FEFO (hết hạn gần nhất xuất trước)
            remaining = item.qty
            allocations = []
            for lot in valid_lots:
                if remaining <= 0:
                    break
                take = min(remaining, int(lot["quantity_on_hand"]))
                new_lot_qty = int(lot["quantity_on_hand"]) - take
                new_status = "depleted" if new_lot_qty == 0 else "active"
                db.execute(
                    inventory_lots.update()
                    .where(inventory_lots.c.id == lot["id"])
                    .values(quantity_on_hand=new_lot_qty, status=new_status, updated_at=now_utc())
                )
                allocations.append({"lot_id": lot["id"], "lot_code": lot["lot_code"], "qty_deducted": take})
                remaining -= take

            prepared_items.append(
                {
                    "product_code": pcode,
                    "product_name_snapshot": lead_lot["product_name"],
                    "category_code_snapshot": lead_lot["category_code"],
                    "unit_snapshot": lead_lot["unit"],
                    "qty": item.qty,
                    "original_price_snapshot": base_price,
                    "unit_price_snapshot": effective_price,
                    "line_total": line_total,
                    "allocations": allocations,
                }
            )

        # 3. Tính tiền trừ điểm & tổng thanh toán
        after_promo = max(0.0, subtotal - promo_discount)
        raw_points_discount = float(points_to_use * POINT_VALUE_VND)
        points_discount_amount = min(after_promo, raw_points_discount)
        total_amount = max(0.0, round(after_promo - points_discount_amount, 2))
        points_earned = int(total_amount // EARN_SPEND_PER_POINT) if loyalty_row else 0

        is_qr_or_bank = any(k in (req.payment_method or "").upper() for k in ("QR", "CHUYỂN KHOẢN", "CK", "VNPAY", "THẺ"))
        if req.payment_status in ("paid", "pending"):
            pay_status = req.payment_status
            inv_status = "completed" if pay_status == "paid" else "pending_payment"
        else:
            inv_status = "pending_payment" if is_qr_or_bank else "completed"
            pay_status = "pending" if is_qr_or_bank else "paid"

        inv_res = db.execute(
            invoices_tbl.insert().values(
                invoice_code=invoice_code,
                sales_channel=channel,
                status=inv_status,
                customer_code=customer_code,
                customer_name_snapshot=loyalty_row["customer_name"] if loyalty_row else req.customer_name,
                customer_phone_snapshot=loyalty_row["phone"] if loyalty_row else req.customer_phone,
                cashier_code=req.cashier_code,
                cashier_name_snapshot=req.cashier_name,
                delivery_address=req.delivery_address.strip() if req.delivery_address else None,
                shipping_carrier=req.shipping_carrier or ("WinMart Express" if channel == "online" else "Nhận tại quầy"),
                delivery_window=req.delivery_window or ("Giao nhanh 2-4 giờ" if channel == "online" else "Ngay tại quầy"),
                subtotal_amount=subtotal,
                promo_discount_amount=promo_discount,
                points_used=points_to_use,
                points_discount_amount=points_discount_amount,
                points_earned=points_earned,
                total_amount=total_amount,
                idempotency_key=req.idempotency_key.strip() if req.idempotency_key else None,
            )
        )
        invoice_id = inv_res.inserted_primary_key[0]

        for p_item in prepared_items:
            ii_res = db.execute(
                invoice_items_tbl.insert().values(
                    invoice_id=invoice_id,
                    product_code=p_item["product_code"],
                    product_name_snapshot=p_item["product_name_snapshot"],
                    category_code_snapshot=p_item["category_code_snapshot"],
                    unit_snapshot=p_item["unit_snapshot"],
                    qty=p_item["qty"],
                    original_price_snapshot=p_item["original_price_snapshot"],
                    unit_price_snapshot=p_item["unit_price_snapshot"],
                    line_total=p_item["line_total"],
                )
            )
            ii_id = ii_res.inserted_primary_key[0]
            for alloc in p_item["allocations"]:
                db.execute(
                    invoice_item_lots_tbl.insert().values(
                        invoice_id=invoice_id,
                        invoice_item_id=ii_id,
                        lot_id=alloc["lot_id"],
                        product_code=p_item["product_code"],
                        qty_deducted=alloc["qty_deducted"],
                    )
                )
                lot_info = db.execute(
                    select(inventory_lots).where(inventory_lots.c.id == alloc["lot_id"])
                ).mappings().first()
                lot_after = int(lot_info["quantity_on_hand"]) if lot_info else 0
                lot_before = lot_after + int(alloc["qty_deducted"])
                record_inventory_movement_tx(
                    db,
                    product_code=p_item["product_code"],
                    product_name=p_item["product_name_snapshot"],
                    movement_type="SALE",
                    qty_delta=-int(alloc["qty_deducted"]),
                    qty_before=lot_before,
                    qty_after=lot_after,
                    unit=p_item["unit_snapshot"],
                    lot_code=alloc["lot_code"],
                    expires_at=lot_info["expires_at"].isoformat() if lot_info else None,
                    location_from="Quầy trưng bày",
                    location_to=f"Khách hàng ({channel})",
                    reason=f"Xuất bán theo hóa đơn {invoice_code}",
                    ref_code=invoice_code,
                    actor_code=req.cashier_code,
                    actor_name=req.cashier_name,
                    actor_role="cashier",
                )

        # 4. Ghi nhận thanh toán & QR
        qr_info = build_qr_data(invoice_code, total_amount) if is_qr_or_bank else {}
        db.execute(
            invoice_payments_tbl.insert().values(
                invoice_id=invoice_id,
                payment_method=req.payment_method,
                payment_status=pay_status,
                amount=total_amount,
                bank_bin=qr_info.get("bank_bin"),
                bank_account=qr_info.get("bank_account"),
                bank_account_name=qr_info.get("bank_account_name"),
                transfer_content=qr_info.get("transfer_content"),
                qr_payload=qr_info.get("qr_payload"),
                qr_url=qr_info.get("qr_url"),
                paid_at=None if pay_status == "pending" else now_utc(),
            )
        )

        # 5. Cập nhật Sổ cái tích điểm với khóa phiên bản + khóa chống trừ trùng
        # Điểm thưởng (EARN) chỉ được cộng khi hóa đơn đã hoàn tất thanh toán (pay_status == 'paid')
        balance_after_tx = 0
        earned_credited_now = points_earned if pay_status == "paid" else 0
        if loyalty_row:
            old_bal = int(loyalty_row["points_balance"])
            old_life = int(loyalty_row["lifetime_points"])
            old_ver = int(loyalty_row["version"])
            new_bal = old_bal - points_to_use + earned_credited_now
            new_life = old_life + earned_credited_now

            upd_acc = db.execute(
                loyalty_accounts_tbl.update()
                .where(
                    loyalty_accounts_tbl.c.customer_code == customer_code,
                    loyalty_accounts_tbl.c.version == old_ver,
                    loyalty_accounts_tbl.c.points_balance >= points_to_use,
                )
                .values(
                    points_balance=new_bal,
                    lifetime_points=new_life,
                    tier=_resolve_tier(new_life),
                    version=old_ver + 1,
                    updated_at=now_utc(),
                )
            )
            if upd_acc.rowcount == 0:
                raise HTTPException(
                    status_code=409,
                    detail="Xung đột trừ điểm đồng thời hoặc số dư điểm không đủ — giao dịch đã được hoàn tác.",
                )

            if points_to_use > 0:
                db.execute(
                    loyalty_transactions_tbl.insert().values(
                        customer_code=customer_code,
                        invoice_code=invoice_code,
                        tx_type="REDEEM",
                        points_delta=-points_to_use,
                        vnd_equivalent=-points_discount_amount,
                        balance_after=old_bal - points_to_use,
                        idempotency_key=f"REDEEM:{invoice_code}",
                        note=f"Trừ {points_to_use} điểm vào hóa đơn {invoice_code}",
                    )
                )

            if earned_credited_now > 0:
                db.execute(
                    loyalty_transactions_tbl.insert().values(
                        customer_code=customer_code,
                        invoice_code=invoice_code,
                        tx_type="EARN",
                        points_delta=earned_credited_now,
                        vnd_equivalent=0,
                        balance_after=new_bal,
                        idempotency_key=f"EARN:{invoice_code}",
                        note=f"Tích lũy +{earned_credited_now} điểm từ hóa đơn {invoice_code}",
                    )
                )
            balance_after_tx = new_bal

        snapshot = {
            "invoice_id": invoice_id,
            "invoice_code": invoice_code,
            "sales_channel": channel,
            "status": inv_status,
            "customer_code": customer_code,
            "customer_name_snapshot": loyalty_row["customer_name"] if loyalty_row else req.customer_name,
            "delivery_address": req.delivery_address.strip() if req.delivery_address else None,
            "shipping_carrier": req.shipping_carrier or ("WinMart Express" if channel == "online" else "Nhận tại quầy"),
            "delivery_window": req.delivery_window or ("Giao nhanh 2-4 giờ" if channel == "online" else "Ngay tại quầy"),
            "subtotal_amount": subtotal,
            "promo_discount_amount": promo_discount,
            "points_used": points_to_use,
            "points_discount_amount": points_discount_amount,
            "points_earned": points_earned,
            "points_balance_after": balance_after_tx,
            "total_amount": total_amount,
            "idempotency_key": req.idempotency_key.strip() if req.idempotency_key else None,
            "items": prepared_items,
            "payment": {
                "payment_method": req.payment_method,
                "payment_status": pay_status,
                "amount": total_amount,
                **qr_info,
            },
        }
        _sync_legacy_pg_checkout(db, snapshot, req.cashier_code, customer_code)

        db.commit()
        return snapshot
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=f"Khóa chống trừ trùng / mã hóa đơn đã tồn tại: {exc}")
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Lỗi giao dịch tạo hóa đơn: {exc}")


def cancel_invoice_atomic_tx(db: Session, invoice_code: str, reason: str = "Hủy đơn hàng") -> Dict[str, Any]:
    target = invoice_code.strip()
    is_pg = db.get_bind().dialect.name == "postgresql"
    today = date.today()

    try:
        stmt_inv = select(invoices_tbl).where(invoices_tbl.c.invoice_code == target)
        if is_pg:
            stmt_inv = stmt_inv.with_for_update()
        inv = db.execute(stmt_inv).mappings().first()
        if not inv:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy hóa đơn {target}.")
        if inv["status"] == "cancelled":
            raise HTTPException(status_code=400, detail=f"Hóa đơn {target} đã được hủy trước đó.")

        inv_id = inv["id"]

        # 1. Hoàn trả tồn kho về đúng từng lô đã xuất (FEFO inverse)
        lot_allocs = db.execute(
            select(invoice_item_lots_tbl).where(invoice_item_lots_tbl.c.invoice_id == inv_id)
        ).mappings().all()

        restored_lots = 0
        for alloc in lot_allocs:
            lot = db.execute(
                select(inventory_lots).where(inventory_lots.c.id == alloc["lot_id"])
            ).mappings().first()
            if lot:
                old_qty = int(lot["quantity_on_hand"])
                new_qty = old_qty + int(alloc["qty_deducted"])
                new_status = "expired" if lot["expires_at"] < today else "active"
                db.execute(
                    inventory_lots.update()
                    .where(inventory_lots.c.id == lot["id"])
                    .values(quantity_on_hand=new_qty, status=new_status, updated_at=now_utc())
                )
                record_inventory_movement_tx(
                    db,
                    product_code=lot["product_code"],
                    product_name=lot["product_name"],
                    movement_type="SALE_RETURN",
                    qty_delta=int(alloc["qty_deducted"]),
                    qty_before=old_qty,
                    qty_after=new_qty,
                    unit=lot["unit"],
                    lot_code=lot["lot_code"],
                    expires_at=lot["expires_at"].isoformat(),
                    location_from="Khách hàng / Hủy đơn",
                    location_to="Kho lưu trữ",
                    reason=f"Hoàn tồn do hủy hóa đơn {target}: {reason.strip()}",
                    ref_code=target,
                    actor_code="MANAGER",
                    actor_name="Hệ thống hoàn tồn",
                    actor_role="manager",
                )
                restored_lots += 1

        # 2. Hoàn điểm đã tiêu & thu hồi điểm đã cộng từ hóa đơn bị hủy
        customer_code = inv["customer_code"]
        pts_used = int(inv["points_used"] or 0)
        pts_earned = int(inv["points_earned"] or 0)
        new_balance = None

        if customer_code and (pts_used > 0 or pts_earned > 0):
            stmt_acc = select(loyalty_accounts_tbl).where(loyalty_accounts_tbl.c.customer_code == customer_code)
            if is_pg:
                stmt_acc = stmt_acc.with_for_update()
            acc = db.execute(stmt_acc).mappings().first()
            if acc:
                old_bal = int(acc["points_balance"])
                old_life = int(acc["lifetime_points"])
                old_ver = int(acc["version"])
                after_refund = old_bal + pts_used
                if pts_used > 0:
                    db.execute(
                        loyalty_transactions_tbl.insert().values(
                            customer_code=customer_code,
                            invoice_code=target,
                            tx_type="REFUND",
                            points_delta=pts_used,
                            vnd_equivalent=float(inv["points_discount_amount"] or 0),
                            balance_after=after_refund,
                            idempotency_key=f"REFUND:{target}",
                            note=f"Hoàn +{pts_used} điểm do hủy đơn {target}",
                        )
                    )
                clawback = min(after_refund, pts_earned)
                new_balance = max(0, after_refund - clawback)
                if clawback > 0:
                    db.execute(
                        loyalty_transactions_tbl.insert().values(
                            customer_code=customer_code,
                            invoice_code=target,
                            tx_type="CLAWBACK",
                            points_delta=-clawback,
                            vnd_equivalent=0,
                            balance_after=new_balance,
                            idempotency_key=f"CLAWBACK:{target}",
                            note=f"Thu hồi -{clawback} điểm tích lũy do hủy đơn {target}",
                        )
                    )
                new_life = max(0, old_life - pts_earned)
                db.execute(
                    loyalty_accounts_tbl.update()
                    .where(loyalty_accounts_tbl.c.customer_code == customer_code, loyalty_accounts_tbl.c.version == old_ver)
                    .values(
                        points_balance=new_balance,
                        lifetime_points=new_life,
                        tier=_resolve_tier(new_life),
                        version=old_ver + 1,
                        updated_at=now_utc(),
                    )
                )

        # 3. Đánh dấu hoàn tiền và hủy hóa đơn
        db.execute(
            invoice_payments_tbl.update()
            .where(invoice_payments_tbl.c.invoice_id == inv_id)
            .values(payment_status="refunded")
        )
        db.execute(
            invoices_tbl.update()
            .where(invoices_tbl.c.id == inv_id)
            .values(status="cancelled", cancelled_at=now_utc(), cancel_reason=reason.strip())
        )

        # Đồng bộ hủy sang bảng lõi HOADON / SANPHAM / KHACHHANG nếu có
        try:
            with db.begin_nested():
                db.execute(
                    text("UPDATE HOADON SET TrangThaiThanhToan = 'Đã hủy' WHERE MaHD = :ma_hd"),
                    {"ma_hd": target},
                )
                gom_items = db.execute(
                    text("SELECT MaSP, SoLuong FROM GOM WHERE MaHD = :ma_hd"),
                    {"ma_hd": target},
                ).fetchall()
                for g in gom_items:
                    db.execute(
                        text("UPDATE SANPHAM SET SoLuongTonKho = SoLuongTonKho + :sl WHERE MaSP = :sp"),
                        {"sl": int(g[1] or 0), "sp": g[0]},
                    )
                if customer_code and new_balance is not None:
                    db.execute(
                        text("UPDATE KHACHHANG SET DiemTichLuy = :diem WHERE MaKH = :kh"),
                        {"diem": new_balance, "kh": customer_code},
                    )
        except Exception:
            pass

        db.commit()
        return {
            "message": f"Đã hủy hóa đơn {target}, hoàn trả {restored_lots} lô kho và cập nhật sổ cái điểm.",
            "invoice_code": target,
            "status": "cancelled",
            "points_refunded": pts_used,
            "points_clawed_back": pts_earned,
            "points_balance_after": new_balance,
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=f"Giao dịch hủy hóa đơn bị trùng lặp: {exc}")
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Lỗi hủy hóa đơn: {exc}")


def confirm_invoice_payment_tx(db: Session, invoice_code: str) -> Dict[str, Any]:
    target = invoice_code.strip()
    now = now_utc()
    credited_pts = 0
    latest_balance = None
    try:
        inv = db.execute(select(invoices_tbl).where(invoices_tbl.c.invoice_code == target)).mappings().first()
        if inv:
            if inv["status"] == "cancelled":
                raise HTTPException(status_code=400, detail=f"Hóa đơn {target} đã hủy, không thể xác nhận thanh toán.")
            was_pending = inv["status"] != "completed"
            db.execute(
                invoices_tbl.update()
                .where(invoices_tbl.c.id == inv["id"])
                .values(status="completed")
            )
            db.execute(
                invoice_payments_tbl.update()
                .where(invoice_payments_tbl.c.invoice_id == inv["id"])
                .values(payment_status="paid", paid_at=now)
            )
            pts_earn = int(inv["points_earned"] or 0)
            cust_code = inv["customer_code"]
            if was_pending and cust_code and pts_earn > 0:
                already_earned = db.execute(
                    select(loyalty_transactions_tbl.c.id).where(
                        loyalty_transactions_tbl.c.idempotency_key.in_([f"EARN:{target}", f"POS-EARN:{target}"])
                    )
                ).first()
                if not already_earned:
                    acc = db.execute(
                        select(loyalty_accounts_tbl).where(loyalty_accounts_tbl.c.customer_code == cust_code)
                    ).mappings().first()
                    if not acc:
                        kh_row = db.execute(
                            text("SELECT TenKH, DiemTichLuy FROM KHACHHANG WHERE MaKH = :kh"),
                            {"kh": cust_code},
                        ).mappings().first()
                        cur_bal = int((dict(kh_row).get("DiemTichLuy") or 0)) if kh_row else 0
                        ten_kh = str((dict(kh_row).get("TenKH") or cust_code)) if kh_row else cust_code
                        new_bal = cur_bal + pts_earn
                        new_life = new_bal
                        db.execute(
                            loyalty_accounts_tbl.insert().values(
                                customer_code=cust_code,
                                customer_name=ten_kh,
                                phone=cust_code,
                                points_balance=new_bal,
                                lifetime_points=new_life,
                                tier=_resolve_tier(new_life),
                                version=1,
                                updated_at=now,
                            )
                        )
                    else:
                        new_bal = int(acc["points_balance"] or 0) + pts_earn
                        new_life = int(acc["lifetime_points"] or 0) + pts_earn
                        db.execute(
                            loyalty_accounts_tbl.update()
                            .where(loyalty_accounts_tbl.c.customer_code == cust_code)
                            .values(
                                points_balance=new_bal,
                                lifetime_points=new_life,
                                tier=_resolve_tier(new_life),
                                version=int(acc["version"] or 0) + 1,
                                updated_at=now,
                            )
                        )
                    db.execute(
                        loyalty_transactions_tbl.insert().values(
                            customer_code=cust_code,
                            invoice_code=target,
                            tx_type="EARN",
                            points_delta=pts_earn,
                            vnd_equivalent=0,
                            balance_after=new_bal,
                            idempotency_key=f"EARN:{target}",
                            note=f"Cộng +{pts_earn} điểm khi xác nhận thanh toán đơn {target}",
                        )
                    )
                    credited_pts = pts_earn
                    latest_balance = new_bal
        legacy_updated = 0
        try:
            with db.begin_nested():
                hd_prev = db.execute(
                    text("SELECT MaKH, DiemCong, TrangThaiThanhToan FROM HOADON WHERE MaHD = :ma_hd"),
                    {"ma_hd": target},
                ).mappings().first()
                res_hd = db.execute(
                    text("""
                        UPDATE HOADON
                        SET TrangThaiThanhToan = 'Đã thanh toán'
                        WHERE MaHD = :ma_hd AND COALESCE(TrangThaiThanhToan, '') != 'Đã hủy'
                    """),
                    {"ma_hd": target},
                )
                legacy_updated = int(res_hd.rowcount or 0)
                if hd_prev:
                    prev_st = str(hd_prev.get("TrangThaiThanhToan") or hd_prev.get("trangthaithanhtoan") or "").lower()
                    legacy_kh = hd_prev.get("MaKH") or hd_prev.get("makh")
                    legacy_earn = int(hd_prev.get("DiemCong") or hd_prev.get("diemcong") or 0)
                    if legacy_kh and latest_balance is not None:
                        db.execute(
                            text("UPDATE KHACHHANG SET DiemTichLuy = :bal WHERE MaKH = :kh"),
                            {"bal": latest_balance, "kh": legacy_kh},
                        )
                    elif "chờ" in prev_st and legacy_kh and legacy_earn > 0:
                        db.execute(
                            text("UPDATE KHACHHANG SET DiemTichLuy = DiemTichLuy + :pts WHERE MaKH = :kh"),
                            {"pts": legacy_earn, "kh": legacy_kh},
                        )
                        credited_pts = legacy_earn
                        bal_row = db.execute(
                            text("SELECT DiemTichLuy FROM KHACHHANG WHERE MaKH = :kh"),
                            {"kh": legacy_kh},
                        ).scalar()
                        latest_balance = int(bal_row or 0)
        except Exception:
            pass
        if not inv and legacy_updated == 0:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy hóa đơn {target}.")
        db.commit()
        return {
            "message": f"Đã xác nhận thanh toán cho hóa đơn #{target}.",
            "MaHD": target,
            "TrangThaiThanhToan": "Đã thanh toán",
            "DiemCong": credited_pts,
            "DiemConLai": latest_balance,
            "paid_at": now.isoformat(),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Lỗi xác nhận thanh toán: {exc}")


def get_invoice_snapshot(db: Session, invoice_code: str) -> Dict[str, Any]:
    inv = db.execute(select(invoices_tbl).where(invoices_tbl.c.invoice_code == invoice_code)).mappings().first()
    if not inv:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy hóa đơn {invoice_code}.")
    items = db.execute(select(invoice_items_tbl).where(invoice_items_tbl.c.invoice_id == inv["id"])).mappings().all()
    pay = db.execute(select(invoice_payments_tbl).where(invoice_payments_tbl.c.invoice_id == inv["id"])).mappings().first()
    return {
        **dict(inv),
        "subtotal_amount": float(inv["subtotal_amount"]),
        "promo_discount_amount": float(inv["promo_discount_amount"]),
        "points_discount_amount": float(inv["points_discount_amount"]),
        "total_amount": float(inv["total_amount"]),
        "items": [
            {
                **dict(it),
                "original_price_snapshot": float(it["original_price_snapshot"]),
                "unit_price_snapshot": float(it["unit_price_snapshot"]),
                "line_total": float(it["line_total"]),
            }
            for it in items
        ],
        "payment": {
            **dict(pay),
            "amount": float(pay["amount"]),
        }
        if pay
        else None,
    }


def get_revenue_charts_summary(db: Session) -> Dict[str, Any]:
    all_invs = db.execute(select(invoices_tbl).order_by(invoices_tbl.c.created_at.desc())).mappings().all()
    daily_map: Dict[str, Dict[str, Any]] = {}
    channel_map: Dict[str, Dict[str, Any]] = {}

    completed_count = 0
    cancelled_count = 0
    net_revenue = 0.0
    cancelled_amount = 0.0

    for inv in all_invs:
        day_str = inv["created_at"].strftime("%Y-%m-%d") if hasattr(inv["created_at"], "strftime") else str(inv["created_at"])[:10]
        if day_str not in daily_map:
            daily_map[day_str] = {
                "day": day_str,
                "revenue": 0.0,
                "completed_orders": 0,
                "cancelled_orders": 0,
                "cancelled_amount": 0.0,
                "avg_order_value": 0.0,
            }
        amt = float(inv["total_amount"] or 0)
        ch = inv["sales_channel"] or "in_store"
        if ch not in channel_map:
            channel_map[ch] = {"sales_channel": ch, "orders": 0, "revenue": 0.0, "cancelled_orders": 0}

        if inv["status"] == "cancelled":
            cancelled_count += 1
            cancelled_amount += amt
            daily_map[day_str]["cancelled_orders"] += 1
            daily_map[day_str]["cancelled_amount"] += amt
            channel_map[ch]["cancelled_orders"] += 1
        else:
            completed_count += 1
            net_revenue += amt
            daily_map[day_str]["completed_orders"] += 1
            daily_map[day_str]["revenue"] += amt
            channel_map[ch]["orders"] += 1
            channel_map[ch]["revenue"] += amt

    daily_list = []
    for row in sorted(daily_map.values(), key=lambda x: x["day"], reverse=True)[:14]:
        row["avg_order_value"] = round(row["revenue"] / row["completed_orders"], 0) if row["completed_orders"] > 0 else 0
        daily_list.append(row)

    cat_rows = db.execute(
        select(
            invoice_items_tbl.c.category_code_snapshot.label("category_code"),
            func.coalesce(category_inventory_configs.c.category_name, invoice_items_tbl.c.category_code_snapshot).label("category_name"),
            func.sum(invoice_items_tbl.c.qty).label("qty_sold"),
            func.sum(invoice_items_tbl.c.line_total).label("revenue"),
        )
        .select_from(
            invoice_items_tbl.join(invoices_tbl, invoices_tbl.c.id == invoice_items_tbl.c.invoice_id)
            .outerjoin(category_inventory_configs, category_inventory_configs.c.category_code == invoice_items_tbl.c.category_code_snapshot)
        )
        .where(invoices_tbl.c.status != "cancelled")
        .group_by(invoice_items_tbl.c.category_code_snapshot, category_inventory_configs.c.category_name)
        .order_by(func.sum(invoice_items_tbl.c.line_total).desc())
    ).mappings().all()

    total_orders = completed_count + cancelled_count
    avg_order_value = round(net_revenue / completed_count, 0) if completed_count > 0 else 0
    cancel_rate = round((cancelled_count / total_orders) * 100, 1) if total_orders > 0 else 0.0

    return {
        "kpis": {
            "net_revenue": net_revenue,
            "completed_orders": completed_count,
            "cancelled_orders": cancelled_count,
            "cancelled_amount": cancelled_amount,
            "avg_order_value": avg_order_value,
            "return_cancel_rate": cancel_rate,
        },
        "daily": daily_list,
        "by_channel": list(channel_map.values()),
        "by_category": [
            {
                "category_code": r["category_code"],
                "category_name": r["category_name"],
                "qty_sold": int(r["qty_sold"] or 0),
                "revenue": float(r["revenue"] or 0),
            }
            for r in cat_rows
        ],
    }


# ---------------------------------------------------------------------------
# FASTAPI ROUTER (/api/retail/*)
# ---------------------------------------------------------------------------

def create_retail_router(get_db_dep) -> APIRouter:
    router = APIRouter(prefix="/api/retail", tags=["Retail Core"])

    @router.post("/seed")
    def api_seed_retail(db: Session = Depends(get_db_dep)):
        return seed_retail_core_data(db)

    @router.get("/lots")
    def api_list_lots(product_code: Optional[str] = None, category_code: Optional[str] = None, db: Session = Depends(get_db_dep)):
        ensure_retail_core_schema(db.get_bind())
        stmt = select(inventory_lots).order_by(inventory_lots.c.expires_at.asc(), inventory_lots.c.id.asc())
        if product_code:
            stmt = stmt.where(inventory_lots.c.product_code == product_code.strip())
        if category_code:
            stmt = stmt.where(inventory_lots.c.category_code == category_code.strip())
        rows = db.execute(stmt).mappings().all()
        if not rows:
            seed_retail_core_data(db)
            rows = db.execute(stmt).mappings().all()
        return [
            {
                **dict(r),
                "cost_price": float(r["cost_price"]),
                "sale_price": float(r["sale_price"]),
                "received_at": r["received_at"].isoformat() if r["received_at"] else None,
                "expires_at": r["expires_at"].isoformat() if r["expires_at"] else None,
            }
            for r in rows
        ]

    @router.get("/category-configs")
    def api_category_configs(db: Session = Depends(get_db_dep)):
        ensure_retail_core_schema(db.get_bind())
        rows = db.execute(select(category_inventory_configs).order_by(category_inventory_configs.c.category_code)).mappings().all()
        if not rows:
            seed_retail_core_data(db)
            rows = db.execute(select(category_inventory_configs).order_by(category_inventory_configs.c.category_code)).mappings().all()
        return [dict(r) for r in rows]

    @router.post("/lots/bulk-update")
    def api_bulk_update_lots(
        req: BulkLotStockExpiryRequest,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db_dep),
    ):
        require_optional_roles(
            authorization,
            ("manager", "warehouse"),
            "Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới được cập nhật lô hàng loạt.",
        )
        ensure_retail_core_schema(db.get_bind())
        return bulk_update_category_lots_tx(db, req)

    @router.get("/movements")
    def api_list_movements(
        product_code: Optional[str] = None,
        movement_type: Optional[str] = None,
        limit: int = 120,
        db: Session = Depends(get_db_dep),
    ):
        ensure_retail_core_schema(db.get_bind())
        stmt = select(inventory_movements_tbl).order_by(inventory_movements_tbl.c.id.desc()).limit(min(500, max(1, limit)))
        if product_code and product_code.strip():
            stmt = stmt.where(inventory_movements_tbl.c.product_code == product_code.strip())
        if movement_type and movement_type.strip() and movement_type.strip().upper() != "ALL":
            stmt = stmt.where(inventory_movements_tbl.c.movement_type == movement_type.strip().upper())
        rows = db.execute(stmt).mappings().all()
        return [
            {
                **dict(r),
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
            }
            for r in rows
        ]

    @router.post("/movements")
    def api_create_movement(
        req: StockMovementInput,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db_dep),
    ):
        require_optional_roles(
            authorization,
            ("manager", "warehouse"),
            "Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới được ghi nhận biến động kho.",
        )
        return adjust_or_stocktake_tx(db, req)

    @router.post("/pricing/bulk")
    def api_bulk_pricing(
        req: BulkScopedPriceRequest,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db_dep),
    ):
        require_optional_roles(
            authorization,
            ("manager",),
            "Chỉ Cửa hàng trưởng mới được điều chỉnh giá bán hàng loạt.",
        )
        ensure_retail_core_schema(db.get_bind())
        return bulk_update_scoped_price_tx(db, req)

    @router.get("/pricing/history")
    def api_price_history(product_code: Optional[str] = None, db: Session = Depends(get_db_dep)):
        ensure_retail_core_schema(db.get_bind())
        stmt = select(price_change_history_tbl).order_by(price_change_history_tbl.c.changed_at.desc(), price_change_history_tbl.c.id.desc()).limit(50)
        if product_code:
            stmt = stmt.where(price_change_history_tbl.c.product_code == product_code.strip())
        rows = db.execute(stmt).mappings().all()
        return [
            {**dict(r), "old_price": float(r["old_price"]), "new_price": float(r["new_price"])}
            for r in rows
        ]

    @router.post("/promotions")
    def api_create_scoped_promotion(
        req: ScopedPromotionCreate,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db_dep),
    ):
        require_optional_roles(
            authorization,
            ("manager",),
            "Chỉ Cửa hàng trưởng mới được tạo chương trình khuyến mãi.",
        )
        ensure_retail_core_schema(db.get_bind())
        return create_scoped_promotion_tx(db, req)

    @router.get("/loyalty/{customer_code}/ledger")
    def api_loyalty_ledger(
        customer_code: str,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db_dep),
    ):
        claims = require_roles_with_claims(
            authorization,
            ("manager", "cashier", "customer"),
            "Vui lòng đăng nhập bằng tài khoản hợp lệ để xem sổ cái điểm hội viên.",
        )
        target_code = customer_code.strip()
        if claims.get("role") == "customer" and str(claims.get("ma_nv") or "").strip() != target_code:
            raise HTTPException(status_code=403, detail="Không thể xem sổ cái điểm của khách hàng khác.")
        ensure_retail_core_schema(db.get_bind())
        acc = db.execute(select(loyalty_accounts_tbl).where(loyalty_accounts_tbl.c.customer_code == target_code)).mappings().first()
        if not acc:
            raise HTTPException(status_code=404, detail="Không tìm thấy sổ cái hội viên.")
        txs = db.execute(
            select(loyalty_transactions_tbl)
            .where(loyalty_transactions_tbl.c.customer_code == customer_code.strip())
            .order_by(loyalty_transactions_tbl.c.id.desc())
            .limit(40)
        ).mappings().all()
        return {
            "account": dict(acc),
            "transactions": [{**dict(t), "vnd_equivalent": float(t["vnd_equivalent"])} for t in txs],
        }

    @router.post("/invoices")
    def api_create_invoice(
        req: CreateInvoiceInput,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db_dep),
    ):
        require_roles(
            authorization,
            ("manager", "cashier", "customer"),
            "Vui lòng đăng nhập để lập hóa đơn giao dịch.",
        )
        ensure_retail_core_schema(db.get_bind())
        return create_invoice_atomic_tx(db, req)

    @router.get("/invoices/{invoice_code}")
    def api_get_invoice(invoice_code: str, db: Session = Depends(get_db_dep)):
        ensure_retail_core_schema(db.get_bind())
        return get_invoice_snapshot(db, invoice_code)

    @router.post("/invoices/{invoice_code}/cancel")
    def api_cancel_invoice(
        invoice_code: str,
        req: CancelInvoiceInput,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db_dep),
    ):
        require_optional_roles(
            authorization,
            ("manager",),
            "Chỉ Cửa hàng trưởng mới có quyền hủy/xóa hóa đơn đã thanh toán.",
        )
        ensure_retail_core_schema(db.get_bind())
        return cancel_invoice_atomic_tx(db, invoice_code, req.reason)

    @router.get("/reports/charts")
    def api_revenue_charts(
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db_dep),
    ):
        require_optional_roles(
            authorization,
            ("manager",),
            "Báo cáo doanh thu tổng chỉ dành cho Cửa hàng trưởng.",
        )
        ensure_retail_core_schema(db.get_bind())
        return get_revenue_charts_summary(db)

    return router
