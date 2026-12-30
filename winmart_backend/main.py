import urllib
import random
from typing import List, Optional
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session
from pathlib import Path
from fastapi.staticfiles import StaticFiles


# 1. CẤU HÌNH KẾT NỐI TỚI CSDL QuanLyWinMart (WINDOWS AUTH)
# ==========================================================
SERVER_NAME = "localhost"
DATABASE_NAME = "QuanLyWinMart"
DRIVER = "ODBC Driver 17 for SQL Server" # Đổi thành 18 nếu máy bạn dùng Driver 18

params = urllib.parse.quote_plus(
    f"DRIVER={{{DRIVER}}};"
    f"SERVER={SERVER_NAME};"
    f"DATABASE={DATABASE_NAME};"
    f"Trusted_Connection=yes;"
    f"TrustServerCertificate=yes;"
)

DATABASE_URL = f"mssql+pyodbc:///?odbc_connect={params}"

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

app = FastAPI(title="WinMart POS & Management API")
BASE_DIR = Path(__file__).resolve().parent.parent
BRANDS_DIR = BASE_DIR / "winmart_frontend" / "public" / "images" / "brands"
if BRANDS_DIR.exists():
    app.mount("/images/brands", StaticFiles(directory=str(BRANDS_DIR)), name="brands")
# ==========================================================

# Mở khóa CORS để giao diện ReactJS của Thành viên 2 gọi được API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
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

# ==========================================================
# 2. ĐỊNH NGHĨA DỮ LIỆU ĐẦU VÀO (SCHEMAS)
# ==========================================================
class LoginRequest(BaseModel):
    TenTK: str
    MatKhau: Optional[str] = None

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

# ==========================================================
# 3. NHÓM API ĐĂNG NHẬP & PHÂN QUYỀN
# ==========================================================
try:
    from auth_core import create_auth_router, ensure_auth_schema, login_with_password
except ImportError:
    from winmart_backend.auth_core import create_auth_router, ensure_auth_schema, login_with_password

app.include_router(create_auth_router(get_db))


@app.post("/api/login", tags=["1. Đăng nhập"])
def login(req: LoginRequest, db: Session = Depends(get_db)):
    return login_with_password(db, req.TenTK, req.MatKhau)

# ==========================================================
# 4. NHÓM API BÁN HÀNG TẠI QUẦY (POS)
# ==========================================================
@app.get("/api/pos/products", tags=["2. Bán hàng POS"])
def get_pos_products(db: Session = Depends(get_db)):
    # Lấy dữ liệu từ View SanPhamBanHang đã tạo ở Phần A
    result = db.execute(text("SELECT * FROM SanPhamBanHang"))
    return [dict(row._mapping) for row in result]

@app.get("/api/pos/customers/{sdt}", tags=["2. Bán hàng POS"])
def get_customer(sdt: str, db: Session = Depends(get_db)):
    query = text("SELECT MaKH, TenKH, DiemTichLuy FROM KHACHHANG WHERE MaKH = :sdt")
    kh = db.execute(query, {"sdt": sdt.strip()}).first()
    if not kh:
        raise HTTPException(status_code=404, detail="Không tìm thấy hội viên WinClub!")
    return dict(kh._mapping)

