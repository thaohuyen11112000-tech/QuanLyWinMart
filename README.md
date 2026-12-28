# Hệ thống Quản lý Cửa hàng Tiện lợi WinMart (`QuanLyWinMart`)

> **Đồ án / Tiểu luận học phần:** Hệ Cơ sở dữ liệu  
> **Đơn vị:** Trường Đại học Sư phạm – Đại học Huế | Lớp: `Tin 2A`  
> **Giảng viên hướng dẫn:** Nguyễn Thị Hương Giang  
> **Nhóm sinh viên thực hiện:**
> - **Hà Nguyễn Thảo Huyền** – MSSV: `25S1020046`
> - **Lê Văn Phong** – MSSV: `25S1020078`

---

## 1. Giới thiệu & Liên kết nhanh

Hệ thống **WinMart POS & Store Management** xây dựng mô hình Cơ sở dữ liệu chuẩn hóa **27 bảng** (15 bảng lõi nghiệp vụ cửa hàng + 12 bảng mở rộng quản lý lô hàng FEFO, sổ biến động kho, cấu hình ngưỡng tồn theo loại, khuyến mãi theo phạm vi, lịch sử giá, ví điểm WinX và hóa đơn điện tử thanh toán VNPAY QR), kết hợp Backend **Python (FastAPI)** và Frontend **ReactJS (Vite)**.

| Tài nguyên | Đường dẫn / Vị trí |
| :--- | :--- |
| **Kho lưu trữ mã nguồn (GitHub)** | `https://github.com/thaohuyen11112000-tech/QuanLyWinMart` |
| **Website trực tuyến (Frontend)** | `https://quan-ly-winmart-weld.vercel.app/` |
| **Máy chủ API (Backend / Swagger Docs)** | `https://quanlywinmart.onrender.com` / `https://quanlywinmart.onrender.com/docs` |
| **Kịch bản SQL chuẩn hóa (27 bảng)** | [`docs_tieuluan_clean/WinMart_27Tables_ChuanHoa.sql`](docs_tieuluan_clean/WinMart_27Tables_ChuanHoa.sql) |
| **Video Demo minh họa (3–5 phút)** | `[Chèn đường dẫn Google Drive / YouTube khi nộp bài]` |

---

## 2. Công nghệ sử dụng

- **Hệ quản trị Cơ sở dữ liệu:** Microsoft SQL Server (SSMS, Transact-SQL — 27 bảng, ràng buộc `PK`/`FK`/`UNIQUE`/`CHECK`/`DEFAULT`, 4 Triggers, 5 Views, 5 Stored Procedures dùng `TRANSACTION`, 8 Indexes).
- **Backend API:** Python 3.10+, FastAPI, Uvicorn, Pydantic, `pyodbc` (kết nối SQL Server cục bộ qua ODBC Driver 17/18) và SQLAlchemy / `psycopg` (phiên bản triển khai trực tuyến).
- **Frontend Web:** ReactJS 18+, Vite, JavaScript (ES6+), biểu đồ báo cáo doanh thu, luồng bán hàng tại quầy POS và kênh mua sắm trực tuyến.

---

## 3. Cấu trúc thư mục dự án

```text
QuanLyWinMart/
├── database/                              # Bộ script SQL từng giai đoạn phát triển
│   ├── 01_tao_bang_va_du_lieu.sql         # 15 bảng lõi & dữ liệu mẫu ban đầu
│   ├── 02_trigger_va_view.sql             # Cài đặt Trigger & View nghiệp vụ
│   ├── 03_nang_cap_cau_truc_du_lieu.sql   # Bổ sung ràng buộc & chuẩn hóa bảng
│   ├── 04_toi_uu_nghiep_vu.sql            # Stored Procedures & tối ưu truy vấn
│   ├── 05_retail_core_modules.sql         # 12 bảng mở rộng (FEFO, ví điểm, HĐĐT)
│   └── 06_seed_retail_core.sql            # Dữ liệu mẫu mở rộng cho 12 bảng
├── winmart_backend/                       # Tầng dịch vụ RESTful API (FastAPI)
│   ├── main.py                            # API kết nối SQL Server cục bộ qua pyodbc
│   ├── main_online.py                     # API triển khai chính & quản trị tổng hợp
│   ├── retail_core.py                     # Router /api/retail/* (lô FEFO, ví điểm, HĐĐT)
│   └── requirements.txt                   # Thư viện Python cần thiết
├── winmart_frontend/                      # Ứng dụng giao diện Web ReactJS + Vite
│   ├── package.json
│   └── src/
│       ├── App.jsx & api.js               # Điều hướng phân quyền & gọi REST API
│       ├── pages/                         # CustomerStoreView, Login, PosPage, WarehousePage, StaffShiftPage, PromoReportPage
│       └── components/ & utils/           # RevenueCharts, EInvoiceModal, VnpayGatewayModal, mergeCatalog...
├── docs_tieuluan_clean/                   # Tiểu luận & kịch bản SQL hợp nhất 27 bảng
│   ├── WinMart_27Tables_ChuanHoa.sql      # File SQL hoàn chỉnh 27 bảng + dữ liệu mẫu + T-SQL
│   └── TieuLuan_WinMart_27Bang_ChuanHoa.docx
└── README.md                              # Tài liệu hướng dẫn cài đặt và vận hành hệ thống
```

