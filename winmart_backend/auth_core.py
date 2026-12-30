import base64
import hashlib
import hmac
import json
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    func,
    or_,
    select,
    text,
)
from sqlalchemy.orm import Session

DEFAULT_DEMO_PASSWORD = os.environ.get("WINMART_DEFAULT_DEMO_PASSWORD", "WinMart@123")
DEMO_USERNAMES = {
    "thu.ntm_cht",
    "thanh.hnt_ft",
    "an_nv01",
    "binh_nv02",
    "cuong_nv03",
    "dung_nv04",
    "dat_nv05",
    "khachhang01",
    "kh01",
}
THESIS_STAFF_FALLBACKS = {
    "an_nv01": {
        "MaTK": "TK101",
        "TenTK": "an_nv01",
        "HopDongLaoDong": "HĐ Không thời hạn",
        "MaNV": "NV01",
        "HoTen": "Nguyễn Văn An",
        "ChucVu": "Cửa hàng trưởng",
        "SDT": "0905111221",
        "is_customer": False,
    },
    "binh_nv02": {
        "MaTK": "TK102",
        "TenTK": "binh_nv02",
        "HopDongLaoDong": "HĐ 24 tháng",
        "MaNV": "NV02",
        "HoTen": "Trần Thị Bình",
        "ChucVu": "Thu ngân",
        "SDT": "0905111222",
        "is_customer": False,
    },
    "cuong_nv03": {
        "MaTK": "TK103",
        "TenTK": "cuong_nv03",
        "HopDongLaoDong": "HĐ 24 tháng",
        "MaNV": "NV03",
        "HoTen": "Lê Minh Cường",
        "ChucVu": "Nhân viên kho",
        "SDT": "0905111223",
        "is_customer": False,
    },
}
PBKDF2_ITERATIONS = 120_000
TOKEN_TTL_HOURS = 12
_AUTH_SECRET = os.environ.get("WINMART_AUTH_SECRET", "winmart-pos-hue-auth-secret-2026")

DEFAULT_PREFERENCES: Dict[str, Any] = {
    "language": "vi-VN",
    "date_format": "DD/MM/YYYY",
    "pos_scan_sound": True,
    "compact_table": False,
    "auto_lock_minutes": 15,
}


def now_utc() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


auth_metadata = MetaData()

user_account_security_tbl = Table(
    "user_account_security",
    auth_metadata,
    Column("ten_tk", String(60), primary_key=True),
    Column("ma_nv", String(20), nullable=True),
    Column("password_hash", String(255), nullable=True),
    Column("is_active", Boolean, nullable=False, default=True),
    Column("must_change_password", Boolean, nullable=False, default=False),
    Column("last_login_at", DateTime, nullable=True),
    Column("password_updated_at", DateTime, nullable=True),
    Column("updated_at", DateTime, nullable=False, default=now_utc),
)

user_preferences_tbl = Table(
    "user_preferences",
    auth_metadata,
    Column("ten_tk", String(60), primary_key=True),
    Column("language", String(16), nullable=False, default="vi-VN"),
    Column("date_format", String(20), nullable=False, default="DD/MM/YYYY"),
    Column("pos_scan_sound", Boolean, nullable=False, default=True),
    Column("compact_table", Boolean, nullable=False, default=False),
    Column("auto_lock_minutes", Integer, nullable=False, default=15),
    Column("updated_at", DateTime, nullable=False, default=now_utc),
)

password_reset_requests_tbl = Table(
    "password_reset_requests",
    auth_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("ten_tk", String(60), nullable=False),
    Column("reason", String(255), nullable=False, default=""),
    Column("status", String(20), nullable=False, default="PENDING"),
    Column("resolved_by", String(60), nullable=True),
    Column("created_at", DateTime, nullable=False, default=now_utc),
    Column("resolved_at", DateTime, nullable=True),
)

account_audit_logs_tbl = Table(
    "account_audit_logs",
    auth_metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("actor_ten_tk", String(60), nullable=False),
    Column("actor_name", String(120), nullable=False, default=""),
    Column("target_ten_tk", String(60), nullable=False),
    Column("action", String(60), nullable=False),
    Column("detail", Text, nullable=False, default=""),
    Column("created_at", DateTime, nullable=False, default=now_utc),
)

customer_auth_accounts_tbl = Table(
    "customer_auth_accounts",
    auth_metadata,
    Column("ten_tk", String(60), primary_key=True),
    Column("ma_kh", String(30), nullable=False, unique=True),
    Column("ho_ten", String(120), nullable=False),
    Column("sdt", String(25), nullable=False),
    Column("created_at", DateTime, nullable=False, default=now_utc),
)


def _get_val(mapping: dict, *keys, default=None):
    for k in keys:
        if k in mapping and mapping[k] is not None:
            return mapping[k]
        kl = k.lower()
        if kl in mapping and mapping[kl] is not None:
            return mapping[kl]
    return default


def is_manager_role(chuc_vu: Optional[str]) -> bool:
    cv = str(chuc_vu or "").lower()
    return (
        ("cửa hàng trưởng" in cv)
        or ("cua hang truong" in cv)
        or ("quản lý" in cv)
        or ("quan ly" in cv)
        or ("manager" in cv)
    )


