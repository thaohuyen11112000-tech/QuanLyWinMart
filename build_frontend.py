import os

BASE_DIR = os.path.join(r"C:\Users\LENOVO\QuanLyWinMart", "winmart_frontend", "src")
PAGES_DIR = os.path.join(BASE_DIR, "pages")
os.makedirs(PAGES_DIR, exist_ok=True)

files = {
    os.path.join(BASE_DIR, "index.css"): """* { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Segoe UI', sans-serif; }
body { background: #f5f6f8; color: #222; }
.navbar { background: #D32F2F; color: #fff; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; }
.navbar-brand { font-size: 18px; font-weight: 700; }
.nav-links { display: flex; gap: 10px; }
.nav-btn { background: rgba(255,255,255,0.15); border: 1px solid rgba(255,255,255,0.4); color: #fff; padding: 8px 14px; border-radius: 6px; cursor: pointer; font-weight: 600; }
.nav-btn.active, .nav-btn:hover { background: #fff; color: #D32F2F; }
.logout-btn { background: #8e0000; border: none; color: #fff; padding: 8px 12px; border-radius: 6px; cursor: pointer; margin-left: 12px; }
.container { max-width: 1320px; margin: 20px auto; padding: 0 16px; }
.card { background: #fff; border-radius: 8px; padding: 18px; box-shadow: 0 1px 4px rgba(0,0,0,0.08); border: 1px solid #e5e7eb; }
.btn-red { background: #D32F2F; color: #fff; border: none; padding: 10px 16px; border-radius: 6px; font-weight: 600; cursor: pointer; }
.btn-outline { background: #fff; color: #D32F2F; border: 1px solid #D32F2F; padding: 8px 14px; border-radius: 6px; font-weight: 600; cursor: pointer; }
input, select { padding: 8px 10px; border: 1px solid #ccc; border-radius: 6px; font-size: 14px; }
table { width: 100%; border-collapse: collapse; margin-top: 12px; }
th, td { padding: 10px 12px; border-bottom: 1px solid #e5e7eb; text-align: left; font-size: 14px; }
.row-warning { background-color: #fff3cd !important; }
.badge-warning { background-color: #d97706; color: #fff; padding: 3px 8px; border-radius: 4px; font-size: 12px; font-weight: 600; }
""",
    os.path.join(BASE_DIR, "api.js"): """const BASE_URL = 'https://quanlywinmart.onrender.com';

async function request(endpoint, options = {}) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      typeof data?.detail === 'string'
        ? data.detail
        : JSON.stringify(data?.detail || data || { status: res.status });
    throw new Error(errMsg);
  }
  return data;
}

export const loginApi = (TenTK) =>
  request('/api/login', { method: 'POST', body: JSON.stringify({ TenTK }) });
export const getPosProductsApi = () => request('/api/pos/products');
export const getCustomerByPhoneApi = (sdt) =>
  request(`/api/pos/customers/${encodeURIComponent(sdt)}`);
export const checkoutApi = (payload) =>
  request('/api/pos/checkout', { method: 'POST', body: JSON.stringify(payload) });
export const getWarehouseProductsApi = () => request('/api/warehouse/products');
export const importWarehouseApi = (payload) =>
  request('/api/warehouse/import', { method: 'POST', body: JSON.stringify(payload) });
export const disposeWarehouseApi = (payload) =>
  request('/api/warehouse/dispose', { method: 'POST', body: JSON.stringify(payload) });
export const getReportSummaryApi = () => request('/api/reports/summary');
""",
    os.path.join(PAGES_DIR, "Login.jsx"): """import { useState } from 'react';
import { loginApi } from '../api';

export default function Login({ onLoginSuccess }) {
  const [tenTK, setTenTK] = useState('thu.ntm_cht');
  const [error, setError] = useState('');

  const handleLogin = async (acc) => {
    const target = (acc || tenTK).trim();
    if (!target) return setError('Vui lòng nhập tên tài khoản!');
    try {
      const user = await loginApi(target);
      onLoginSuccess(user);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fdf2f2' }}>
      <div className="card" style={{ width: '400px', borderTop: '6px solid #D32F2F' }}>
        <h2 style={{ color: '#D32F2F', textAlign: 'center', marginBottom: '16px' }}>WINMART POS & MANAGEMENT</h2>
        <form onSubmit={(e) => { e.preventDefault(); handleLogin(); }}>
          <input
            value={tenTK}
            onChange={(e) => setTenTK(e.target.value)}
            placeholder="Tên tài khoản (thu.ntm_cht / thanh.hnt_ft)"
            style={{ width: '100%', marginBottom: '12px' }}
          />
          {error && <p style={{ color: '#b91c1c', marginBottom: '10px', fontSize: '13px' }}>{error}</p>}
          <button type="submit" className="btn-red" style={{ width: '100%' }}>ĐĂNG NHẬP</button>
        </form>
        <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
          <button type="button" className="btn-outline" style={{ flex: 1, fontSize: '12px' }} onClick={() => handleLogin('thu.ntm_cht')}>
            Demo Cửa hàng trưởng
          </button>
          <button type="button" className="btn-outline" style={{ flex: 1, fontSize: '12px' }} onClick={() => handleLogin('thanh.hnt_ft')}>
            Demo Thu ngân
          </button>
        </div>
      </div>
    </div>
  );
}
""",
    os.path.join(PAGES_DIR, "PosPage.jsx"): """import { useEffect, useState } from 'react';
import { getPosProductsApi, getCustomerByPhoneApi, checkoutApi } from '../api';

export default function PosPage({ user }) {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [sdt, setSdt] = useState('');
  const [customer, setCustomer] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt');
  const [invoice, setInvoice] = useState(null);

  const loadProducts = () => {
    getPosProductsApi()
      .then((d) => setProducts(Array.isArray(d) ? d : []))
      .catch(console.error);
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const filtered = products.filter(
    (sp) =>
      (sp.TenSP || '').toLowerCase().includes(search.toLowerCase()) ||
      (sp.MaSP || '').toLowerCase().includes(search.toLowerCase())
  );

  const addToCart = (sp) => {
    const gia = sp.GiaKM && sp.GiaKM > 0 ? sp.GiaKM : sp.GiaBan;
    setCart((prev) => {
      const ex = prev.find((i) => i.MaSP === sp.MaSP);
      if (ex) {
        return prev.map((i) => (i.MaSP === sp.MaSP ? { ...i, SoLuong: i.SoLuong + 1 } : i));
      }
      return [
        ...prev,
        {
          MaSP: sp.MaSP,
          TenSP: sp.TenSP,
          GiaGoc: sp.GiaBan,
          DonGia: gia,
          SoLuong: 1,
        },
      ];
    });
  };

  const updateQty = (maSP, delta) => {
    setCart((prev) =>
      prev
        .map((i) => (i.MaSP === maSP ? { ...i, SoLuong: i.SoLuong + delta } : i))
        .filter((i) => i.SoLuong > 0)
    );
  };

  const removeItem = (maSP) => {
    setCart((prev) => prev.filter((i) => i.MaSP !== maSP));
  };

  const lookupCustomer = async () => {
    if (!sdt.trim()) return;
    try {
      setCustomer(await getCustomerByPhoneApi(sdt.trim()));
    } catch {
      setCustomer(null);
      alert('Không tìm thấy hội viên');
    }
  };

  const tongGoc = cart.reduce((s, i) => s + i.GiaGoc * i.SoLuong, 0);
  const tongTT = cart.reduce((s, i) => s + i.DonGia * i.SoLuong, 0);

  const handleCheckout = async () => {
    const maNV = user?.MaNV || user?.manv || user?.ma_nv || '';
    if (!maNV) {
      alert('Thiếu mã nhân viên (MaNV). Hãy bấm Đăng xuất và đăng nhập lại!');
      return;
    }

    const giamGia = Math.max(0, tongGoc - tongTT);
    const snapshotItems = cart.map((i) => ({ ...i }));
    const snapshotCustomer = customer;
    const snapshotPayment = paymentMethod;

    try {
      const res = await checkoutApi({
        MaNV: maNV,
        MaKH: customer?.MaKH || customer?.makh || null,
        HinhThucThanhToan: paymentMethod,
        TongTien: tongTT,
        SoTienGiamGia: giamGia,
        items: snapshotItems.map((i) => ({
          MaSP: i.MaSP,
          SoLuong: i.SoLuong,
          DonGia: i.DonGia,
        })),
      });

      setInvoice({
        MaHD: res.MaHD || res.mahd || 'HD-MỚI',
        NgayTao: new Date().toLocaleString('vi-VN'),
        NhanVien: user?.HoTen || user?.hoten || maNV,
        KhachHang: snapshotCustomer
          ? `${snapshotCustomer.TenKH || snapshotCustomer.tenkh} (${snapshotCustomer.MaKH || snapshotCustomer.makh})`
          : 'Khách lẻ',
        HinhThucThanhToan: snapshotPayment,
        TongGoc: tongGoc,
        GiamGia: giamGia,
        TongTien: tongTT,
        items: snapshotItems,
      });

      setCart([]);
      setSdt('');
      setCustomer(null);
      loadProducts();
    } catch (e) {
      alert('Lỗi thanh toán: ' + e.message);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '60% 38.5%', gap: '1.5%' }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
          <h3 style={{ color: '#D32F2F' }}>DANH MỤC HÀNG HÓA</h3>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm tên hoặc mã SP..." />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '10px' }}>
          {filtered.map((sp) => (
            <div
              key={sp.MaSP}
              onClick={() => addToCart(sp)}
              style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '10px', cursor: 'pointer', background: '#fff' }}
            >
              <div style={{ fontSize: '12px', color: '#777' }}>{sp.MaSP} · {sp.DonVi}</div>
              <div style={{ fontWeight: 600, margin: '4px 0' }}>{sp.TenSP}</div>
              {sp.GiaKM && sp.GiaKM > 0 && sp.GiaKM < sp.GiaBan ? (
                <div>
                  <span style={{ textDecoration: 'line-through', color: '#999', fontSize: '12px', marginRight: '6px' }}>
                    {Number(sp.GiaBan).toLocaleString()}đ
                  </span>
                  <b style={{ color: '#D32F2F' }}>{Number(sp.GiaKM).toLocaleString()}đ</b>
                </div>
              ) : (
                <b style={{ color: '#D32F2F' }}>{Number(sp.GiaBan).toLocaleString()}đ</b>
              )}
              <div style={{ fontSize: '12px', marginTop: '4px' }}>Tồn: <b>{sp.SoLuongTonKho}</b></div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>HÓA ĐƠN THANH TOÁN</h3>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
          <input value={sdt} onChange={(e) => setSdt(e.target.value)} placeholder="SĐT hội viên WinClub..." style={{ flex: 1 }} />
          <button type="button" className="btn-outline" onClick={lookupCustomer}>Kiểm tra</button>
        </div>
        {customer && (
          <div style={{ fontSize: '13px', color: '#15803d', marginBottom: '10px' }}>
            Hội viên: <b>{customer.TenKH || customer.tenkh}</b> — Điểm: <b>{customer.DiemTichLuy ?? customer.diemtichluy ?? 0}</b>
          </div>
        )}
        <table>
          <thead><tr><th>Món</th><th>SL</th><th>Tiền</th><th></th></tr></thead>
          <tbody>
            {cart.map((i) => (
              <tr key={i.MaSP}>
                <td>{i.TenSP}</td>
                <td>
                  <button type="button" onClick={() => updateQty(i.MaSP, -1)}>-</button>
                  <b style={{ margin: '0 6px' }}>{i.SoLuong}</b>
                  <button type="button" onClick={() => updateQty(i.MaSP, 1)}>+</button>
                </td>
                <td>{(i.DonGia * i.SoLuong).toLocaleString()}đ</td>
                <td><button type="button" onClick={() => removeItem(i.MaSP)}>X</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ marginTop: '14px', borderTop: '1px solid #eee', paddingTop: '10px' }}>
          <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} style={{ width: '100%', marginBottom: '10px' }}>
            <option value="Tiền mặt">Tiền mặt</option>
            <option value="Mã QR">Mã QR</option>
            <option value="Thẻ ngân hàng">Thẻ ngân hàng</option>
            <option value="Ví điện tử">Ví điện tử</option>
          </select>
          <div style={{ fontSize: '18px', fontWeight: 700, color: '#D32F2F', marginBottom: '10px' }}>
            Tổng tiền: {tongTT.toLocaleString()}đ
          </div>
          <button type="button" className="btn-red" style={{ width: '100%', padding: '12px' }} disabled={cart.length === 0} onClick={handleCheckout}>
            THANH TOÁN & XUẤT HÓA ĐƠN
          </button>
        </div>
      </div>

      {invoice && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div className="card" style={{ width: '440px', maxWidth: '100%', borderTop: '6px solid #D32F2F' }}>
            <div style={{ textAlign: 'center', marginBottom: '12px' }}>
              <h3 style={{ color: '#D32F2F', marginBottom: '4px' }}>HÓA ĐƠN BÁN HÀNG WINMART</h3>
              <div style={{ fontSize: '13px', color: '#555' }}>Mã HĐ: <b>{invoice.MaHD}</b> · {invoice.NgayTao}</div>
            </div>
            <div style={{ fontSize: '13px', marginBottom: '10px', lineHeight: 1.6 }}>
              <div>Thu ngân: <b>{invoice.NhanVien}</b></div>
              <div>Khách hàng: <b>{invoice.KhachHang}</b></div>
              <div>Thanh toán: <b>{invoice.HinhThucThanhToan}</b></div>
            </div>
            <table>
              <thead><tr><th>Tên món</th><th>SL</th><th>Thành tiền</th></tr></thead>
              <tbody>
                {invoice.items.map((item) => (
                  <tr key={item.MaSP}>
                    <td>{item.TenSP}</td>
                    <td>{item.SoLuong}</td>
                    <td>{(item.DonGia * item.SoLuong).toLocaleString()}đ</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ marginTop: '12px', borderTop: '1px dashed #ccc', paddingTop: '10px', fontSize: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span>Tạm tính (giá gốc):</span>
                <span>{Number(invoice.TongGoc).toLocaleString()}đ</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', color: '#15803d' }}>
                <span>Tiết kiệm / Giảm giá:</span>
                <span>-{Number(invoice.GiamGia).toLocaleString()}đ</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '18px', fontWeight: 700, color: '#D32F2F' }}>
                <span>Tổng thanh toán:</span>
                <span>{Number(invoice.TongTien).toLocaleString()}đ</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <button type="button" className="btn-outline" style={{ flex: 1 }} onClick={() => window.print()}>In hóa đơn</button>
              <button type="button" className="btn-red" style={{ flex: 1 }} onClick={() => setInvoice(null)}>Đóng</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
""",
    os.path.join(PAGES_DIR, "WarehousePage.jsx"): """import { useEffect, useState } from 'react';
import { getWarehouseProductsApi, importWarehouseApi, disposeWarehouseApi } from '../api';

export default function WarehousePage({ user }) {
  const [products, setProducts] = useState([]);
  const [tab, setTab] = useState('import');
  const [maNCC, setMaNCC] = useState('NCC01');
  const [maSP, setMaSP] = useState('');
  const [soLuong, setSoLuong] = useState(10);
  const [donGia, setDonGia] = useState(10000);
  const [lyDo, setLyDo] = useState('Hết hạn / cận date');

  const loadData = () =>
    getWarehouseProductsApi()
      .then((d) => {
        const list = Array.isArray(d) ? d : [];
        setProducts(list);
        if (list[0] && !maSP) setMaSP(list[0].MaSP);
      })
      .catch(console.error);

  useEffect(() => {
    loadData();
  }, []);

  const isNearExpiry = (hsd) => hsd && Math.ceil((new Date(hsd) - new Date()) / 86400000) <= 3;

  const submitForm = async (e) => {
    e.preventDefault();
    try {
      if (tab === 'import') {
        await importWarehouseApi({
          MaNV: user.MaNV,
          MaNCC: maNCC,
          items: [{ MaSP: maSP, SoLuongNhap: Number(soLuong), DonGiaNhap: Number(donGia) }],
        });
      } else {
        await disposeWarehouseApi({
          MaNV: user.MaNV,
          LyDo: lyDo,
          items: [{ MaSP: maSP, SoLuongHuy: Number(soLuong), LyDoHuy: lyDo }],
        });
      }
      alert('Lưu phiếu thành công!');
      loadData();
    } catch (err) {
      alert('Lỗi: ' + err.message);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="card">
        <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
          <button type="button" className={tab === 'import' ? 'btn-red' : 'btn-outline'} onClick={() => setTab('import')}>Phiếu nhập hàng</button>
          <button type="button" className={tab === 'dispose' ? 'btn-red' : 'btn-outline'} onClick={() => setTab('dispose')}>Phiếu hủy hàng</button>
        </div>
        <form onSubmit={submitForm} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {tab === 'import' && <input value={maNCC} onChange={(e) => setMaNCC(e.target.value)} placeholder="Mã NCC" required />}
          <select value={maSP} onChange={(e) => setMaSP(e.target.value)}>
            {products.map((p) => <option key={p.MaSP} value={p.MaSP}>{p.MaSP} - {p.TenSP}</option>)}
          </select>
          <input type="number" min="1" value={soLuong} onChange={(e) => setSoLuong(e.target.value)} required />
          {tab === 'import'
            ? <input type="number" min="0" value={donGia} onChange={(e) => setDonGia(e.target.value)} required />
            : <input value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Lý do hủy" required />}
          <button type="submit" className="btn-red">Xác nhận</button>
        </form>
      </div>
      <div className="card">
        <h3 style={{ color: '#D32F2F' }}>TỒN KHO & CẢNH BÁO CẬN DATE</h3>
        <table>
          <thead><tr><th>Mã SP</th><th>Tên SP</th><th>HSD</th><th>Tồn kho</th><th>Trạng thái</th></tr></thead>
          <tbody>
            {products.map((sp) => {
              const warn = sp.CanDate || isNearExpiry(sp.HSD);
              return (
                <tr key={sp.MaSP} className={warn ? 'row-warning' : ''}>
                  <td>{sp.MaSP}</td>
                  <td><b>{sp.TenSP}</b></td>
                  <td>{sp.HSD ? String(sp.HSD).slice(0, 10) : '-'}</td>
                  <td><b>{sp.SoLuongTonKho}</b></td>
                  <td>{warn ? <span className="badge-warning">Cận date - Cần giảm giá</span> : 'Bình thường'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
""",
    os.path.join(PAGES_DIR, "ReportPage.jsx"): """import { useEffect, useState } from 'react';
import { getReportSummaryApi } from '../api';

export default function ReportPage() {
  const [r, setR] = useState(null);

  useEffect(() => {
    getReportSummaryApi().then(setR).catch(console.error);
  }, []);

  if (!r) return <div className="card">Đang tải báo cáo...</div>;

  const shifts = r.DanhSachCa ?? r.danhsachca ?? r.DoanhThuTheoCa ?? r.doanh_thu_theo_ca ?? [];
  const tongDoanhThu = Number(r.TongDoanhThu ?? r.tongdoanhthu ?? r.tong_doanh_thu ?? 0);
  const tongHoaDon = Number(r.TongSoHoaDon ?? r.tongsohoadon ?? r.TongHoaDon ?? r.tong_hoa_don ?? 0);
  const soCanDate = Number(r.SoHangCanDate ?? r.sohangcandate ?? r.SoMatHangCanDate ?? r.so_mat_hang_can_date ?? 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px' }}>
        <div className="card">
          <div>TỔNG DOANH THU</div>
          <b style={{ fontSize: '24px', color: '#D32F2F' }}>{tongDoanhThu.toLocaleString()}đ</b>
        </div>
        <div className="card">
          <div>TỔNG HÓA ĐƠN</div>
          <b style={{ fontSize: '24px', color: '#16a34a' }}>{tongHoaDon}</b>
        </div>
        <div className="card">
          <div>MẶT HÀNG CẬN DATE</div>
          <b style={{ fontSize: '24px', color: '#d97706' }}>{soCanDate}</b>
        </div>
      </div>
      <div className="card">
        <h3 style={{ color: '#D32F2F' }}>DOANH THU THEO CA</h3>
        <table>
          <thead>
            <tr><th>Tên ca</th><th>Nhân viên</th><th>Tiền két đầu ca</th><th>Doanh thu thực tế</th></tr>
          </thead>
          <tbody>
            {shifts.map((c, i) => {
              const tenCa = c.TenCa ?? c.tenca ?? c.MaCa ?? c.maca ?? '-';
              const nhanVien = c.TenNhanVien ?? c.tennhanvien ?? c.HoTen ?? c.hoten ?? c.MaNV ?? c.manv ?? '-';
              const tienKet = Number(c.TienKetDauCa ?? c.tienketdauca ?? 500000);
              const doanhThuCa = Number(c.DoanhThuTienMatThucTe ?? c.doanhthutienmatthucte ?? c.DoanhThuThucTe ?? c.doanhthuthucte ?? c.TongTienCa ?? 0);
              return (
                <tr key={c.MaCa ?? c.maca ?? i}>
                  <td>{tenCa}</td>
                  <td>{nhanVien}</td>
                  <td>{tienKet.toLocaleString()}đ</td>
                  <td><b>{doanhThuCa.toLocaleString()}đ</b></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
""",
    os.path.join(BASE_DIR, "App.jsx"): """import { useState } from 'react';
import Login from './pages/Login.jsx';
import PosPage from './pages/PosPage.jsx';
import WarehousePage from './pages/WarehousePage.jsx';
import ReportPage from './pages/ReportPage.jsx';

export function normalizeUser(raw) {
  const u = raw?.user ?? raw?.data ?? raw ?? {};
  return {
    ...u,
    MaNV: u.MaNV ?? u.manv ?? u.ma_nv ?? '',
    HoTen: u.HoTen ?? u.hoten ?? u.ho_ten ?? '',
    ChucVu: u.ChucVu ?? u.chucvu ?? u.chuc_vu ?? '',
    TenTK: u.TenTK ?? u.tentk ?? u.ten_tk ?? '',
  };
}

export default function App() {
  const [user, setUser] = useState(() => {
    const s = localStorage.getItem('winmart_user');
    if (!s) return null;
    try {
      return normalizeUser(JSON.parse(s));
    } catch {
      return null;
    }
  });
  const [tab, setTab] = useState('pos');

  const handleLoginSuccess = (rawUser) => {
    const cleanUser = normalizeUser(rawUser);
    localStorage.setItem('winmart_user', JSON.stringify(cleanUser));
    setUser(cleanUser);
  };

  if (!user) return <Login onLoginSuccess={handleLoginSuccess} />;
  const isManager = (user.ChucVu || '').toLowerCase().includes('cửa hàng trưởng');

  return (
    <div>
      <header className="navbar">
        <div className="navbar-brand">WINMART POS & MANAGEMENT</div>
        <div className="nav-links">
          <button type="button" className={`nav-btn ${tab === 'pos' ? 'active' : ''}`} onClick={() => setTab('pos')}>1. Bán hàng POS</button>
          <button type="button" className={`nav-btn ${tab === 'warehouse' ? 'active' : ''}`} onClick={() => setTab('warehouse')}>2. Quản lý Kho & Cận date</button>
          {isManager && <button type="button" className={`nav-btn ${tab === 'report' ? 'active' : ''}`} onClick={() => setTab('report')}>3. Thống kê Doanh thu</button>}
        </div>
        <div>
          <span><b>{user.HoTen || 'Nhân viên'}</b> ({user.ChucVu || 'Chưa rõ chức vụ'})</span>
          <button type="button" className="logout-btn" onClick={() => { localStorage.removeItem('winmart_user'); setUser(null); }}>Đăng xuất</button>
        </div>
      </header>
      <main className="container">
        {tab === 'pos' && <PosPage user={user} />}
        {tab === 'warehouse' && <WarehousePage user={user} />}
        {tab === 'report' && isManager && <ReportPage />}
      </main>
    </div>
  );
}
""",
}

for p, c in files.items():
    with open(p, "w", encoding="utf-8") as f:
        f.write(c)
    print("Da tao:", p)