---

## 4. Yêu cầu môi trường

- **Cơ sở dữ liệu:** Microsoft SQL Server 2019/2022 và SQL Server Management Studio (SSMS), kèm **ODBC Driver 17 (hoặc 18) for SQL Server**.
- **Backend:** Python `>= 3.10`, `pip`, trình điều khiển `pyodbc` (nếu chạy với SQL Server cục bộ).
- **Frontend:** Node.js `>= 18` và `npm`.

---

## 5. Hướng dẫn cài đặt và chạy thử nghiệm

### Bước 1: Khởi tạo Cơ sở dữ liệu trên SQL Server
1. Mở **SQL Server Management Studio (SSMS)** và kết nối tới SQL Server cục bộ (`localhost`).
2. Mở tệp [`docs_tieuluan_clean/WinMart_27Tables_ChuanHoa.sql`](docs_tieuluan_clean/WinMart_27Tables_ChuanHoa.sql) (hoặc chạy tuần tự `database/01_*.sql` → `06_*.sql`).
3. Nhấn **Execute (`F5`)** để tạo cơ sở dữ liệu `QuanLyWinMart` cùng toàn bộ **27 bảng**, dữ liệu mẫu (≥ 10 bản ghi/bảng), **4 Triggers**, **5 Views**, **5 Stored Procedures** và **8 Indexes**.

### Bước 2: Cài đặt và khởi chạy Backend (FastAPI)
Mở terminal tại thư mục `winmart_backend/`:

```bash
cd winmart_backend
pip install -r requirements.txt
```

- **Chế độ kết nối SQL Server cục bộ** (cài thêm `pip install pyodbc` nếu chưa có; kiểm tra lại `SERVER_NAME` và `DRIVER` trong `winmart_backend/main.py`):
  ```bash
  uvicorn main:app --reload --port 8000
  ```
- **Hoặc chế độ triển khai đầy đủ (`main_online.py`)** với biến môi trường `DATABASE_URL`:
  ```bash
  uvicorn main_online:app --reload --port 8000
  ```
- Kiểm tra tài liệu API tương tác (Swagger UI) tại: `http://127.0.0.1:8000/docs`.

### Bước 3: Cài đặt và khởi chạy Frontend (ReactJS + Vite)
Mở một terminal khác tại thư mục `winmart_frontend/`:

```bash
cd winmart_frontend
npm install
npm run dev
```

- Mặc định trình duyệt mở ứng dụng tại `http://localhost:5173`.
- Để trỏ Frontend về Backend đang chạy ở máy cục bộ thay vì máy chủ trực tuyến (`https://quanlywinmart.onrender.com`), tạo tệp `winmart_frontend/.env.local` với nội dung:
  ```env
  VITE_API_BASE_URL=http://127.0.0.1:8000
  ```

---

## 6. Tài khoản kiểm thử & Phân hệ chức năng

### Tài khoản đăng nhập nội bộ (Chế độ Nhân viên / Quản lý)
- **Khi sử dụng dữ liệu từ `WinMart_27Tables_ChuanHoa.sql`:**
  - `an_nv01` — **Cửa hàng trưởng** (toàn quyền POS, Kho, Nhân sự & Phân ca, Khuyến mãi & Báo cáo)
  - `binh_nv02` — **Thu ngân** (Bán hàng POS, tra cứu hóa đơn, chốt ca)
  - `cuong_nv03` — **Nhân viên kho** (Quản lý kho, kiểm kê, nhập/hủy hàng)
- **Khi dùng dữ liệu seed trực tuyến (`01_tao_bang_va_du_lieu.sql`):**
  - `thu.ntm_cht` — **Cửa hàng trưởng**
  - `thanh.hnt_ft` — **Nhân viên bán hàng**

### Các phân hệ chính của Website
1. **Trang mua sắm Khách hàng (`CustomerStoreView`):** Lọc bỏ hàng hết hạn (`SoNgayConLai < 0`), giỏ hàng, chọn địa chỉ/khung giờ giao, quy đổi điểm WinX và thanh toán qua mã VNPAY QR / hóa đơn điện tử.
2. **Bán hàng tại quầy (`PosPage`):** Quét/chọn sản phẩm, áp dụng giá khuyến mãi, tra cứu & đăng ký hội viên WinClub, thanh toán và chốt ca đối soát tiền két.
3. **Quản lý Kho & Hạn sử dụng (`WarehousePage`):** Cảnh báo tồn thấp cấu hình riêng theo từng loại hàng, quản lý lô hàng ưu tiên **FEFO**, ghi sổ biến động kho (`BIENDONGKHO`), lập phiếu nhập kho và xuất hủy hàng quá hạn.
4. **Nhân sự & Phân ca (`StaffShiftPage`):** Quản lý hồ sơ nhân viên, cấp tài khoản đăng nhập và phân công ca làm việc.
5. **Khuyến mãi & Báo cáo (`PromoReportPage`):** Khuyến mãi theo phạm vi, chỉnh giá hàng loạt lưu lịch sử (`LICHSUGIA`), biểu đồ doanh thu theo ngày/ca/kênh thanh toán, top sản phẩm bán chạy và xuất CSV.