def resolve_store_role(chuc_vu: Optional[str]) -> str:
    if is_manager_role(chuc_vu):
        return "manager"
    cv = str(chuc_vu or "").lower()
    if "khách hàng" in cv or "khach hang" in cv or cv == "customer":
        return "customer"
    if "kho" in cv or "warehouse" in cv:
        return "warehouse"
    if "thu ngân" in cv or "thu ngan" in cv or "cashier" in cv:
        return "cashier"
    return "cashier"


def require_roles(
    authorization: Optional[str],
    allowed_roles: tuple,
    detail_msg: str = "Tài khoản không có quyền thực hiện thao tác này.",
) -> str:
    claims = decode_auth_token(authorization)
    role = resolve_store_role(claims.get("chuc_vu"))
    if role not in allowed_roles:
        raise HTTPException(status_code=403, detail=detail_msg)
    return role


def require_roles_with_claims(
    authorization: Optional[str],
    allowed_roles: tuple,
    detail_msg: str = "Tài khoản không có quyền thực hiện thao tác này.",
) -> Dict[str, Any]:
    claims = decode_auth_token(authorization)
    role = resolve_store_role(claims.get("chuc_vu"))
    if role not in allowed_roles:
        raise HTTPException(status_code=403, detail=detail_msg)
    return {**claims, "role": role}


def require_optional_roles(
    authorization: Optional[str],
    allowed_roles: tuple,
    detail_msg: str = "Tài khoản không có quyền thực hiện thao tác này.",
) -> Optional[str]:
    if not authorization or not str(authorization).startswith("Bearer "):
        if os.environ.get("WINMART_ALLOW_ANON_LEGACY", "0") == "1":
            return None
        raise HTTPException(status_code=401, detail="Vui lòng đăng nhập để thực hiện thao tác này.")
    return require_roles(authorization, allowed_roles, detail_msg)


def hash_password(plain_password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        plain_password.encode("utf-8"),
        salt,
        PBKDF2_ITERATIONS,
    )
    salt_b64 = base64.urlsafe_b64encode(salt).decode("ascii")
    hash_b64 = base64.urlsafe_b64encode(digest).decode("ascii")
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt_b64}${hash_b64}"


def verify_password(plain_password: str, stored_hash: Optional[str]) -> bool:
    if not stored_hash or not plain_password:
        return False
    try:
        scheme, iter_s, salt_b64, hash_b64 = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_s)
        salt = base64.urlsafe_b64decode(salt_b64.encode("ascii"))
        expected = base64.urlsafe_b64decode(hash_b64.encode("ascii"))
        actual = hashlib.pbkdf2_hmac(
            "sha256",
            plain_password.encode("utf-8"),
            salt,
            iterations,
        )
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def validate_password_strength(password: str) -> None:
    if not password or len(password) < 6:
        raise HTTPException(
            status_code=400,
            detail="Mật khẩu mới phải có ít nhất 6 ký tự.",
        )
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        raise HTTPException(
            status_code=400,
            detail="Mật khẩu mới cần chứa ít nhất 1 chữ cái và 1 chữ số.",
        )


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(val: str) -> bytes:
    pad = "=" * ((4 - len(val) % 4) % 4)
    return base64.urlsafe_b64decode((val + pad).encode("ascii"))


def create_auth_token(ten_tk: str, ma_nv: str, chuc_vu: str) -> str:
    exp = int((datetime.now(timezone.utc) + timedelta(hours=TOKEN_TTL_HOURS)).timestamp())
    payload = {
        "ten_tk": ten_tk,
        "ma_nv": ma_nv,
        "chuc_vu": chuc_vu,
        "exp": exp,
    }
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    sig = hmac.new(_AUTH_SECRET.encode("utf-8"), payload_b64.encode("ascii"), hashlib.sha256).digest()
    return f"{payload_b64}.{_b64url_encode(sig)}"


def decode_auth_token(authorization: Optional[str]) -> Dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Phiên đăng nhập không hợp lệ hoặc đã hết hạn.")
    token = authorization[7:].strip()
    try:
        payload_b64, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(
            _AUTH_SECRET.encode("utf-8"),
            payload_b64.encode("ascii"),
            hashlib.sha256,
        ).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(actual_sig, expected_sig):
            raise HTTPException(status_code=401, detail="Token xác thực không hợp lệ.")
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(datetime.now(timezone.utc).timestamp()):
            raise HTTPException(status_code=401, detail="Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.")
        return payload
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=401, detail="Không thể xác thực phiên đăng nhập.")


def ensure_auth_schema(engine) -> None:
    if not engine:
        return
    auth_metadata.create_all(bind=engine)


