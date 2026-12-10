import os
import random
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
            lsp.TenLoai,
            lsp.NhomBaoQuan,
            MIN(ad.GiaKM) AS GiaKM
        FROM SANPHAM sp
        JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
        LEFT JOIN APDUNG ad ON sp.MaSP = ad.MaSP
        LEFT JOIN CTKHUYENMAI km ON ad.MaKM = km.MaKM
            AND CURRENT_DATE BETWEEN km.NgayBD AND km.NgayKT
        GROUP BY
            sp.MaSP, sp.TenSP, sp.GiaBan, sp.DonVi,
            sp.SoLuongTonKho, sp.HSD, lsp.TenLoai, lsp.NhomBaoQuan
        ORDER BY sp.MaSP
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
        raise HTTPException(status_code=400, detail=f"Lỗi đăng ký hội viên: {str(e)}")


@app.get("/api/pos/invoices")
def get_recent_invoices(db: Session = Depends(get_db)):
    rows = db.execute(
        text("""
            SELECT
                hd.MaHD,
                hd.HinhThucThanhToan,
                hd.TongTien,
                hd.SoTienGiamGia,
                hd.MaKH,
                hd.MaNV,
                nv.HoTen AS TenNhanVien
            FROM HOADON hd
            LEFT JOIN NHANVIEN nv ON hd.MaNV = nv.MaNV
            ORDER BY hd.MaHD DESC
            LIMIT 15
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
                hd.HinhThucThanhToan,
                hd.TongTien,
                hd.SoTienGiamGia,
                hd.MaKH,
                hd.MaNV,
                nv.HoTen AS TenNhanVien
            FROM HOADON hd
            LEFT JOIN NHANVIEN nv ON hd.MaNV = nv.MaNV
            WHERE hd.MaHD ILIKE :kw OR COALESCE(hd.MaKH, '') ILIKE :kw
            ORDER BY hd.MaHD DESC
            LIMIT 30
        """),
        {"kw": keyword},
    ).fetchall()
    return [dict(r._mapping) for r in rows]


@app.post("/api/pos/checkout")
def checkout(req: CheckoutRequest, db: Session = Depends(get_db)):
    if not req.items:
        raise HTTPException(status_code=400, detail="Giỏ hàng đang trống!")

    ma_hd = f"HD{random.randint(100000, 999999)}"
    ma_kh = req.MaKH.strip() if req.MaKH and req.MaKH.strip() != "" else None

    try:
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
                text("SELECT SoLuongTonKho FROM SANPHAM WHERE MaSP = :ma_sp"),
                {"ma_sp": item.MaSP},
            ).mappings().first()

            ton_kho = _get_val(dict(sp_row), "SoLuongTonKho", default=0) if sp_row else 0
            if not sp_row or ton_kho < item.SoLuong:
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
        raise HTTPException(status_code=500, detail=f"Lỗi xử lý hóa đơn: {str(e)}")


@app.post("/api/pos/close-shift")
def close_shift(req: CloseShiftRequest, db: Session = Depends(get_db)):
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
        raise HTTPException(status_code=400, detail=f"Lỗi chốt ca: {str(e)}")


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
    if not ma_sp or not ten_sp:
        raise HTTPException(status_code=400, detail="Thiếu mã hoặc tên sản phẩm!")
    if req.GiaBan < req.GiaNhap:
        raise HTTPException(status_code=400, detail="Giá bán không được nhỏ hơn giá nhập!")
    if req.SoLuongTonKho < 0 or req.GiaNhap < 0 or req.GiaBan < 0:
        raise HTTPException(status_code=400, detail="Giá trị và tồn kho không được âm!")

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
                "hsd": req.HSD,
                "gia_nhap": float(req.GiaNhap),
                "gia_ban": float(req.GiaBan),
                "don_vi": req.DonVi.strip(),
                "ton_kho": int(req.SoLuongTonKho),
                "ma_ncc": req.MaNCC.strip(),
                "ma_loai": req.MaLoai.strip(),
            },
        )
        db.commit()
        return {"message": "Thêm sản phẩm thành công!", "MaSP": ma_sp}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Lỗi thêm sản phẩm: {str(e)}")


@app.put("/api/warehouse/products/{ma_sp}")
def update_product(ma_sp: str, req: ProductUpdateRequest, db: Session = Depends(get_db)):
    if req.GiaBan < req.GiaNhap:
        raise HTTPException(status_code=400, detail="Giá bán không được nhỏ hơn giá nhập!")
    if req.SoLuongTonKho < 0 or req.GiaNhap < 0 or req.GiaBan < 0:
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
                "ten_sp": req.TenSP.strip(),
                "hsd": req.HSD,
                "gia_nhap": float(req.GiaNhap),
                "gia_ban": float(req.GiaBan),
                "don_vi": req.DonVi.strip(),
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
        raise HTTPException(status_code=400, detail=f"Lỗi cập nhật sản phẩm: {str(e)}")


