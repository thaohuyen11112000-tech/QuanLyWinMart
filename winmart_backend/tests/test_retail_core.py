from datetime import date, timedelta
from pathlib import Path
import sys

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from retail_core import (  # noqa: E402
    BulkLotStockExpiryRequest,
    BulkScopedPriceRequest,
    CheckoutItemInput,
    CreateInvoiceInput,
    ScopeInput,
    ScopedPromotionCreate,
    StockMovementInput,
    adjust_or_stocktake_tx,
    bulk_update_category_lots_tx,
    bulk_update_scoped_price_tx,
    cancel_invoice_atomic_tx,
    confirm_invoice_payment_tx,
    create_invoice_atomic_tx,
    create_scoped_promotion_tx,
    enable_sqlite_fk,
    ensure_retail_core_schema,
    get_invoice_snapshot,
    get_revenue_charts_summary,
    inventory_lots,
    inventory_movements_tbl,
    invoices_tbl,
    loyalty_accounts_tbl,
    loyalty_transactions_tbl,
    price_change_history_tbl,
    seed_retail_core_data,
)


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    enable_sqlite_fk(engine)
    ensure_retail_core_schema(engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session = TestingSessionLocal()
    seed_retail_core_data(session, ref_date=date.today())
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


def test_fefo_deduction_across_multiple_lots(db_session):
    """Đơn 6 khay SP01 phải trừ hết 4 khay lô sắp hết hạn (LOT-SP01-A) trước, sau đó mới trừ 2 khay lô sau (LOT-SP01-B)."""
    inv = create_invoice_atomic_tx(
        db_session,
        CreateInvoiceInput(
            invoice_code="HD_FEFO_01",
            sales_channel="in_store",
            cashier_code="NV01",
            payment_method="Tiền mặt",
            items=[CheckoutItemInput(product_code="SP01", qty=6)],
        ),
    )
    assert inv["status"] == "completed"
    assert inv["sales_channel"] == "in_store"

    lot_a = db_session.execute(
        select(inventory_lots).where(inventory_lots.c.lot_code == "LOT-SP01-A")
    ).mappings().first()
    lot_b = db_session.execute(
        select(inventory_lots).where(inventory_lots.c.lot_code == "LOT-SP01-B")
    ).mappings().first()

    assert lot_a["quantity_on_hand"] == 0
    assert lot_a["status"] == "depleted"
    assert lot_b["quantity_on_hand"] == 8
    assert lot_b["status"] == "active"


def test_expired_lot_rejected_and_transaction_rolled_back(db_session):
    """Giỏ hàng có SP đã hết hạn (SP_EXP) phải bị từ chối và rollback cả các món hợp lệ (SP01) cùng giỏ."""
    with pytest.raises(HTTPException) as exc_info:
        create_invoice_atomic_tx(
            db_session,
            CreateInvoiceInput(
                invoice_code="HD_EXP_FAIL",
                sales_channel="in_store",
                customer_code="0905111222",
                points_to_use=50,
                items=[
                    CheckoutItemInput(product_code="SP01", qty=2),
                    CheckoutItemInput(product_code="SP_EXP", qty=1),
                ],
            ),
        )

    assert exc_info.value.status_code == 400
    assert "hết hạn" in exc_info.value.detail.lower()

    # Rollback kiểm chứng: SP01 vẫn nguyên 4 khay, điểm hội viên vẫn nguyên 250, không tạo hóa đơn
    lot_a = db_session.execute(
        select(inventory_lots).where(inventory_lots.c.lot_code == "LOT-SP01-A")
    ).mappings().first()
    acc = db_session.execute(
        select(loyalty_accounts_tbl).where(loyalty_accounts_tbl.c.customer_code == "0905111222")
    ).mappings().first()
    inv_row = db_session.execute(
        select(invoices_tbl).where(invoices_tbl.c.invoice_code == "HD_EXP_FAIL")
    ).first()

    assert lot_a["quantity_on_hand"] == 4
    assert acc["points_balance"] == 250
    assert inv_row is None


def test_insufficient_points_rejected_and_rolled_back(db_session):
    """Khách có 30 điểm nhưng yêu cầu trừ 50 điểm -> bị chặn và không bị trừ tồn kho."""
    with pytest.raises(HTTPException) as exc_info:
        create_invoice_atomic_tx(
            db_session,
            CreateInvoiceInput(
                invoice_code="HD_PTS_FAIL",
                sales_channel="in_store",
                customer_code="0912333444",
                points_to_use=50,
                items=[CheckoutItemInput(product_code="SP02", qty=1)],
            ),
        )

    assert exc_info.value.status_code == 400
    assert "không đủ" in exc_info.value.detail.lower()

    lot_sp02 = db_session.execute(
        select(inventory_lots).where(inventory_lots.c.lot_code == "LOT-SP02-A")
    ).mappings().first()
    acc = db_session.execute(
        select(loyalty_accounts_tbl).where(loyalty_accounts_tbl.c.customer_code == "0912333444")
    ).mappings().first()

    assert lot_sp02["quantity_on_hand"] == 20
    assert acc["points_balance"] == 30


def test_online_einvoice_qr_points_deduction_and_idempotency_lock(db_session):
    """Kiểm tra hóa đơn online snapshot (địa chỉ, ĐVVC, khung giờ, QR), trừ điểm, tích điểm và khóa chống trừ trùng."""
    payload = CreateInvoiceInput(
        invoice_code="HD_ONL_001",
        sales_channel="online",
        customer_code="0905111222",
        payment_method="Mã QR",
        delivery_address="12 Lê Lợi, TP Huế",
        shipping_carrier="WinMart Express",
        delivery_window="Khung 14:00 - 18:00",
        points_to_use=100,  # 100 điểm = 10.000đ
        idempotency_key="IDEM-REQ-001",
        items=[CheckoutItemInput(product_code="SP02", qty=2)],  # 2 * 145.000 = 290.000đ
    )

    first = create_invoice_atomic_tx(db_session, payload)
    assert first["sales_channel"] == "online"
    assert first["status"] == "pending_payment"
    assert first["delivery_address"] == "12 Lê Lợi, TP Huế"
    assert first["shipping_carrier"] == "WinMart Express"
    assert first["delivery_window"] == "Khung 14:00 - 18:00"
    assert first["subtotal_amount"] == 290000
    assert first["points_used"] == 100
    assert first["points_discount_amount"] == 10000
    assert first["total_amount"] == 280000
    assert first["points_earned"] == 28  # 280.000 // 10.000 (cộng sau khi xác nhận thanh toán)
    assert first["points_balance_after"] == 250 - 100  # 150 (trừ điểm dùng trước, chưa cộng điểm pending)
    assert "VIETQR|" in first["payment"]["qr_payload"]
    assert "WINMART HD_ONL_001" in first["payment"]["transfer_content"]

    # Gửi lặp lại cùng idempotency_key: không được trừ kho hay trừ điểm thêm lần 2
    duplicate = create_invoice_atomic_tx(db_session, payload)
    assert duplicate["invoice_code"] == "HD_ONL_001"

    acc_pending = db_session.execute(
        select(loyalty_accounts_tbl).where(loyalty_accounts_tbl.c.customer_code == "0905111222")
    ).mappings().first()
    assert acc_pending["points_balance"] == 150

    confirmed = confirm_invoice_payment_tx(db_session, "HD_ONL_001")
    assert confirmed["TrangThaiThanhToan"] == "Đã thanh toán"

    acc = db_session.execute(
        select(loyalty_accounts_tbl).where(loyalty_accounts_tbl.c.customer_code == "0905111222")
    ).mappings().first()
    lot_sp02 = db_session.execute(
        select(inventory_lots).where(inventory_lots.c.lot_code == "LOT-SP02-A")
    ).mappings().first()
    assert acc["points_balance"] == 178
    assert lot_sp02["quantity_on_hand"] == 18

    # Thử chèn giao dịch REDEEM trùng khóa hóa đơn trực tiếp -> DB unique constraint phải chặn
    with pytest.raises(IntegrityError):
        db_session.execute(
            loyalty_transactions_tbl.insert().values(
                customer_code="0905111222",
                invoice_code="HD_ONL_001",
                tx_type="REDEEM",
                points_delta=-100,
                vnd_equivalent=-10000,
                balance_after=78,
                idempotency_key="REDEEM:HD_ONL_001",
                note="Duplicate attempt",
            )
        )
        db_session.flush()
    db_session.rollback()


def test_cancel_invoice_restores_fefo_lots_and_refunds_points(db_session):
    """Hủy hóa đơn phải hoàn trả đúng tồn kho theo từng lô FEFO, hoàn điểm đã dùng, thu hồi điểm đã cộng và không cho hủy lần 2."""
    create_invoice_atomic_tx(
        db_session,
        CreateInvoiceInput(
            invoice_code="HD_CANCEL_01",
            sales_channel="in_store",
            customer_code="0905111222",
            payment_method="Tiền mặt",
            points_to_use=50,
            items=[CheckoutItemInput(product_code="SP01", qty=6)],  # 4 từ LOT-A, 2 từ LOT-B
        ),
    )

    cancel_res = cancel_invoice_atomic_tx(db_session, "HD_CANCEL_01", reason="Khách đổi ý tại quầy")
    assert cancel_res["status"] == "cancelled"
    assert cancel_res["points_refunded"] == 50
    assert cancel_res["points_balance_after"] == 250

    lot_a = db_session.execute(
        select(inventory_lots).where(inventory_lots.c.lot_code == "LOT-SP01-A")
    ).mappings().first()
    lot_b = db_session.execute(
        select(inventory_lots).where(inventory_lots.c.lot_code == "LOT-SP01-B")
    ).mappings().first()
    snap = get_invoice_snapshot(db_session, "HD_CANCEL_01")

    assert lot_a["quantity_on_hand"] == 4
    assert lot_a["status"] == "active"
    assert lot_b["quantity_on_hand"] == 10
    assert snap["status"] == "cancelled"
    assert snap["payment"]["payment_status"] == "refunded"

    # Không cho hủy trùng lần 2
    with pytest.raises(HTTPException) as exc_info:
        cancel_invoice_atomic_tx(db_session, "HD_CANCEL_01")
    assert exc_info.value.status_code == 400


def test_scoped_promotions_and_bulk_price_history(db_session):
    """Tạo khuyến mãi phạm vi brand_line & cập nhật giá hàng loạt theo category + kiểm tra lịch sử đổi giá."""
    today = date.today()
    create_scoped_promotion_tx(
        db_session,
        ScopedPromotionCreate(
            promotion_code="KM_MEAT_20",
            name="Giảm 20% dòng MeatDeli",
            discount_type="percent",
            discount_value=20,
            member_only=False,
            starts_at=(today - timedelta(days=1)).isoformat(),
            ends_at=(today + timedelta(days=10)).isoformat(),
            scopes=[ScopeInput(scope_type="brand_line", scope_value="MeatDeli")],
        ),
    )

    inv = create_invoice_atomic_tx(
        db_session,
        CreateInvoiceInput(
            invoice_code="HD_PROMO_01",
            sales_channel="in_store",
            payment_method="Tiền mặt",
            items=[CheckoutItemInput(product_code="SP01", qty=1)],
        ),
    )
    # 79.000 giảm 20% = 63.200đ
    assert inv["subtotal_amount"] == 79000
    assert inv["promo_discount_amount"] == 15800
    assert inv["total_amount"] == 63200

    # Cập nhật giá hàng loạt cho danh mục L02 (+10.000đ) và ghi nhận lịch sử đổi giá
    bulk_res = bulk_update_scoped_price_tx(
        db_session,
        BulkScopedPriceRequest(
            scope_type="category",
            scope_value="L02",
            price_mode="DELTA",
            price_value=10000,
            change_reason="Điều chỉnh giá nhóm đông lạnh Q1",
            changed_by="NV01",
        ),
    )
    assert bulk_res["updated_products"]["SP02"] == 155000

    hist = db_session.execute(
        select(price_change_history_tbl).where(price_change_history_tbl.c.product_code == "SP02")
    ).mappings().all()
    assert len(hist) == 1
    assert float(hist[0]["old_price"]) == 145000
    assert float(hist[0]["new_price"]) == 155000
    assert hist[0]["scope_type"] == "category"


def test_bulk_category_lots_and_revenue_charts_with_cancel(db_session):
    """Kiểm tra cập nhật tồn/HSD hàng loạt theo category và số liệu biểu đồ (doanh thu, số đơn, AOV, hoàn hủy)."""
    bulk_lots = bulk_update_category_lots_tx(
        db_session,
        BulkLotStockExpiryRequest(
            category_code="L02",
            stock_mode="DELTA",
            stock_value=5,
            expiry_mode="SHIFT_DAYS",
            expiry_value="30",
            min_stock_threshold=8,
            near_expiry_days=10,
        ),
    )
    assert bulk_lots["updated_lots"] >= 1

    lot_sp02 = db_session.execute(
        select(inventory_lots).where(inventory_lots.c.lot_code == "LOT-SP02-A")
    ).mappings().first()
    assert lot_sp02["quantity_on_hand"] == 25

    create_invoice_atomic_tx(
        db_session,
        CreateInvoiceInput(
            invoice_code="HD_CH_01",
            sales_channel="in_store",
            payment_method="Tiền mặt",
            items=[CheckoutItemInput(product_code="SP01", qty=2)],  # 158.000
        ),
    )
    create_invoice_atomic_tx(
        db_session,
        CreateInvoiceInput(
            invoice_code="HD_CH_02",
            sales_channel="online",
            delivery_address="Huế",
            payment_method="Tiền mặt",
            items=[CheckoutItemInput(product_code="SP02", qty=1)],  # 145.000
        ),
    )
    cancel_invoice_atomic_tx(db_session, "HD_CH_02", reason="Hoàn hủy test")

    charts = get_revenue_charts_summary(db_session)
    assert charts["kpis"]["completed_orders"] == 1
    assert charts["kpis"]["cancelled_orders"] == 1
    assert charts["kpis"]["net_revenue"] == 158000
    assert charts["kpis"]["cancelled_amount"] == 145000
    assert charts["kpis"]["avg_order_value"] == 158000
    assert charts["kpis"]["return_cancel_rate"] == 50.0


def test_inventory_movement_ledger_records_all_mutations(db_session):
    """Mọi thao tác bán, hủy, nhập (kèm quy đổi ĐVT), kiểm đếm, xuất hủy đều phải ghi nhận lịch sử biến động kho."""
    # 1. Bán hàng 5 đơn vị SP01 (4 ở LOT-SP01-A + 1 ở LOT-SP01-B)
    create_invoice_atomic_tx(
        db_session,
        CreateInvoiceInput(
            invoice_code="HD_MOV_01",
            sales_channel="in_store",
            cashier_code="NV02",
            cashier_name="Thảo Huyền",
            payment_method="Tiền mặt",
            items=[CheckoutItemInput(product_code="SP01", qty=5)],
        ),
    )

    # 2. Nhập lô mới 2 thùng x 6 khay = +12 khay SP01
    imp = adjust_or_stocktake_tx(
        db_session,
        StockMovementInput(
            product_code="SP01",
            movement_type="IMPORT",
            qty_delta=2,
            unit="Thùng 6 khay",
            unit_factor=6,
            lot_code="LOT-SP01-NEW",
            expires_at=(date.today() + timedelta(days=10)).isoformat(),
            location_from="NCC MeatDeli",
            location_to="Kho lạnh",
            reason="Nhập bổ sung theo thùng",
            actor_code="NV01",
            actor_name="Cửa hàng trưởng",
            actor_role="manager",
        ),
    )
    assert imp["qty_before"] == 9  # 14 - 5 = 9
    assert imp["qty_delta"] == 12
    assert imp["qty_after"] == 21

    # 3. Kiểm đếm thực tế đếm được 19 khay -> chênh lệch -2
    st = adjust_or_stocktake_tx(
        db_session,
        StockMovementInput(
            product_code="SP01",
            movement_type="STOCKTAKE",
            counted_qty=19,
            reason="Kiểm kê cuối ngày",
            actor_code="NV01",
            actor_name="Cửa hàng trưởng",
            actor_role="manager",
        ),
    )
    assert st["qty_before"] == 21
    assert st["qty_delta"] == -2
    assert st["qty_after"] == 19

    # 4. Chặn tồn kho âm khi xuất hủy vượt tồn
    with pytest.raises(HTTPException) as exc_info:
        adjust_or_stocktake_tx(
            db_session,
            StockMovementInput(
                product_code="SP01",
                movement_type="DISPOSE",
                qty_delta=50,
                reason="Hủy quá tồn test",
            ),
        )
    assert exc_info.value.status_code == 400

    movs = db_session.execute(
        select(inventory_movements_tbl)
        .where(inventory_movements_tbl.c.product_code == "SP01")
        .order_by(inventory_movements_tbl.c.id.asc())
    ).mappings().all()
    types = [m["movement_type"] for m in movs]
    assert "SALE" in types
    assert "IMPORT" in types
    assert "STOCKTAKE" in types
    assert sum(m["qty_delta"] for m in movs if m["movement_type"] == "IMPORT") == 12
    assert movs[-1]["qty_after"] == 19


def test_confirm_pending_qr_payment_transition(db_session):
    """Kiểm tra chuyển trạng thái Chờ thanh toán -> Đã thanh toán đồng bộ cho QR/Chuyển khoản."""
    pending = create_invoice_atomic_tx(
        db_session,
        CreateInvoiceInput(
            invoice_code="HD_QR_WAIT",
            sales_channel="in_store",
            customer_code="0905111222",
            payment_method="Chuyển khoản",
            items=[CheckoutItemInput(product_code="SP02", qty=1)],
        ),
    )
    assert pending["status"] == "pending_payment"
    assert pending["payment"]["payment_status"] == "pending"

    res = confirm_invoice_payment_tx(db_session, "HD_QR_WAIT")
    assert res["TrangThaiThanhToan"] == "Đã thanh toán"

    snap = get_invoice_snapshot(db_session, "HD_QR_WAIT")
    assert snap["status"] == "completed"
    assert snap["payment"]["payment_status"] == "paid"
    assert snap["payment"]["paid_at"] is not None