def _fetch_account_row(db: Session, ten_tk: str) -> Optional[Dict[str, Any]]:
    clean = ten_tk.strip()
    try:
        row = db.execute(
            text("""
                SELECT tk.MaTK, tk.TenTK, tk.HopDongLaoDong, nv.MaNV, nv.HoTen, nv.ChucVu, nv.SDT
                FROM TAIKHOAN tk
                JOIN NHANVIEN nv ON tk.MaNV = nv.MaNV
                WHERE LOWER(tk.TenTK) = LOWER(:ten_tk)
            """),
            {"ten_tk": clean},
        ).first()
    except Exception:
        row = None
    if row:
        m = dict(row._mapping)
        return {
            "MaTK": _get_val(m, "MaTK", default=""),
            "TenTK": _get_val(m, "TenTK", default=clean),
            "HopDongLaoDong": _get_val(m, "HopDongLaoDong", default=""),
            "MaNV": _get_val(m, "MaNV", default=""),
            "HoTen": _get_val(m, "HoTen", default=""),
            "ChucVu": _get_val(m, "ChucVu", default=""),
            "SDT": _get_val(m, "SDT", default=""),
            "is_customer": False,
        }

    fallback = THESIS_STAFF_FALLBACKS.get(clean.lower())
    if fallback:
        acc = dict(fallback)
        try:
            nv_row = db.execute(
                text("SELECT MaNV FROM NHANVIEN WHERE MaNV = :ma_nv"),
                {"ma_nv": acc["MaNV"]},
            ).first()
            if not nv_row:
                any_nv = db.execute(text("SELECT MaNV FROM NHANVIEN ORDER BY MaNV")).first()
                if any_nv:
                    acc["MaNV"] = any_nv[0]
        except Exception:
            pass
        return acc
    return None


def _seed_single_customer(db: Session, *, ten_tk: str, ma_kh: str, default_name: str, sdt: str, default_points: int = 120) -> None:
    existing = db.execute(
        select(customer_auth_accounts_tbl).where(func.lower(customer_auth_accounts_tbl.c.ten_tk) == ten_tk.lower())
    ).first()
    if existing:
        return
    existing_makh = db.execute(
        select(customer_auth_accounts_tbl).where(func.lower(customer_auth_accounts_tbl.c.ma_kh) == ma_kh.lower())
    ).first()
    if existing_makh:
        return

    ho_ten = default_name
    try:
        with db.begin_nested():
            kh_row = db.execute(
                text("SELECT TenKH FROM KHACHHANG WHERE MaKH = :ma_kh"),
                {"ma_kh": ma_kh},
            ).mappings().first()
            if kh_row and _get_val(dict(kh_row), "TenKH"):
                ho_ten = str(_get_val(dict(kh_row), "TenKH"))
            elif not kh_row:
                db.execute(
                    text("INSERT INTO KHACHHANG (MaKH, TenKH, DiemTichLuy) VALUES (:ma_kh, :ten_kh, :diem)"),
                    {"ma_kh": ma_kh[:10], "ten_kh": ho_ten, "diem": default_points},
                )
    except Exception:
        pass

    now = now_utc()
    db.execute(
        customer_auth_accounts_tbl.insert().values(
            ten_tk=ten_tk,
            ma_kh=ma_kh,
            ho_ten=ho_ten,
            sdt=sdt,
            created_at=now,
        )
    )
    sec_existed = db.execute(
        select(user_account_security_tbl).where(func.lower(user_account_security_tbl.c.ten_tk) == ten_tk.lower())
    ).first()
    if not sec_existed:
        db.execute(
            user_account_security_tbl.insert().values(
                ten_tk=ten_tk,
                ma_nv="",
                password_hash=hash_password(DEFAULT_DEMO_PASSWORD),
                is_active=True,
                must_change_password=False,
                password_updated_at=now,
                updated_at=now,
            )
        )
    db.commit()


def _seed_default_customer_account(db: Session) -> None:
    _seed_single_customer(
        db,
        ten_tk="khachhang01",
        ma_kh="0912345678",
        default_name="Nguyễn Minh Anh",
        sdt="0912345678",
        default_points=120,
    )
    _seed_single_customer(
        db,
        ten_tk="kh01",
        ma_kh="KH01",
        default_name="Lê Thị Hồng Nhung",
        sdt="0912345601",
        default_points=420,
    )


def _fetch_customer_account_row(db: Session, ten_tk: str) -> Optional[Dict[str, Any]]:
    _seed_default_customer_account(db)
    clean_lower = ten_tk.strip().lower()
    row = db.execute(
        select(customer_auth_accounts_tbl).where(
            or_(
                func.lower(customer_auth_accounts_tbl.c.ten_tk) == clean_lower,
                func.lower(customer_auth_accounts_tbl.c.ma_kh) == clean_lower,
                func.lower(customer_auth_accounts_tbl.c.sdt) == clean_lower,
            )
        )
    ).mappings().first()
    if not row:
        return None
    diem = 120
    ho_ten = row["ho_ten"]
    try:
        with db.begin_nested():
            kh = db.execute(
                text("SELECT TenKH, DiemTichLuy FROM KHACHHANG WHERE MaKH = :ma_kh"),
                {"ma_kh": row["ma_kh"]},
            ).mappings().first()
            if kh:
                d = dict(kh)
                ho_ten = str(_get_val(d, "TenKH", default=ho_ten) or ho_ten)
                diem = int(_get_val(d, "DiemTichLuy", default=120) or 0)
    except Exception:
        pass
    return {
        "MaTK": row["ma_kh"],
        "TenTK": row["ten_tk"],
        "HopDongLaoDong": "Hội viên WiN",
        "MaNV": "",
        "MaKH": row["ma_kh"],
        "HoTen": ho_ten,
        "TenKH": ho_ten,
        "ChucVu": "Khách hàng",
        "SDT": row["sdt"],
        "DiemTichLuy": diem,
        "is_customer": True,
    }


