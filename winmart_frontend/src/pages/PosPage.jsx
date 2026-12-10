import { useEffect, useState } from 'react';
import { getPosProductsApi, getCustomerByPhoneApi, checkoutApi } from '../api';

export default function PosPage({ user }) {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [sdt, setSdt] = useState('');
  const [customer, setCustomer] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt');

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

    try {
      const res = await checkoutApi({
        MaNV: maNV,
        MaKH: customer?.MaKH || customer?.makh || null,
        HinhThucThanhToan: paymentMethod,
        TongTien: tongTT,
        SoTienGiamGia: Math.max(0, tongGoc - tongTT),
        items: cart.map((i) => ({
          MaSP: i.MaSP,
          SoLuong: i.SoLuong,
          DonGia: i.DonGia,
        })),
      });
      alert(res.message || 'Thanh toán thành công!');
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
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên hoặc mã SP..."
          />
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
              {sp.GiaKM && sp.GiaKM > 0 && sp.GiaKM < sp.GiaBan ? (
                <div>
                  <span
                    style={{
                      textDecoration: 'line-through',
                      color: '#999',
                      fontSize: '12px',
                      marginRight: '6px',
                    }}
                  >
                    {Number(sp.GiaBan).toLocaleString()}đ
                  </span>
                  <b style={{ color: '#D32F2F' }}>
                    {Number(sp.GiaKM).toLocaleString()}đ
                  </b>
                </div>
              ) : (
                <b style={{ color: '#D32F2F' }}>
                  {Number(sp.GiaBan).toLocaleString()}đ
                </b>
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
            onChange={(e) => setSdt(e.target.value)}
            placeholder="SĐT hội viên WinClub..."
            style={{ flex: 1 }}
          />
          <button type="button" className="btn-outline" onClick={lookupCustomer}>
            Kiểm tra
          </button>
        </div>

        {customer && (
          <div style={{ fontSize: '13px', color: '#15803d', marginBottom: '10px' }}>
            Hội viên: <b>{customer.TenKH || customer.tenkh}</b> — Điểm:{' '}
            <b>{customer.DiemTichLuy ?? customer.diemtichluy ?? 0}</b>
          </div>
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
            disabled={cart.length === 0}
            onClick={handleCheckout}
          >
            THANH TOÁN & XUẤT HÓA ĐƠN
          </button>
        </div>
      </div>
    </div>
  );
}