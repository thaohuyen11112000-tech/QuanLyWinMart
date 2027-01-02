from datetime import date, timedelta
from pathlib import Path
import sys

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from auth_core import (  # noqa: E402
    DEFAULT_DEMO_PASSWORD,
    ensure_auth_schema,
    login_with_password,
)
from main_online import (  # noqa: E402
    CartItem,
    CategoryConfigUpdateRequest,
    CheckoutRequest,
    CloseShiftRequest,
    DisposeBatchItemRequest,
    DisposeBatchRequest,
    DisposeRequest,
    ImportBatchItemRequest,
    ImportBatchRequest,
    ImportRequest,
    ProductCreateRequest,
    ProductUpdateRequest,
    PromotionProductAttachRequest,
    StaffCreateRequest,
    SupplierUpsertRequest,
    attach_promotion_product,
    checkout,
    close_shift,
    create_dispose_batch,
    create_import_batch,
    create_product,
    create_staff,
    create_supplier,
    dispose_goods,
    get_customer,
    get_shift_expected_cash,
    get_staff,
    get_staff_monthly_revenue,
    get_summary,
    get_suppliers,
    get_warehouse_history,
    get_warehouse_products,
    import_goods,
    update_category_config,
    update_product,
    update_supplier,
)
from retail_core import (  # noqa: E402
    BulkScopedPriceRequest,
    CheckoutItemInput,
    CreateInvoiceInput,
    ScopeInput,
    ScopedPromotionCreate,
    bulk_update_scoped_price_tx,
    cancel_invoice_atomic_tx,
    create_invoice_atomic_tx,
    create_scoped_promotion_tx,
    enable_sqlite_fk,
    ensure_retail_core_schema,
    get_revenue_charts_summary,
    inventory_lots,
    inventory_movements_tbl,
    loyalty_accounts_tbl,
    price_change_history_tbl,
    resolve_effective_unit_price,
    seed_retail_core_data,
)