def _fetch_current_shift(db: Session, ma_nv: str) -> Optional[Dict[str, Any]]:
    if not ma_nv:
        return None
    try:
        rows = db.execute(
            text("""
                SELECT MaCa, TenCa, TienKetDauCa, DoanhThuTienMatThucTe
                FROM CALAMVIEC
                WHERE MaNV = :ma_nv
                ORDER BY MaCa DESC
            """),
            {"ma_nv": ma_nv},
        ).fetchall()
        if not rows:
            return None
        m = dict(rows[0]._mapping)
        return {
            "MaCa": _get_val(m, "MaCa", default=""),
            "TenCa": _get_val(m, "TenCa", default=""),
            "TienKetDauCa": float(_get_val(m, "TienKetDauCa", default=0) or 0),
            "DoanhThuTienMatThucTe": float(_get_val(m, "DoanhThuTienMatThucTe", default=0) or 0),
        }
    except Exception:
        return None


def _ensure_security_row(db: Session, acc: Dict[str, Any]) -> Dict[str, Any]:
    ten_tk = acc["TenTK"]
    sec = db.execute(
        select(user_account_security_tbl).where(func.lower(user_account_security_tbl.c.ten_tk) == ten_tk.lower())
    ).mappings().first()
    if sec:
        return dict(sec)

    is_demo = ten_tk.lower() in DEMO_USERNAMES
    pwd_hash = hash_password(DEFAULT_DEMO_PASSWORD) if is_demo else None
    now = now_utc()
    db.execute(
        user_account_security_tbl.insert().values(
            ten_tk=ten_tk,
            ma_nv=acc.get("MaNV") or "",
            password_hash=pwd_hash,
            is_active=True,
            must_change_password=False,
            password_updated_at=now if pwd_hash else None,
            updated_at=now,
        )
    )
    db.commit()
    return {
        "ten_tk": ten_tk,
        "ma_nv": acc.get("MaNV") or "",
        "password_hash": pwd_hash,
        "is_active": True,
        "must_change_password": False,
        "last_login_at": None,
        "password_updated_at": now if pwd_hash else None,
        "updated_at": now,
    }


def _get_or_init_preferences(db: Session, ten_tk: str) -> Dict[str, Any]:
    row = db.execute(
        select(user_preferences_tbl).where(user_preferences_tbl.c.ten_tk == ten_tk)
    ).mappings().first()
    if not row:
        return dict(DEFAULT_PREFERENCES)
    return {
        "language": row["language"] or "vi-VN",
        "date_format": row["date_format"] or "DD/MM/YYYY",
        "pos_scan_sound": bool(row["pos_scan_sound"]),
        "compact_table": bool(row["compact_table"]),
        "auto_lock_minutes": int(row["auto_lock_minutes"] if row["auto_lock_minutes"] is not None else 15),
    }


def _write_audit_log(
    db: Session,
    *,
    actor_ten_tk: str,
    actor_name: str,
    target_ten_tk: str,
    action: str,
    detail: str,
) -> None:
    db.execute(
        account_audit_logs_tbl.insert().values(
            actor_ten_tk=actor_ten_tk,
            actor_name=actor_name or actor_ten_tk,
            target_ten_tk=target_ten_tk,
            action=action,
            detail=detail,
            created_at=now_utc(),
        )
    )


def _require_current_account(db: Session, authorization: Optional[str]) -> Dict[str, Any]:
    claims = decode_auth_token(authorization)
    ten_tk = str(claims.get("ten_tk") or "").strip()
    acc = _fetch_account_row(db, ten_tk) or _fetch_customer_account_row(db, ten_tk)
    if not acc:
        raise HTTPException(status_code=401, detail="Tài khoản không còn tồn tại trong hệ thống.")
    sec = _ensure_security_row(db, acc)
    if not sec.get("is_active", True):
        raise HTTPException(
            status_code=403,
            detail="Tài khoản đã bị khóa. Vui lòng liên hệ Cửa hàng trưởng.",
        )
    return {"acc": acc, "sec": sec}


def _require_manager(db: Session, authorization: Optional[str]) -> Dict[str, Any]:
    ctx = _require_current_account(db, authorization)
    if not is_manager_role(ctx["acc"].get("ChucVu")):
        raise HTTPException(
            status_code=403,
            detail="Chỉ Cửa hàng trưởng mới có quyền thực hiện thao tác quản trị tài khoản.",
        )
    return ctx


class LoginPayload(BaseModel):
    TenTK: str
    MatKhau: Optional[str] = None


class ChangePasswordPayload(BaseModel):
    current_password: Optional[str] = ""
    new_password: str
    confirm_password: Optional[str] = None


