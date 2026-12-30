import logging
import os
import random
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from typing import List, Optional
from urllib.parse import quote
from fastapi import FastAPI, Depends, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session

logger = logging.getLogger("winmart.api")

DATABASE_URL = os.environ.get("DATABASE_URL", "")
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgresql://") and "+psycopg" not in DATABASE_URL:
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

engine_kwargs = {"pool_pre_ping": True}
if DATABASE_URL.startswith("postgresql"):
    engine_kwargs["connect_args"] = {"connect_timeout": 10}

engine = create_engine(DATABASE_URL, **engine_kwargs) if DATABASE_URL else None
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine) if engine else None

BANK_BIN = os.environ.get("WINMART_QR_BANK_BIN", "970415")
BANK_ACCOUNT = os.environ.get("WINMART_QR_ACCOUNT_NO", "108866889999")
BANK_ACCOUNT_NAME = os.environ.get("WINMART_QR_ACCOUNT_NAME", "WINMART STORE HUE")


def build_vietqr_url(ma_hd: str, amount: float) -> str:
    safe_amount = max(0, int(round(amount or 0)))
    add_info = quote(f"WINMART {ma_hd}")
    acc_name = quote(BANK_ACCOUNT_NAME)
    return (
        f"https://img.vietqr.io/image/{BANK_BIN}-{BANK_ACCOUNT}-compact2.png"
        f"?amount={safe_amount}&addInfo={add_info}&accountName={acc_name}"
    )


def ensure_extended_schema():
    if not engine:
        return
    statements = [
        """
        ALTER TABLE HOADON
            ADD COLUMN IF NOT EXISTS KenhBanHang VARCHAR(30) NOT NULL DEFAULT 'Tại quầy',
            ADD COLUMN IF NOT EXISTS DiaChiGiaoHang TEXT,
            ADD COLUMN IF NOT EXISTS DonViVanChuyen VARCHAR(80),
            ADD COLUMN IF NOT EXISTS ThoiGianGiaoHang VARCHAR(80),
            ADD COLUMN IF NOT EXISTS TrangThaiThanhToan VARCHAR(40) NOT NULL DEFAULT 'Đã thanh toán',
            ADD COLUMN IF NOT EXISTS DiemSuDung INT NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS TienGiamTuDiem DECIMAL(18, 2) NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS DiemCong INT NOT NULL DEFAULT 0
        """,
        """
        ALTER TABLE LOAISANPHAM
            ADD COLUMN IF NOT EXISTS NguongTonToiThieu INT NOT NULL DEFAULT 15,
            ADD COLUMN IF NOT EXISTS SoNgayCanDate INT NOT NULL DEFAULT 3
        """,
        """
        ALTER TABLE SANPHAM
            ADD COLUMN IF NOT EXISTS MaVach VARCHAR(32),
            ADD COLUMN IF NOT EXISTS TrangThai VARCHAR(30) NOT NULL DEFAULT 'Đang bán'
        """,
        """
        ALTER TABLE CALAMVIEC
            ADD COLUMN IF NOT EXISTS NgayLamViec DATE NOT NULL DEFAULT CURRENT_DATE
        """,
        """
        ALTER TABLE HOADON
            ADD COLUMN IF NOT EXISTS MaCa VARCHAR(10),
            ADD COLUMN IF NOT EXISTS MaChongTrung VARCHAR(120)
        """,
    ]
    try:
        with engine.begin() as conn:
            for stmt in statements:
                conn.execute(text(stmt))
    except Exception as exc:
        logger.warning("Skipping ensure_extended_schema due to DB error: %s", exc)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_extended_schema()
    if engine:
        try:
            ensure_retail_core_schema(engine)
        except Exception as exc:
            logger.warning("Skipping ensure_retail_core_schema due to DB error: %s", exc)
        try:
            ensure_auth_schema(engine)
        except Exception as exc:
            logger.warning("Skipping ensure_auth_schema due to DB error: %s", exc)
    yield