@app.post("/api/pos/checkout", tags=["2. Bán hàng POS"])
def checkout(req: CheckoutRequest, db: Session = Depends(get_db)):
    if not req.items:
        raise HTTPException(status_code=400, detail="Giỏ hàng đang trống!")
    if req.TongTien < 0 or req.SoTienGiamGia < 0:
        raise HTTPException(status_code=400, detail="Số tiền thanh toán không hợp lệ!")
    for item in req.items:
        if item.SoLuong <= 0 or item.DonGia < 0:
            raise HTTPException(status_code=400, detail=f"Số lượng hoặc đơn giá sản phẩm {item.MaSP} không hợp lệ!")

    # Sinh mã hóa đơn ngẫu nhiên 10 ký tự (VD: HD849201) để không bị trùng khóa chính
    ma_hd = f"HD{random.randint(100000, 999999)}"
    ma_kh = req.MaKH.strip() if req.MaKH and req.MaKH.strip() != "" else None

    try:
        # 1. Lưu hóa đơn tổng vào bảng HOADON
        insert_hd = text("""
            INSERT INTO HOADON (MaHD, HinhThucThanhToan, TongTien, SoTienGiamGia, MaKH, MaNV)
            VALUES (:ma_hd, :httt, :tong_tien, :giam_gia, :ma_kh, :ma_nv)
        """)
        db.execute(insert_hd, {
            "ma_hd": ma_hd,
            "httt": req.HinhThucThanhToan,
            "tong_tien": req.TongTien,
            "giam_gia": req.SoTienGiamGia,
            "ma_kh": ma_kh,
            "ma_nv": req.MaNV
        })

        # 2. Kiểm tra hạn sử dụng, tồn kho và lưu từng món vào bảng GOM (Trigger sẽ tự trừ tồn)
        insert_gom = text("""
            INSERT INTO GOM (MaHD, MaSP, SoLuong, DonGia)
            VALUES (:ma_hd, :ma_sp, :so_luong, :don_gia)
        """)
        for item in req.items:
            sp_row = db.execute(
                text("""
                    SELECT SoLuongTonKho, ISNULL(TrangThai, N'Đang bán') AS TrangThai,
                           DATEDIFF(DAY, CAST(GETDATE() AS DATE), HSD) AS SoNgayConLai
                    FROM SANPHAM WHERE MaSP = :ma_sp
                """),
                {"ma_sp": item.MaSP},
            ).mappings().first()
            if not sp_row:
                raise HTTPException(status_code=400, detail=f"Sản phẩm {item.MaSP} không tồn tại!")
            if str(sp_row["TrangThai"]) == "Ngừng bán":
                raise HTTPException(status_code=400, detail=f"Sản phẩm {item.MaSP} đã ngừng bán!")
            if sp_row["SoNgayConLai"] is not None and int(sp_row["SoNgayConLai"]) < 0:
                raise HTTPException(status_code=400, detail=f"Sản phẩm {item.MaSP} đã hết hạn sử dụng!")
            if int(sp_row["SoLuongTonKho"] or 0) < item.SoLuong:
                raise HTTPException(status_code=400, detail="Lỗi: Có sản phẩm trong giỏ vượt quá số lượng tồn kho!")
            db.execute(insert_gom, {
                "ma_hd": ma_hd,
                "ma_sp": item.MaSP,
                "so_luong": item.SoLuong,
                "don_gia": item.DonGia
            })

        # 3. Cộng điểm tích lũy cho hội viên (10.000đ = 1 điểm)
        if ma_kh:
            diem_cong = int(req.TongTien // 10000)
            update_diem = text("UPDATE KHACHHANG SET DiemTichLuy = DiemTichLuy + :diem WHERE MaKH = :ma_kh")
            db.execute(update_diem, {"diem": diem_cong, "ma_kh": ma_kh})

        db.commit() # Lưu toàn bộ giao dịch thành công
        return {"message": "Thanh toán thành công!", "MaHD": ma_hd}

    except Exception as e:
        db.rollback() # Nếu Trigger báo lỗi hết hàng, hủy sạch hóa đơn vừa tạo
        error_msg = str(e)
        if "Số lượng tồn kho không đủ" in error_msg:
            raise HTTPException(status_code=400, detail="Lỗi: Có sản phẩm trong giỏ vượt quá số lượng tồn kho!")
        raise HTTPException(status_code=500, detail=f"Lỗi xử lý hóa đơn: {error_msg}")

# ==========================================================
# 5. NHÓM API QUẢN LÝ KHO & HÀNG CẬN DATE
# ==========================================================
@app.get("/api/warehouse/products", tags=["3. Quản lý Kho"])
def get_warehouse_products(db: Session = Depends(get_db)):
    query = text("""
        SELECT sp.MaSP, sp.TenSP, sp.HSD, 
               DATEDIFF(DAY, CAST(GETDATE() AS DATE), sp.HSD) AS SoNgayConLai,
               sp.GiaNhap, sp.GiaBan, sp.DonVi, sp.SoLuongTonKho,
               lsp.TenLoai, lsp.NhomBaoQuan, ncc.TenNCC
        FROM SANPHAM sp
        JOIN LOAISANPHAM lsp ON sp.MaLoai = lsp.MaLoai
        JOIN NHACUNGCAP ncc ON sp.MaNCC = ncc.MaNCC
        ORDER BY sp.HSD ASC
    """)
    result = db.execute(query)
    return [dict(row._mapping) for row in result]

@app.get("/api/warehouse/suppliers", tags=["3. Quản lý Kho"])
def get_suppliers(db: Session = Depends(get_db)):
    result = db.execute(text("SELECT MaNCC, TenNCC FROM NHACUNGCAP"))
    return [dict(row._mapping) for row in result]

@app.post("/api/warehouse/import", tags=["3. Quản lý Kho"])
def import_goods(req: ImportRequest, db: Session = Depends(get_db)):
    ma_phieu = f"PN{random.randint(100000, 999999)}"
    try:
        db.execute(text("""
            INSERT INTO PHIEUNHAPHANG (MaPhieu, TrangThaiKiemTra, MaNCC)
            VALUES (:ma_phieu, :trang_thai, :ma_ncc)
        """), {"ma_phieu": ma_phieu, "trang_thai": req.TrangThaiKiemTra, "ma_ncc": req.MaNCC})

        # Chèn vào NHAP -> Trigger sẽ tự động cộng SoLuongTonKho
        db.execute(text("""
            INSERT INTO NHAP (MaPhieu, MaSP, SoLuongNhap, DonGiaNhap)
            VALUES (:ma_phieu, :ma_sp, :sl, :gia)
        """), {"ma_phieu": ma_phieu, "ma_sp": req.MaSP, "sl": req.SoLuongNhap, "gia": req.DonGiaNhap})

        db.commit()
        return {"message": "Lập phiếu nhập kho thành công!", "MaPhieu": ma_phieu}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/api/warehouse/dispose", tags=["3. Quản lý Kho"])
def dispose_goods(req: DisposeRequest, db: Session = Depends(get_db)):
    ma_phieu_huy = f"PH{random.randint(100000, 999999)}"
    try:
        db.execute(text("""
            INSERT INTO PHIEUHUYHANG (MaPhieuHuy, LyDoHuy, HinhThucXuLy)
            VALUES (:ma_phieu, :ly_do, :hinh_thuc)
        """), {"ma_phieu": ma_phieu_huy, "ly_do": req.LyDoHuy, "hinh_thuc": req.HinhThucXuLy})

        # Chèn vào HUY -> Trigger sẽ tự động trừ SoLuongTonKho
        db.execute(text("""
            INSERT INTO HUY (MaPhieuHuy, MaSP, SoLuongHuy)
            VALUES (:ma_phieu, :ma_sp, :sl)
        """), {"ma_phieu": ma_phieu_huy, "ma_sp": req.MaSP, "sl": req.SoLuongHuy})

        db.commit()
        return {"message": "Lập phiếu xuất hủy thành công!", "MaPhieuHuy": ma_phieu_huy}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail="Lỗi: Tồn kho không đủ hoặc dữ liệu không hợp lệ!")

# ==========================================================
# 6. NHÓM API BÁO CÁO & THỐNG KÊ (CỬA HÀNG TRƯỞNG)
# ==========================================================
@app.get("/api/reports/summary", tags=["4. Thống kê Báo cáo"])
def get_summary(db: Session = Depends(get_db)):
    stats = db.execute(text("""
        SELECT 
            ISNULL(SUM(TongTien), 0) AS TongDoanhThu,
            COUNT(MaHD) AS TongSoHoaDon
        FROM HOADON
    """)).first()

    can_date = db.execute(text("SELECT COUNT(*) AS SoHangCanDate FROM SanPhamCanDate")).first()
    ca_lam_viec = db.execute(text("SELECT * FROM DoanhThuTheoCa")).fetchall()

    return {
        "TongDoanhThu": float(stats.TongDoanhThu),
        "TongSoHoaDon": stats.TongSoHoaDon,
        "SoHangCanDate": can_date.SoHangCanDate,
        "DanhSachCa": [dict(row._mapping) for row in ca_lam_viec]
    }