@app.get("/api/warehouse/suppliers")
def get_suppliers(db: Session = Depends(get_db)):
    rows = db.execute(text("SELECT MaNCC, TenNCC FROM NHACUNGCAP ORDER BY MaNCC")).fetchall()
    return [dict(r._mapping) for r in rows]


@app.post("/api/warehouse/import")
def import_goods(req: ImportRequest, db: Session = Depends(get_db)):
    ma_phieu = f"PN{random.randint(100000, 999999)}"
    try:
        db.execute(
            text("""
                INSERT INTO PHIEUNHAPHANG (MaPhieu, TrangThaiKiemTra, MaNCC)
                VALUES (:ma_phieu, :trang_thai, :ma_ncc)
            """),
            {
                "ma_phieu": ma_phieu,
                "trang_thai": req.TrangThaiKiemTra,
                "ma_ncc": req.MaNCC,
            },
        )
        db.execute(
            text("""
                INSERT INTO NHAP (MaPhieu, MaSP, SoLuongNhap, DonGiaNhap)
                VALUES (:ma_phieu, :ma_sp, :sl, :gia)
            """),
            {
                "ma_phieu": ma_phieu,
                "ma_sp": req.MaSP,
                "sl": req.SoLuongNhap,
                "gia": req.DonGiaNhap,
            },
        )
        db.execute(
            text("""
                UPDATE SANPHAM
                SET SoLuongTonKho = SoLuongTonKho + :sl
                WHERE MaSP = :ma_sp
            """),
            {"sl": req.SoLuongNhap, "ma_sp": req.MaSP},
        )
        db.commit()
        return {"message": "Lập phiếu nhập kho thành công!", "MaPhieu": ma_phieu}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/warehouse/dispose")
def dispose_goods(req: DisposeRequest, db: Session = Depends(get_db)):
    ma_phieu_huy = f"PH{random.randint(100000, 999999)}"
    try:
        sp_row = db.execute(
            text("SELECT SoLuongTonKho FROM SANPHAM WHERE MaSP = :ma_sp"),
            {"ma_sp": req.MaSP},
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
                "ly_do": req.LyDoHuy,
                "hinh_thuc": req.HinhThucXuLy,
            },
        )
        db.execute(
            text("""
                INSERT INTO HUY (MaPhieuHuy, MaSP, SoLuongHuy)
                VALUES (:ma_phieu, :ma_sp, :sl)
            """),
            {"ma_phieu": ma_phieu_huy, "ma_sp": req.MaSP, "sl": req.SoLuongHuy},
        )
        db.execute(
            text("""
                UPDATE SANPHAM
                SET SoLuongTonKho = SoLuongTonKho - :sl
                WHERE MaSP = :ma_sp
            """),
            {"sl": req.SoLuongHuy, "ma_sp": req.MaSP},
        )
        db.commit()
        return {"message": "Lập phiếu xuất hủy thành công!", "MaPhieuHuy": ma_phieu_huy}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(e))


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
        raise HTTPException(status_code=400, detail=f"Lỗi thêm nhân viên: {str(e)}")


@app.post("/api/manager/shifts")
def assign_shift(req: ShiftAssignRequest, db: Session = Depends(get_db)):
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
        raise HTTPException(status_code=400, detail=f"Lỗi phân ca: {str(e)}")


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
                ad.GiaKM
            FROM CTKHUYENMAI km
            LEFT JOIN APDUNG ad ON km.MaKM = ad.MaKM
            LEFT JOIN SANPHAM sp ON ad.MaSP = sp.MaSP
            ORDER BY km.MaKM DESC
        """)
    ).fetchall()
    return [dict(r._mapping) for r in rows]


@app.post("/api/manager/promotions")
def create_promotion(req: PromotionCreateRequest, db: Session = Depends(get_db)):
    ma_km = req.MaKM.strip()
    ten_ctkm = req.TenCTKM.strip()
    if not ma_km or not ten_ctkm:
        raise HTTPException(status_code=400, detail="Thiếu mã hoặc tên chương trình khuyến mãi!")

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
        raise HTTPException(status_code=400, detail=f"Lỗi tạo khuyến mãi: {str(e)}")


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

    can_date_row = db.execute(
        text("SELECT COUNT(*) AS SoHangCanDate FROM SANPHAM WHERE (HSD - CURRENT_DATE) <= 3")
    ).mappings().first()
    can_date = dict(can_date_row) if can_date_row else {}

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
            ORDER BY ca.MaCa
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
        "SoHangCanDate": int(_get_val(can_date, "SoHangCanDate", default=0) or 0),
        "DanhSachCa": [dict(row._mapping) for row in ca_lam_viec],
        "SanPhamBanChay": [dict(row._mapping) for row in top_products],
        "DoanhThuTheoNgay": [dict(row._mapping) for row in revenue_by_date],
    }