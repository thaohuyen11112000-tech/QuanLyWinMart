import os
import random
from datetime import date
from typing import List, Optional
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session

DATABASE_URL = os.environ.get("DATABASE_URL", "")
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgresql://") and "+psycopg" not in DATABASE_URL:
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

app = FastAPI(title="WinMart POS & Management Online API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


class LoginRequest(BaseModel):
    TenTK: str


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
    MaNV: str
    MaKH: Optional[str] = None
    HinhThucThanhToan: str
    TongTien: float
    SoTienGiamGia: float = 0
    items: List[CartItem]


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
    LoaiKM: str
    MucGiam: float
    NgayBD: str
    NgayKT: str
    ChiHoiVien: int = 0
    MaSP: Optional[str] = None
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
    query = text("""
        SELECT tk.TenTK, nv.MaNV, nv.HoTen, nv.ChucVu
        FROM TAIKHOAN tk
        JOIN NHANVIEN nv ON tk.MaNV = nv.MaNV
        WHERE tk.TenTK = :ten_tk
    """)
    row = db.execute(query, {"ten_tk": req.TenTK.strip()}).first()
    if not row:
        raise HTTPException(status_code=404, detail="Tài khoản không tồn tại trong hệ thống!")
    return dict(row._mapping)


@app.get("/api/pos/products")
def get_pos_products(db: Session = Depends(get_db)):
    query = text("""
        SELECT
            sp.MaSP,
            sp.TenSP,
            sp.GiaBan,
            sp.DonVi,
            sp.SoLuongTonKho,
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
        GROUP BY
            sp.MaSP, sp.TenSP, sp.GiaBan, sp.DonVi,
            sp.SoLuongTonKho, sp.HSD, lsp.TenLoai, lsp.NhomBaoQuan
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


@app.get("/api/pos/invoices")
def get_recent_invoices(db: Session = Depends(get_db)):
    rows = db.execute(
        text("""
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
            ORDER BY hd.NgayTao DESC, hd.MaHD DESC
            LIMIT 25
        """)
    ).fetchall()
    return [dict(r._mapping) for r in rows]


@app.get("/api/pos/invoices/search")
def search_invoices(q: str = "", db: Session = Depends(get_db)):
    keyword = f"%{q.strip()}%"
    rows = db.execute(
        text("""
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
            WHERE hd.MaHD ILIKE :kw OR COALESCE(hd.MaKH, '') ILIKE :kw
            ORDER BY hd.NgayTao DESC, hd.MaHD DESC
            LIMIT 30
        """),
        {"kw": keyword},
    ).fetchall()
    return [dict(r._mapping) for r in rows]


@app.post("/api/pos/checkout")
def checkout(req: CheckoutRequest, db: Session = Depends(get_db)):
    if not req.items:
        raise HTTPException(status_code=400, detail="Giỏ hàng đang trống!")
    if req.TongTien < 0 or req.SoTienGiamGia < 0:
        raise HTTPException(status_code=400, detail="Số tiền thanh toán không hợp lệ!")
    for item in req.items:
        if item.SoLuong <= 0 or item.DonGia < 0:
            raise HTTPException(status_code=400, detail=f"Số lượng hoặc đơn giá sản phẩm {item.MaSP} không hợp lệ!")

    ma_hd = f"HD{random.randint(100000, 999999)}"
    ma_kh = req.MaKH.strip() if req.MaKH and req.MaKH.strip() != "" else None

    try:
        while db.execute(text("SELECT 1 FROM HOADON WHERE MaHD = :ma_hd"), {"ma_hd": ma_hd}).first():
            ma_hd = f"HD{random.randint(100000, 999999)}"

        db.execute(
            text("""
                INSERT INTO HOADON (MaHD, HinhThucThanhToan, TongTien, SoTienGiamGia, MaKH, MaNV)
                VALUES (:ma_hd, :httt, :tong_tien, :giam_gia, :ma_kh, :ma_nv)
            """),
            {
                "ma_hd": ma_hd,
                "httt": req.HinhThucThanhToan,
                "tong_tien": req.TongTien,
                "giam_gia": req.SoTienGiamGia,
                "ma_kh": ma_kh,
                "ma_nv": req.MaNV,
            },
        )

        for item in req.items:
            sp_row = db.execute(
                text("""
                    SELECT TenSP, SoLuongTonKho, (HSD - CURRENT_DATE) AS SoNgayConLai
                    FROM SANPHAM
                    WHERE MaSP = :ma_sp
                """),
                {"ma_sp": item.MaSP},
            ).mappings().first()

            if not sp_row:
                raise HTTPException(status_code=400, detail=f"Sản phẩm {item.MaSP} không tồn tại!")
            sp_dict = dict(sp_row)
            so_ngay = _get_val(sp_dict, "SoNgayConLai", default=0)
            if so_ngay is not None and int(so_ngay) < 0:
                ten_sp = _get_val(sp_dict, "TenSP", default=item.MaSP)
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

            db.execute(
                text("""
                    INSERT INTO GOM (MaHD, MaSP, SoLuong, DonGia)
                    VALUES (:ma_hd, :ma_sp, :so_luong, :don_gia)
                """),
                {
                    "ma_hd": ma_hd,
                    "ma_sp": item.MaSP,
                    "so_luong": item.SoLuong,
                    "don_gia": item.DonGia,
                },
            )

            db.execute(
                text("""
                    UPDATE SANPHAM
                    SET SoLuongTonKho = SoLuongTonKho - :so_luong
                    WHERE MaSP = :ma_sp
                """),
                {"so_luong": item.SoLuong, "ma_sp": item.MaSP},
            )

        if ma_kh:
            diem_cong = int(req.TongTien // 10000)
            db.execute(
                text("""
                    UPDATE KHACHHANG
                    SET DiemTichLuy = DiemTichLuy + :diem
                    WHERE MaKH = :ma_kh
                """),
                {"diem": diem_cong, "ma_kh": ma_kh},
            )

        db.commit()
        return {"message": "Thanh toán thành công!", "MaHD": ma_hd}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=_friendly_db_error(e, "Lỗi xử lý hóa đơn!"))


@app.get("/api/pos/shift-expected")
def get_shift_expected_cash(ma_nv: Optional[str] = None, db: Session = Depends(get_db)):
    params = {}
    nv_filter = ""
    if ma_nv and ma_nv.strip():
        nv_filter = "AND hd.MaNV = :ma_nv"
        params["ma_nv"] = ma_nv.strip()

    row = db.execute(
        text(f"""
            SELECT
                COALESCE(SUM(hd.TongTien), 0) AS TienMatHeThong,
                COUNT(hd.MaHD) AS SoDonTienMat
            FROM HOADON hd
            WHERE hd.HinhThucThanhToan = 'Tiền mặt'
              AND CAST(hd.NgayTao AS DATE) = CURRENT_DATE
              {nv_filter}
        """),
        params,
    ).mappings().first()
    data = dict(row) if row else {}
    return {
        "TienMatHeThong": float(_get_val(data, "TienMatHeThong", default=0) or 0),
        "SoDonTienMat": int(_get_val(data, "SoDonTienMat", default=0) or 0),
    }


@app.post("/api/pos/close-shift")
def close_shift(req: CloseShiftRequest, db: Session = Depends(get_db)):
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
        text("SELECT MaLoai, TenLoai, NhomBaoQuan, ApDungWinX FROM LOAISANPHAM ORDER BY MaLoai")
    ).fetchall()
    return [dict(r._mapping) for r in rows]


@app.get("/api/warehouse/products")
def get_warehouse_products(db: Session = Depends(get_db)):
    query = text("""
        SELECT
            sp.MaSP,
            sp.TenSP,
            sp.HSD,
            (sp.HSD - CURRENT_DATE) AS SoNgayConLai,
            sp.GiaNhap,
            sp.GiaBan,
            sp.DonVi,
            sp.SoLuongTonKho,
            sp.MaLoai,
            sp.MaNCC,
            lsp.TenLoai,
            lsp.NhomBaoQuan,
            ncc.TenNCC
        FROM SANPHAM sp
        JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
        JOIN NHACUNGCAP ncc ON sp.MaNCC = ncc.MaNCC
        ORDER BY sp.HSD ASC
    """)
    rows = db.execute(query).fetchall()
    return [dict(r._mapping) for r in rows]


@app.post("/api/warehouse/products")
def create_product(req: ProductCreateRequest, db: Session = Depends(get_db)):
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
        db.commit()
        return {"message": "Thêm sản phẩm thành công!", "MaSP": ma_sp}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể thêm sản phẩm!"))


@app.put("/api/warehouse/products/{ma_sp}")
def update_product(ma_sp: str, req: ProductUpdateRequest, db: Session = Depends(get_db)):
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
                "gia_ban": float(req.GiaBan),
                "don_vi": don_vi,
                "ton_kho": int(req.SoLuongTonKho),
                "ma_ncc": req.MaNCC.strip(),
                "ma_loai": req.MaLoai.strip(),
            },
        )
        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm cần sửa!")
        db.commit()
        return {"message": "Cập nhật sản phẩm thành công!", "MaSP": ma_sp}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể cập nhật sản phẩm!"))


@app.delete("/api/warehouse/products/{ma_sp}")
def delete_product(ma_sp: str, db: Session = Depends(get_db)):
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
def get_warehouse_history(db: Session = Depends(get_db)):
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
def import_goods(req: ImportRequest, db: Session = Depends(get_db)):
    if req.SoLuongNhap <= 0:
        raise HTTPException(status_code=400, detail="Số lượng nhập kho phải lớn hơn 0!")
    if req.DonGiaNhap < 0:
        raise HTTPException(status_code=400, detail="Đơn giá nhập không được âm!")

    ma_sp = req.MaSP.strip()
    ma_ncc = req.MaNCC.strip()
    trang_thai = (req.TrangThaiKiemTra or "Đã đạt").strip()
    is_defective_return = trang_thai == "Lỗi đổi trả"

    sp_row = db.execute(
        text("SELECT MaSP, GiaBan FROM SANPHAM WHERE MaSP = :ma_sp"),
        {"ma_sp": ma_sp},
    ).mappings().first()
    if not sp_row:
        raise HTTPException(status_code=404, detail="Sản phẩm nhập kho không tồn tại!")

    gia_ban = float(_get_val(dict(sp_row), "GiaBan", default=0) or 0)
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
def dispose_goods(req: DisposeRequest, db: Session = Depends(get_db)):
    if req.SoLuongHuy <= 0:
        raise HTTPException(status_code=400, detail="Số lượng xuất hủy phải lớn hơn 0!")
    if not req.LyDoHuy or not req.LyDoHuy.strip():
        raise HTTPException(status_code=400, detail="Vui lòng nhập lý do xuất hủy!")

    ma_sp = req.MaSP.strip()
    ma_phieu_huy = f"PH{random.randint(100000, 999999)}"
    try:
        sp_row = db.execute(
            text("SELECT SoLuongTonKho FROM SANPHAM WHERE MaSP = :ma_sp"),
            {"ma_sp": ma_sp},
        ).mappings().first()
        ton_kho = _get_val(dict(sp_row), "SoLuongTonKho", default=0) if sp_row else 0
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
        db.commit()
        return {"message": "Lập phiếu xuất hủy thành công!", "MaPhieuHuy": ma_phieu_huy}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể lập phiếu xuất hủy!"))


@app.get("/api/manager/staff")
def get_staff(db: Session = Depends(get_db)):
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
def create_staff(req: StaffCreateRequest, db: Session = Depends(get_db)):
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
def assign_shift(req: ShiftAssignRequest, db: Session = Depends(get_db)):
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
def attach_promotion_product(ma_km: str, req: PromotionProductAttachRequest, db: Session = Depends(get_db)):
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


@app.post("/api/manager/promotions")
def create_promotion(req: PromotionCreateRequest, db: Session = Depends(get_db)):
    ma_km = req.MaKM.strip()
    ten_ctkm = req.TenCTKM.strip()
    if not ma_km or not ten_ctkm:
        raise HTTPException(status_code=400, detail="Thiếu mã hoặc tên chương trình khuyến mãi!")
    if req.MucGiam <= 0:
        raise HTTPException(status_code=400, detail="Mức giảm phải lớn hơn 0!")
    if req.LoaiKM.strip() == "Giảm theo phần trăm" and req.MucGiam > 100:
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
                "loai_km": req.LoaiKM.strip(),
                "muc_giam": float(req.MucGiam),
                "ngay_bd": req.NgayBD,
                "ngay_kt": req.NgayKT,
                "chi_hoi_vien": 1 if int(req.ChiHoiVien) else 0,
            },
        )
        if req.MaSP and req.MaSP.strip() and req.GiaKM is not None:
            db.execute(
                text("""
                    INSERT INTO APDUNG (MaSP, MaKM, GiaKM)
                    VALUES (:ma_sp, :ma_km, :gia_km)
                """),
                {
                    "ma_sp": req.MaSP.strip(),
                    "ma_km": ma_km,
                    "gia_km": float(req.GiaKM),
                },
            )
        db.commit()
        return {"message": "Tạo chương trình khuyến mãi thành công!", "MaKM": ma_km}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=_friendly_db_error(e, "Không thể tạo chương trình khuyến mãi!"))


@app.get("/api/reports/summary")
def get_summary(db: Session = Depends(get_db)):
    stats_row = db.execute(
        text("""
            SELECT
                COALESCE(SUM(TongTien), 0) AS TongDoanhThu,
                COALESCE(SUM(SoTienGiamGia), 0) AS TongGiamGia,
                COUNT(MaHD) AS TongSoHoaDon
            FROM HOADON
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
                CASE WHEN ca.MaCa ~ '^CA[0-9]{2}$' THEN 1 ELSE 0 END ASC,
                ca.MaCa DESC
        """)
    ).fetchall()

    top_products = db.execute(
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
            LIMIT 5
        """)
    ).fetchall()

    revenue_by_date = db.execute(
        text("""
            SELECT
                CAST(NgayTao AS DATE) AS Ngay,
                COUNT(MaHD) AS SoHoaDon,
                COALESCE(SUM(TongTien), 0) AS DoanhThuNgay
            FROM HOADON
            GROUP BY CAST(NgayTao AS DATE)
            ORDER BY Ngay DESC
            LIMIT 10
        """)
    ).fetchall()

    return {
        "TongDoanhThu": float(_get_val(stats, "TongDoanhThu", default=0) or 0),
        "TongGiamGia": float(_get_val(stats, "TongGiamGia", default=0) or 0),
        "TongSoHoaDon": int(_get_val(stats, "TongSoHoaDon", default=0) or 0),
        "SoHangCanDate": int(_get_val(expiry_stats, "SoHangCanDate", default=0) or 0),
        "SoHangHetHan": int(_get_val(expiry_stats, "SoHangHetHan", default=0) or 0),
        "DanhSachCa": [dict(row._mapping) for row in ca_lam_viec],
        "SanPhamBanChay": [dict(row._mapping) for row in top_products],
        "DoanhThuTheoNgay": [dict(row._mapping) for row in revenue_by_date],
    }


@app.get("/api/reports/drilldown")
def get_report_drilldown(
    ngay: Optional[str] = None,
    ma_nv: Optional[str] = None,
    db: Session = Depends(get_db),
):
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