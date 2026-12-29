from pathlib import Path
import sys

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from auth_core import (  # noqa: E402
    DEFAULT_DEMO_PASSWORD,
    AdminResetPasswordPayload,
    AdminRolePayload,
    AdminStatusPayload,
    ChangePasswordPayload,
    CustomerRegisterPayload,
    ForgotPasswordPayload,
    PreferencesPayload,
    create_auth_router,
    ensure_auth_schema,
    login_with_password,
)


@pytest.fixture()
def auth_ctx():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    with engine.begin() as conn:
        conn.execute(text("""
            CREATE TABLE NHANVIEN (
                MaNV VARCHAR(10) PRIMARY KEY,
                HoTen VARCHAR(100) NOT NULL,
                ChucVu VARCHAR(50) NOT NULL,
                SDT VARCHAR(20)
            )
        """))
        conn.execute(text("""
            CREATE TABLE TAIKHOAN (
                MaTK VARCHAR(10) PRIMARY KEY,
                TenTK VARCHAR(50) NOT NULL UNIQUE,
                HopDongLaoDong VARCHAR(50),
                MaNV VARCHAR(10) NOT NULL UNIQUE
            )
        """))
        conn.execute(text("""
            CREATE TABLE CALAMVIEC (
                MaCa VARCHAR(10) PRIMARY KEY,
                TenCa VARCHAR(50) NOT NULL,
                TienKetDauCa REAL DEFAULT 500000,
                DoanhThuTienMatThucTe REAL DEFAULT 0,
                MaNV VARCHAR(10) NOT NULL
            )
        """))
        conn.execute(text("""
            INSERT INTO NHANVIEN (MaNV, HoTen, ChucVu, SDT) VALUES
            ('NV01', 'Nguyễn Thị Minh Thư', 'Cửa hàng trưởng', '0905000001'),
            ('NV02', 'Huỳnh Nguyễn Thảo Thanh', 'Thu ngân', '0905000002'),
            ('NV99', 'Nhân viên Cũ', 'Thu ngân', '0905000099')
        """))
        conn.execute(text("""
            INSERT INTO TAIKHOAN (MaTK, TenTK, HopDongLaoDong, MaNV) VALUES
            ('TK01', 'thu.ntm_cht', 'HD-01', 'NV01'),
            ('TK02', 'thanh.hnt_ft', 'HD-02', 'NV02'),
            ('TK99', 'legacy_user', 'HD-99', 'NV99')
        """))
        conn.execute(text("""
            INSERT INTO CALAMVIEC (MaCa, TenCa, TienKetDauCa, DoanhThuTienMatThucTe, MaNV) VALUES
            ('CA01', 'Ca 1 (06:00 - 14:00)', 500000, 1250000, 'NV02')
        """))

    ensure_auth_schema(engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def get_test_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    router = create_auth_router(get_test_db)
    routes = {r.path: r.endpoint for r in router.routes}
    db = TestingSessionLocal()
    try:
        yield db, routes
    finally:
        db.close()
        engine.dispose()


def test_login_strict_password_validation_and_anti_enumeration(auth_ctx):
    db, _ = auth_ctx

    # Bo trong mat khau hoac tai khoan -> tu choi 401
    with pytest.raises(HTTPException) as exc_empty_pwd:
        login_with_password(db, "thu.ntm_cht", "")
    assert exc_empty_pwd.value.status_code == 401

    with pytest.raises(HTTPException) as exc_empty_user:
        login_with_password(db, "", DEFAULT_DEMO_PASSWORD)
    assert exc_empty_user.value.status_code == 401

    # Sai mat khau vs tai khoan khong ton tai phai tra cung thong bao 401 chung (chong do ten tai khoan)
    with pytest.raises(HTTPException) as exc_wrong_pwd:
        login_with_password(db, "thu.ntm_cht", "wrongpass")
    with pytest.raises(HTTPException) as exc_unknown_user:
        login_with_password(db, "not_existing_user", "wrongpass")

    assert exc_wrong_pwd.value.status_code == 401
    assert exc_unknown_user.value.status_code == 401
    assert exc_wrong_pwd.value.detail == exc_unknown_user.value.detail

    # Dang nhap dung mat khau thanh cong
    data = login_with_password(db, "thu.ntm_cht", DEFAULT_DEMO_PASSWORD)
    assert data["TenTK"] == "thu.ntm_cht"
    assert data["MaNV"] == "NV01"
    assert data["token"]


def test_unactivated_account_blocked_and_manager_activation_with_change_password(auth_ctx):
    db, routes = auth_ctx

    # Tai khoan chua co password_hash: cam bypass mat khau trong (401) va cam dang nhap khi chua kich hoat (403)
    with pytest.raises(HTTPException) as exc_empty:
        login_with_password(db, "legacy_user", "")
    assert exc_empty.value.status_code == 401

    with pytest.raises(HTTPException) as exc_unactivated:
        login_with_password(db, "legacy_user", "AnyPass123")
    assert exc_unactivated.value.status_code == 403

    # Cua hang truong cap mat khau kich hoat cho tai khoan
    t_mgr = login_with_password(db, "thu.ntm_cht", DEFAULT_DEMO_PASSWORD)["token"]
    routes["/api/auth/admin/reset-password"](
        AdminResetPasswordPayload(ten_tk="legacy_user", new_password="InitPass123"),
        authorization=f"Bearer {t_mgr}",
        db=db,
    )

    body = login_with_password(db, "legacy_user", "InitPass123")
    assert body["has_password"] is True
    assert body["must_change_password"] is True
    auth_header = f"Bearer {body['token']}"

    with pytest.raises(HTTPException) as exc_bad_cur:
        routes["/api/auth/change-password"](
            ChangePasswordPayload(current_password="", new_password="WinMart2026", confirm_password="WinMart2026"),
            authorization=auth_header,
            db=db,
        )
    assert exc_bad_cur.value.status_code == 400

    with pytest.raises(HTTPException) as exc_weak:
        routes["/api/auth/change-password"](
            ChangePasswordPayload(current_password="InitPass123", new_password="123", confirm_password="123"),
            authorization=auth_header,
            db=db,
        )
    assert exc_weak.value.status_code == 400

    res_ok = routes["/api/auth/change-password"](
        ChangePasswordPayload(current_password="InitPass123", new_password="WinMart2026", confirm_password="WinMart2026"),
        authorization=auth_header,
        db=db,
    )
    assert res_ok["has_password"] is True

    with pytest.raises(HTTPException) as exc_old:
        login_with_password(db, "legacy_user", "InitPass123")
    assert exc_old.value.status_code == 401

    res_new = login_with_password(db, "legacy_user", "WinMart2026")
    assert res_new["TenTK"] == "legacy_user"
    assert res_new["must_change_password"] is False


def test_preferences_are_isolated_per_user(auth_ctx):
    db, routes = auth_ctx
    t_mgr = login_with_password(db, "thu.ntm_cht", DEFAULT_DEMO_PASSWORD)["token"]
    t_stf = login_with_password(db, "thanh.hnt_ft", DEFAULT_DEMO_PASSWORD)["token"]

    put_pref = next(r.endpoint for r in create_auth_router(lambda: None).routes if r.path == "/api/auth/preferences" and "PUT" in r.methods)
    get_pref = next(r.endpoint for r in create_auth_router(lambda: None).routes if r.path == "/api/auth/preferences" and "GET" in r.methods)

    saved = put_pref(
        PreferencesPayload(
            language="en-US",
            date_format="YYYY-MM-DD",
            pos_scan_sound=False,
            compact_table=True,
            auto_lock_minutes=5,
        ),
        authorization=f"Bearer {t_mgr}",
        db=db,
    )
    assert saved["compact_table"] is True

    stf_pref = get_pref(authorization=f"Bearer {t_stf}", db=db)
    assert stf_pref["language"] == "vi-VN"
    assert stf_pref["compact_table"] is False
    assert stf_pref["auto_lock_minutes"] == 15


def test_forgot_password_and_manager_admin_controls(auth_ctx):
    db, routes = auth_ctx
    fg_unknown = routes["/api/auth/forgot-password"](ForgotPasswordPayload(TenTK="not_exist", reason="Quên"), db=db)
    fg_staff = routes["/api/auth/forgot-password"](ForgotPasswordPayload(TenTK="thanh.hnt_ft", reason="Quên mật khẩu ca 1"), db=db)
    assert fg_unknown["message"] == fg_staff["message"]

    t_stf = login_with_password(db, "thanh.hnt_ft", DEFAULT_DEMO_PASSWORD)["token"]
    with pytest.raises(HTTPException) as exc_forbidden:
        routes["/api/auth/admin/accounts"](authorization=f"Bearer {t_stf}", db=db)
    assert exc_forbidden.value.status_code == 403

    t_mgr = login_with_password(db, "thu.ntm_cht", DEFAULT_DEMO_PASSWORD)["token"]
    mgr_header = f"Bearer {t_mgr}"
    accounts = routes["/api/auth/admin/accounts"](authorization=mgr_header, db=db)
    staff_row = next(a for a in accounts if a["TenTK"] == "thanh.hnt_ft")
    assert staff_row["pending_reset"] is not None

    routes["/api/auth/admin/status"](AdminStatusPayload(ten_tk="thanh.hnt_ft", is_active=False), authorization=mgr_header, db=db)
    with pytest.raises(HTTPException) as exc_locked:
        login_with_password(db, "thanh.hnt_ft", DEFAULT_DEMO_PASSWORD)
    assert exc_locked.value.status_code == 403

    routes["/api/auth/admin/status"](AdminStatusPayload(ten_tk="thanh.hnt_ft", is_active=True), authorization=mgr_header, db=db)
    routes["/api/auth/admin/reset-password"](AdminResetPasswordPayload(ten_tk="thanh.hnt_ft", new_password="NewPass99"), authorization=mgr_header, db=db)
    routes["/api/auth/admin/role"](AdminRolePayload(ten_tk="thanh.hnt_ft", chuc_vu="Nhân viên kho"), authorization=mgr_header, db=db)

    res_new = login_with_password(db, "thanh.hnt_ft", "NewPass99")
    assert res_new["ChucVu"] == "Nhân viên kho"
    assert res_new["must_change_password"] is True

    logs = routes["/api/auth/admin/audit-logs"](authorization=mgr_header, db=db)
    actions = {item["action"] for item in logs}
    assert {"FORGOT_PASSWORD_REQUEST", "ADMIN_TOGGLE_STATUS", "ADMIN_RESET_PASSWORD", "ADMIN_CHANGE_ROLE"}.issubset(actions)


def test_customer_login_and_registration_flow(auth_ctx):
    db, routes = auth_ctx

    # Dang nhap bang tai khoan khach hang mac dinh (ten TK hoac SDT)
    cust_login = login_with_password(db, "khachhang01", DEFAULT_DEMO_PASSWORD)
    assert cust_login["role"] == "customer"
    assert cust_login["is_customer"] is True
    assert cust_login["SDT"] == "0912345678"
    assert cust_login["token"]

    cust_phone_login = login_with_password(db, "0912345678", DEFAULT_DEMO_PASSWORD)
    assert cust_phone_login["TenTK"] == "khachhang01"

    # Tai khoan khach hang theo mau tieu luan (kh01 / 0912345601)
    kh01_login = login_with_password(db, "kh01", DEFAULT_DEMO_PASSWORD)
    assert kh01_login["role"] == "customer"
    assert kh01_login["MaKH"] == "KH01"
    assert kh01_login["SDT"] == "0912345601"

    # Tai khoan nhan vien theo tieu luan (an_nv01, binh_nv02, cuong_nv03) ngay ca khi DB seed cu
    mgr_thesis = login_with_password(db, "an_nv01", DEFAULT_DEMO_PASSWORD)
    assert mgr_thesis["role"] == "manager"
    cashier_thesis = login_with_password(db, "binh_nv02", DEFAULT_DEMO_PASSWORD)
    assert cashier_thesis["role"] == "cashier"
    wh_thesis = login_with_password(db, "cuong_nv03", DEFAULT_DEMO_PASSWORD)
    assert wh_thesis["role"] == "warehouse"

    # Sai mat khau hoac bo trong mat khau khach hang bi tu choi 401
    with pytest.raises(HTTPException) as exc_bad:
        login_with_password(db, "khachhang01", "WrongPass1")
    assert exc_bad.value.status_code == 401

    # Khach hang khong the truy cap API quan tri tai khoan nhan vien (403)
    with pytest.raises(HTTPException) as exc_admin:
        routes["/api/auth/admin/accounts"](authorization=f"Bearer {cust_login['token']}", db=db)
    assert exc_admin.value.status_code == 403

    # Dang ky tai khoan khach hang moi (bao gom so dien thoai 11 so)
    reg_res = routes["/api/auth/register-customer"](
        CustomerRegisterPayload(
            SDT="09887776661",
            HoTen="Trần Khách Mới",
            TenTK="tran.khach",
            MatKhau="Khach123",
            confirm_password="Khach123",
        ),
        db=db,
    )
    assert reg_res["role"] == "customer"
    assert reg_res["HoTen"] == "Trần Khách Mới"
    assert reg_res["token"]

    # Dang nhap lai bang tai khoan moi dang ky
    relogin = login_with_password(db, "tran.khach", "Khach123")
    assert relogin["SDT"] == "09887776661"