class PreferencesPayload(BaseModel):
    language: str = "vi-VN"
    date_format: str = "DD/MM/YYYY"
    pos_scan_sound: bool = True
    compact_table: bool = False
    auto_lock_minutes: int = 15


class ForgotPasswordPayload(BaseModel):
    TenTK: str
    reason: Optional[str] = ""


class AdminResetPasswordPayload(BaseModel):
    ten_tk: str
    new_password: str


class AdminStatusPayload(BaseModel):
    ten_tk: str
    is_active: bool


class AdminRolePayload(BaseModel):
    ten_tk: str
    chuc_vu: str


class CustomerRegisterPayload(BaseModel):
    SDT: str
    HoTen: str
    MatKhau: str
    confirm_password: Optional[str] = None
    TenTK: Optional[str] = None


def login_with_password(db: Session, ten_tk: str, mat_khau: Optional[str] = None) -> Dict[str, Any]:
    ensure_auth_schema(db.get_bind())
    target = (ten_tk or "").strip()
    raw_pwd = mat_khau or ""
    generic_invalid_msg = "Tên tài khoản hoặc mật khẩu không chính xác."

    # Bắt buộc có cả tên tài khoản và mật khẩu; trả về 401 chung để không lộ trạng thái tài khoản
    if not target or not raw_pwd:
        raise HTTPException(status_code=401, detail=generic_invalid_msg)

    acc = _fetch_account_row(db, target) or _fetch_customer_account_row(db, target)
    if not acc:
        raise HTTPException(status_code=401, detail=generic_invalid_msg)

    sec = _ensure_security_row(db, acc)
    stored_hash = sec.get("password_hash")
    if not stored_hash:
        raise HTTPException(
            status_code=403,
            detail="Tài khoản chưa được kích hoạt mật khẩu. Vui lòng liên hệ Cửa hàng trưởng để cấp mật khẩu.",
        )

    if not verify_password(raw_pwd, stored_hash):
        raise HTTPException(status_code=401, detail=generic_invalid_msg)

    if not sec.get("is_active", True):
        raise HTTPException(
            status_code=403,
            detail="Tài khoản hiện đang bị khóa hoặc chưa kích hoạt. Vui lòng liên hệ Cửa hàng trưởng.",
        )

    now = now_utc()
    db.execute(
        user_account_security_tbl.update()
        .where(user_account_security_tbl.c.ten_tk == acc["TenTK"])
        .values(last_login_at=now, updated_at=now)
    )
    _write_audit_log(
        db,
        actor_ten_tk=acc["TenTK"],
        actor_name=acc["HoTen"],
        target_ten_tk=acc["TenTK"],
        action="LOGIN",
        detail="Đăng nhập hệ thống thành công",
    )
    db.commit()

    is_customer = bool(acc.get("is_customer"))
    token = create_auth_token(acc["TenTK"], acc.get("MaKH") or acc["MaNV"], acc["ChucVu"])
    prefs = _get_or_init_preferences(db, acc["TenTK"])
    shift = None if is_customer else _fetch_current_shift(db, acc["MaNV"])

    return {
        "TenTK": acc["TenTK"],
        "MaTK": acc["MaTK"],
        "MaNV": acc["MaNV"],
        "MaKH": acc.get("MaKH", ""),
        "HoTen": acc["HoTen"],
        "TenKH": acc.get("TenKH", acc["HoTen"] if is_customer else ""),
        "ChucVu": acc["ChucVu"],
        "role": "customer" if is_customer else resolve_store_role(acc["ChucVu"]),
        "is_customer": is_customer,
        "SDT": acc["SDT"],
        "DiemTichLuy": acc.get("DiemTichLuy", 0),
        "HopDongLaoDong": acc["HopDongLaoDong"],
        "is_active": True,
        "has_password": bool(stored_hash),
        "must_change_password": bool(sec.get("must_change_password") or not stored_hash),
        "current_shift": shift,
        "preferences": prefs,
        "token": token,
    }


