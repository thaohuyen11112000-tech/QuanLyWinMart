import { useEffect, useState } from 'react';
import {
  getPosProductsApi,
  getCustomerByPhoneApi,
  registerCustomerApi,
  getRecentInvoicesApi,
  searchInvoicesApi,
  checkoutApi,
  closeShiftApi,
} from '../api';

const DEFAULT_CATEGORIES = [
  'Thịt sạch MeatDeli',
  'Rau củ quả tươi WinEco',
  'Thực phẩm đông lạnh',
  'Sữa tươi & Sữa chua',
  'Mì ăn liền & Đồ khô',
  'Gia vị & Nước chấm',
  'Nước giải khát & Trà',
  'Bánh kẹo & Đồ ăn vặt',
  'Hóa mỹ phẩm & Chăm sóc cá nhân',
  'Giặt tẩy & Vệ sinh nhà cửa',
  'Trái cây nhập khẩu & Nội địa',
  'Đồ uống có cồn & Bia',
];

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

export default function PosPage({ user }) {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [cart, setCart] = useState([]);

  // Hội viên WinClub & đăng ký nhanh
  const [sdt, setSdt] = useState('');
  const [customer, setCustomer] = useState(null);
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [registeringCustomer, setRegisteringCustomer] = useState(false);

  // Thanh toán & hóa đơn
  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt');
  const [invoice, setInvoice] = useState(null);
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [invoiceQuery, setInvoiceQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Chốt ca & đối chiếu tiền két
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [tenCa, setTenCa] = useState('Ca 1 (06:00 - 14:00)');
  const [tienKetDauCa, setTienKetDauCa] = useState(500000);
  const [tienMatDemDuoc, setTienMatDemDuoc] = useState(500000);
  const [closingShift, setClosingShift] = useState(false);
  const [shiftSummary, setShiftSummary] = useState(null);

  const loadProducts = () => {
    getPosProductsApi()
      .then((d) => setProducts(Array.isArray(d) ? d : []))
      .catch(console.error);
  };

  const loadRecentInvoices = () => {
    getRecentInvoicesApi()
      .then((d) => setRecentInvoices(Array.isArray(d) ? d : []))
      .catch(() => {});
  };

  useEffect(() => {
    loadProducts();
    loadRecentInvoices();
  }, []);

  const normalizeSp = (sp) => ({
    MaSP: String(pick(sp, 'MaSP', 'masp') ?? ''),
    TenSP: String(pick(sp, 'TenSP', 'tensp') ?? ''),
    TenLoai: String(pick(sp, 'TenLoai', 'tenloai') ?? ''),
    DonVi: String(pick(sp, 'DonVi', 'donvi') ?? ''),
    GiaBan: Number(pick(sp, 'GiaBan', 'giaban') ?? 0),
    GiaKM: Number(pick(sp, 'GiaKM', 'giakm') ?? 0),
    SoLuongTonKho: Number(pick(sp, 'SoLuongTonKho', 'soluongtonkho') ?? 0),
  });

  const normalizedProducts = products.map(normalizeSp);
  const apiCategories = normalizedProducts.map((sp) => sp.TenLoai).filter(Boolean);
  const categories = Array.from(new Set([...DEFAULT_CATEGORIES, ...apiCategories]));

  const filtered = normalizedProducts.filter((sp) => {
    const matchCat =
      selectedCategory === 'ALL' || sp.TenLoai === selectedCategory;
    const matchText =
      sp.TenSP.toLowerCase().includes(search.toLowerCase()) ||
      sp.MaSP.toLowerCase().includes(search.toLowerCase()) ||
      sp.TenLoai.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchText;
  });

  const getStockById = (maSP) => {
    const found = normalizedProducts.find((p) => p.MaSP === maSP);
    return found ? found.SoLuongTonKho : 999999;
  };

  const addToCart = (sp) => {
    if (sp.SoLuongTonKho <= 0) {
      alert(`Sản phẩm ${sp.TenSP} đã hết tồn kho!`);
      return;
    }
    const gia = sp.GiaKM && sp.GiaKM > 0 ? sp.GiaKM : sp.GiaBan;
    setCart((prev) => {
      const ex = prev.find((i) => i.MaSP === sp.MaSP);
      if (ex) {
        if (ex.SoLuong >= sp.SoLuongTonKho) {
          alert(`Chỉ còn tối đa ${sp.SoLuongTonKho} ${sp.DonVi || 'sản phẩm'} trong kho!`);
          return prev;
        }
        return prev.map((i) =>
          i.MaSP === sp.MaSP ? { ...i, SoLuong: i.SoLuong + 1 } : i
        );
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
    const maxStock = getStockById(maSP);
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.MaSP !== maSP) return i;
          const nextQty = i.SoLuong + delta;
          if (delta > 0 && nextQty > maxStock) {
            alert(`Tồn kho chỉ còn ${maxStock}!`);
            return i;
          }
          return { ...i, SoLuong: nextQty };
        })
        .filter((i) => i.SoLuong > 0)
    );
  };

  const removeItem = (maSP) => {
    setCart((prev) => prev.filter((i) => i.MaSP !== maSP));
  };

  const lookupCustomer = async () => {
    const phone = sdt.trim();
    if (!phone) return;
    try {
      const found = await getCustomerByPhoneApi(phone);
      setCustomer(found);
      setShowRegisterForm(false);
    } catch {
      setCustomer(null);
      setShowRegisterForm(true);
    }
  };

  const handleRegisterCustomer = async (e) => {
    e.preventDefault();
    const phone = sdt.trim();
    const name = newCustomerName.trim();
    if (!phone || !name) {
      alert('Vui lòng nhập đầy đủ SĐT và tên hội viên!');
      return;
    }
    const maNV = pick(user, 'MaNV', 'manv', 'ma_nv') || null;
    setRegisteringCustomer(true);
    try {
      const created = await registerCustomerApi({
        MaKH: phone,
        SDT: phone,
        TenKH: name,
        DiemTichLuy: 0,
        MaNV: maNV,
      });
      setCustomer(
        created && (pick(created, 'TenKH', 'tenkh') || pick(created, 'MaKH', 'makh'))
          ? created
          : { MaKH: phone, TenKH: name, DiemTichLuy: 0 }
      );
      setShowRegisterForm(false);
      setNewCustomerName('');
      alert(`Đã đăng ký hội viên WinClub: ${name} (${phone})`);
    } catch (err) {
      alert('Không thể đăng ký hội viên: ' + err.message);
    } finally {
      setRegisteringCustomer(false);
    }
  };

  const handleSearchInvoices = async () => {
    const q = invoiceQuery.trim();
    if (!q) {
      loadRecentInvoices();
      return;
    }
    try {
      const res = await searchInvoicesApi(q);
      if (Array.isArray(res)) {
        setRecentInvoices(res);
        return;
      }
    } catch {
      // Fallback lọc trên danh sách hóa đơn hiện có nếu backend chưa có endpoint search riêng
    }
    const ql = q.toLowerCase();
    setRecentInvoices((prev) =>
      prev.filter((hd) => {
        const maHD = String(pick(hd, 'MaHD', 'mahd') ?? '').toLowerCase();
        const maKH = String(pick(hd, 'MaKH', 'makh', 'SDT', 'sdt') ?? '').toLowerCase();
        const tenKH = String(pick(hd, 'TenKH', 'tenkh') ?? '').toLowerCase();
        return maHD.includes(ql) || maKH.includes(ql) || tenKH.includes(ql);
      })
    );
  };

  const tongGoc = cart.reduce((s, i) => s + i.GiaGoc * i.SoLuong, 0);
  const tongTT = cart.reduce((s, i) => s + i.DonGia * i.SoLuong, 0);

  const handleCheckout = async () => {
    if (submitting) return;
    const maNV = pick(user, 'MaNV', 'manv', 'ma_nv') || '';
    if (!maNV) {
      alert('Thiếu mã nhân viên (MaNV). Hãy bấm Đăng xuất và đăng nhập lại!');
      return;
    }

    const giamGia = Math.max(0, tongGoc - tongTT);
    const snapshotItems = cart.map((i) => ({ ...i }));
    const snapshotCustomer = customer;
    const snapshotPayment = paymentMethod;

    setSubmitting(true);
    try {
      const res = await checkoutApi({
        MaNV: maNV,
        MaKH: pick(customer, 'MaKH', 'makh') || null,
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
        MaHD: pick(res, 'MaHD', 'mahd') || 'HD-MỚI',
        NgayTao: new Date().toLocaleString('vi-VN'),
        NhanVien: pick(user, 'HoTen', 'hoten') || maNV,
        KhachHang: snapshotCustomer
          ? `${pick(snapshotCustomer, 'TenKH', 'tenkh') || ''} (${pick(snapshotCustomer, 'MaKH', 'makh') || ''})`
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
      setShowRegisterForm(false);
      loadProducts();
      loadRecentInvoices();
    } catch (e) {
      alert('Lỗi thanh toán: ' + e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const tienKetDauCaNum = Number(tienKetDauCa) || 0;
  const tienMatDemDuocNum = Number(tienMatDemDuoc) || 0;
  const doanhThuTienMatThucTe = tienMatDemDuocNum - tienKetDauCaNum;
  const doanhThuHeThong = recentInvoices.reduce(
    (s, hd) => s + Number(pick(hd, 'TongTien', 'tongtien') ?? 0),
    0
  );
  const chenhLechKet = doanhThuTienMatThucTe - doanhThuHeThong;

  const handleCloseShift = async (e) => {
    e.preventDefault();
    if (closingShift) return;
    const maNV = pick(user, 'MaNV', 'manv', 'ma_nv') || '';
    if (!maNV) {
      alert('Thiếu mã nhân viên (MaNV). Hãy bấm Đăng xuất và đăng nhập lại!');
      return;
    }

    setClosingShift(true);
    try {
      await closeShiftApi({
        MaNV: maNV,
        TenCa: tenCa,
        TienKetDauCa: tienKetDauCaNum,
        DoanhThuTienMatThucTe: Math.max(0, doanhThuTienMatThucTe),
      });
    } catch {
      // Vẫn hiển thị biên bản đối soát tại quầy nếu backend chưa bật endpoint close-shift
    } finally {
      setClosingShift(false);
      setShiftSummary({
        tenCa,
        nhanVien: pick(user, 'HoTen', 'hoten') || maNV,
        thoiGian: new Date().toLocaleString('vi-VN'),
        tienKetDauCa: tienKetDauCaNum,
        tienMatDemDuoc: tienMatDemDuocNum,
        doanhThuTienMatThucTe,
        doanhThuHeThong,
        chenhLechKet,
      });
      setShowShiftModal(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          padding: '12px 16px',
        }}
      >
        <div style={{ fontSize: '14px' }}>
          Quầy POS · Thu ngân: <b>{pick(user, 'HoTen', 'hoten') || '-'}</b> · Tiền két chuẩn:{' '}
          <b>{tienKetDauCaNum.toLocaleString()}đ</b>
        </div>
        <button
          type="button"
          className="btn-outline"
          onClick={() => setShowShiftModal(true)}
        >
          Chốt ca & Đối chiếu tiền két
        </button>
      </div>

      {shiftSummary && (
        <div
          className="card"
          style={{ borderLeft: '5px solid #D32F2F', background: '#fffafa' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <h4 style={{ color: '#D32F2F' }}>
              BIÊN BẢN CHỐT CA — {shiftSummary.tenCa}
            </h4>
            <button type="button" className="btn-outline" onClick={() => setShiftSummary(null)}>
              Ẩn
            </button>
          </div>
          <div style={{ fontSize: '14px', lineHeight: 1.7 }}>
            <div>
              Nhân viên: <b>{shiftSummary.nhanVien}</b> · Thời gian: <b>{shiftSummary.thoiGian}</b>
            </div>
            <div>
              Tiền két đầu ca: <b>{shiftSummary.tienKetDauCa.toLocaleString()}đ</b> · Tiền mặt đếm trong két:{' '}
              <b>{shiftSummary.tienMatDemDuoc.toLocaleString()}đ</b>
            </div>
            <div>
              Doanh thu tiền mặt thực tế (sau trừ tiền két):{' '}
              <b style={{ color: '#D32F2F' }}>{shiftSummary.doanhThuTienMatThucTe.toLocaleString()}đ</b> · Chênh lệch so với tổng hóa đơn hiển thị:{' '}
              <b>
                {shiftSummary.chenhLechKet >= 0 ? '+' : ''}
                {shiftSummary.chenhLechKet.toLocaleString()}đ
              </b>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '60% 38.5%', gap: '1.5%' }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
            <h3 style={{ color: '#D32F2F' }}>DANH MỤC HÀNG HÓA</h3>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, mã hoặc loại SP..."
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <button
              type="button"
              className={selectedCategory === 'ALL' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 12px', fontSize: '13px' }}
              onClick={() => setSelectedCategory('ALL')}
            >
              Tất cả ({normalizedProducts.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={selectedCategory === cat ? 'btn-red' : 'btn-outline'}
                style={{ padding: '6px 12px', fontSize: '13px' }}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
              gap: '10px',
            }}
          >
            {filtered.map((sp) => (
              <div
                key={sp.MaSP}
                onClick={() => addToCart(sp)}
                style={{
                  border: '1px solid #e5e7eb',
                  borderRadius: '8px',
                  padding: '10px',
                  cursor: 'pointer',
                  background: '#fff',
                }}
              >
                <div style={{ fontSize: '12px', color: '#777' }}>
                  {sp.MaSP} · {sp.DonVi}
                </div>
                <div style={{ fontWeight: 600, margin: '4px 0' }}>{sp.TenSP}</div>
                {sp.TenLoai && (
                  <div style={{ fontSize: '12px', color: '#555', marginBottom: '4px' }}>
                    Loại: <b>{sp.TenLoai}</b>
                  </div>
                )}
                {sp.GiaKM > 0 && sp.GiaKM < sp.GiaBan ? (
                  <div>
                    <span
                      style={{
                        textDecoration: 'line-through',
                        color: '#999',
                        fontSize: '12px',
                        marginRight: '6px',
                      }}
                    >
                      {sp.GiaBan.toLocaleString()}đ
                    </span>
                    <b style={{ color: '#D32F2F' }}>{sp.GiaKM.toLocaleString()}đ</b>
                  </div>
                ) : (
                  <b style={{ color: '#D32F2F' }}>{sp.GiaBan.toLocaleString()}đ</b>
                )}
                <div style={{ fontSize: '12px', marginTop: '4px' }}>
                  Tồn: <b>{sp.SoLuongTonKho}</b>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>HÓA ĐƠN THANH TOÁN</h3>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
            <input
              value={sdt}
              onChange={(e) => {
                setSdt(e.target.value);
                setShowRegisterForm(false);
              }}
              placeholder="SĐT hội viên WinClub..."
              style={{ flex: 1 }}
            />
            <button type="button" className="btn-outline" onClick={lookupCustomer}>
              Kiểm tra
            </button>
          </div>

          {customer && (
            <div style={{ fontSize: '13px', color: '#15803d', marginBottom: '10px' }}>
              Hội viên: <b>{pick(customer, 'TenKH', 'tenkh')}</b> — Điểm:{' '}
              <b>{pick(customer, 'DiemTichLuy', 'diemtichluy') ?? 0}</b>
            </div>
          )}

          {showRegisterForm && !customer && (
            <form
              onSubmit={handleRegisterCustomer}
              style={{
                border: '1px dashed #D32F2F',
                borderRadius: '8px',
                padding: '10px',
                marginBottom: '10px',
                background: '#fffafa',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#D32F2F', marginBottom: '6px' }}>
                Chưa có hội viên SĐT {sdt.trim()} — Đăng ký nhanh WinClub:
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  placeholder="Nhập họ tên khách hàng..."
                  required
                  style={{ flex: 1 }}
                />
                <button
                  type="submit"
                  className="btn-red"
                  disabled={registeringCustomer}
                >
                  {registeringCustomer ? 'Đang lưu...' : 'Đăng ký'}
                </button>
              </div>
            </form>
          )}

          <table>
            <thead>
              <tr>
                <th>Món</th>
                <th>SL</th>
                <th>Tiền</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cart.map((i) => (
                <tr key={i.MaSP}>
                  <td>{i.TenSP}</td>
                  <td>
                    <button type="button" onClick={() => updateQty(i.MaSP, -1)}>
                      -
                    </button>
                    <b style={{ margin: '0 6px' }}>{i.SoLuong}</b>
                    <button type="button" onClick={() => updateQty(i.MaSP, 1)}>
                      +
                    </button>
                  </td>
                  <td>{(i.DonGia * i.SoLuong).toLocaleString()}đ</td>
                  <td>
                    <button type="button" onClick={() => removeItem(i.MaSP)}>
                      X
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ marginTop: '14px', borderTop: '1px solid #eee', paddingTop: '10px' }}>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              style={{ width: '100%', marginBottom: '10px' }}
            >
              <option value="Tiền mặt">Tiền mặt</option>
              <option value="Mã QR">Mã QR</option>
              <option value="Thẻ ngân hàng">Thẻ ngân hàng</option>
              <option value="Ví điện tử">Ví điện tử</option>
            </select>

            <div style={{ fontSize: '18px', fontWeight: 700, color: '#D32F2F', marginBottom: '10px' }}>
              Tổng tiền: {tongTT.toLocaleString()}đ
            </div>

            <button
              type="button"
              className="btn-red"
              style={{ width: '100%', padding: '12px' }}
              disabled={cart.length === 0 || submitting}
              onClick={handleCheckout}
            >
              {submitting ? 'ĐANG XỬ LÝ...' : 'THANH TOÁN & XUẤT HÓA ĐƠN'}
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '10px',
          }}
        >
          <h3 style={{ color: '#D32F2F' }}>TRA CỨU & LỊCH SỬ HÓA ĐƠN</h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              value={invoiceQuery}
              onChange={(e) => setInvoiceQuery(e.target.value)}
              placeholder="Nhập SĐT khách hoặc mã HĐ..."
              style={{ minWidth: '220px' }}
            />
            <button type="button" className="btn-outline" onClick={handleSearchInvoices}>
              Tra cứu
            </button>
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setInvoiceQuery('');
                loadRecentInvoices();
              }}
            >
              Tất cả
            </button>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Mã HĐ</th>
              <th>Thu ngân</th>
              <th>Hội viên / SĐT</th>
              <th>Hình thức</th>
              <th>Tổng tiền</th>
            </tr>
          </thead>
          <tbody>
            {recentInvoices.slice(0, 10).map((hd, idx) => (
              <tr key={pick(hd, 'MaHD', 'mahd') || idx}>
                <td><b>{pick(hd, 'MaHD', 'mahd')}</b></td>
                <td>{pick(hd, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv') || '-'}</td>
                <td>{pick(hd, 'MaKH', 'makh') || 'Khách lẻ'}</td>
                <td>{pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') || '-'}</td>
                <td><b>{Number(pick(hd, 'TongTien', 'tongtien') ?? 0).toLocaleString()}đ</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showShiftModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px',
          }}
        >
          <form
            onSubmit={handleCloseShift}
            className="card"
            style={{ width: '440px', maxWidth: '100%', borderTop: '6px solid #D32F2F' }}
          >
            <h3 style={{ color: '#D32F2F', marginBottom: '12px' }}>CHỐT CA & ĐỐI CHIẾU TIỀN KÉT</h3>

            <div style={{ marginBottom: '10px' }}>
              <label style={{ display: 'block', fontSize: '13px', marginBottom: '4px' }}>
                Ca làm việc
              </label>
              <select
                value={tenCa}
                onChange={(e) => setTenCa(e.target.value)}
                style={{ width: '100%' }}
              >
                <option value="Ca 1 (06:00 - 14:00)">Ca 1 (06:00 - 14:00)</option>
                <option value="Ca 2 (14:00 - 22:30)">Ca 2 (14:00 - 22:30)</option>
              </select>
            </div>

            <div style={{ marginBottom: '10px' }}>
              <label style={{ display: 'block', fontSize: '13px', marginBottom: '4px' }}>
                Tiền két đầu ca (đ)
              </label>
              <input
                type="number"
                min="0"
                value={tienKetDauCa}
                onChange={(e) => setTienKetDauCa(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ marginBottom: '12px' }}>
              <label style={{ display: 'block', fontSize: '13px', marginBottom: '4px' }}>
                Tổng tiền mặt đếm được trong két (đ)
              </label>
              <input
                type="number"
                min="0"
                value={tienMatDemDuoc}
                onChange={(e) => setTienMatDemDuoc(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>

            <div
              style={{
                background: '#f9fafb',
                borderRadius: '8px',
                padding: '10px',
                fontSize: '13px',
                lineHeight: 1.7,
                marginBottom: '14px',
              }}
            >
              <div>
                Doanh thu tiền mặt thực tế: <b>{doanhThuTienMatThucTe.toLocaleString()}đ</b>
              </div>
              <div>
                Tổng tiền hóa đơn trên danh sách: <b>{doanhThuHeThong.toLocaleString()}đ</b>
              </div>
              <div>
                Chênh lệch: <b>{chenhLechKet >= 0 ? '+' : ''}{chenhLechKet.toLocaleString()}đ</b>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn-outline"
                style={{ flex: 1 }}
                onClick={() => setShowShiftModal(false)}
              >
                Hủy
              </button>
              <button type="submit" className="btn-red" style={{ flex: 1 }} disabled={closingShift}>
                {closingShift ? 'Đang chốt...' : 'Xác nhận chốt ca'}
              </button>
            </div>
          </form>
        </div>
      )}

      {invoice && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px',
          }}
        >
          <div
            className="card"
            style={{ width: '440px', maxWidth: '100%', borderTop: '6px solid #D32F2F' }}
          >
            <div style={{ textAlign: 'center', marginBottom: '12px' }}>
              <h3 style={{ color: '#D32F2F', marginBottom: '4px' }}>HÓA ĐƠN BÁN HÀNG WINMART</h3>
              <div style={{ fontSize: '13px', color: '#555' }}>
                Mã HĐ: <b>{invoice.MaHD}</b> · {invoice.NgayTao}
              </div>
            </div>

            <div style={{ fontSize: '13px', marginBottom: '10px', lineHeight: 1.6 }}>
              <div>Thu ngân: <b>{invoice.NhanVien}</b></div>
              <div>Khách hàng: <b>{invoice.KhachHang}</b></div>
              <div>Thanh toán: <b>{invoice.HinhThucThanhToan}</b></div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Tên món</th>
                  <th>SL</th>
                  <th>Thành tiền</th>
                </tr>
              </thead>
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
              <button
                type="button"
                className="btn-outline"
                style={{ flex: 1 }}
                onClick={() => window.print()}
              >
                In hóa đơn
              </button>
              <button
                type="button"
                className="btn-red"
                style={{ flex: 1 }}
                onClick={() => setInvoice(null)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}