def _init_legacy_tables(engine):
    with engine.begin() as conn:
        conn.execute(text("""
            CREATE TABLE NHANVIEN (
                MaNV VARCHAR(10) PRIMARY KEY,
                HoTen VARCHAR(100) NOT NULL,
                NgaySinh DATE NOT NULL,
                SoCCCD VARCHAR(20) NOT NULL UNIQUE,
                SDT VARCHAR(15) NOT NULL,
                DiaChi VARCHAR(200),
                ChucVu VARCHAR(50) NOT NULL,
                SoTKNH VARCHAR(30),
                NgayBatDau DATE NOT NULL
            )
        """))
        conn.execute(text("""
            CREATE TABLE TAIKHOAN (
                MaTK VARCHAR(10) PRIMARY KEY,
                TenTK VARCHAR(50) NOT NULL UNIQUE,
                NgayLap DATE NOT NULL DEFAULT CURRENT_DATE,
                HopDongLaoDong VARCHAR(50) NOT NULL,
                MaNV VARCHAR(10) NOT NULL UNIQUE REFERENCES NHANVIEN(MaNV)
            )
        """))
        conn.execute(text("""
            CREATE TABLE CALAMVIEC (
                MaCa VARCHAR(10) PRIMARY KEY,
                TenCa VARCHAR(50) NOT NULL,
                NgayLamViec DATE NOT NULL DEFAULT CURRENT_DATE,
                TienKetDauCa NUMERIC(18,2) NOT NULL CHECK (TienKetDauCa >= 0),
                DoanhThuTienMatThucTe NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (DoanhThuTienMatThucTe >= 0),
                MaNV VARCHAR(10) NOT NULL REFERENCES NHANVIEN(MaNV)
            )
        """))
        conn.execute(text("""
            CREATE TABLE NHACUNGCAP (
                MaNCC VARCHAR(10) PRIMARY KEY,
                TenNCC VARCHAR(100) NOT NULL,
                DiaChiNCC VARCHAR(255) DEFAULT '',
                SoDT VARCHAR(20) DEFAULT '',
                Email VARCHAR(100) DEFAULT ''
            )
        """))
        conn.execute(text("""
            CREATE TABLE LOAISANPHAM (
                MaLoai VARCHAR(10) PRIMARY KEY,
                TenLoai VARCHAR(100) NOT NULL,
                NhomBaoQuan VARCHAR(50) NOT NULL,
                ApDungWinX INTEGER NOT NULL DEFAULT 1,
                NguongTonToiThieu INTEGER NOT NULL DEFAULT 15,
                SoNgayCanDate INTEGER NOT NULL DEFAULT 3
            )
        """))
        conn.execute(text("""
            CREATE TABLE SANPHAM (
                MaSP VARCHAR(10) PRIMARY KEY,
                TenSP VARCHAR(150) NOT NULL,
                MaVach VARCHAR(32),
                HSD DATE NOT NULL,
                GiaNhap NUMERIC(18,2) NOT NULL CHECK (GiaNhap >= 0),
                GiaBan NUMERIC(18,2) NOT NULL CHECK (GiaBan >= 0),
                DonVi VARCHAR(20) NOT NULL,
                SoLuongTonKho INTEGER NOT NULL DEFAULT 0 CHECK (SoLuongTonKho >= 0),
                TrangThai VARCHAR(30) NOT NULL DEFAULT 'Đang bán',
                MaNCC VARCHAR(10) NOT NULL REFERENCES NHACUNGCAP(MaNCC),
                MaLoai VARCHAR(10) NOT NULL REFERENCES LOAISANPHAM(MaLoai),
                CHECK (GiaBan >= GiaNhap)
            )
        """))
        conn.execute(text("""
            CREATE TABLE KHACHHANG (
                MaKH VARCHAR(15) PRIMARY KEY,
                TenKH VARCHAR(100) NOT NULL,
                DiemTichLuy INTEGER NOT NULL DEFAULT 0 CHECK (DiemTichLuy >= 0),
                MaNV VARCHAR(10)
            )
        """))
        conn.execute(text("""
            CREATE TABLE HOADON (
                MaHD VARCHAR(20) PRIMARY KEY,
                NgayTao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                HinhThucThanhToan VARCHAR(50) NOT NULL,
                TongTien NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (TongTien >= 0),
                SoTienGiamGia NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (SoTienGiamGia >= 0),
                MaKH VARCHAR(15),
                MaNV VARCHAR(10) NOT NULL,
                MaCa VARCHAR(10),
                MaChongTrung VARCHAR(120),
                KenhBanHang VARCHAR(30) NOT NULL DEFAULT 'Tại quầy',
                DiaChiGiaoHang TEXT,
                DonViVanChuyen VARCHAR(80),
                ThoiGianGiaoHang VARCHAR(80),
                TrangThaiThanhToan VARCHAR(40) NOT NULL DEFAULT 'Đã thanh toán',
                DiemSuDung INTEGER NOT NULL DEFAULT 0,
                TienGiamTuDiem NUMERIC(18,2) NOT NULL DEFAULT 0,
                DiemCong INTEGER NOT NULL DEFAULT 0
            )
        """))
        conn.execute(text("""
            CREATE TABLE GOM (
                MaHD VARCHAR(20) NOT NULL REFERENCES HOADON(MaHD),
                MaSP VARCHAR(10) NOT NULL REFERENCES SANPHAM(MaSP),
                SoLuong INTEGER NOT NULL CHECK (SoLuong > 0),
                DonGia NUMERIC(18,2) NOT NULL CHECK (DonGia >= 0),
                PRIMARY KEY (MaHD, MaSP)
            )
        """))
        conn.execute(text("""
            CREATE TABLE PHIEUNHAPHANG (
                MaPhieu VARCHAR(20) PRIMARY KEY,
                NgayGiao DATE NOT NULL DEFAULT CURRENT_DATE,
                TrangThaiKiemTra VARCHAR(50) NOT NULL,
                MaNCC VARCHAR(10) NOT NULL REFERENCES NHACUNGCAP(MaNCC)
            )
        """))
        conn.execute(text("""
            CREATE TABLE NHAP (
                MaPhieu VARCHAR(20) NOT NULL REFERENCES PHIEUNHAPHANG(MaPhieu),
                MaSP VARCHAR(10) NOT NULL REFERENCES SANPHAM(MaSP),
                SoLuongNhap INTEGER NOT NULL CHECK (SoLuongNhap > 0),
                DonGiaNhap NUMERIC(18,2) NOT NULL CHECK (DonGiaNhap >= 0),
                PRIMARY KEY (MaPhieu, MaSP)
            )
        """))
        conn.execute(text("""
            CREATE TABLE PHIEUHUYHANG (
                MaPhieuHuy VARCHAR(20) PRIMARY KEY,
                NgayHuy DATE NOT NULL DEFAULT CURRENT_DATE,
                LyDoHuy VARCHAR(255) NOT NULL,
                HinhThucXuLy VARCHAR(100) NOT NULL
            )
        """))
        conn.execute(text("""
            CREATE TABLE HUY (
                MaPhieuHuy VARCHAR(20) NOT NULL REFERENCES PHIEUHUYHANG(MaPhieuHuy),
                MaSP VARCHAR(10) NOT NULL REFERENCES SANPHAM(MaSP),
                SoLuongHuy INTEGER NOT NULL CHECK (SoLuongHuy > 0),
                PRIMARY KEY (MaPhieuHuy, MaSP)
            )
        """))
        conn.execute(text("""
            CREATE TABLE CTKHUYENMAI (
                MaKM VARCHAR(10) PRIMARY KEY,
                TenCTKM VARCHAR(150) NOT NULL,
                LoaiKM VARCHAR(50) NOT NULL,
                MucGiam NUMERIC(18,2) NOT NULL CHECK (MucGiam > 0),
                NgayBD DATE NOT NULL,
                NgayKT DATE NOT NULL,
                ChiHoiVien INTEGER NOT NULL DEFAULT 0
            )
        """))
        conn.execute(text("""
            CREATE TABLE APDUNG (
                MaSP VARCHAR(10) NOT NULL REFERENCES SANPHAM(MaSP),
                MaKM VARCHAR(10) NOT NULL REFERENCES CTKHUYENMAI(MaKM),
                GiaKM NUMERIC(18,2) NOT NULL CHECK (GiaKM >= 0),
                PRIMARY KEY (MaSP, MaKM)
            )
        """))

        today = date.today().isoformat()
        next_year = (date.today() + timedelta(days=180)).isoformat()
        conn.execute(text("""
            INSERT INTO NHANVIEN (MaNV, HoTen, NgaySinh, SoCCCD, SDT, DiaChi, ChucVu, SoTKNH, NgayBatDau) VALUES
            ('NV01', 'Nguyễn Văn An', '1990-05-12', '046090001122', '0905111221', '12 Lê Lợi', 'Cửa hàng trưởng', '190012345601', '2022-01-10'),
            ('NV02', 'Trần Thị Bình', '1996-08-20', '046196002233', '0905111222', '45 Hùng Vương', 'Thu ngân', '190012345602', '2023-03-15'),
            ('NV03', 'Lê Minh Cường', '1995-11-03', '046095003344', '0905111223', '78 Nguyễn Huệ', 'Nhân viên kho', '190012345603', '2023-05-01')
        """))
        conn.execute(text(f"""
            INSERT INTO TAIKHOAN (MaTK, TenTK, NgayLap, HopDongLaoDong, MaNV) VALUES
            ('TK01', 'an_nv01', '{today}', 'HĐ Không thời hạn', 'NV01'),
            ('TK02', 'binh_nv02', '{today}', 'HĐ 24 tháng', 'NV02'),
            ('TK03', 'cuong_nv03', '{today}', 'HĐ 24 tháng', 'NV03')
        """))
        conn.execute(text(f"""
            INSERT INTO CALAMVIEC (MaCa, TenCa, NgayLamViec, TienKetDauCa, DoanhThuTienMatThucTe, MaNV) VALUES
            ('CA01', 'Ca 1 (06:00 - 14:00)', '{today}', 2000000, 0, 'NV02')
        """))
        conn.execute(text("INSERT INTO NHACUNGCAP (MaNCC, TenNCC) VALUES ('NCC01', 'MEATDeli'), ('NCC02', 'WinEco')"))
        conn.execute(text("""
            INSERT INTO LOAISANPHAM VALUES
            ('L01', 'Thực phẩm tươi sống', 'Hàng mát', 1, 12, 3),
            ('L02', 'Hàng đông lạnh', 'Đông lạnh', 1, 10, 7)
        """))
        conn.execute(text(f"""
            INSERT INTO SANPHAM (MaSP, TenSP, MaVach, HSD, GiaNhap, GiaBan, DonVi, SoLuongTonKho, TrangThai, MaNCC, MaLoai) VALUES
            ('SP01', 'Thịt ba rọi MeatDeli', '893601100001', '{next_year}', 80000, 110000, 'Khay', 20, 'Đang bán', 'NCC01', 'L01'),
            ('SP02', 'Rau cải ngọt WinEco', '893601100002', '{next_year}', 10000, 18000, 'Gói', 15, 'Đang bán', 'NCC02', 'L02')
        """))
        conn.execute(text("INSERT INTO KHACHHANG VALUES ('0912345678', 'Lê Thị Khách', 120, 'NV02')"))
        conn.execute(text(f"""
            INSERT INTO CTKHUYENMAI VALUES ('KM01', 'Giảm giá cuối tuần', 'Giảm theo phần trăm', 10, '{today}', '{next_year}', 0)
        """))