def create_auth_router(get_db) -> APIRouter:
    router = APIRouter(prefix="/api/auth", tags=["1b. Tài khoản & Bảo mật"])

    @router.post("/login")
    def auth_login(req: LoginPayload, db: Session = Depends(get_db)):
        return login_with_password(db, req.TenTK, req.MatKhau)

    @router.post("/register-customer")
    def register_customer_account(req: CustomerRegisterPayload, db: Session = Depends(get_db)):
        ensure_auth_schema(db.get_bind())
        sdt = re.sub(r"\D", "", req.SDT or "")
        ho_ten = (req.HoTen or "").strip()
        if len(sdt) < 9:
            raise HTTPException(status_code=400, detail="Số điện thoại phải có ít nhất 9 chữ số.")
        if not ho_ten:
            raise HTTPException(status_code=400, detail="Vui lòng nhập họ và tên.")
        if req.confirm_password is not None and req.MatKhau != req.confirm_password:
            raise HTTPException(status_code=400, detail="Mật khẩu xác nhận không trùng khớp.")
        validate_password_strength(req.MatKhau)

        ten_tk = (req.TenTK or sdt).strip().lower()
        if _fetch_account_row(db, ten_tk) or _fetch_customer_account_row(db, ten_tk) or _fetch_customer_account_row(db, sdt):
            raise HTTPException(status_code=400, detail="Tên tài khoản hoặc số điện thoại đã được đăng ký.")

        now = now_utc()
        diem = 0
        ma_kh_record = sdt[:10]
        try:
            with db.begin_nested():
                kh_existed = db.execute(
                    text("SELECT DiemTichLuy FROM KHACHHANG WHERE MaKH = :ma_kh"),
                    {"ma_kh": ma_kh_record},
                ).mappings().first()
                if not kh_existed:
                    db.execute(
                        text("INSERT INTO KHACHHANG (MaKH, TenKH, DiemTichLuy) VALUES (:ma_kh, :ten_kh, 0)"),
                        {"ma_kh": ma_kh_record, "ten_kh": ho_ten},
                    )
                else:
                    diem = int(_get_val(dict(kh_existed), "DiemTichLuy", default=0) or 0)
        except Exception:
            pass

        db.execute(
            customer_auth_accounts_tbl.insert().values(
                ten_tk=ten_tk,
                ma_kh=sdt,
                ho_ten=ho_ten,
                sdt=sdt,
                created_at=now,
            )
        )
        db.execute(
            user_account_security_tbl.insert().values(
                ten_tk=ten_tk,
                ma_nv="",
                password_hash=hash_password(req.MatKhau),
                is_active=True,
                must_change_password=False,
                password_updated_at=now,
                last_login_at=now,
                updated_at=now,
            )
        )
        _write_audit_log(
            db,
            actor_ten_tk=ten_tk,
            actor_name=ho_ten,
            target_ten_tk=ten_tk,
            action="REGISTER_CUSTOMER",
            detail="Khách hàng đăng ký tài khoản hội viên WinMart",
        )
        db.commit()
        return login_with_password(db, ten_tk, req.MatKhau)

    @router.get("/me")
    def auth_me(
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db),
    ):
        ensure_auth_schema(db.get_bind())
        ctx = _require_current_account(db, authorization)
        acc = ctx["acc"]
        sec = ctx["sec"]
        return {
            **acc,
            "role": "customer" if acc.get("is_customer") else resolve_store_role(acc["ChucVu"]),
            "is_active": bool(sec.get("is_active", True)),
            "has_password": bool(sec.get("password_hash")),
            "must_change_password": bool(sec.get("must_change_password") or not sec.get("password_hash")),
            "last_login_at": sec.get("last_login_at").isoformat() if sec.get("last_login_at") else None,
            "current_shift": None if acc.get("is_customer") else _fetch_current_shift(db, acc["MaNV"]),
            "preferences": _get_or_init_preferences(db, acc["TenTK"]),
        }

    @router.post("/change-password")
    def change_password(
        req: ChangePasswordPayload,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db),
    ):
        ensure_auth_schema(db.get_bind())
        ctx = _require_current_account(db, authorization)
        acc = ctx["acc"]
        sec = ctx["sec"]

        if req.confirm_password is not None and req.new_password != req.confirm_password:
            raise HTTPException(status_code=400, detail="Mật khẩu xác nhận không trùng khớp.")

        stored_hash = sec.get("password_hash")
        if not stored_hash or not req.current_password or not verify_password(req.current_password, stored_hash):
            raise HTTPException(status_code=400, detail="Mật khẩu hiện tại không đúng.")

        validate_password_strength(req.new_password)
        if stored_hash and verify_password(req.new_password, stored_hash):
            raise HTTPException(status_code=400, detail="Mật khẩu mới phải khác mật khẩu hiện tại.")

        now = now_utc()
        db.execute(
            user_account_security_tbl.update()
            .where(user_account_security_tbl.c.ten_tk == acc["TenTK"])
            .values(
                password_hash=hash_password(req.new_password),
                must_change_password=False,
                password_updated_at=now,
                updated_at=now,
            )
        )
        _write_audit_log(
            db,
            actor_ten_tk=acc["TenTK"],
            actor_name=acc["HoTen"],
            target_ten_tk=acc["TenTK"],
            action="CHANGE_PASSWORD",
            detail="Người dùng tự thay đổi mật khẩu cá nhân",
        )
        db.commit()
        return {"message": "Đổi mật khẩu thành công!", "has_password": True, "must_change_password": False}

    @router.get("/preferences")
    def get_preferences(
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db),
    ):
        ensure_auth_schema(db.get_bind())
        ctx = _require_current_account(db, authorization)
        return _get_or_init_preferences(db, ctx["acc"]["TenTK"])

    @router.put("/preferences")
    def update_preferences(
        req: PreferencesPayload,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db),
    ):
        ensure_auth_schema(db.get_bind())
        ctx = _require_current_account(db, authorization)
        acc = ctx["acc"]
        ten_tk = acc["TenTK"]

        lang = req.language if req.language in ("vi-VN", "en-US") else "vi-VN"
        date_fmt = req.date_format if req.date_format in ("DD/MM/YYYY", "YYYY-MM-DD") else "DD/MM/YYYY"
        lock_mins = req.auto_lock_minutes if req.auto_lock_minutes in (0, 5, 15, 30, 60) else 15
        now = now_utc()

        existing = db.execute(
            select(user_preferences_tbl).where(user_preferences_tbl.c.ten_tk == ten_tk)
        ).first()
        values = {
            "language": lang,
            "date_format": date_fmt,
            "pos_scan_sound": bool(req.pos_scan_sound),
            "compact_table": bool(req.compact_table),
            "auto_lock_minutes": lock_mins,
            "updated_at": now,
        }
        if existing:
            db.execute(
                user_preferences_tbl.update()
                .where(user_preferences_tbl.c.ten_tk == ten_tk)
                .values(**values)
            )
        else:
            db.execute(user_preferences_tbl.insert().values(ten_tk=ten_tk, **values))

        _write_audit_log(
            db,
            actor_ten_tk=ten_tk,
            actor_name=acc["HoTen"],
            target_ten_tk=ten_tk,
            action="PREFERENCES_UPDATE",
            detail=f"Cập nhật tùy chỉnh cá nhân (ngôn ngữ={lang}, thu gọn={bool(req.compact_table)}, khóa={lock_mins}p)",
        )
        db.commit()
        return {
            "language": lang,
            "date_format": date_fmt,
            "pos_scan_sound": bool(req.pos_scan_sound),
            "compact_table": bool(req.compact_table),
            "auto_lock_minutes": lock_mins,
        }

    @router.post("/forgot-password")
    def forgot_password(req: ForgotPasswordPayload, db: Session = Depends(get_db)):
        ensure_auth_schema(db.get_bind())
        target = (req.TenTK or "").strip()
        if not target:
            raise HTTPException(status_code=400, detail="Vui lòng nhập tên tài khoản cần cấp lại mật khẩu.")

        acc = _fetch_account_row(db, target) or _fetch_customer_account_row(db, target)
        if acc:
            db.execute(
                password_reset_requests_tbl.insert().values(
                    ten_tk=acc["TenTK"],
                    reason=(req.reason or "Quên mật khẩu, đề nghị cấp lại").strip()[:240],
                    status="PENDING",
                    created_at=now_utc(),
                )
            )
            _write_audit_log(
                db,
                actor_ten_tk=acc["TenTK"],
                actor_name=acc["HoTen"],
                target_ten_tk=acc["TenTK"],
                action="FORGOT_PASSWORD_REQUEST",
                detail=(req.reason or "Yêu cầu cấp lại mật khẩu từ màn hình đăng nhập").strip()[:240],
            )
            db.commit()

        # Luôn trả thông điệp chung để không lộ trạng thái tồn tại hay thông tin cá nhân của nhân viên
        return {
            "message": "Nếu tài khoản tồn tại trong hệ thống, yêu cầu cấp lại mật khẩu đã được chuyển tới Cửa hàng trưởng để xác nhận."
        }

    @router.get("/admin/accounts")
    def admin_list_accounts(
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db),
    ):
        ensure_auth_schema(db.get_bind())
        _require_manager(db, authorization)

        rows = db.execute(
            text("""
                SELECT nv.MaNV, nv.HoTen, nv.ChucVu, nv.SDT, tk.MaTK, tk.TenTK, tk.HopDongLaoDong
                FROM TAIKHOAN tk
                JOIN NHANVIEN nv ON tk.MaNV = nv.MaNV
                ORDER BY nv.MaNV
            """)
        ).fetchall()

        sec_rows = db.execute(select(user_account_security_tbl)).mappings().all()
        sec_map = {r["ten_tk"]: dict(r) for r in sec_rows}

        pending_rows = db.execute(
            select(password_reset_requests_tbl).where(password_reset_requests_tbl.c.status == "PENDING")
        ).mappings().all()
        pending_map: Dict[str, Dict[str, Any]] = {}
        for pr in pending_rows:
            pending_map[pr["ten_tk"]] = {
                "id": pr["id"],
                "reason": pr["reason"],
                "created_at": pr["created_at"].isoformat() if pr["created_at"] else None,
            }

        items = []
        for raw in rows:
            m = dict(raw._mapping)
            ten_tk = _get_val(m, "TenTK", default="")
            ma_nv = _get_val(m, "MaNV", default="")
            acc_obj = {
                "TenTK": ten_tk,
                "MaNV": ma_nv,
                "MaTK": _get_val(m, "MaTK", default=""),
                "HoTen": _get_val(m, "HoTen", default=""),
                "ChucVu": _get_val(m, "ChucVu", default=""),
                "SDT": _get_val(m, "SDT", default=""),
                "HopDongLaoDong": _get_val(m, "HopDongLaoDong", default=""),
            }
            sec = sec_map.get(ten_tk) or _ensure_security_row(db, acc_obj)
            items.append({
                **acc_obj,
                "is_active": bool(sec.get("is_active", True)),
                "has_password": bool(sec.get("password_hash")),
                "must_change_password": bool(sec.get("must_change_password")),
                "last_login_at": sec.get("last_login_at").isoformat() if sec.get("last_login_at") else None,
                "pending_reset": pending_map.get(ten_tk),
            })
        return items

    @router.post("/admin/reset-password")
    def admin_reset_password(
        req: AdminResetPasswordPayload,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db),
    ):
        ensure_auth_schema(db.get_bind())
        mgr = _require_manager(db, authorization)["acc"]
        target_acc = _fetch_account_row(db, req.ten_tk)
        if not target_acc:
            raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản cần đặt lại mật khẩu.")

        validate_password_strength(req.new_password)
        _ensure_security_row(db, target_acc)

        now = now_utc()
        db.execute(
            user_account_security_tbl.update()
            .where(user_account_security_tbl.c.ten_tk == target_acc["TenTK"])
            .values(
                password_hash=hash_password(req.new_password),
                must_change_password=True,
                password_updated_at=now,
                updated_at=now,
            )
        )
        db.execute(
            password_reset_requests_tbl.update()
            .where(
                (password_reset_requests_tbl.c.ten_tk == target_acc["TenTK"])
                & (password_reset_requests_tbl.c.status == "PENDING")
            )
            .values(status="RESOLVED", resolved_by=mgr["TenTK"], resolved_at=now)
        )
        _write_audit_log(
            db,
            actor_ten_tk=mgr["TenTK"],
            actor_name=mgr["HoTen"],
            target_ten_tk=target_acc["TenTK"],
            action="ADMIN_RESET_PASSWORD",
            detail=f"Cửa hàng trưởng cấp/đặt lại mật khẩu mới cho {target_acc['HoTen']}",
        )
        db.commit()
        return {"message": f"Đã đặt lại mật khẩu cho tài khoản {target_acc['TenTK']}."}

    @router.post("/admin/status")
    def admin_toggle_status(
        req: AdminStatusPayload,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db),
    ):
        ensure_auth_schema(db.get_bind())
        mgr = _require_manager(db, authorization)["acc"]
        target_acc = _fetch_account_row(db, req.ten_tk)
        if not target_acc:
            raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản nhân viên.")
        if target_acc["TenTK"].lower() == mgr["TenTK"].lower() and not req.is_active:
            raise HTTPException(status_code=400, detail="Không thể tự khóa tài khoản đang đăng nhập.")

        _ensure_security_row(db, target_acc)
        now = now_utc()
        db.execute(
            user_account_security_tbl.update()
            .where(user_account_security_tbl.c.ten_tk == target_acc["TenTK"])
            .values(is_active=bool(req.is_active), updated_at=now)
        )
        _write_audit_log(
            db,
            actor_ten_tk=mgr["TenTK"],
            actor_name=mgr["HoTen"],
            target_ten_tk=target_acc["TenTK"],
            action="ADMIN_TOGGLE_STATUS",
            detail=f"{'Mở khóa' if req.is_active else 'Tạm khóa'} tài khoản {target_acc['TenTK']}",
        )
        db.commit()
        return {
            "message": f"Đã {'kích hoạt lại' if req.is_active else 'tạm khóa'} tài khoản {target_acc['TenTK']}.",
            "is_active": bool(req.is_active),
        }

    @router.post("/admin/role")
    def admin_change_role(
        req: AdminRolePayload,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db),
    ):
        ensure_auth_schema(db.get_bind())
        mgr = _require_manager(db, authorization)["acc"]
        target_acc = _fetch_account_row(db, req.ten_tk)
        if not target_acc:
            raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản nhân viên.")

        next_role = (req.chuc_vu or "").strip()
        if not next_role:
            raise HTTPException(status_code=400, detail="Chức vụ mới không được để trống.")
        if target_acc["TenTK"].lower() == mgr["TenTK"].lower() and not is_manager_role(next_role):
            raise HTTPException(status_code=400, detail="Không thể tự hạ quyền Cửa hàng trưởng của chính mình.")

        old_role = target_acc["ChucVu"]
        db.execute(
            text("UPDATE NHANVIEN SET ChucVu = :chuc_vu WHERE MaNV = :ma_nv"),
            {"chuc_vu": next_role, "ma_nv": target_acc["MaNV"]},
        )
        _write_audit_log(
            db,
            actor_ten_tk=mgr["TenTK"],
            actor_name=mgr["HoTen"],
            target_ten_tk=target_acc["TenTK"],
            action="ADMIN_CHANGE_ROLE",
            detail=f"Đổi chức vụ {target_acc['TenTK']}: {old_role} -> {next_role}",
        )
        db.commit()
        return {"message": f"Đã cập nhật chức vụ cho {target_acc['TenTK']} thành {next_role}.", "ChucVu": next_role}

    @router.get("/admin/audit-logs")
    def admin_audit_logs(
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_db),
    ):
        ensure_auth_schema(db.get_bind())
        _require_manager(db, authorization)
        rows = (
            db.execute(
                select(account_audit_logs_tbl)
                .order_by(account_audit_logs_tbl.c.id.desc())
                .limit(80)
            )
            .mappings()
            .all()
        )
        return [
            {
                "id": r["id"],
                "actor_ten_tk": r["actor_ten_tk"],
                "actor_name": r["actor_name"],
                "target_ten_tk": r["target_ten_tk"],
                "action": r["action"],
                "detail": r["detail"],
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
            }
            for r in rows
        ]

    return router