app = FastAPI(title="WinMart POS & Management Online API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    if not SessionLocal:
        raise HTTPException(status_code=500, detail="Chưa cấu hình DATABASE_URL cho máy chủ.")
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


try:
    from retail_core import (
        category_inventory_configs,
        create_retail_router,
        ensure_retail_core_schema,
        cancel_invoice_atomic_tx,
        confirm_invoice_payment_tx,
        build_qr_data,
        invoices_tbl,
        invoice_items_tbl,
        invoice_item_lots_tbl,
        invoice_payments_tbl,
        inventory_lots,
        loyalty_accounts_tbl,
        loyalty_transactions_tbl,
        price_change_history_tbl,
        record_inventory_movement_tx,
        _resolve_tier,
    )
    from auth_core import (
        create_auth_router,
        ensure_auth_schema,
        login_with_password,
        require_optional_roles,
        require_roles,
        require_roles_with_claims,
    )
except ImportError:
    from winmart_backend.retail_core import (
        category_inventory_configs,
        create_retail_router,
        ensure_retail_core_schema,
        cancel_invoice_atomic_tx,
        confirm_invoice_payment_tx,
        build_qr_data,
        invoices_tbl,
        invoice_items_tbl,
        invoice_item_lots_tbl,
        invoice_payments_tbl,
        inventory_lots,
        loyalty_accounts_tbl,
        loyalty_transactions_tbl,
        price_change_history_tbl,
        record_inventory_movement_tx,
        _resolve_tier,
    )
    from winmart_backend.auth_core import (
        create_auth_router,
        ensure_auth_schema,
        login_with_password,
        require_optional_roles,
        require_roles,
        require_roles_with_claims,
    )


def _safe_log_movement(db: Session, **kwargs):
    ensure_retail_core_schema(db.get_bind())
    return record_inventory_movement_tx(db, **kwargs)


def _safe_log_price_change(
    db: Session,
    *,
    product_code: str,
    old_price: float,
    new_price: float,
    reason: str,
    scope_type: str = "product",
    scope_value: str = "",
    changed_by: str = "MANAGER",
):
    if abs(float(new_price) - float(old_price)) < 0.01:
        return
    ensure_retail_core_schema(db.get_bind())
    db.execute(
        price_change_history_tbl.insert().values(
            product_code=product_code,
            old_price=float(old_price),
            new_price=float(new_price),
            change_reason=reason,
            scope_type=scope_type,
            scope_value=scope_value or product_code,
            changed_by=changed_by or "MANAGER",
        )
    )


def _safe_sync_loyalty_checkout(
    db: Session,
    *,
    ma_kh: str,
    ten_kh: str,
    ma_hd: str,
    diem_truoc: int,
    diem_su_dung: int,
    tien_giam_tu_diem: float,
    diem_cong: int,
    diem_con_lai: int,
):
    ensure_retail_core_schema(db.get_bind())
    from sqlalchemy import select as sa_select

    acc = db.execute(
        sa_select(loyalty_accounts_tbl).where(loyalty_accounts_tbl.c.customer_code == ma_kh)
    ).mappings().first()
    if not acc:
        db.execute(
            loyalty_accounts_tbl.insert().values(
                customer_code=ma_kh,
                customer_name=ten_kh or ma_kh,
                phone=ma_kh,
                points_balance=max(0, diem_con_lai),
                lifetime_points=max(0, diem_truoc + diem_cong),
                tier=_resolve_tier(diem_truoc + diem_cong),
                version=1,
            )
        )
    else:
        next_life = int(acc["lifetime_points"] or 0) + max(0, diem_cong)
        db.execute(
            loyalty_accounts_tbl.update()
            .where(loyalty_accounts_tbl.c.customer_code == ma_kh)
            .values(
                points_balance=max(0, diem_con_lai),
                lifetime_points=next_life,
                tier=_resolve_tier(next_life),
                version=int(acc["version"] or 0) + 1,
            )
        )

    bal_after_redeem = max(0, diem_truoc - diem_su_dung)
    if diem_su_dung > 0:
        db.execute(
            loyalty_transactions_tbl.insert().values(
                customer_code=ma_kh,
                invoice_code=ma_hd,
                tx_type="REDEEM",
                points_delta=-diem_su_dung,
                vnd_equivalent=-float(tien_giam_tu_diem),
                balance_after=bal_after_redeem,
                idempotency_key=f"POS-REDEEM:{ma_hd}",
                note=f"Trừ {diem_su_dung} điểm cho hóa đơn {ma_hd}",
            )
        )
    if diem_cong > 0:
        db.execute(
            loyalty_transactions_tbl.insert().values(
                customer_code=ma_kh,
                invoice_code=ma_hd,
                tx_type="EARN",
                points_delta=diem_cong,
                vnd_equivalent=0,
                balance_after=max(0, diem_con_lai),
                idempotency_key=f"POS-EARN:{ma_hd}",
                note=f"Cộng +{diem_cong} điểm từ hóa đơn {ma_hd}",
            )
        )

app.include_router(create_retail_router(get_db))
app.include_router(create_auth_router(get_db))


class LoginRequest(BaseModel):
    TenTK: str
    MatKhau: Optional[str] = None


class RegisterCustomerRequest(BaseModel):
    MaKH: Optional[str] = None
    SDT: Optional[str] = None
    TenKH: str
    DiemTichLuy: int = 0
    MaNV: Optional[str] = None


class CartItem(BaseModel):
    MaSP: str
    SoLuong: int
    DonGia: float


class CheckoutRequest(BaseModel):
    MaHD: Optional[str] = None
    MaNV: str
    MaKH: Optional[str] = None
    HinhThucThanhToan: str
    TongTien: float
    SoTienGiamGia: float = 0
    DiemSuDung: int = 0
    TienGiamTuDiem: Optional[float] = None
    KenhBanHang: str = "Tại quầy"
    DiaChiGiaoHang: Optional[str] = None
    DonViVanChuyen: Optional[str] = None
    ThoiGianGiaoHang: Optional[str] = None
    TrangThaiThanhToan: Optional[str] = None
    BankBin: Optional[str] = None
    BankName: Optional[str] = None
    TransferContent: Optional[str] = None
    MaCa: Optional[str] = None
    MaChongTrung: Optional[str] = None
    items: List[CartItem]


class CategoryConfigUpdateRequest(BaseModel):
    NguongTonToiThieu: int
    SoNgayCanDate: int = 3


class CloseShiftRequest(BaseModel):
    MaNV: str
    TenCa: str
    TienKetDauCa: float = 500000
    DoanhThuTienMatThucTe: float


class ProductCreateRequest(BaseModel):
    MaSP: str
    TenSP: str
    MaLoai: str
    MaNCC: str
    HSD: str
    GiaNhap: float
    GiaBan: float
    DonVi: str
    SoLuongTonKho: int = 0


class ProductUpdateRequest(BaseModel):
    TenSP: str
    MaLoai: str
    MaNCC: str
    HSD: str
    GiaNhap: float
    GiaBan: float
    DonVi: str
    SoLuongTonKho: int


class ImportRequest(BaseModel):
    MaNCC: str
    MaSP: str
    SoLuongNhap: int
    DonGiaNhap: float
    TrangThaiKiemTra: str = "Đã đạt"
    HSD: Optional[str] = None


class DisposeRequest(BaseModel):
    MaSP: str
    SoLuongHuy: int
    LyDoHuy: str
    HinhThucXuLy: str = "Tiêu hủy tại chỗ"


class StaffCreateRequest(BaseModel):
    MaNV: str
    HoTen: str
    NgaySinh: str
    SoCCCD: str
    SDT: str
    DiaChi: Optional[str] = None
    ChucVu: str
    SoTKNH: Optional[str] = None
    NgayBatDau: str
    TenTK: Optional[str] = None
    HopDongLaoDong: Optional[str] = None


class ShiftAssignRequest(BaseModel):
    MaCa: Optional[str] = None
    TenCa: str
    MaNV: str
    TienKetDauCa: float = 500000
    DoanhThuTienMatThucTe: float = 0


class PromotionCreateRequest(BaseModel):
    MaKM: str
    TenCTKM: str
    LoaiKM: Optional[str] = None
    HinhThucKM: Optional[str] = None
    MucGiam: Optional[float] = None
    MucGiamGia: Optional[float] = None
    NgayBD: str
    NgayKT: str
    ChiHoiVien: Optional[int] = None
    DoiTuongApDung: Optional[str] = None
    MaSP: Optional[str] = None
    GiaKM: Optional[float] = None
    MaLoai: Optional[str] = None


class WarehouseBulkUpdateRequest(BaseModel):
    MaLoai: Optional[str] = None
    NhomBaoQuan: Optional[str] = None
    MaSPs: Optional[List[str]] = None
    PriceMode: Optional[str] = None
    PriceValue: Optional[float] = None
    StockMode: Optional[str] = None
    StockValue: Optional[int] = None
    HsdMode: Optional[str] = None
    HsdValue: Optional[str] = None


class PromotionApplyCategoryRequest(BaseModel):
    MaLoai: Optional[str] = None
    NhomBaoQuan: Optional[str] = None
    MaSPs: Optional[List[str]] = None
    GiamPhanTram: Optional[float] = None
    GiaKM: Optional[float] = None


def _get_val(mapping: dict, *keys, default=None):
    for k in keys:
        if k in mapping and mapping[k] is not None:
            return mapping[k]
        kl = k.lower()
        if kl in mapping and mapping[kl] is not None:
            return mapping[kl]
    return default


def _friendly_db_error(exc: Exception, default_msg: str) -> str:
    """Chuyển lỗi SQL/psycopg thành thông báo tiếng Việt an toàn, không lộ tên bảng hay câu SQL."""
    raw = str(exc).lower()
    if "uniqueviolation" in raw or "duplicate key" in raw:
        if "sanpham_pkey" in raw:
            return "Mã sản phẩm đã tồn tại trong hệ thống!"
        if "nhanvien_pkey" in raw:
            return "Mã nhân viên đã tồn tại trong hệ thống!"
        if "socccd" in raw:
            return "Số CCCD đã được đăng ký cho nhân viên khác!"
        if "sdt" in raw:
            return "Số điện thoại đã được đăng ký!"
        if "tentk" in raw:
            return "Tên tài khoản đã tồn tại!"
        if "ctkhuyenmai_pkey" in raw:
            return "Mã chương trình khuyến mãi đã tồn tại!"
        if "apdung_pkey" in raw:
            return "Sản phẩm này đã được gắn vào chương trình khuyến mãi này!"
        return "Dữ liệu bị trùng khóa, vui lòng kiểm tra lại!"
    if "foreignkeyviolation" in raw or "violates foreign key" in raw:
        return "Dữ liệu đang được liên kết ở chứng từ khác hoặc mã tham chiếu không tồn tại!"
    if "checkviolation" in raw or "violates check constraint" in raw:
        if "ck_giaban_gianhap" in raw:
            return "Giá bán không được nhỏ hơn giá nhập!"
        if "ck_ngaykm" in raw:
            return "Ngày kết thúc khuyến mãi không được sớm hơn ngày bắt đầu!"
        return "Giá trị nhập vào không hợp lệ (âm hoặc bằng 0)!"
    return default_msg


@app.get("/")
def health():
    return {"status": "ok", "service": "WinMart API"}


@app.post("/api/login")
def login(req: LoginRequest, db: Session = Depends(get_db)):
    return login_with_password(db, req.TenTK, req.MatKhau)


@app.get("/api/pos/products")
def get_pos_products(db: Session = Depends(get_db)):
    query = text("""
        SELECT
            sp.MaSP,
            COALESCE(sp.MaVach, sp.MaSP) AS MaVach,
            sp.TenSP,
            sp.GiaBan,
            sp.DonVi,
            sp.SoLuongTonKho,
            COALESCE(sp.TrangThai, 'Đang bán') AS TrangThai,
            sp.HSD,
            (sp.HSD - CURRENT_DATE) AS SoNgayConLai,
            lsp.TenLoai,
            lsp.NhomBaoQuan,
            MIN(
                CASE
                    WHEN km.MaKM IS NOT NULL
                         AND km.ChiHoiVien = 0
                         AND ad.GiaKM > 0
                         AND ad.GiaKM < sp.GiaBan
                    THEN ad.GiaKM
                    ELSE NULL
                END
            ) AS GiaKM,
            MIN(
                CASE
                    WHEN km.MaKM IS NOT NULL
                         AND km.ChiHoiVien = 0
                         AND ad.GiaKM > 0
                         AND ad.GiaKM < sp.GiaBan
                    THEN ad.GiaKM
                    ELSE NULL
                END
            ) AS GiaKMCongKhai,
            MIN(
                CASE
                    WHEN km.MaKM IS NOT NULL
                         AND ad.GiaKM > 0
                         AND ad.GiaKM < sp.GiaBan
                    THEN ad.GiaKM
                    ELSE NULL
                END
            ) AS GiaKMHoiVien
        FROM SANPHAM sp
        JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
        LEFT JOIN APDUNG ad ON sp.MaSP = ad.MaSP
        LEFT JOIN CTKHUYENMAI km ON ad.MaKM = km.MaKM
            AND CURRENT_DATE BETWEEN km.NgayBD AND km.NgayKT
        WHERE COALESCE(sp.TrangThai, 'Đang bán') <> 'Ngừng bán'
        GROUP BY
            sp.MaSP, sp.MaVach, sp.TenSP, sp.GiaBan, sp.DonVi,
            sp.SoLuongTonKho, sp.TrangThai, sp.HSD, lsp.TenLoai, lsp.NhomBaoQuan
        ORDER BY
            CASE
                WHEN (sp.HSD - CURRENT_DATE) < 0 THEN 2
                WHEN sp.SoLuongTonKho <= 0 THEN 1
                ELSE 0
            END ASC,
            sp.HSD ASC,
            sp.MaSP ASC
    """)
    rows = db.execute(query).fetchall()
    return [dict(r._mapping) for r in rows]


@app.get("/api/pos/customers/{sdt}")
def get_customer(sdt: str, db: Session = Depends(get_db)):
    query = text("""
        SELECT MaKH, TenKH, DiemTichLuy
        FROM KHACHHANG
        WHERE MaKH = :sdt
    """)
    row = db.execute(query, {"sdt": sdt.strip()}).first()
    if not row:
        raise HTTPException(status_code=404, detail="Không tìm thấy hội viên WinClub!")
    return dict(row._mapping)


@app.post("/api/pos/customers")
def register_customer(req: RegisterCustomerRequest, db: Session = Depends(get_db)):
    ma_kh = (req.MaKH or req.SDT or "").strip()
    ten_kh = req.TenKH.strip()
    if not ma_kh or not ten_kh:
        raise HTTPException(status_code=400, detail="Thiếu SĐT (MaKH) hoặc họ tên khách hàng!")

    existed = db.execute(
        text("SELECT MaKH, TenKH, DiemTichLuy FROM KHACHHANG WHERE MaKH = :ma_kh"),
        {"ma_kh": ma_kh},
    ).first()
    if existed:
        raise HTTPException(status_code=400, detail="Số điện thoại này đã đăng ký hội viên WinClub!")

    ma_nv = req.MaNV.strip() if req.MaNV and req.MaNV.strip() != "" else None
    diem = max(0, int(req.DiemTichLuy or 0))

    try:
        db.execute(
            text("""
                INSERT INTO KHACHHANG (MaKH, TenKH, DiemTichLuy, MaNV)
                VALUES (:ma_kh, :ten_kh, :diem, :ma_nv)
            """),
            {"ma_kh": ma_kh, "ten_kh": ten_kh, "diem": diem, "ma_nv": ma_nv},
        )
        db.commit()
        return {"MaKH": ma_kh, "TenKH": ten_kh, "DiemTichLuy": diem, "MaNV": ma_nv}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể đăng ký hội viên WinClub!"))


def _invoice_select_sql(where_sql: str = "", limit_sql: str = "LIMIT 25") -> str:
    return f"""
        SELECT
            hd.MaHD,
            hd.NgayTao,
            hd.HinhThucThanhToan,
            hd.TongTien,
            hd.SoTienGiamGia,
            hd.MaKH,
            kh.TenKH,
            hd.MaNV,
            nv.HoTen AS TenNhanVien,
            COALESCE(hd.KenhBanHang, 'Tại quầy') AS KenhBanHang,
            hd.DiaChiGiaoHang,
            hd.DonViVanChuyen,
            hd.ThoiGianGiaoHang,
            COALESCE(hd.TrangThaiThanhToan, 'Đã thanh toán') AS TrangThaiThanhToan,
            COALESCE(hd.DiemSuDung, 0) AS DiemSuDung,
            COALESCE(hd.TienGiamTuDiem, 0) AS TienGiamTuDiem,
            COALESCE(hd.DiemCong, 0) AS DiemCong
        FROM HOADON hd
        LEFT JOIN NHANVIEN nv ON hd.MaNV = nv.MaNV
        LEFT JOIN KHACHHANG kh ON hd.MaKH = kh.MaKH
        {where_sql}
        ORDER BY hd.NgayTao DESC, hd.MaHD DESC
        {limit_sql}
    """


@app.get("/api/pos/invoices")
def get_recent_invoices(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_roles(
        authorization,
        ("manager", "cashier"),
        "Chỉ Thu ngân hoặc Cửa hàng trưởng mới có quyền xem danh sách hóa đơn.",
    )
    rows = db.execute(text(_invoice_select_sql("", "LIMIT 40"))).fetchall()
    return [dict(r._mapping) for r in rows]


@app.get("/api/pos/invoices/search")
def search_invoices(
    q: str = "",
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_roles(
        authorization,
        ("manager", "cashier"),
        "Chỉ Thu ngân hoặc Cửa hàng trưởng mới có quyền tra cứu hóa đơn.",
    )
    keyword = f"%{q.strip()}%"
    rows = db.execute(
        text(
            _invoice_select_sql(
                "WHERE hd.MaHD ILIKE :kw OR COALESCE(hd.MaKH, '') ILIKE :kw OR COALESCE(kh.TenKH, '') ILIKE :kw",
                "LIMIT 40",
            )
        ),
        {"kw": keyword},
    ).fetchall()
    return [dict(r._mapping) for r in rows]


@app.get("/api/pos/invoices/{ma_hd}")
def get_invoice_detail(
    ma_hd: str,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    target = ma_hd.strip()
    header = db.execute(
        text(_invoice_select_sql("WHERE hd.MaHD = :ma_hd", "LIMIT 1")),
        {"ma_hd": target},
    ).mappings().first()
    if not header:
        raise HTTPException(status_code=404, detail="Không tìm thấy hóa đơn!")
    h_dict = dict(header)
    if authorization and str(authorization).startswith("Bearer "):
        claims = require_roles_with_claims(
            authorization,
            ("manager", "cashier", "customer"),
            "Không có quyền truy cập chi tiết hóa đơn.",
        )
        if claims.get("role") == "customer":
            owner_kh = str(_get_val(h_dict, "MaKH", default="") or "").strip()
            if owner_kh and str(claims.get("ma_nv") or "").strip() != owner_kh:
                raise HTTPException(status_code=403, detail="Bạn chỉ có quyền xem hóa đơn của chính mình.")
    else:
        raise HTTPException(status_code=401, detail="Vui lòng đăng nhập để xem chi tiết hóa đơn.")

    items_rows = db.execute(
        text("""
            SELECT
                g.MaSP,
                sp.TenSP,
                sp.DonVi,
                g.SoLuong,
                g.DonGia,
                (g.SoLuong * g.DonGia) AS ThanhTien
            FROM GOM g
            LEFT JOIN SANPHAM sp ON g.MaSP = sp.MaSP
            WHERE g.MaHD = :ma_hd
            ORDER BY g.MaSP ASC
        """),
        {"ma_hd": target},
    ).fetchall()

    tong_tien = float(_get_val(h_dict, "TongTien", default=0) or 0)
    httt = str(_get_val(h_dict, "HinhThucThanhToan", default="") or "")
    qr_url = build_vietqr_url(target, tong_tien) if ("QR" in httt.upper() or "CHUYỂN KHOẢN" in httt.upper()) else None
    return {
        **h_dict,
        "items": [dict(r._mapping) for r in items_rows],
        "QRUrl": qr_url,
        "BankInfo": {
            "BankBin": BANK_BIN,
            "AccountNo": BANK_ACCOUNT,
            "AccountName": BANK_ACCOUNT_NAME,
            "Content": f"WINMART {target}",
        },
    }


@app.post("/api/pos/checkout")
def checkout(
    req: CheckoutRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if not req.items:
        raise HTTPException(status_code=400, detail="Giỏ hàng đang trống!")
    if req.TongTien < 0 or req.SoTienGiamGia < 0 or req.DiemSuDung < 0:
        raise HTTPException(status_code=400, detail="Số tiền hoặc điểm thanh toán không hợp lệ!")
    for item in req.items:
        if item.SoLuong <= 0 or item.DonGia < 0:
            raise HTTPException(status_code=400, detail=f"Số lượng hoặc đơn giá sản phẩm {item.MaSP} không hợp lệ!")

    requested_hd = (req.MaHD or "").strip()[:10]
    ma_hd = requested_hd if requested_hd else f"HD{random.randint(100000, 999999)}"
    ma_kh = req.MaKH.strip() if req.MaKH and req.MaKH.strip() != "" else None
    kenh_ban = (req.KenhBanHang or "Tại quầy").strip() or "Tại quầy"
    if kenh_ban.lower() != "online":
        require_roles(
            authorization,
            ("manager", "cashier"),
            "Chỉ Thu ngân hoặc Cửa hàng trưởng mới được xuất hóa đơn bán hàng tại quầy.",
        )
    elif authorization and str(authorization).startswith("Bearer "):
        require_roles(
            authorization,
            ("manager", "cashier", "customer"),
            "Tài khoản không có quyền đặt đơn hàng Online.",
        )
    diem_su_dung = max(0, int(req.DiemSuDung or 0))
    tien_giam_tu_diem = float(diem_su_dung * 100)

    if kenh_ban.lower() == "online" and not (req.DiaChiGiaoHang and req.DiaChiGiaoHang.strip()):
        raise HTTPException(status_code=400, detail="Đơn hàng Online cần nhập địa điểm giao hàng!")

    is_pg = db.get_bind().dialect.name == "postgresql"

    try:
        ensure_retail_core_schema(db.get_bind())
        ten_kh = None
        diem_truoc = 0
        diem_con_lai = 0
        diem_cong = 0

        if diem_su_dung > 0 and not ma_kh:
            raise HTTPException(status_code=400, detail="Cần chọn hội viên WinClub để sử dụng điểm tích lũy!")

        if ma_kh:
            kh_sql = "SELECT MaKH, TenKH, DiemTichLuy FROM KHACHHANG WHERE MaKH = :ma_kh" + (" FOR UPDATE" if is_pg else "")
            kh_row = db.execute(text(kh_sql), {"ma_kh": ma_kh}).mappings().first()
            if not kh_row:
                raise HTTPException(status_code=404, detail="Không tìm thấy hội viên WinClub!")
            kh_dict = dict(kh_row)
            ten_kh = _get_val(kh_dict, "TenKH", default=ma_kh)
            diem_truoc = int(_get_val(kh_dict, "DiemTichLuy", default=0) or 0)
            if diem_su_dung > diem_truoc:
                raise HTTPException(
                    status_code=400,
                    detail=f"Điểm sử dụng ({diem_su_dung}) vượt quá số điểm tích lũy hiện có ({diem_truoc})!",
                )

        ma_chong_trung = req.MaChongTrung.strip() if req.MaChongTrung and req.MaChongTrung.strip() else None
        if ma_chong_trung:
            existed_hd = db.execute(
                text("SELECT MaHD, NgayTao, TongTien FROM HOADON WHERE MaChongTrung = :mct"),
                {"mct": ma_chong_trung},
            ).mappings().first()
            if existed_hd:
                hd_d = dict(existed_hd)
                return get_invoice_detail(str(_get_val(hd_d, "MaHD", default=ma_hd)), authorization=authorization, db=db)

        resolved_ma_ca = req.MaCa.strip() if req.MaCa and req.MaCa.strip() else None
        if not resolved_ma_ca and req.MaNV:
            ca_row = db.execute(
                text("SELECT MaCa FROM CALAMVIEC WHERE MaNV = :ma_nv ORDER BY NgayLamViec DESC, MaCa DESC"),
                {"ma_nv": req.MaNV.strip()},
            ).mappings().first()
            if ca_row:
                resolved_ma_ca = _get_val(dict(ca_row), "MaCa", default=None)

        while db.execute(text("SELECT 1 FROM HOADON WHERE MaHD = :ma_hd"), {"ma_hd": ma_hd}).first():
            ma_hd = f"HD{random.randint(100000, 999999)}"

        is_transfer_like = any(
            k in (req.HinhThucThanhToan or "").upper()
            for k in ("QR", "CHUYỂN KHOẢN", "CK", "VNPAY", "THẺ", "ONLINE")
        )
        trang_thai_tt = (
            req.TrangThaiThanhToan.strip()
            if req.TrangThaiThanhToan and req.TrangThaiThanhToan.strip()
            else ("Chờ thanh toán" if is_transfer_like else "Đã thanh toán")
        )
        is_paid_status = "chờ" not in trang_thai_tt.lower() and "hủy" not in trang_thai_tt.lower()

        # Kiểm tra sản phẩm, khóa dòng tồn kho (FOR UPDATE) & tính đơn giá chuẩn từ máy chủ
        server_items_subtotal = 0.0
        verified_items = []
        for item in req.items:
            sp_sql = """
                SELECT sp.TenSP, sp.DonVi, sp.GiaBan, sp.GiaNhap, sp.SoLuongTonKho,
                       COALESCE(sp.TrangThai, 'Đang bán') AS TrangThai,
                       (sp.HSD - CURRENT_DATE) AS SoNgayConLai,
                       MIN(CASE
                           WHEN km.MaKM IS NOT NULL AND ad.GiaKM > 0 AND ad.GiaKM < sp.GiaBan
                                AND (km.ChiHoiVien = 0 OR :has_member = 1)
                           THEN ad.GiaKM ELSE NULL
                       END) AS MinPromoPrice
                FROM SANPHAM sp
                LEFT JOIN APDUNG ad ON sp.MaSP = ad.MaSP
                LEFT JOIN CTKHUYENMAI km ON ad.MaKM = km.MaKM
                    AND CURRENT_DATE BETWEEN km.NgayBD AND km.NgayKT
                WHERE sp.MaSP = :ma_sp
                GROUP BY sp.MaSP, sp.TenSP, sp.DonVi, sp.GiaBan, sp.GiaNhap, sp.SoLuongTonKho, sp.TrangThai, sp.HSD
            """
            if is_pg:
                db.execute(text("SELECT MaSP FROM SANPHAM WHERE MaSP = :ma_sp FOR UPDATE"), {"ma_sp": item.MaSP})
            sp_row = db.execute(
                text(sp_sql),
                {"ma_sp": item.MaSP, "has_member": 1 if ma_kh else 0},
            ).mappings().first()
            if not sp_row:
                raise HTTPException(status_code=400, detail=f"Sản phẩm {item.MaSP} không tồn tại!")
            sp_dict = dict(sp_row)
            trang_thai_sp = str(_get_val(sp_dict, "TrangThai", default="Đang bán") or "Đang bán")
            if trang_thai_sp == "Ngừng bán":
                raise HTTPException(status_code=400, detail=f"Sản phẩm {item.MaSP} đã ngừng bán!")
            so_ngay = _get_val(sp_dict, "SoNgayConLai", default=0)
            ten_sp = _get_val(sp_dict, "TenSP", default=item.MaSP)
            don_vi = _get_val(sp_dict, "DonVi", default="SP")
            if so_ngay is not None and int(so_ngay) < 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Sản phẩm {ten_sp} ({item.MaSP}) đã hết hạn sử dụng — không thể bán!",
                )
            ton_kho = _get_val(sp_dict, "SoLuongTonKho", default=0)
            if ton_kho < item.SoLuong:
                raise HTTPException(
                    status_code=400,
                    detail=f"Sản phẩm {item.MaSP} không đủ số lượng tồn kho!",
                )
            gia_ban = float(_get_val(sp_dict, "GiaBan", default=0) or 0)
            gia_nhap = float(_get_val(sp_dict, "GiaNhap", default=0) or 0)
            promo_min = _get_val(sp_dict, "MinPromoPrice", default=None)
            authoritative_unit = float(promo_min) if promo_min is not None else gia_ban
            # Cho phép sai lệch làm tròn / giảm hạng thành viên (tối đa 10% trên giá áp dụng), chặn thao túng giá về 0đ
            min_allowed_unit = max(gia_nhap, round(authoritative_unit * 0.9, 0))
            if gia_ban > 0 and (float(item.DonGia) <= 0 or float(item.DonGia) < min_allowed_unit):
                raise HTTPException(
                    status_code=400,
                    detail=f"Đơn giá sản phẩm {ten_sp} ({item.MaSP}) không hợp lệ hoặc thấp hơn giá sàn quy định.",
                )
            verified_unit = float(item.DonGia) if float(item.DonGia) >= min_allowed_unit else authoritative_unit
            server_items_subtotal += round(verified_unit * item.SoLuong, 2)
            verified_items.append({
                "MaSP": item.MaSP,
                "TenSP": ten_sp,
                "DonVi": don_vi,
                "SoLuong": item.SoLuong,
                "DonGia": verified_unit,
                "TonKho": ton_kho,
            })

        tien_giam_tu_diem = min(server_items_subtotal, tien_giam_tu_diem)
        safe_discount_total = min(server_items_subtotal, max(float(req.SoTienGiamGia or 0), tien_giam_tu_diem))
        min_payable = max(0.0, server_items_subtotal - safe_discount_total)
        # Không cho phép client hạ TongTien thấp hơn mức tối thiểu sau giảm giá hợp lệ
        computed_total = max(min_payable, float(req.TongTien))
        if ma_kh:
            diem_cong = int(computed_total // 10000)

        db.execute(
            text("""
                INSERT INTO HOADON (
                    MaHD, HinhThucThanhToan, TongTien, SoTienGiamGia, MaKH, MaNV, MaCa, MaChongTrung,
                    KenhBanHang, DiaChiGiaoHang, DonViVanChuyen, ThoiGianGiaoHang,
                    TrangThaiThanhToan, DiemSuDung, TienGiamTuDiem, DiemCong
                )
                VALUES (
                    :ma_hd, :httt, :tong_tien, :giam_gia, :ma_kh, :ma_nv, :ma_ca, :ma_chong_trung,
                    :kenh_ban, :dia_chi, :don_vi_vc, :thoi_gian_giao,
                    :trang_thai_tt, :diem_su_dung, :tien_giam_diem, :diem_cong
                )
            """),
            {
                "ma_hd": ma_hd,
                "httt": req.HinhThucThanhToan,
                "tong_tien": computed_total,
                "giam_gia": safe_discount_total,
                "ma_kh": ma_kh,
                "ma_nv": req.MaNV,
                "ma_ca": resolved_ma_ca,
                "ma_chong_trung": ma_chong_trung,
                "kenh_ban": kenh_ban,
                "dia_chi": req.DiaChiGiaoHang.strip() if req.DiaChiGiaoHang else None,
                "don_vi_vc": req.DonViVanChuyen.strip() if req.DonViVanChuyen else None,
                "thoi_gian_giao": req.ThoiGianGiaoHang.strip() if req.ThoiGianGiaoHang else None,
                "trang_thai_tt": trang_thai_tt,
                "diem_su_dung": diem_su_dung,
                "tien_giam_diem": tien_giam_tu_diem,
                "diem_cong": diem_cong,
            },
        )

        invoice_items = []
        for item in verified_items:
            ten_sp = item["TenSP"]
            don_vi = item["DonVi"]
            ton_kho = item["TonKho"]

            db.execute(
                text("""
                    INSERT INTO GOM (MaHD, MaSP, SoLuong, DonGia)
                    VALUES (:ma_hd, :ma_sp, :so_luong, :don_gia)
                """),
                {
                    "ma_hd": ma_hd,
                    "ma_sp": item["MaSP"],
                    "so_luong": item["SoLuong"],
                    "don_gia": item["DonGia"],
                },
            )

            db.execute(
                text("""
                    UPDATE SANPHAM
                    SET SoLuongTonKho = SoLuongTonKho - :so_luong
                    WHERE MaSP = :ma_sp
                """),
                {"so_luong": item["SoLuong"], "ma_sp": item["MaSP"]},
            )
            _safe_log_movement(
                db,
                product_code=item["MaSP"],
                product_name=ten_sp,
                movement_type="SALE",
                qty_delta=-int(item["SoLuong"]),
                qty_before=int(ton_kho),
                qty_after=int(ton_kho) - int(item["SoLuong"]),
                unit=don_vi,
                location_from="Quầy trưng bày",
                location_to=f"Khách hàng ({kenh_ban})",
                reason=f"Bán hàng POS / hóa đơn {ma_hd}",
                ref_code=ma_hd,
                actor_code=req.MaNV,
                actor_name=req.MaNV,
                actor_role="cashier",
            )
            invoice_items.append({
                "MaSP": item["MaSP"],
                "TenSP": ten_sp,
                "DonVi": don_vi,
                "SoLuong": item["SoLuong"],
                "DonGia": item["DonGia"],
                "ThanhTien": round(item["SoLuong"] * item["DonGia"], 2),
                "lot_allocations": [],
            })

            # Đồng bộ trừ lô FEFO nếu sản phẩm có tồn trong inventory_lots (cùng Transaction)
            try:
                from sqlalchemy import select as sa_select
                valid_lots = db.execute(
                    sa_select(inventory_lots)
                    .where(
                        inventory_lots.c.product_code == item["MaSP"],
                        inventory_lots.c.quantity_on_hand > 0,
                        inventory_lots.c.expires_at >= date.today(),
                    )
                    .order_by(inventory_lots.c.expires_at.asc(), inventory_lots.c.received_at.asc(), inventory_lots.c.id.asc())
                ).mappings().all()
                rem_lot = int(item["SoLuong"])
                for lot in valid_lots:
                    if rem_lot <= 0:
                        break
                    take = min(rem_lot, int(lot["quantity_on_hand"]))
                    new_lot_qty = int(lot["quantity_on_hand"]) - take
                    db.execute(
                        inventory_lots.update()
                        .where(inventory_lots.c.id == lot["id"])
                        .values(
                            quantity_on_hand=new_lot_qty,
                            status="depleted" if new_lot_qty == 0 else "active",
                        )
                    )
                    invoice_items[-1]["lot_allocations"].append({"lot_id": lot["id"], "qty_deducted": take})
                    rem_lot -= take
            except Exception as fefo_exc:
                logger.warning("FEFO lot sync warning for %s (%s): %s", item["MaSP"], ma_hd, fefo_exc)

        diem_cong_thuc = diem_cong if is_paid_status else 0
        if ma_kh:
            diem_con_lai = max(0, diem_truoc - diem_su_dung + diem_cong_thuc)
            db.execute(
                text("""
                    UPDATE KHACHHANG
                    SET DiemTichLuy = :diem_moi
                    WHERE MaKH = :ma_kh
                """),
                {"diem_moi": diem_con_lai, "ma_kh": ma_kh},
            )
            _safe_sync_loyalty_checkout(
                db,
                ma_kh=ma_kh,
                ten_kh=ten_kh or ma_kh,
                ma_hd=ma_hd,
                diem_truoc=diem_truoc,
                diem_su_dung=diem_su_dung,
                tien_giam_tu_diem=tien_giam_tu_diem,
                diem_cong=diem_cong_thuc,
                diem_con_lai=diem_con_lai,
            )

        nv_row = db.execute(
            text("SELECT HoTen FROM NHANVIEN WHERE MaNV = :ma_nv"),
            {"ma_nv": req.MaNV},
        ).mappings().first()
        ten_nv = _get_val(dict(nv_row), "HoTen", default=req.MaNV) if nv_row else req.MaNV

        # Đồng bộ hóa đơn điện tử + chứng từ thanh toán + phân bổ lô vào cùng Transaction
        qr_info = build_qr_data(ma_hd, computed_total) if is_transfer_like else {}
        transfer_content = (req.TransferContent or qr_info.get("transfer_content") or f"WINMART {ma_hd}").strip()
        qr_url = qr_info.get("qr_url") if is_transfer_like else None
        try:
            with db.begin_nested():
                einv_res = db.execute(
                    invoices_tbl.insert().values(
                        invoice_code=ma_hd,
                        sales_channel="online" if kenh_ban.lower() == "online" else "in_store",
                        status="completed" if is_paid_status else "pending_payment",
                        customer_code=ma_kh,
                        customer_name_snapshot=ten_kh,
                        customer_phone_snapshot=ma_kh,
                        cashier_code=req.MaNV,
                        cashier_name_snapshot=ten_nv,
                        delivery_address=req.DiaChiGiaoHang.strip() if req.DiaChiGiaoHang else None,
                        shipping_carrier=req.DonViVanChuyen.strip() if req.DonViVanChuyen else ("WinMart Express" if kenh_ban.lower() == "online" else "Nhận trực tiếp tại quầy"),
                        delivery_window=req.ThoiGianGiaoHang.strip() if req.ThoiGianGiaoHang else ("Giao nhanh 2-4 giờ" if kenh_ban.lower() == "online" else "Ngay tại quầy"),
                        subtotal_amount=float(computed_total) + float(safe_discount_total or 0),
                        promo_discount_amount=max(0.0, float(safe_discount_total or 0) - float(tien_giam_tu_diem or 0)),
                        points_used=diem_su_dung,
                        points_discount_amount=tien_giam_tu_diem,
                        points_earned=diem_cong,
                        total_amount=float(computed_total),
                        idempotency_key=ma_chong_trung or f"POS:{ma_hd}",
                    )
                )
                einv_id = einv_res.inserted_primary_key[0]
                for it in invoice_items:
                    ii_res = db.execute(
                        invoice_items_tbl.insert().values(
                            invoice_id=einv_id,
                            product_code=it["MaSP"],
                            product_name_snapshot=it["TenSP"],
                            category_code_snapshot="",
                            unit_snapshot=it["DonVi"],
                            qty=it["SoLuong"],
                            original_price_snapshot=it["DonGia"],
                            unit_price_snapshot=it["DonGia"],
                            line_total=it["ThanhTien"],
                        )
                    )
                    ii_id = ii_res.inserted_primary_key[0]
                    for alloc in it.get("lot_allocations", []):
                        db.execute(
                            invoice_item_lots_tbl.insert().values(
                                invoice_id=einv_id,
                                invoice_item_id=ii_id,
                                lot_id=alloc["lot_id"],
                                product_code=it["MaSP"],
                                qty_deducted=alloc["qty_deducted"],
                            )
                        )
                db.execute(
                    invoice_payments_tbl.insert().values(
                        invoice_id=einv_id,
                        payment_method=req.HinhThucThanhToan,
                        payment_status="paid" if is_paid_status else "pending",
                        amount=float(computed_total),
                        bank_bin=req.BankBin or qr_info.get("bank_bin") or BANK_BIN,
                        bank_account=BANK_ACCOUNT,
                        bank_account_name=req.BankName or BANK_ACCOUNT_NAME,
                        transfer_content=transfer_content,
                        qr_payload=qr_info.get("qr_payload"),
                        qr_url=qr_url,
                        paid_at=datetime.now() if is_paid_status else None,
                    )
                )
        except Exception as einv_exc:
            logger.exception("E-invoice snapshot sync warning for %s: %s", ma_hd, einv_exc)

        db.commit()
        clean_items = [{k: v for k, v in it.items() if k != "lot_allocations"} for it in invoice_items]
        return {
            "message": "Thanh toán thành công!" if is_paid_status else "Đã lập hóa đơn chờ thanh toán!",
            "MaHD": ma_hd,
            "NgayTao": datetime.now().isoformat(),
            "MaNV": req.MaNV,
            "MaCa": resolved_ma_ca,
            "TenNhanVien": ten_nv,
            "MaKH": ma_kh,
            "TenKH": ten_kh,
            "HinhThucThanhToan": req.HinhThucThanhToan,
            "KenhBanHang": kenh_ban,
            "DiaChiGiaoHang": req.DiaChiGiaoHang,
            "DonViVanChuyen": req.DonViVanChuyen,
            "ThoiGianGiaoHang": req.ThoiGianGiaoHang,
            "TrangThaiThanhToan": trang_thai_tt,
            "TongTien": computed_total,
            "SoTienGiamGia": safe_discount_total,
            "DiemTruoc": diem_truoc,
            "DiemSuDung": diem_su_dung,
            "TienGiamTuDiem": tien_giam_tu_diem,
            "DiemCong": diem_cong,
            "DiemConLai": diem_con_lai,
            "items": clean_items,
            "QRUrl": qr_url,
            "BankInfo": {
                "BankBin": req.BankBin or BANK_BIN,
                "BankName": req.BankName or "VietinBank",
                "AccountNo": BANK_ACCOUNT,
                "AccountName": BANK_ACCOUNT_NAME,
                "Content": transfer_content,
            },
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=_friendly_db_error(e, "Lỗi xử lý hóa đơn!"))


@app.post("/api/pos/invoices/{ma_hd}/confirm-payment")
def confirm_pos_invoice_payment(
    ma_hd: str,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_roles(
        authorization,
        ("manager", "cashier"),
        "Chỉ Thu ngân hoặc Cửa hàng trưởng mới có quyền xác nhận đối soát thanh toán.",
    )
    ensure_retail_core_schema(db.get_bind())
    return confirm_invoice_payment_tx(db, ma_hd)


class CancelPosInvoiceRequest(BaseModel):
    reason: str = "Khách hàng / Quản lý yêu cầu hủy đơn"


@app.post("/api/pos/invoices/{ma_hd}/cancel")
def cancel_pos_invoice(
    ma_hd: str,
    req: Optional[CancelPosInvoiceRequest] = None,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager",),
        "Chỉ Cửa hàng trưởng mới có quyền hủy/xóa hóa đơn đã thanh toán.",
    )
    ensure_retail_core_schema(db.get_bind())
    reason = (req.reason if req else "Hủy đơn hàng") or "Hủy đơn hàng"
    try:
        return cancel_invoice_atomic_tx(db, ma_hd, reason)
    except HTTPException as exc:
        if exc.status_code != 404:
            raise
    # Fallback nếu hóa đơn cũ chỉ tồn tại trong bảng HOADON
    target = ma_hd.strip()
    hd = db.execute(
        text("SELECT MaHD, MaKH, TrangThaiThanhToan, DiemSuDung, DiemCong FROM HOADON WHERE MaHD = :ma_hd"),
        {"ma_hd": target},
    ).mappings().first()
    if not hd:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy hóa đơn {target}.")
    hd_d = dict(hd)
    if str(_get_val(hd_d, "TrangThaiThanhToan", default="") or "").lower().startswith("đã hủy"):
        raise HTTPException(status_code=400, detail=f"Hóa đơn {target} đã được hủy trước đó.")
    try:
        gom_rows = db.execute(
            text("SELECT g.MaSP, g.SoLuong, sp.TenSP, sp.DonVi, sp.SoLuongTonKho FROM GOM g LEFT JOIN SANPHAM sp ON g.MaSP = sp.MaSP WHERE g.MaHD = :ma_hd"),
            {"ma_hd": target},
        ).fetchall()
        for r in gom_rows:
            qty_b = int(r[1] or 0)
            old_q = int(r[4] or 0)
            db.execute(
                text("UPDATE SANPHAM SET SoLuongTonKho = SoLuongTonKho + :sl WHERE MaSP = :sp"),
                {"sl": qty_b, "sp": r[0]},
            )
            _safe_log_movement(
                db,
                product_code=r[0],
                product_name=r[2] or r[0],
                movement_type="SALE_RETURN",
                qty_delta=qty_b,
                qty_before=old_q,
                qty_after=old_q + qty_b,
                unit=r[3] or "SP",
                location_from="Khách hàng / Hủy đơn",
                location_to="Quầy trưng bày",
                reason=f"Hoàn tồn hủy hóa đơn {target}: {reason}",
                ref_code=target,
                actor_code="MANAGER",
                actor_name="Cửa hàng trưởng",
                actor_role="manager",
            )
        ma_kh = _get_val(hd_d, "MaKH", default=None)
        pts_used = int(_get_val(hd_d, "DiemSuDung", default=0) or 0)
        pts_earned = int(_get_val(hd_d, "DiemCong", default=0) or 0)
        if ma_kh and (pts_used > 0 or pts_earned > 0):
            db.execute(
                text("UPDATE KHACHHANG SET DiemTichLuy = GREATEST(0, DiemTichLuy + :used - :earned) WHERE MaKH = :kh"),
                {"used": pts_used, "earned": pts_earned, "kh": ma_kh},
            )
        db.execute(text("UPDATE HOADON SET TrangThaiThanhToan = 'Đã hủy' WHERE MaHD = :ma_hd"), {"ma_hd": target})
        db.commit()
        return {"message": f"Đã hủy hóa đơn {target}, hoàn trả tồn kho và điểm hội viên.", "MaHD": target, "status": "cancelled"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=_friendly_db_error(e, "Không thể hủy hóa đơn!"))


@app.get("/api/pos/shift-expected")
def get_shift_expected_cash(
    ma_nv: Optional[str] = None,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_roles(
        authorization,
        ("manager", "cashier"),
        "Chỉ Thu ngân hoặc Cửa hàng trưởng mới có quyền xem doanh thu két ca.",
    )
    params = {}
    nv_filter = ""
    if ma_nv and ma_nv.strip():
        nv_filter = "AND hd.MaNV = :ma_nv"
        params["ma_nv"] = ma_nv.strip()

    row = db.execute(
        text(f"""
            SELECT
                COALESCE(SUM(CASE WHEN hd.HinhThucThanhToan = 'Tiền mặt' THEN hd.TongTien ELSE 0 END), 0) AS TienMatHeThong,
                COUNT(CASE WHEN hd.HinhThucThanhToan = 'Tiền mặt' THEN 1 END) AS SoDonTienMat,
                COALESCE(SUM(CASE WHEN hd.HinhThucThanhToan != 'Tiền mặt' THEN hd.TongTien ELSE 0 END), 0) AS TienChuyenKhoanQR,
                COUNT(CASE WHEN hd.HinhThucThanhToan != 'Tiền mặt' THEN 1 END) AS SoDonChuyenKhoanQR
            FROM HOADON hd
            WHERE CAST(hd.NgayTao AS DATE) = CURRENT_DATE
              AND COALESCE(hd.TrangThaiThanhToan, '') NOT IN ('Đã hủy', 'Hủy giao dịch')
              {nv_filter}
        """),
        params,
    ).mappings().first()
    data = dict(row) if row else {}
    open_cash = 500000.0
    if ma_nv and ma_nv.strip():
        ca_open = db.execute(
            text("SELECT TienKetDauCa FROM CALAMVIEC WHERE MaNV = :ma_nv ORDER BY NgayLamViec DESC, MaCa DESC"),
            {"ma_nv": ma_nv.strip()},
        ).mappings().first()
        if ca_open:
            open_cash = float(_get_val(dict(ca_open), "TienKetDauCa", default=500000) or 500000)
    tien_mat = float(_get_val(data, "TienMatHeThong", default=0) or 0)
    tien_ck_qr = float(_get_val(data, "TienChuyenKhoanQR", default=0) or 0)
    return {
        "TienMatHeThong": tien_mat,
        "SoDonTienMat": int(_get_val(data, "SoDonTienMat", default=0) or 0),
        "TienChuyenKhoanQR": tien_ck_qr,
        "SoDonChuyenKhoanQR": int(_get_val(data, "SoDonChuyenKhoanQR", default=0) or 0),
        "TongDoanhThuHeThong": tien_mat + tien_ck_qr,
        "TienKetDauCa": open_cash,
    }


@app.post("/api/pos/close-shift")
def close_shift(
    req: CloseShiftRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_roles(
        authorization,
        ("manager", "cashier"),
        "Chỉ Thu ngân hoặc Cửa hàng trưởng mới có quyền chốt ca làm việc.",
    )
    if not req.TenCa or not req.TenCa.strip():
        raise HTTPException(status_code=400, detail="Vui lòng nhập tên ca làm việc!")
    ma_ca = f"CA{random.randint(100000, 999999)}"
    try:
        db.execute(
            text("""
                INSERT INTO CALAMVIEC (MaCa, TenCa, TienKetDauCa, DoanhThuTienMatThucTe, MaNV)
                VALUES (:ma_ca, :ten_ca, :tien_ket, :doanh_thu, :ma_nv)
            """),
            {
                "ma_ca": ma_ca,
                "ten_ca": req.TenCa.strip(),
                "tien_ket": max(0.0, float(req.TienKetDauCa)),
                "doanh_thu": max(0.0, float(req.DoanhThuTienMatThucTe)),
                "ma_nv": req.MaNV.strip(),
            },
        )
        db.commit()
        return {"message": "Chốt ca thành công!", "MaCa": ma_ca}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể chốt ca làm việc!"))


@app.get("/api/warehouse/categories")
def get_categories(db: Session = Depends(get_db)):
    rows = db.execute(
        text("""
            SELECT
                MaLoai,
                TenLoai,
                NhomBaoQuan,
                ApDungWinX,
                COALESCE(NguongTonToiThieu, 15) AS NguongTonToiThieu,
                COALESCE(SoNgayCanDate, 3) AS SoNgayCanDate
            FROM LOAISANPHAM
            ORDER BY MaLoai
        """)
    ).fetchall()
    return [dict(r._mapping) for r in rows]


@app.put("/api/warehouse/categories/{ma_loai}")
def update_category_config(
    ma_loai: str,
    req: CategoryConfigUpdateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager", "warehouse"),
        "Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới được cấu hình ngưỡng cảnh báo kho.",
    )
    if req.NguongTonToiThieu < 0 or req.SoNgayCanDate < 0:
        raise HTTPException(status_code=400, detail="Ngưỡng tồn tối thiểu và số ngày cận date không được âm!")
    target = ma_loai.strip()
    row = db.execute(
        text("SELECT MaLoai, TenLoai, NhomBaoQuan FROM LOAISANPHAM WHERE MaLoai = :ma_loai"),
        {"ma_loai": target},
    ).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Không tìm thấy loại sản phẩm!")
    try:
        db.execute(
            text("""
                UPDATE LOAISANPHAM
                SET NguongTonToiThieu = :nguong, SoNgayCanDate = :can_date
                WHERE MaLoai = :ma_loai
            """),
            {"nguong": int(req.NguongTonToiThieu), "can_date": int(req.SoNgayCanDate), "ma_loai": target},
        )
        ensure_retail_core_schema(db.get_bind())
        cfg_existed = db.execute(
            text("SELECT 1 FROM category_inventory_configs WHERE category_code = :c"),
            {"c": target},
        ).first()
        if cfg_existed:
            db.execute(
                text("""
                    UPDATE category_inventory_configs
                    SET min_stock_threshold = :nguong, near_expiry_days = :can_date
                    WHERE category_code = :c
                """),
                {"nguong": int(req.NguongTonToiThieu), "can_date": int(req.SoNgayCanDate), "c": target},
            )
        db.commit()
        return {"message": f"Đã lưu cấu hình ngưỡng tồn kho cho {target}!", "MaLoai": target}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể cập nhật cấu hình loại hàng!"))


@app.get("/api/warehouse/products")
def get_warehouse_products(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    role = require_optional_roles(
        authorization,
        ("manager", "warehouse", "cashier"),
        "Không có quyền truy cập dữ liệu sản phẩm kho.",
    )
    query = text("""
        SELECT
            sp.MaSP,
            COALESCE(sp.MaVach, sp.MaSP) AS MaVach,
            sp.TenSP,
            sp.HSD,
            (sp.HSD - CURRENT_DATE) AS SoNgayConLai,
            sp.GiaNhap,
            sp.GiaBan,
            sp.DonVi,
            sp.SoLuongTonKho,
            COALESCE(sp.TrangThai, 'Đang bán') AS TrangThai,
            sp.MaLoai,
            sp.MaNCC,
            lsp.TenLoai,
            lsp.NhomBaoQuan,
            COALESCE(lsp.NguongTonToiThieu, 15) AS NguongTonToiThieu,
            COALESCE(lsp.SoNgayCanDate, 3) AS SoNgayCanDate,
            ncc.TenNCC
        FROM SANPHAM sp
        JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
        JOIN NHACUNGCAP ncc ON sp.MaNCC = ncc.MaNCC
        ORDER BY sp.HSD ASC
    """)
    rows = db.execute(query).fetchall()
    result = []
    hide_cost = role == "cashier"
    for r in rows:
        item = dict(r._mapping)
        if hide_cost:
            item["GiaNhap"] = None
            item["gianhap"] = None
        result.append(item)
    return result


@app.post("/api/warehouse/products")
def create_product(
    req: ProductCreateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager", "warehouse"),
        "Thu ngân không có quyền thêm sản phẩm mới.",
    )
    ma_sp = req.MaSP.strip()
    ten_sp = req.TenSP.strip()
    don_vi = req.DonVi.strip()
    if not ma_sp or not ten_sp:
        raise HTTPException(status_code=400, detail="Vui lòng nhập đầy đủ mã và tên sản phẩm!")
    if not don_vi:
        raise HTTPException(status_code=400, detail="Vui lòng nhập đơn vị tính!")
    if req.GiaBan <= 0:
        raise HTTPException(status_code=400, detail="Giá bán phải lớn hơn 0đ!")
    if req.GiaBan < req.GiaNhap:
        raise HTTPException(status_code=400, detail="Giá bán không được nhỏ hơn giá nhập!")
    if req.SoLuongTonKho < 0 or req.GiaNhap < 0:
        raise HTTPException(status_code=400, detail="Giá trị và tồn kho không được âm!")

    try:
        hsd_date = date.fromisoformat(req.HSD.strip()[:10])
    except ValueError:
        raise HTTPException(status_code=400, detail="Định dạng hạn sử dụng không hợp lệ!")
    if hsd_date < date.today():
        raise HTTPException(status_code=400, detail="Hạn sử dụng của sản phẩm mới không được nằm trong quá khứ!")

    existed = db.execute(
        text("SELECT 1 FROM SANPHAM WHERE MaSP = :ma_sp"),
        {"ma_sp": ma_sp},
    ).first()
    if existed:
        raise HTTPException(status_code=400, detail=f"Mã sản phẩm '{ma_sp}' đã tồn tại trong hệ thống!")

    try:
        db.execute(
            text("""
                INSERT INTO SANPHAM (
                    MaSP, TenSP, HSD, GiaNhap, GiaBan, DonVi, SoLuongTonKho, MaNCC, MaLoai
                )
                VALUES (
                    :ma_sp, :ten_sp, :hsd, :gia_nhap, :gia_ban, :don_vi, :ton_kho, :ma_ncc, :ma_loai
                )
            """),
            {
                "ma_sp": ma_sp,
                "ten_sp": ten_sp,
                "hsd": hsd_date.isoformat(),
                "gia_nhap": float(req.GiaNhap),
                "gia_ban": float(req.GiaBan),
                "don_vi": don_vi,
                "ton_kho": int(req.SoLuongTonKho),
                "ma_ncc": req.MaNCC.strip(),
                "ma_loai": req.MaLoai.strip(),
            },
        )
        if int(req.SoLuongTonKho) > 0:
            _safe_log_movement(
                db,
                product_code=ma_sp,
                product_name=ten_sp,
                movement_type="IMPORT",
                qty_delta=int(req.SoLuongTonKho),
                qty_before=0,
                qty_after=int(req.SoLuongTonKho),
                unit=don_vi,
                lot_code=f"LOT-{ma_sp}-INIT",
                expires_at=hsd_date.isoformat(),
                location_to="Kho lưu trữ",
                reason="Khởi tạo sản phẩm mới vào kho",
                actor_code="MANAGER",
                actor_name="Cửa hàng trưởng",
                actor_role="manager",
            )
        db.commit()
        return {"message": "Thêm sản phẩm thành công!", "MaSP": ma_sp}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể thêm sản phẩm!"))


@app.put("/api/warehouse/products/{ma_sp}")
def update_product(
    ma_sp: str,
    req: ProductUpdateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    role = require_optional_roles(
        authorization,
        ("manager", "warehouse"),
        "Thu ngân chỉ có quyền xem thông tin sản phẩm, không được chỉnh sửa.",
    )
    ten_sp = req.TenSP.strip()
    don_vi = req.DonVi.strip()
    if not ten_sp or not don_vi:
        raise HTTPException(status_code=400, detail="Tên sản phẩm và đơn vị tính không được để trống!")
    if req.GiaBan <= 0:
        raise HTTPException(status_code=400, detail="Giá bán phải lớn hơn 0đ!")
    if req.GiaBan < req.GiaNhap:
        raise HTTPException(status_code=400, detail="Giá bán không được nhỏ hơn giá nhập!")
    if req.SoLuongTonKho < 0 or req.GiaNhap < 0:
        raise HTTPException(status_code=400, detail="Giá trị và tồn kho không được âm!")

    try:
        prev_row = db.execute(
            text("SELECT SoLuongTonKho, GiaBan FROM SANPHAM WHERE MaSP = :ma_sp"),
            {"ma_sp": ma_sp.strip()},
        ).mappings().first()
        if not prev_row:
            raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm cần sửa!")
        old_qty = int(_get_val(dict(prev_row), "SoLuongTonKho", default=0) or 0)
        old_price = float(_get_val(dict(prev_row), "GiaBan", default=0) or 0)
        new_qty = int(req.SoLuongTonKho)
        new_price = float(req.GiaBan)

        if role == "warehouse" and abs(new_price - old_price) >= 0.01:
            raise HTTPException(
                status_code=403,
                detail="Chỉ Cửa hàng trưởng mới có quyền điều chỉnh giá bán niêm yết.",
            )

        result = db.execute(
            text("""
                UPDATE SANPHAM
                SET
                    TenSP = :ten_sp,
                    HSD = :hsd,
                    GiaNhap = :gia_nhap,
                    GiaBan = :gia_ban,
                    DonVi = :don_vi,
                    SoLuongTonKho = :ton_kho,
                    MaNCC = :ma_ncc,
                    MaLoai = :ma_loai
                WHERE MaSP = :ma_sp
            """),
            {
                "ma_sp": ma_sp.strip(),
                "ten_sp": ten_sp,
                "hsd": req.HSD.strip()[:10],
                "gia_nhap": float(req.GiaNhap),
                "gia_ban": new_price,
                "don_vi": don_vi,
                "ton_kho": new_qty,
                "ma_ncc": req.MaNCC.strip(),
                "ma_loai": req.MaLoai.strip(),
            },
        )
        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm cần sửa!")
        _safe_log_price_change(
            db,
            product_code=ma_sp.strip(),
            old_price=old_price,
            new_price=new_price,
            reason="Cập nhật giá bán qua hồ sơ sản phẩm",
            scope_type="product",
            scope_value=ma_sp.strip(),
            changed_by="MANAGER",
        )
        if new_qty != old_qty:
            _safe_log_movement(
                db,
                product_code=ma_sp.strip(),
                product_name=ten_sp,
                movement_type="ADJUSTMENT",
                qty_delta=new_qty - old_qty,
                qty_before=old_qty,
                qty_after=new_qty,
                unit=don_vi,
                expires_at=req.HSD.strip()[:10],
                reason="Điều chỉnh tồn kho qua hồ sơ sản phẩm",
                actor_code="MANAGER",
                actor_name="Cửa hàng trưởng",
                actor_role="manager",
            )
        db.commit()
        return {"message": "Cập nhật sản phẩm thành công!", "MaSP": ma_sp}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể cập nhật sản phẩm!"))


@app.post("/api/warehouse/bulk-update")
def bulk_update_warehouse(
    req: WarehouseBulkUpdateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    role = require_optional_roles(
        authorization,
        ("manager", "warehouse"),
        "Thu ngân không có quyền cập nhật hàng loạt kho.",
    )
    if role == "warehouse" and req.PriceMode and req.PriceValue is not None:
        raise HTTPException(
            status_code=403,
            detail="Chỉ Cửa hàng trưởng mới có quyền cập nhật giá bán hàng loạt.",
        )
    conditions = []
    params = {}

    clean_masps = [m.strip() for m in (req.MaSPs or []) if m and m.strip()]
    if clean_masps:
        conditions.append("sp.MaSP = ANY(:ma_sps)")
        params["ma_sps"] = clean_masps
    elif req.MaLoai and req.MaLoai.strip() and req.MaLoai.strip().upper() != "ALL":
        conditions.append("sp.MaLoai = :ma_loai")
        params["ma_loai"] = req.MaLoai.strip()
    elif req.NhomBaoQuan and req.NhomBaoQuan.strip():
        conditions.append("lsp.NhomBaoQuan ILIKE :nhom_bq")
        params["nhom_bq"] = f"%{req.NhomBaoQuan.strip()}%"
    else:
        raise HTTPException(
            status_code=400,
            detail="Vui lòng chọn Loại sản phẩm, Nhóm bảo quản hoặc danh sách sản phẩm cần cập nhật hàng loạt!",
        )

    if not req.PriceMode and not req.StockMode and not req.HsdMode:
        raise HTTPException(status_code=400, detail="Chưa chọn nội dung cần cập nhật hàng loạt (Giá, Tồn kho hoặc HSD)!")

    where_sql = f"WHERE {' AND '.join(conditions)}"
    rows = db.execute(
        text(f"""
            SELECT sp.MaSP, sp.TenSP, sp.GiaNhap, sp.GiaBan, sp.SoLuongTonKho, sp.HSD
            FROM SANPHAM sp
            JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
            {where_sql}
        """),
        params,
    ).mappings().all()

    if not rows:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm nào khớp phạm vi đã chọn!")

    updated_codes = []
    try:
        for row in rows:
            d = dict(row)
            ma_sp = str(_get_val(d, "MaSP", default=""))
            gia_nhap = float(_get_val(d, "GiaNhap", default=0) or 0)
            gia_ban = float(_get_val(d, "GiaBan", default=0) or 0)
            ton_kho = int(_get_val(d, "SoLuongTonKho", default=0) or 0)
            hsd_raw = _get_val(d, "HSD")

            new_gia_ban = gia_ban
            if req.PriceMode and req.PriceValue is not None:
                mode = req.PriceMode.upper()
                val = float(req.PriceValue)
                if mode == "SET":
                    new_gia_ban = val
                elif mode == "PERCENT":
                    new_gia_ban = round(gia_ban * (1.0 + val / 100.0), 0)
                elif mode == "DELTA":
                    new_gia_ban = round(gia_ban + val, 0)
                if new_gia_ban <= 0:
                    raise HTTPException(status_code=400, detail=f"Giá bán mới của {ma_sp} phải lớn hơn 0đ!")
                if new_gia_ban < gia_nhap:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Giá bán mới của {ma_sp} ({new_gia_ban:,.0f}đ) nhỏ hơn giá nhập ({gia_nhap:,.0f}đ)!",
                    )

            new_ton_kho = ton_kho
            if req.StockMode and req.StockValue is not None:
                smode = req.StockMode.upper()
                sval = int(req.StockValue)
                if smode == "SET":
                    new_ton_kho = sval
                elif smode == "DELTA":
                    new_ton_kho = ton_kho + sval
                if new_ton_kho < 0:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Số lượng tồn kho mới của {ma_sp} ({new_ton_kho}) không được âm!",
                    )

            new_hsd = hsd_raw.isoformat() if isinstance(hsd_raw, (date, datetime)) else str(hsd_raw)[:10]
            if req.HsdMode and req.HsdValue is not None and str(req.HsdValue).strip():
                hmode = req.HsdMode.upper()
                hval = str(req.HsdValue).strip()
                if hmode == "SET":
                    try:
                        parsed = date.fromisoformat(hval[:10])
                    except ValueError:
                        raise HTTPException(status_code=400, detail="Định dạng ngày HSD mới không hợp lệ!")
                    new_hsd = parsed.isoformat()
                elif hmode == "SHIFT_DAYS":
                    try:
                        delta_days = int(float(hval))
                    except ValueError:
                        raise HTTPException(status_code=400, detail="Số ngày cộng/trừ HSD phải là số nguyên!")
                    base_date = hsd_raw if isinstance(hsd_raw, date) else date.fromisoformat(new_hsd[:10])
                    new_hsd = (base_date + timedelta(days=delta_days)).isoformat()

            db.execute(
                text("""
                    UPDATE SANPHAM
                    SET GiaBan = :gia_ban,
                        SoLuongTonKho = :ton_kho,
                        HSD = :hsd
                    WHERE MaSP = :ma_sp
                """),
                {
                    "gia_ban": new_gia_ban,
                    "ton_kho": new_ton_kho,
                    "hsd": new_hsd,
                    "ma_sp": ma_sp,
                },
            )
            _safe_log_price_change(
                db,
                product_code=ma_sp,
                old_price=gia_ban,
                new_price=new_gia_ban,
                reason="Điều chỉnh giá bán hàng loạt từ Kho",
                scope_type="category" if req.MaLoai else "product",
                scope_value=req.MaLoai or ma_sp,
                changed_by="MANAGER",
            )
            if new_ton_kho != ton_kho:
                _safe_log_movement(
                    db,
                    product_code=ma_sp,
                    product_name=str(_get_val(d, "TenSP", default=ma_sp)),
                    movement_type="ADJUSTMENT",
                    qty_delta=new_ton_kho - ton_kho,
                    qty_before=ton_kho,
                    qty_after=new_ton_kho,
                    expires_at=new_hsd,
                    reason="Điều chỉnh tồn kho hàng loạt",
                    actor_code="MANAGER",
                    actor_name="Cửa hàng trưởng",
                    actor_role="manager",
                )
            updated_codes.append(ma_sp)

        db.commit()
        return {
            "message": f"Đã cập nhật hàng loạt thành công {len(updated_codes)} sản phẩm!",
            "updatedCount": len(updated_codes),
            "MaSPs": updated_codes,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể cập nhật hàng loạt sản phẩm!"))


@app.delete("/api/warehouse/products/{ma_sp}")
def delete_product(
    ma_sp: str,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager",),
        "Chỉ Cửa hàng trưởng mới có quyền xóa sản phẩm.",
    )
    target = ma_sp.strip()
    existed = db.execute(
        text("SELECT 1 FROM SANPHAM WHERE MaSP = :ma_sp"),
        {"ma_sp": target},
    ).first()
    if not existed:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm cần xóa!")

    try:
        db.execute(text("DELETE FROM SANPHAM WHERE MaSP = :ma_sp"), {"ma_sp": target})
        db.commit()
        return {"message": f"Đã xóa sản phẩm {target} thành công!", "MaSP": target}
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail=_friendly_db_error(
                e,
                "Sản phẩm đã phát sinh giao dịch (hóa đơn, nhập/hủy kho hoặc khuyến mãi), không thể xóa trực tiếp!",
            ),
        )


@app.get("/api/warehouse/suppliers")
def get_suppliers(db: Session = Depends(get_db)):
    rows = db.execute(text("SELECT MaNCC, TenNCC FROM NHACUNGCAP ORDER BY MaNCC")).fetchall()
    return [dict(r._mapping) for r in rows]


@app.get("/api/warehouse/history")
def get_warehouse_history(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_roles(
        authorization,
        ("manager", "warehouse"),
        "Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới có quyền xem lịch sử nhập/hủy kho.",
    )
    imports = db.execute(
        text("""
            SELECT
                pn.MaPhieu,
                pn.NgayGiao,
                pn.TrangThaiKiemTra,
                pn.MaNCC,
                ncc.TenNCC,
                n.MaSP,
                sp.TenSP,
                n.SoLuongNhap,
                n.DonGiaNhap
            FROM PHIEUNHAPHANG pn
            JOIN NHAP n ON pn.MaPhieu = n.MaPhieu
            LEFT JOIN SANPHAM sp ON n.MaSP = sp.MaSP
            LEFT JOIN NHACUNGCAP ncc ON pn.MaNCC = ncc.MaNCC
            ORDER BY pn.NgayGiao DESC, pn.MaPhieu DESC
            LIMIT 25
        """)
    ).fetchall()
    disposals = db.execute(
        text("""
            SELECT
                ph.MaPhieuHuy,
                ph.NgayHuy,
                ph.LyDoHuy,
                ph.HinhThucXuLy,
                h.MaSP,
                sp.TenSP,
                h.SoLuongHuy,
                sp.GiaNhap
            FROM PHIEUHUYHANG ph
            JOIN HUY h ON ph.MaPhieuHuy = h.MaPhieuHuy
            LEFT JOIN SANPHAM sp ON h.MaSP = sp.MaSP
            ORDER BY ph.NgayHuy DESC, ph.MaPhieuHuy DESC
            LIMIT 25
        """)
    ).fetchall()
    return {
        "imports": [dict(r._mapping) for r in imports],
        "disposals": [dict(r._mapping) for r in disposals],
    }


@app.post("/api/warehouse/import")
def import_goods(
    req: ImportRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager", "warehouse"),
        "Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới được lập phiếu nhập kho.",
    )
    if req.SoLuongNhap <= 0:
        raise HTTPException(status_code=400, detail="Số lượng nhập kho phải lớn hơn 0!")
    if req.DonGiaNhap < 0:
        raise HTTPException(status_code=400, detail="Đơn giá nhập không được âm!")

    ma_sp = req.MaSP.strip()
    ma_ncc = req.MaNCC.strip()
    trang_thai = (req.TrangThaiKiemTra or "Đã đạt").strip()
    is_defective_return = trang_thai == "Lỗi đổi trả"

    sp_row = db.execute(
        text("SELECT MaSP, TenSP, DonVi, SoLuongTonKho, HSD, GiaBan FROM SANPHAM WHERE MaSP = :ma_sp"),
        {"ma_sp": ma_sp},
    ).mappings().first()
    if not sp_row:
        raise HTTPException(status_code=404, detail="Sản phẩm nhập kho không tồn tại!")

    sp_d = dict(sp_row)
    gia_ban = float(_get_val(sp_d, "GiaBan", default=0) or 0)
    old_qty = int(_get_val(sp_d, "SoLuongTonKho", default=0) or 0)
    ten_sp = str(_get_val(sp_d, "TenSP", default=ma_sp))
    don_vi = str(_get_val(sp_d, "DonVi", default="SP"))
    cur_hsd = str(_get_val(sp_d, "HSD", default="") or "")[:10]
    if not is_defective_return and req.DonGiaNhap > gia_ban:
        raise HTTPException(
            status_code=400,
            detail=f"Đơn giá nhập ({req.DonGiaNhap:,.0f}đ) không được lớn hơn giá bán hiện tại ({gia_ban:,.0f}đ). Hãy cập nhật giá bán trước!",
        )

    hsd_to_set = None
    if req.HSD and req.HSD.strip():
        try:
            hsd_date = date.fromisoformat(req.HSD.strip()[:10])
            if not is_defective_return and hsd_date < date.today():
                raise HTTPException(status_code=400, detail="Hạn sử dụng lô nhập mới không được nằm trong quá khứ!")
            hsd_to_set = hsd_date.isoformat()
        except ValueError:
            raise HTTPException(status_code=400, detail="Định dạng hạn sử dụng lô nhập không hợp lệ!")

    ma_phieu = f"PN{random.randint(100000, 999999)}"
    try:
        db.execute(
            text("""
                INSERT INTO PHIEUNHAPHANG (MaPhieu, TrangThaiKiemTra, MaNCC)
                VALUES (:ma_phieu, :trang_thai, :ma_ncc)
            """),
            {
                "ma_phieu": ma_phieu,
                "trang_thai": trang_thai,
                "ma_ncc": ma_ncc,
            },
        )
        db.execute(
            text("""
                INSERT INTO NHAP (MaPhieu, MaSP, SoLuongNhap, DonGiaNhap)
                VALUES (:ma_phieu, :ma_sp, :sl, :gia)
            """),
            {
                "ma_phieu": ma_phieu,
                "ma_sp": ma_sp,
                "sl": int(req.SoLuongNhap),
                "gia": float(req.DonGiaNhap),
            },
        )

        if not is_defective_return:
            if hsd_to_set:
                db.execute(
                    text("""
                        UPDATE SANPHAM
                        SET SoLuongTonKho = SoLuongTonKho + :sl,
                            GiaNhap = CASE WHEN :gia > 0 THEN :gia ELSE GiaNhap END,
                            HSD = :hsd
                        WHERE MaSP = :ma_sp
                    """),
                    {"sl": int(req.SoLuongNhap), "gia": float(req.DonGiaNhap), "hsd": hsd_to_set, "ma_sp": ma_sp},
                )
            else:
                db.execute(
                    text("""
                        UPDATE SANPHAM
                        SET SoLuongTonKho = SoLuongTonKho + :sl,
                            GiaNhap = CASE WHEN :gia > 0 THEN :gia ELSE GiaNhap END
                        WHERE MaSP = :ma_sp
                    """),
                    {"sl": int(req.SoLuongNhap), "gia": float(req.DonGiaNhap), "ma_sp": ma_sp},
                )
            _safe_log_movement(
                db,
                product_code=ma_sp,
                product_name=ten_sp,
                movement_type="IMPORT",
                qty_delta=int(req.SoLuongNhap),
                qty_before=old_qty,
                qty_after=old_qty + int(req.SoLuongNhap),
                unit=don_vi,
                lot_code=ma_phieu,
                expires_at=hsd_to_set or cur_hsd,
                location_from=ma_ncc,
                location_to="Kho lưu trữ",
                reason=f"Nhập kho phiếu {ma_phieu} ({trang_thai})",
                ref_code=ma_phieu,
                actor_code="MANAGER",
                actor_name="Cửa hàng trưởng",
                actor_role="manager",
            )

        db.commit()
        if is_defective_return:
            return {
                "message": "Đã ghi nhận phiếu 'Lỗi đổi trả' (không cộng vào tồn kho bán hàng)!",
                "MaPhieu": ma_phieu,
            }
        return {"message": "Lập phiếu nhập kho thành công!", "MaPhieu": ma_phieu}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể lập phiếu nhập kho!"))


@app.post("/api/warehouse/dispose")
def dispose_goods(
    req: DisposeRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager", "warehouse"),
        "Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới được lập phiếu xuất hủy.",
    )
    if req.SoLuongHuy <= 0:
        raise HTTPException(status_code=400, detail="Số lượng xuất hủy phải lớn hơn 0!")
    if not req.LyDoHuy or not req.LyDoHuy.strip():
        raise HTTPException(status_code=400, detail="Vui lòng nhập lý do xuất hủy!")

    ma_sp = req.MaSP.strip()
    ma_phieu_huy = f"PH{random.randint(100000, 999999)}"
    try:
        sp_row = db.execute(
            text("SELECT TenSP, DonVi, SoLuongTonKho, HSD FROM SANPHAM WHERE MaSP = :ma_sp"),
            {"ma_sp": ma_sp},
        ).mappings().first()
        sp_d = dict(sp_row) if sp_row else {}
        ton_kho = _get_val(sp_d, "SoLuongTonKho", default=0) if sp_row else 0
        if not sp_row or ton_kho < req.SoLuongHuy:
            raise HTTPException(status_code=400, detail="Lỗi: Tồn kho không đủ để xuất hủy!")

        db.execute(
            text("""
                INSERT INTO PHIEUHUYHANG (MaPhieuHuy, LyDoHuy, HinhThucXuLy)
                VALUES (:ma_phieu, :ly_do, :hinh_thuc)
            """),
            {
                "ma_phieu": ma_phieu_huy,
                "ly_do": req.LyDoHuy.strip(),
                "hinh_thuc": (req.HinhThucXuLy or "Tiêu hủy tại chỗ").strip(),
            },
        )
        db.execute(
            text("""
                INSERT INTO HUY (MaPhieuHuy, MaSP, SoLuongHuy)
                VALUES (:ma_phieu, :ma_sp, :sl)
            """),
            {"ma_phieu": ma_phieu_huy, "ma_sp": ma_sp, "sl": int(req.SoLuongHuy)},
        )
        db.execute(
            text("""
                UPDATE SANPHAM
                SET SoLuongTonKho = SoLuongTonKho - :sl
                WHERE MaSP = :ma_sp
            """),
            {"sl": int(req.SoLuongHuy), "ma_sp": ma_sp},
        )
        _safe_log_movement(
            db,
            product_code=ma_sp,
            product_name=str(_get_val(sp_d, "TenSP", default=ma_sp)),
            movement_type="DISPOSE",
            qty_delta=-int(req.SoLuongHuy),
            qty_before=int(ton_kho),
            qty_after=int(ton_kho) - int(req.SoLuongHuy),
            unit=str(_get_val(sp_d, "DonVi", default="SP")),
            expires_at=str(_get_val(sp_d, "HSD", default="") or "")[:10],
            location_from="Kho lưu trữ",
            location_to=(req.HinhThucXuLy or "Tiêu hủy tại chỗ").strip(),
            reason=f"Xuất hủy phiếu {ma_phieu_huy}: {req.LyDoHuy.strip()}",
            ref_code=ma_phieu_huy,
            actor_code="MANAGER",
            actor_name="Cửa hàng trưởng",
            actor_role="manager",
        )
        db.commit()
        return {"message": "Lập phiếu xuất hủy thành công!", "MaPhieuHuy": ma_phieu_huy}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể lập phiếu xuất hủy!"))


@app.get("/api/manager/staff")
def get_staff(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager",),
        "Dữ liệu nhân sự và hợp đồng lao động chỉ dành cho Cửa hàng trưởng.",
    )
    rows = db.execute(
        text("""
            SELECT
                nv.MaNV,
                nv.HoTen,
                nv.NgaySinh,
                nv.SDT,
                nv.DiaChi,
                nv.ChucVu,
                nv.NgayBatDau,
                tk.MaTK,
                tk.TenTK,
                tk.HopDongLaoDong
            FROM NHANVIEN nv
            LEFT JOIN TAIKHOAN tk ON nv.MaNV = tk.MaNV
            ORDER BY nv.MaNV
        """)
    ).fetchall()
    return [dict(r._mapping) for r in rows]


@app.post("/api/manager/staff")
def create_staff(
    req: StaffCreateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager",),
        "Chỉ Cửa hàng trưởng mới có quyền thêm hồ sơ nhân viên.",
    )
    ma_nv = req.MaNV.strip()
    ho_ten = req.HoTen.strip()
    if not ma_nv or not ho_ten:
        raise HTTPException(status_code=400, detail="Thiếu mã hoặc họ tên nhân viên!")

    try:
        db.execute(
            text("""
                INSERT INTO NHANVIEN (
                    MaNV, HoTen, NgaySinh, SoCCCD, SDT, DiaChi, ChucVu, SoTKNH, NgayBatDau
                )
                VALUES (
                    :ma_nv, :ho_ten, :ngay_sinh, :cccd, :sdt, :dia_chi, :chuc_vu, :stk, :ngay_bd
                )
            """),
            {
                "ma_nv": ma_nv,
                "ho_ten": ho_ten,
                "ngay_sinh": req.NgaySinh,
                "cccd": req.SoCCCD.strip(),
                "sdt": req.SDT.strip(),
                "dia_chi": req.DiaChi.strip() if req.DiaChi else None,
                "chuc_vu": req.ChucVu.strip(),
                "stk": req.SoTKNH.strip() if req.SoTKNH else None,
                "ngay_bd": req.NgayBatDau,
            },
        )
        if req.TenTK and req.TenTK.strip():
            ma_tk = f"TK{random.randint(100000, 999999)}"
            db.execute(
                text("""
                    INSERT INTO TAIKHOAN (MaTK, TenTK, HopDongLaoDong, MaNV)
                    VALUES (:ma_tk, :ten_tk, :hdld, :ma_nv)
                """),
                {
                    "ma_tk": ma_tk,
                    "ten_tk": req.TenTK.strip(),
                    "hdld": (req.HopDongLaoDong or "HDTV-2026-NEW").strip(),
                    "ma_nv": ma_nv,
                },
            )
        db.commit()
        return {"message": "Thêm nhân viên thành công!", "MaNV": ma_nv}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể thêm nhân viên!"))


@app.post("/api/manager/shifts")
def assign_shift(
    req: ShiftAssignRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager",),
        "Chỉ Cửa hàng trưởng mới có quyền phân công ca làm việc.",
    )
    if not req.TenCa or not req.TenCa.strip():
        raise HTTPException(status_code=400, detail="Vui lòng nhập tên ca làm việc!")
    ma_ca = (req.MaCa or "").strip() or f"CA{random.randint(100000, 999999)}"
    try:
        db.execute(
            text("""
                INSERT INTO CALAMVIEC (MaCa, TenCa, TienKetDauCa, DoanhThuTienMatThucTe, MaNV)
                VALUES (:ma_ca, :ten_ca, :tien_ket, :doanh_thu, :ma_nv)
            """),
            {
                "ma_ca": ma_ca,
                "ten_ca": req.TenCa.strip(),
                "tien_ket": max(0.0, float(req.TienKetDauCa)),
                "doanh_thu": max(0.0, float(req.DoanhThuTienMatThucTe)),
                "ma_nv": req.MaNV.strip(),
            },
        )
        db.commit()
        return {"message": "Phân công ca làm việc thành công!", "MaCa": ma_ca}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể phân ca làm việc!"))


@app.get("/api/manager/promotions")
def get_promotions(db: Session = Depends(get_db)):
    rows = db.execute(
        text("""
            SELECT
                km.MaKM,
                km.TenCTKM,
                km.LoaiKM,
                km.MucGiam,
                km.NgayBD,
                km.NgayKT,
                km.ChiHoiVien,
                ad.MaSP,
                sp.TenSP,
                sp.GiaBan,
                ad.GiaKM
            FROM CTKHUYENMAI km
            LEFT JOIN APDUNG ad ON km.MaKM = ad.MaKM
            LEFT JOIN SANPHAM sp ON ad.MaSP = sp.MaSP
            ORDER BY km.MaKM DESC
        """)
    ).fetchall()
    return [dict(r._mapping) for r in rows]


class PromotionProductAttachRequest(BaseModel):
    MaSP: str
    GiaKM: float


@app.post("/api/manager/promotions/{ma_km}/products")
def attach_promotion_product(
    ma_km: str,
    req: PromotionProductAttachRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager",),
        "Chỉ Cửa hàng trưởng mới có quyền gán sản phẩm khuyến mãi.",
    )
    target_km = ma_km.strip()
    target_sp = req.MaSP.strip()
    if not target_km or not target_sp:
        raise HTTPException(status_code=400, detail="Thiếu mã khuyến mãi hoặc mã sản phẩm!")
    if req.GiaKM < 0:
        raise HTTPException(status_code=400, detail="Giá khuyến mãi không được âm!")

    km_row = db.execute(text("SELECT 1 FROM CTKHUYENMAI WHERE MaKM = :ma_km"), {"ma_km": target_km}).first()
    if not km_row:
        raise HTTPException(status_code=404, detail="Không tìm thấy chương trình khuyến mãi!")

    sp_row = db.execute(text("SELECT GiaBan FROM SANPHAM WHERE MaSP = :ma_sp"), {"ma_sp": target_sp}).mappings().first()
    if not sp_row:
        raise HTTPException(status_code=404, detail="Sản phẩm không tồn tại!")

    gia_ban = float(_get_val(dict(sp_row), "GiaBan", default=0) or 0)
    if req.GiaKM >= gia_ban:
        raise HTTPException(
            status_code=400,
            detail=f"Giá khuyến mãi ({req.GiaKM:,.0f}đ) phải nhỏ hơn giá bán gốc ({gia_ban:,.0f}đ)!",
        )

    try:
        db.execute(
            text("INSERT INTO APDUNG (MaSP, MaKM, GiaKM) VALUES (:ma_sp, :ma_km, :gia_km)"),
            {"ma_sp": target_sp, "ma_km": target_km, "gia_km": float(req.GiaKM)},
        )
        db.commit()
        return {"message": f"Đã gán sản phẩm {target_sp} vào chương trình {target_km}!"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể gán sản phẩm vào CTKM!"))


def _compute_promo_price(gia_ban: float, gia_nhap: float, loai_km: str, muc_giam: float, explicit_gia_km: Optional[float] = None, explicit_pct: Optional[float] = None) -> float:
    if explicit_gia_km is not None and explicit_gia_km > 0:
        cand = float(explicit_gia_km)
    elif explicit_pct is not None and explicit_pct > 0:
        cand = round(gia_ban * (1.0 - float(explicit_pct) / 100.0), 0)
    else:
        loai_lower = (loai_km or "").lower()
        if "%" in loai_lower or "phần trăm" in loai_lower or "phan tram" in loai_lower:
            cand = round(gia_ban * (1.0 - float(muc_giam) / 100.0), 0)
        elif "tiền" in loai_lower or "tien" in loai_lower:
            cand = round(gia_ban - float(muc_giam), 0)
        else:
            cand = round(gia_ban * 0.9, 0)
    min_allowed = max(100.0, gia_nhap)
    cand = max(min_allowed, cand)
    if cand >= gia_ban:
        cand = max(100.0, round(gia_ban * 0.9, 0))
    return float(cand)


@app.post("/api/manager/promotions/{ma_km}/apply-category")
def apply_promotion_category(
    ma_km: str,
    req: PromotionApplyCategoryRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager",),
        "Chỉ Cửa hàng trưởng mới có quyền áp dụng khuyến mãi cho nhóm sản phẩm.",
    )
    target_km = ma_km.strip()
    km_row = db.execute(
        text("SELECT MaKM, LoaiKM, MucGiam FROM CTKHUYENMAI WHERE MaKM = :ma_km"),
        {"ma_km": target_km},
    ).mappings().first()
    if not km_row:
        raise HTTPException(status_code=404, detail="Không tìm thấy chương trình khuyến mãi!")

    km_dict = dict(km_row)
    loai_km = str(_get_val(km_dict, "LoaiKM", default="Giảm theo phần trăm") or "")
    muc_giam = float(_get_val(km_dict, "MucGiam", default=0) or 0)

    conditions = []
    params = {}
    clean_masps = [m.strip() for m in (req.MaSPs or []) if m and m.strip()]
    if clean_masps:
        conditions.append("sp.MaSP = ANY(:ma_sps)")
        params["ma_sps"] = clean_masps
    elif req.MaLoai and req.MaLoai.strip() and req.MaLoai.strip().upper() != "ALL":
        conditions.append("sp.MaLoai = :ma_loai")
        params["ma_loai"] = req.MaLoai.strip()
    elif req.NhomBaoQuan and req.NhomBaoQuan.strip():
        conditions.append("lsp.NhomBaoQuan ILIKE :nhom_bq")
        params["nhom_bq"] = f"%{req.NhomBaoQuan.strip()}%"
    else:
        raise HTTPException(status_code=400, detail="Vui lòng chọn Loại sản phẩm hoặc Nhóm bảo quản cần áp dụng khuyến mãi!")

    sp_rows = db.execute(
        text(f"""
            SELECT sp.MaSP, sp.GiaBan, sp.GiaNhap
            FROM SANPHAM sp
            JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
            WHERE {' AND '.join(conditions)}
        """),
        params,
    ).mappings().all()

    if not sp_rows:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm nào trong loại hàng đã chọn!")

    applied = 0
    try:
        for row in sp_rows:
            d = dict(row)
            ma_sp = str(_get_val(d, "MaSP", default=""))
            gia_ban = float(_get_val(d, "GiaBan", default=0) or 0)
            gia_nhap = float(_get_val(d, "GiaNhap", default=0) or 0)
            if gia_ban <= 0:
                continue
            gia_km = _compute_promo_price(gia_ban, gia_nhap, loai_km, muc_giam, req.GiaKM, req.GiamPhanTram)
            if gia_km >= gia_ban:
                continue
            existed = db.execute(
                text("SELECT 1 FROM APDUNG WHERE MaSP = :ma_sp AND MaKM = :ma_km"),
                {"ma_sp": ma_sp, "ma_km": target_km},
            ).first()
            if existed:
                db.execute(
                    text("UPDATE APDUNG SET GiaKM = :gia_km WHERE MaSP = :ma_sp AND MaKM = :ma_km"),
                    {"gia_km": gia_km, "ma_sp": ma_sp, "ma_km": target_km},
                )
            else:
                db.execute(
                    text("INSERT INTO APDUNG (MaSP, MaKM, GiaKM) VALUES (:ma_sp, :ma_km, :gia_km)"),
                    {"ma_sp": ma_sp, "ma_km": target_km, "gia_km": gia_km},
                )
            applied += 1
        db.commit()
        return {
            "message": f"Đã áp dụng khuyến mãi {target_km} cho {applied} sản phẩm trong nhóm!",
            "appliedCount": applied,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể áp dụng khuyến mãi cho nhóm sản phẩm!"))


@app.post("/api/manager/promotions")
def create_promotion(
    req: PromotionCreateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager",),
        "Chỉ Cửa hàng trưởng mới có quyền tạo chương trình khuyến mãi.",
    )
    ma_km = req.MaKM.strip()
    ten_ctkm = req.TenCTKM.strip()
    loai_km = (req.LoaiKM or req.HinhThucKM or "Giảm theo phần trăm").strip()
    if loai_km == "Giảm %":
        loai_km = "Giảm theo phần trăm"
    elif loai_km == "Giảm tiền":
        loai_km = "Giảm trực tiếp tiền"
    muc_giam = float(req.MucGiam if req.MucGiam is not None else (req.MucGiamGia or 0))
    chi_hoi_vien = req.ChiHoiVien
    if chi_hoi_vien is None:
        dt = (req.DoiTuongApDung or "").lower()
        chi_hoi_vien = 1 if ("hội viên" in dt or "hoi vien" in dt or "vip" in dt) else 0

    if not ma_km or not ten_ctkm:
        raise HTTPException(status_code=400, detail="Thiếu mã hoặc tên chương trình khuyến mãi!")
    if muc_giam <= 0:
        raise HTTPException(status_code=400, detail="Mức giảm phải lớn hơn 0!")
    if ("phần trăm" in loai_km.lower() or "%" in loai_km) and muc_giam > 100:
        raise HTTPException(status_code=400, detail="Mức giảm theo phần trăm không được vượt quá 100%!")
    if req.NgayKT < req.NgayBD:
        raise HTTPException(status_code=400, detail="Ngày kết thúc không được sớm hơn ngày bắt đầu!")

    if req.MaSP and req.MaSP.strip() and req.GiaKM is not None:
        if req.GiaKM < 0:
            raise HTTPException(status_code=400, detail="Giá khuyến mãi không được âm!")
        sp_row = db.execute(
            text("SELECT GiaBan FROM SANPHAM WHERE MaSP = :ma_sp"),
            {"ma_sp": req.MaSP.strip()},
        ).mappings().first()
        if not sp_row:
            raise HTTPException(status_code=404, detail="Sản phẩm áp dụng khuyến mãi không tồn tại!")
        gia_ban = float(_get_val(dict(sp_row), "GiaBan", default=0) or 0)
        if req.GiaKM >= gia_ban:
            raise HTTPException(
                status_code=400,
                detail=f"Giá khuyến mãi ({req.GiaKM:,.0f}đ) phải nhỏ hơn giá bán gốc ({gia_ban:,.0f}đ)!",
            )

    try:
        db.execute(
            text("""
                INSERT INTO CTKHUYENMAI (
                    MaKM, TenCTKM, LoaiKM, MucGiam, NgayBD, NgayKT, ChiHoiVien
                )
                VALUES (
                    :ma_km, :ten_ctkm, :loai_km, :muc_giam, :ngay_bd, :ngay_kt, :chi_hoi_vien
                )
            """),
            {
                "ma_km": ma_km,
                "ten_ctkm": ten_ctkm,
                "loai_km": loai_km,
                "muc_giam": muc_giam,
                "ngay_bd": req.NgayBD,
                "ngay_kt": req.NgayKT,
                "chi_hoi_vien": 1 if int(chi_hoi_vien) else 0,
            },
        )
        applied_count = 0
        if req.MaLoai and req.MaLoai.strip():
            cat_rows = db.execute(
                text("SELECT MaSP, GiaBan, GiaNhap FROM SANPHAM WHERE MaLoai = :ma_loai"),
                {"ma_loai": req.MaLoai.strip()},
            ).mappings().all()
            for r in cat_rows:
                rd = dict(r)
                gb = float(_get_val(rd, "GiaBan", default=0) or 0)
                gn = float(_get_val(rd, "GiaNhap", default=0) or 0)
                if gb <= 0:
                    continue
                g_km = _compute_promo_price(gb, gn, loai_km, muc_giam)
                if g_km < gb:
                    db.execute(
                        text("INSERT INTO APDUNG (MaSP, MaKM, GiaKM) VALUES (:ma_sp, :ma_km, :gia_km)"),
                        {"ma_sp": _get_val(rd, "MaSP"), "ma_km": ma_km, "gia_km": g_km},
                    )
                    applied_count += 1
        elif req.MaSP and req.MaSP.strip():
            sp_row2 = db.execute(
                text("SELECT GiaBan, GiaNhap FROM SANPHAM WHERE MaSP = :ma_sp"),
                {"ma_sp": req.MaSP.strip()},
            ).mappings().first()
            if sp_row2:
                sd = dict(sp_row2)
                gb = float(_get_val(sd, "GiaBan", default=0) or 0)
                gn = float(_get_val(sd, "GiaNhap", default=0) or 0)
                g_km = float(req.GiaKM) if req.GiaKM is not None else _compute_promo_price(gb, gn, loai_km, muc_giam)
                if g_km < gb:
                    db.execute(
                        text("INSERT INTO APDUNG (MaSP, MaKM, GiaKM) VALUES (:ma_sp, :ma_km, :gia_km)"),
                        {"ma_sp": req.MaSP.strip(), "ma_km": ma_km, "gia_km": g_km},
                    )
                    applied_count += 1
        db.commit()
        msg = "Tạo chương trình khuyến mãi thành công!"
        if applied_count > 0:
            msg = f"Tạo chương trình khuyến mãi thành công và đã áp dụng cho {applied_count} sản phẩm!"
        return {"message": msg, "MaKM": ma_km, "appliedCount": applied_count}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể tạo chương trình khuyến mãi!"))


@app.get("/api/reports/summary")
def get_summary(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager",),
        "Báo cáo doanh thu tổng chỉ dành cho Cửa hàng trưởng.",
    )
    stats_row = db.execute(
        text("""
            SELECT
                COALESCE(SUM(TongTien), 0) AS TongDoanhThu,
                COALESCE(SUM(SoTienGiamGia), 0) AS TongGiamGia,
                COUNT(MaHD) AS TongSoHoaDon
            FROM HOADON
            WHERE COALESCE(TrangThaiThanhToan, '') NOT IN ('Đã hủy', 'Hủy giao dịch')
        """)
    ).mappings().first()
    stats = dict(stats_row) if stats_row else {}

    expiry_row = db.execute(
        text("""
            SELECT
                COUNT(*) FILTER (WHERE (HSD - CURRENT_DATE) BETWEEN 0 AND 3) AS SoHangCanDate,
                COUNT(*) FILTER (WHERE (HSD - CURRENT_DATE) < 0) AS SoHangHetHan
            FROM SANPHAM
        """)
    ).mappings().first()
    expiry_stats = dict(expiry_row) if expiry_row else {}

    ca_lam_viec = db.execute(
        text("""
            SELECT
                ca.MaCa,
                ca.TenCa,
                ca.MaNV,
                nv.HoTen AS TenNhanVien,
                ca.TienKetDauCa,
                ca.DoanhThuTienMatThucTe
            FROM CALAMVIEC ca
            JOIN NHANVIEN nv ON ca.MaNV = nv.MaNV
            ORDER BY
                CASE WHEN LENGTH(ca.MaCa) = 4 AND ca.MaCa LIKE 'CA%' THEN 1 ELSE 0 END ASC,
                ca.MaCa DESC
        """)
    ).fetchall()

    top_products_rows = db.execute(
        text("""
            SELECT
                g.MaSP,
                sp.TenSP,
                COALESCE(SUM(g.SoLuong), 0) AS TongSoLuongBan,
                COALESCE(SUM(g.SoLuong * g.DonGia), 0) AS DoanhThuSP
            FROM GOM g
            JOIN SANPHAM sp ON g.MaSP = sp.MaSP
            GROUP BY g.MaSP, sp.TenSP
            ORDER BY TongSoLuongBan DESC, DoanhThuSP DESC
            LIMIT 8
        """)
    ).fetchall()

    top_products_list = []
    for row in top_products_rows:
        d = dict(row._mapping)
        qty_sold = int(_get_val(d, "TongSoLuongBan", default=0) or 0)
        rev_sp = float(_get_val(d, "DoanhThuSP", default=0) or 0)
        top_products_list.append({
            **d,
            "SoLuongBan": qty_sold,
            "DoanhThu": rev_sp,
        })

    revenue_by_date_rows = db.execute(
        text("""
            SELECT
                CAST(NgayTao AS DATE) AS Ngay,
                COUNT(MaHD) AS SoHoaDon,
                COALESCE(SUM(TongTien), 0) AS DoanhThuNgay
            FROM HOADON
            WHERE COALESCE(TrangThaiThanhToan, '') NOT IN ('Đã hủy', 'Hủy giao dịch')
            GROUP BY CAST(NgayTao AS DATE)
            ORDER BY Ngay DESC
            LIMIT 14
        """)
    ).fetchall()

    revenue_by_date_list = []
    for row in revenue_by_date_rows:
        d = dict(row._mapping)
        rev_day = float(_get_val(d, "DoanhThuNgay", default=0) or 0)
        revenue_by_date_list.append({
            **d,
            "DoanhThu": rev_day,
        })

    revenue_by_payment = db.execute(
        text("""
            SELECT
                COALESCE(HinhThucThanhToan, 'Khác') AS HinhThucThanhToan,
                COUNT(MaHD) AS SoHoaDon,
                COALESCE(SUM(TongTien), 0) AS DoanhThu
            FROM HOADON
            WHERE COALESCE(TrangThaiThanhToan, '') NOT IN ('Đã hủy', 'Hủy giao dịch')
            GROUP BY COALESCE(HinhThucThanhToan, 'Khác')
            ORDER BY DoanhThu DESC
        """)
    ).fetchall()

    revenue_by_category = db.execute(
        text("""
            SELECT
                lsp.MaLoai,
                lsp.TenLoai,
                COALESCE(SUM(g.SoLuong), 0) AS SoLuongBan,
                COALESCE(SUM(g.SoLuong * g.DonGia), 0) AS DoanhThu
            FROM GOM g
            JOIN SANPHAM sp ON g.MaSP = sp.MaSP
            JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
            GROUP BY lsp.MaLoai, lsp.TenLoai
            ORDER BY DoanhThu DESC
        """)
    ).fetchall()

    revenue_by_channel = db.execute(
        text("""
            SELECT
                COALESCE(KenhBanHang, 'Tại quầy') AS KenhBanHang,
                COUNT(MaHD) AS SoHoaDon,
                COALESCE(SUM(TongTien), 0) AS DoanhThu
            FROM HOADON
            WHERE COALESCE(TrangThaiThanhToan, '') NOT IN ('Đã hủy', 'Hủy giao dịch')
            GROUP BY COALESCE(KenhBanHang, 'Tại quầy')
            ORDER BY DoanhThu DESC
        """)
    ).fetchall()

    slow_products_rows = db.execute(
        text("""
            SELECT
                sp.MaSP,
                sp.TenSP,
                sp.SoLuongTonKho,
                sp.GiaNhap,
                sp.GiaBan,
                COALESCE(SUM(CASE WHEN COALESCE(hd.TrangThaiThanhToan, '') NOT IN ('Đã hủy', 'Hủy giao dịch') THEN g.SoLuong ELSE 0 END), 0) AS TongSoLuongBan,
                COALESCE(SUM(CASE WHEN COALESCE(hd.TrangThaiThanhToan, '') NOT IN ('Đã hủy', 'Hủy giao dịch') THEN g.SoLuong * g.DonGia ELSE 0 END), 0) AS DoanhThuSP
            FROM SANPHAM sp
            LEFT JOIN GOM g ON sp.MaSP = g.MaSP
            LEFT JOIN HOADON hd ON g.MaHD = hd.MaHD
            WHERE COALESCE(sp.SoLuongTonKho, 0) > 0
            GROUP BY sp.MaSP, sp.TenSP, sp.SoLuongTonKho, sp.GiaNhap, sp.GiaBan
            ORDER BY TongSoLuongBan ASC, sp.SoLuongTonKho DESC
            LIMIT 10
        """)
    ).fetchall()

    slow_products_list = []
    for row in slow_products_rows:
        d = dict(row._mapping)
        qty_sold = int(_get_val(d, "TongSoLuongBan", default=0) or 0)
        rev_sp = float(_get_val(d, "DoanhThuSP", default=0) or 0)
        slow_products_list.append({
            **d,
            "SoLuongBan": qty_sold,
            "DoanhThu": rev_sp,
        })

    return {
        "TongDoanhThu": float(_get_val(stats, "TongDoanhThu", default=0) or 0),
        "TongGiamGia": float(_get_val(stats, "TongGiamGia", default=0) or 0),
        "TongSoHoaDon": int(_get_val(stats, "TongSoHoaDon", default=0) or 0),
        "SoHangCanDate": int(_get_val(expiry_stats, "SoHangCanDate", default=0) or 0),
        "SoHangHetHan": int(_get_val(expiry_stats, "SoHangHetHan", default=0) or 0),
        "DanhSachCa": [dict(row._mapping) for row in ca_lam_viec],
        "SanPhamBanChay": top_products_list,
        "TopSanPham": top_products_list,
        "SanPhamBanCham": slow_products_list,
        "DoanhThuTheoNgay": revenue_by_date_list,
        "DoanhThuTheoHTTT": [dict(row._mapping) for row in revenue_by_payment],
        "DoanhThuTheoLoai": [dict(row._mapping) for row in revenue_by_category],
        "DoanhThuTheoKenh": [dict(row._mapping) for row in revenue_by_channel],
    }


@app.get("/api/reports/drilldown")
def get_report_drilldown(
    ngay: Optional[str] = None,
    ma_nv: Optional[str] = None,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_optional_roles(
        authorization,
        ("manager",),
        "Chi tiết đối soát doanh thu chỉ dành cho Cửa hàng trưởng.",
    )
    conditions = []
    params = {}
    if ngay and ngay.strip():
        conditions.append("CAST(hd.NgayTao AS DATE) = :ngay")
        params["ngay"] = ngay.strip()[:10]
    if ma_nv and ma_nv.strip():
        conditions.append("hd.MaNV = :ma_nv")
        params["ma_nv"] = ma_nv.strip()

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    invoices = db.execute(
        text(f"""
            SELECT
                hd.MaHD,
                hd.NgayTao,
                hd.HinhThucThanhToan,
                hd.TongTien,
                hd.SoTienGiamGia,
                hd.MaKH,
                hd.MaNV,
                nv.HoTen AS TenNhanVien
            FROM HOADON hd
            LEFT JOIN NHANVIEN nv ON hd.MaNV = nv.MaNV
            {where_clause}
            ORDER BY hd.NgayTao DESC, hd.MaHD DESC
            LIMIT 50
        """),
        params,
    ).fetchall()
    return [dict(r._mapping) for r in invoices]


class AssistantQueryReq(BaseModel):
    question: str
    role: Optional[str] = "cashier"


@app.post("/api/assistant/query")
def assistant_safe_query(
    req: AssistantQueryReq,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    claims = require_roles_with_claims(
        authorization,
        ("manager", "cashier", "warehouse"),
        "Chỉ nhân sự cửa hàng WinMart mới được phép truy vấn dữ liệu vận hành.",
    )
    q = (req.question or "").strip().lower()
    role = str(claims.get("role") or "cashier").strip().lower()

    if role == "warehouse" and any(k in q for k in ("doanh thu", "hóa đơn", "hoa don", "chưa thanh toán")):
        return {
            "allowed": False,
            "intent": "RESTRICTED",
            "answer": "Tài khoản Nhân viên kho chỉ được truy vấn dữ liệu tồn kho, hạn sử dụng và nhà cung cấp.",
            "rows": [],
        }

    if any(k in q for k in ("hôm nay", "hom nay")) and any(k in q for k in ("đơn", "don", "bán", "ban", "doanh thu")):
        rows = db.execute(
            text("""
                SELECT MaHD, NgayTao, HinhThucThanhToan, TrangThaiThanhToan, TongTien
                FROM HOADON
                WHERE CAST(NgayTao AS DATE) = CURRENT_DATE
                ORDER BY NgayTao DESC
                LIMIT 15
            """)
        ).fetchall()
        data = [dict(r._mapping) for r in rows]
        total_amt = sum(float(r.get("TongTien") or 0) for r in data)
        return {
            "allowed": True,
            "intent": "TODAY_ORDERS",
            "answer": f"Hôm nay ghi nhận {len(data)} hóa đơn, tổng doanh thu {total_amt:,.0f}đ.",
            "rows": data,
        }

    if any(k in q for k in ("chưa thanh toán", "chua thanh toan", "chờ thanh toán", "cho thanh toan")):
        rows = db.execute(
            text("""
                SELECT MaHD, NgayTao, HinhThucThanhToan, TrangThaiThanhToan, TongTien
                FROM HOADON
                WHERE LOWER(COALESCE(TrangThaiThanhToan, '')) LIKE '%chờ%'
                   OR LOWER(COALESCE(TrangThaiThanhToan, '')) LIKE '%lỗi%'
                ORDER BY NgayTao DESC
                LIMIT 15
            """)
        ).fetchall()
        data = [dict(r._mapping) for r in rows]
        return {
            "allowed": True,
            "intent": "UNPAID_INVOICES",
            "answer": f"Hiện có {len(data)} hóa đơn chưa hoàn tất thanh toán.",
            "rows": data,
        }

    if any(k in q for k in ("sắp hết", "sap het", "tồn thấp", "ton thap", "hết hàng", "het hang")):
        rows = db.execute(
            text("""
                SELECT sp.MaSP, sp.TenSP, sp.SoLuongTonKho, sp.DonVi, sp.HSD
                FROM SANPHAM sp
                WHERE COALESCE(sp.SoLuongTonKho, 0) <= 15
                ORDER BY sp.SoLuongTonKho ASC
                LIMIT 15
            """)
        ).fetchall()
        data = [dict(r._mapping) for r in rows]
        return {
            "allowed": True,
            "intent": "LOW_STOCK_PRODUCTS",
            "answer": f"Tìm thấy {len(data)} mặt hàng đang ở mức tồn kho thấp hoặc hết hàng.",
            "rows": data,
        }

    if any(k in q for k in ("nhà cung cấp", "nha cung cap", "ncc")):
        rows = db.execute(
            text("""
                SELECT ncc.MaNCC, ncc.TenNCC, COUNT(sp.MaSP) AS SoSanPham
                FROM NHACUNGCAP ncc
                LEFT JOIN SANPHAM sp ON sp.MaNCC = ncc.MaNCC
                GROUP BY ncc.MaNCC, ncc.TenNCC
                ORDER BY SoSanPham DESC
                LIMIT 15
            """)
        ).fetchall()
        data = [dict(r._mapping) for r in rows]
        return {
            "allowed": True,
            "intent": "TOP_SUPPLIERS",
            "answer": "Thống kê số lượng mặt hàng đang cung ứng theo Nhà cung cấp.",
            "rows": data,
        }

    if any(k in q for k in ("bán chạy", "ban chay", "thấp nhất", "thap nhat", "top")):
        order_dir = "ASC" if any(k in q for k in ("thấp nhất", "thap nhat", "ít nhất", "it nhat")) else "DESC"
        rows = db.execute(
            text(f"""
                SELECT sp.MaSP, sp.TenSP, COALESCE(SUM(g.SoLuong), 0) AS TongSLBan,
                       COALESCE(SUM(g.SoLuong * g.DonGia), 0) AS DoanhThu
                FROM SANPHAM sp
                LEFT JOIN GOM g ON g.MaSP = sp.MaSP
                GROUP BY sp.MaSP, sp.TenSP
                ORDER BY TongSLBan {order_dir}
                LIMIT 10
            """)
        ).fetchall()
        data = [dict(r._mapping) for r in rows]
        return {
            "allowed": True,
            "intent": "PRODUCT_RANKING",
            "answer": "Kết quả thống kê sản phẩm theo sản lượng bán thực tế trong hệ thống.",
            "rows": data,
        }

    return {
        "allowed": True,
        "intent": "SUMMARY",
        "answer": "",
        "rows": [],
    }