@pytest.fixture()
def full_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    enable_sqlite_fk(engine)
    _init_legacy_tables(engine)
    ensure_retail_core_schema(engine)
    ensure_auth_schema(engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    seed_retail_core_data(db, ref_date=date.today())
    try:
        yield db
    finally:
        db.close()
        engine.dispose()


def test_tc01_tc02_login_roles_and_unique_constraints(full_db):
    # TC01: Dang nhap dung 3 vai tro tu tieu luan
    u_mgr = login_with_password(full_db, "an_nv01", DEFAULT_DEMO_PASSWORD)
    u_cash = login_with_password(full_db, "binh_nv02", DEFAULT_DEMO_PASSWORD)
    u_wh = login_with_password(full_db, "cuong_nv03", DEFAULT_DEMO_PASSWORD)

    assert u_mgr["HoTen"] == "Nguyễn Văn An" and u_mgr["role"] == "manager"
    assert u_cash["HoTen"] == "Trần Thị Bình" and u_cash["role"] == "cashier"
    assert u_wh["HoTen"] == "Lê Minh Cường" and u_wh["role"] == "warehouse"

    # TC02: Trung SoCCCD hoac trung TenTK bi chan
    with pytest.raises(HTTPException) as exc_cccd:
        create_staff(
            StaffCreateRequest(
                MaNV="NV99",
                HoTen="Nhân viên Trùng CCCD",
                NgaySinh="1999-01-01",
                SoCCCD="046090001122",
                SDT="0905999888",
                ChucVu="Thu ngân",
                NgayBatDau="2026-01-01",
                TenTK="new_nv99",
            ),
            authorization=f"Bearer {u_mgr['token']}",
            db=full_db,
        )
    assert exc_cccd.value.status_code == 400


def test_tc03_tc04_price_and_promotion_constraints(full_db):
    u_mgr = login_with_password(full_db, "an_nv01", DEFAULT_DEMO_PASSWORD)
    hdr = f"Bearer {u_mgr['token']}"

    # TC03: GiaBan < GiaNhap bi tu choi
    with pytest.raises(HTTPException) as exc_price:
        create_product(
            ProductCreateRequest(
                MaSP="SP88",
                TenSP="Sữa test giá sai",
                MaLoai="L01",
                MaNCC="NCC01",
                HSD=(date.today() + timedelta(days=30)).isoformat(),
                GiaNhap=50000,
                GiaBan=40000,
                DonVi="Hộp",
                SoLuongTonKho=10,
            ),
            authorization=hdr,
            db=full_db,
        )
    assert exc_price.value.status_code == 400

    # TC04: GiaKM >= GiaBan bi chan & rollback
    with pytest.raises(HTTPException) as exc_km:
        attach_promotion_product(
            "KM01",
            PromotionProductAttachRequest(MaSP="SP01", GiaKM=120000),
            authorization=hdr,
            db=full_db,
        )
    assert exc_km.value.status_code == 400


def test_tc05_tc06_tc07_tc08_tc09_tc11_pos_warehouse_and_thresholds(full_db):
    u_mgr = login_with_password(full_db, "an_nv01", DEFAULT_DEMO_PASSWORD)
    u_wh = login_with_password(full_db, "cuong_nv03", DEFAULT_DEMO_PASSWORD)
    u_cash = login_with_password(full_db, "binh_nv02", DEFAULT_DEMO_PASSWORD)

    # TC05: Ban hang POS tu dong tru ton kho + ghi BIENDONGKHO + gan MaCa
    res_ok = checkout(
        CheckoutRequest(
            MaNV="NV02",
            MaKH="0912345678",
            HinhThucThanhToan="Tiền mặt",
            TongTien=220000,
            SoTienGiamGia=0,
            DiemSuDung=10,
            MaChongTrung="TEST-POS-001",
            items=[CartItem(MaSP="SP01", SoLuong=2, DonGia=110000)],
        ),
        authorization=f"Bearer {u_cash['token']}",
        db=full_db,
    )
    assert res_ok["DiemConLai"] == 120 - 10 + 22

    qty_after_sale = full_db.execute(text("SELECT SoLuongTonKho FROM SANPHAM WHERE MaSP='SP01'")).scalar()
    assert qty_after_sale == 18

    # TC06: Ban vuot ton bi chan & rollback nguyen ven
    with pytest.raises(HTTPException):
        checkout(
            CheckoutRequest(
                MaNV="NV02",
                HinhThucThanhToan="Tiền mặt",
                TongTien=9900000,
                items=[CartItem(MaSP="SP01", SoLuong=999, DonGia=110000)],
            ),
            authorization=f"Bearer {u_cash['token']}",
            db=full_db,
        )
    assert full_db.execute(text("SELECT SoLuongTonKho FROM SANPHAM WHERE MaSP='SP01'")).scalar() == 18

    # TC07: Nhan vien kho nhap hang -> tang ton + cap nhat GiaNhap + log IMPORT
    import_goods(
        ImportRequest(MaNCC="NCC01", MaSP="SP01", SoLuongNhap=5, DonGiaNhap=85000),
        authorization=f"Bearer {u_wh['token']}",
        db=full_db,
    )
    sp01 = full_db.execute(text("SELECT SoLuongTonKho, GiaNhap FROM SANPHAM WHERE MaSP='SP01'")).mappings().first()
    assert sp01["SoLuongTonKho"] == 23 and float(sp01["GiaNhap"]) == 85000

    # TC08: Nhan vien kho xuat huy -> tru ton + log DISPOSE
    dispose_goods(
        DisposeRequest(MaSP="SP01", SoLuongHuy=3, LyDoHuy="Hư hỏng bao bì"),
        authorization=f"Bearer {u_wh['token']}",
        db=full_db,
    )
    assert full_db.execute(text("SELECT SoLuongTonKho FROM SANPHAM WHERE MaSP='SP01'")).scalar() == 20

    # TC09: Cau hinh nguong ton toi thieu rieng tung loai (CAUHINHKHO / LOAISANPHAM)
    update_category_config(
        "L02",
        CategoryConfigUpdateRequest(NguongTonToiThieu=18, SoNgayCanDate=5),
        authorization=f"Bearer {u_wh['token']}",
        db=full_db,
    )
    cfg = full_db.execute(text("SELECT NguongTonToiThieu, SoNgayCanDate FROM LOAISANPHAM WHERE MaLoai='L02'")).mappings().first()
    assert cfg["NguongTonToiThieu"] == 18 and cfg["SoNgayCanDate"] == 5

    # TC11: So bien dong kho ghi day du SALE, IMPORT, DISPOSE
    movs = full_db.execute(select(inventory_movements_tbl.c.movement_type)).scalars().all()
    assert "SALE" in movs and "IMPORT" in movs and "DISPOSE" in movs

    # Verify RBAC isolation on Cashier vs Warehouse vs Manager:
    # Cashier cannot view GiaNhap or edit selling price or view revenue report or staff list
    wh_for_cashier = get_warehouse_products(authorization=f"Bearer {u_cash['token']}", db=full_db)
    assert wh_for_cashier and wh_for_cashier[0]["GiaNhap"] is None

    with pytest.raises(HTTPException) as exc_cash_price:
        update_product(
            "SP01",
            ProductUpdateRequest(
                TenSP="Thịt ba rọi",
                MaLoai="L01",
                MaNCC="NCC01",
                HSD=(date.today() + timedelta(days=30)).isoformat(),
                GiaNhap=85000,
                GiaBan=150000,
                DonVi="Khay",
                SoLuongTonKho=20,
            ),
            authorization=f"Bearer {u_cash['token']}",
            db=full_db,
        )
    assert exc_cash_price.value.status_code == 403

    # Warehouse can adjust stock/HSD via update_product, but cannot alter GiaBan
    with pytest.raises(HTTPException) as exc_wh_price:
        update_product(
            "SP01",
            ProductUpdateRequest(
                TenSP="Thịt ba rọi",
                MaLoai="L01",
                MaNCC="NCC01",
                HSD=(date.today() + timedelta(days=30)).isoformat(),
                GiaNhap=85000,
                GiaBan=140000,
                DonVi="Khay",
                SoLuongTonKho=20,
            ),
            authorization=f"Bearer {u_wh['token']}",
            db=full_db,
        )
    assert exc_wh_price.value.status_code == 403

    # Warehouse & Cashier cannot access Manager HR or Store Revenue reports
    for tok in (u_cash["token"], u_wh["token"]):
        with pytest.raises(HTTPException) as exc_rep:
            get_summary(authorization=f"Bearer {tok}", db=full_db)
        assert exc_rep.value.status_code == 403
        with pytest.raises(HTTPException) as exc_stf:
            get_staff(authorization=f"Bearer {tok}", db=full_db)
        assert exc_stf.value.status_code == 403

    # Manager succeeds on HR and reports
    assert len(get_staff(authorization=f"Bearer {u_mgr['token']}", db=full_db)) == 3
    rep = get_summary(authorization=f"Bearer {u_mgr['token']}", db=full_db)
    assert rep["TongSoHoaDon"] >= 1


def test_tc10_tc12_tc13_tc14_tc15_tc16_tc17_tc18_retail_core_and_shift(full_db):
    # TC10: FEFO deduction across lots (tao them lo sap het han hon cho SP01)
    full_db.execute(
        inventory_lots.insert().values(
            lot_code="LOT-SP01-EARLY",
            product_code="SP01",
            product_name="Thịt ba rọi MeatDeli",
            category_code="L01",
            brand_line="MeatDeli",
            unit="Khay",
            quantity_on_hand=4,
            reserved_qty=0,
            cost_price=80000,
            sale_price=110000,
            received_at=date.today() - timedelta(days=3),
            expires_at=date.today() + timedelta(days=2),
            status="active",
        )
    )
    full_db.commit()

    inv_fefo = create_invoice_atomic_tx(
        full_db,
        CreateInvoiceInput(
            invoice_code="HD_TC10",
            sales_channel="in_store",
            cashier_code="NV02",
            payment_method="Tiền mặt",
            items=[CheckoutItemInput(product_code="SP01", qty=6)],
        ),
    )
    assert inv_fefo["status"] == "completed"
    lot_early = full_db.execute(select(inventory_lots).where(inventory_lots.c.lot_code == "LOT-SP01-EARLY")).mappings().first()
    lot_main = full_db.execute(select(inventory_lots).where(inventory_lots.c.lot_code == "LOT-SP01-01")).mappings().first()
    assert lot_early["quantity_on_hand"] == 0 and lot_early["status"] == "depleted"
    assert lot_main["quantity_on_hand"] == 18

    # TC12: Bulk price update records LICHSUGIA
    bulk_res = bulk_update_scoped_price_tx(
        full_db,
        BulkScopedPriceRequest(
            scope_type="category",
            scope_value="L02",
            price_mode="SET",
            price_value=140000,
            change_reason="Cập nhật giá thủy hải sản",
            changed_by="NV01",
        ),
    )
    assert len(bulk_res["updated_products"]) >= 1
    hist = full_db.execute(select(price_change_history_tbl)).scalars().all()
    assert len(hist) >= 1

    # TC13: Scoped promotion on brand_line
    create_scoped_promotion_tx(
        full_db,
        ScopedPromotionCreate(
            promotion_code="KM_TC13",
            name="KM MeatDeli -20%",
            discount_type="percent",
            discount_value=20,
            member_only=False,
            priority=50,
            starts_at=date.today().isoformat(),
            ends_at=(date.today() + timedelta(days=10)).isoformat(),
            scopes=[ScopeInput(scope_type="brand_line", scope_value="MeatDeli")],
        ),
    )
    eff_price = resolve_effective_unit_price(
        full_db,
        product_code="SP01",
        category_code="L01",
        brand_line="MeatDeli",
        base_price=100000,
        cost_price=60000,
        is_member=False,
        today=date.today(),
    )
    assert eff_price == 80000

    # TC14 & TC16: Online E-Invoice with delivery address/slot + QR + loyalty idempotency
    inv_onl = create_invoice_atomic_tx(
        full_db,
        CreateInvoiceInput(
            invoice_code="HD_TC16",
            sales_channel="online",
            customer_code="0912345678",
            payment_method="Chuyển khoản QR",
            delivery_address="15 Hùng Vương, TP Huế",
            shipping_carrier="WinMart Now",
            delivery_window="14:00 - 16:00",
            points_to_use=5,
            idempotency_key="IDEMP-TC14-16",
            items=[CheckoutItemInput(product_code="SP02", qty=1)],
        ),
    )
    assert inv_onl["invoice_code"] == "HD_TC16"
    assert inv_onl["payment"]["qr_url"]
    bal_after = full_db.execute(select(loyalty_accounts_tbl.c.points_balance).where(loyalty_accounts_tbl.c.customer_code == "0912345678")).scalar()
    replay = create_invoice_atomic_tx(
        full_db,
        CreateInvoiceInput(
            invoice_code="HD_TC16_DUP",
            sales_channel="online",
            customer_code="0912345678",
            payment_method="Chuyển khoản QR",
            delivery_address="15 Hùng Vương, TP Huế",
            points_to_use=5,
            idempotency_key="IDEMP-TC14-16",
            items=[CheckoutItemInput(product_code="SP02", qty=1)],
        ),
    )
    assert replay["invoice_code"] == "HD_TC16"
    assert full_db.execute(select(loyalty_accounts_tbl.c.points_balance).where(loyalty_accounts_tbl.c.customer_code == "0912345678")).scalar() == bal_after

    # TC15: Redeem > balance rejected
    with pytest.raises(HTTPException):
        create_invoice_atomic_tx(
            full_db,
            CreateInvoiceInput(
                invoice_code="HD_TC15_FAIL",
                sales_channel="in_store",
                customer_code="0912345678",
                payment_method="Tiền mặt",
                points_to_use=999999,
                items=[CheckoutItemInput(product_code="SP02", qty=1)],
            ),
        )

    # TC17: Close shift & expected cash reconciliation
    u_cash = login_with_password(full_db, "binh_nv02", DEFAULT_DEMO_PASSWORD)
    cash_hdr = f"Bearer {u_cash['token']}"
    close_res = close_shift(
        CloseShiftRequest(MaNV="NV02", TenCa="Ca 1", TienKetDauCa=2000000, DoanhThuTienMatThucTe=2000000),
        authorization=cash_hdr,
        db=full_db,
    )
    assert close_res["MaCa"]
    expected_cash = get_shift_expected_cash("NV02", authorization=cash_hdr, db=full_db)
    assert expected_cash["TienKetDauCa"] == 2000000.0

    # TC18: Charts summary & cancel refund integrity
    cancel_invoice_atomic_tx(full_db, "HD_TC16", "Khách đổi ý")
    charts = get_revenue_charts_summary(full_db)
    assert charts["kpis"]["completed_orders"] >= 1
    assert charts["kpis"]["cancelled_orders"] >= 1


def test_lecturer_7_items_suppliers_batches_reports_and_points(full_db):
    u_mgr = login_with_password(full_db, "an_nv01", DEFAULT_DEMO_PASSWORD)
    mgr_hdr = f"Bearer {u_mgr['token']}"

    # 1 & 7: Suppliers CRUD + full metadata
    created_sup = create_supplier(
        SupplierUpsertRequest(
            MaNCC="NCC99",
            TenNCC="Công ty Sữa ĐH Huế",
            DiaChiNCC="34 Lê Lợi, TP Huế",
            SoDT="02343822111",
            Email="hue@winmart.vn",
        ),
        authorization=mgr_hdr,
        db=full_db,
    )
    assert created_sup["MaNCC"] == "NCC99"
    update_supplier(
        "NCC99",
        SupplierUpsertRequest(TenNCC="Công ty Sữa Huế Mới", DiaChiNCC="35 Lê Lợi", SoDT="02343822999", Email="new@winmart.vn"),
        authorization=mgr_hdr,
        db=full_db,
    )
    supps = get_suppliers(db=full_db)
    assert any(s["MaNCC"] == "NCC99" and s["TenNCC"] == "Công ty Sữa Huế Mới" for s in supps)

    # 6: Batch import & batch export/disposal + history salesExports
    imp = create_import_batch(
        ImportBatchRequest(
            MaNCC="NCC01",
            TrangThaiKiemTra="Đã đạt",
            items=[ImportBatchItemRequest(MaSP="SP01", SoLuongNhap=5, DonGiaNhap=80000)],
        ),
        authorization=mgr_hdr,
        db=full_db,
    )
    assert imp["TongSoLuong"] == 5
    disp = create_dispose_batch(
        DisposeBatchRequest(
            LyDoHuy="Hư hỏng trưng bày",
            HinhThucXuLy="Tiêu hủy tại chỗ",
            items=[DisposeBatchItemRequest(MaSP="SP01", SoLuongHuy=2)],
        ),
        authorization=mgr_hdr,
        db=full_db,
    )
    assert disp["TongSoLuong"] == 2
    hist = get_warehouse_history(authorization=mgr_hdr, db=full_db)
    assert len(hist["imports"]) >= 1
    assert len(hist["disposals"]) >= 1
    assert "salesExports" in hist

    # 1, 2, 3, 4: Date-filtered summary + slow products + monthly staff revenue
    summary = get_summary(from_date="2020-01-01", to_date="2030-12-31", authorization=mgr_hdr, db=full_db)
    assert summary["TongMaSKU"] >= 2
    assert summary["TongSoLuongTonKho"] >= 0
    assert summary["TongGiaTriTonKho"] >= 0
    assert isinstance(summary["SanPhamBanCham"], list) and len(summary["SanPhamBanCham"]) >= 1

    monthly_staff = get_staff_monthly_revenue(month=date.today().strftime("%Y-%m"), authorization=mgr_hdr, db=full_db)
    assert len(monthly_staff["items"]) >= 3
    assert "ChenhLechKet" in monthly_staff["items"][0]
    assert "MucThuongDeXuat" in monthly_staff["items"][0]

    # 5: Online checkout with WinX customer auto-create / point earn + redeem
    cust_before = get_customer("0912345678", db=full_db)
    pts_before = cust_before["SoDuDiem"]
    online_res = checkout(
        CheckoutRequest(
            MaNV="ONLINE",
            MaKH="0912345678",
            HinhThucThanhToan="Thanh toán online (VNPAY QR)",
            TrangThaiThanhToan="Đã thanh toán qua VNPAY",
            KenhBanHang="Online",
            DiaChiGiaoHang="12 Hùng Vương, Huế",
            TongTien=110000,
            DiemSuDung=15,
            TienGiamTuDiem=150,
            DiemCong=20,
            items=[CartItem(MaSP="SP01", SoLuong=1, DonGia=110000)],
        ),
        db=full_db,
    )
    assert online_res["DiemSuDung"] == 15
    assert online_res["DiemCong"] == 20
    assert online_res["SoDuDiem"] == pts_before - 15 + 20
    cust_after = get_customer("0912345678", db=full_db)
    assert cust_after["SoDuDiem"] == pts_before - 15 + 20

    # 6: Catalog-only SKU (e.g. GRB0108) auto-seeds cleanly in Online COD / VNPAY checkout
    grb_res = checkout(
        CheckoutRequest(
            MaNV="ONLINE",
            MaKH="0912345678",
            HinhThucThanhToan="Tiền mặt",
            TrangThaiThanhToan="Chờ thanh toán (COD)",
            KenhBanHang="Online",
            DiaChiGiaoHang="57 Lý Nam Đế, Huế",
            TongTien=44000,
            items=[CartItem(MaSP="GRB0108", TenSP="Kem đánh răng P/S muối hồng 230g", DonVi="Hộp", SoLuong=1, DonGia=44000)],
        ),
        db=full_db,
    )
    assert grb_res["MaHD"]
    assert len(grb_res["items"]) == 1
    assert grb_res["items"][0]["MaSP"] == "GRB0108"
