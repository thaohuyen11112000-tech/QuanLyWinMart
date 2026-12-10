import { useEffect, useState } from 'react';
import { getWarehouseProductsApi, importWarehouseApi, disposeWarehouseApi } from '../api';

export default function WarehousePage({ user }) {
  const [products, setProducts] = useState([]);
  const [tab, setTab] = useState('import');
  const [maNCC, setMaNCC] = useState('NCC01');
  const [maSP, setMaSP] = useState('');
  const [soLuong, setSoLuong] = useState(10);
  const [donGia, setDonGia] = useState(10000);
  const [trangThaiKiemTra, setTrangThaiKiemTra] = useState('Đã đạt');
  const [lyDo, setLyDo] = useState('Hết hạn / cận date');
  const [hinhThucXuLy, setHinhThucXuLy] = useState('Tiêu hủy tại chỗ');
  const [lastReceipt, setLastReceipt] = useState(null);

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

  const isNearExpiry = (hsd) =>
    hsd && Math.ceil((new Date(hsd) - new Date()) / 86400000) <= 3;

  const selectedProduct = products.find((p) => p.MaSP === maSP);

  const submitForm = async (e) => {
    e.preventDefault();
    const sl = Number(soLuong);
    try {
      if (tab === 'import') {
        const gia = Number(donGia);
        const res = await importWarehouseApi({
          MaNCC: maNCC.trim(),
          MaSP: maSP,
          SoLuongNhap: sl,
          DonGiaNhap: gia,
          TrangThaiKiemTra: trangThaiKiemTra,
        });
        setLastReceipt({
          loai: 'PHIẾU NHẬP HÀNG',
          maPhieu: res.MaPhieu || res.maphieu || 'PN-MỚI',
          thoiGian: new Date().toLocaleString('vi-VN'),
          nhanVien: user?.HoTen || user?.hoten || user?.MaNV || '-',
          maNCC: maNCC.trim(),
          trangThai: trangThaiKiemTra,
          sanPham: selectedProduct ? `${selectedProduct.MaSP} - ${selectedProduct.TenSP}` : maSP,
          soLuong: sl,
          donGia: gia,
          thanhTien: sl * gia,
        });
      } else {
        const res = await disposeWarehouseApi({
          MaSP: maSP,
          SoLuongHuy: sl,
          LyDoHuy: lyDo.trim(),
          HinhThucXuLy: hinhThucXuLy,
        });
        setLastReceipt({
          loai: 'PHIẾU HỦY HÀNG',
          maPhieu: res.MaPhieuHuy || res.maphieuhuy || 'PH-MỚI',
          thoiGian: new Date().toLocaleString('vi-VN'),
          nhanVien: user?.HoTen || user?.hoten || user?.MaNV || '-',
          lyDo: lyDo.trim(),
          hinhThuc: hinhThucXuLy,
          sanPham: selectedProduct ? `${selectedProduct.MaSP} - ${selectedProduct.TenSP}` : maSP,
          soLuong: sl,
        });
      }
      loadData();
    } catch (err) {
      alert('Lỗi: ' + err.message);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="card">
        <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
          <button
            type="button"
            className={tab === 'import' ? 'btn-red' : 'btn-outline'}
            onClick={() => setTab('import')}
          >
            Phiếu nhập hàng
          </button>
          <button
            type="button"
            className={tab === 'dispose' ? 'btn-red' : 'btn-outline'}
            onClick={() => setTab('dispose')}
          >
            Phiếu hủy hàng
          </button>
        </div>

        <form onSubmit={submitForm} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          {tab === 'import' && (
            <>
              <input
                value={maNCC}
                onChange={(e) => setMaNCC(e.target.value)}
                placeholder="Mã NCC (vd: NCC01)"
                required
                style={{ width: '130px' }}
              />
              <select value={trangThaiKiemTra} onChange={(e) => setTrangThaiKiemTra(e.target.value)}>
                <option value="Đã đạt">Đã đạt</option>
                <option value="Ghi nợ">Ghi nợ</option>
                <option value="Lỗi đổi trả">Lỗi đổi trả</option>
              </select>
            </>
          )}

          <select value={maSP} onChange={(e) => setMaSP(e.target.value)}>
            {products.map((p) => (
              <option key={p.MaSP} value={p.MaSP}>
                {p.MaSP} - {p.TenSP}
              </option>
            ))}
          </select>

          <input
            type="number"
            min="1"
            value={soLuong}
            onChange={(e) => setSoLuong(e.target.value)}
            required
            style={{ width: '100px' }}
          />

          {tab === 'import' ? (
            <input
              type="number"
              min="0"
              value={donGia}
              onChange={(e) => setDonGia(e.target.value)}
              placeholder="Đơn giá nhập"
              required
              style={{ width: '140px' }}
            />
          ) : (
            <>
              <input
                value={lyDo}
                onChange={(e) => setLyDo(e.target.value)}
                placeholder="Lý do hủy"
                required
                style={{ minWidth: '200px' }}
              />
              <select value={hinhThucXuLy} onChange={(e) => setHinhThucXuLy(e.target.value)}>
                <option value="Tiêu hủy tại chỗ">Tiêu hủy tại chỗ</option>
                <option value="Trả về nhà cung cấp">Trả về nhà cung cấp</option>
              </select>
            </>
          )}

          <button type="submit" className="btn-red">
            Xác nhận
          </button>
        </form>
      </div>

      {lastReceipt && (
        <div className="card" style={{ borderLeft: '5px solid #15803d', background: '#f0fdf4' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <h4 style={{ color: '#15803d' }}>
              ĐÃ LƯU {lastReceipt.loai} — MÃ PHIẾU: <u>{lastReceipt.maPhieu}</u>
            </h4>
            <button type="button" className="btn-outline" onClick={() => setLastReceipt(null)}>
              Ẩn
            </button>
          </div>
          <div style={{ fontSize: '14px', lineHeight: 1.7 }}>
            <div>Thời gian: <b>{lastReceipt.thoiGian}</b> · Người thao tác: <b>{lastReceipt.nhanVien}</b></div>
            <div>Sản phẩm: <b>{lastReceipt.sanPham}</b> · Số lượng: <b>{lastReceipt.soLuong}</b></div>
            {lastReceipt.loai === 'PHIẾU NHẬP HÀNG' ? (
              <div>
                Nhà cung cấp: <b>{lastReceipt.maNCC}</b> · Kiểm tra: <b>{lastReceipt.trangThai}</b> · Đơn giá: <b>{Number(lastReceipt.donGia).toLocaleString()}đ</b> · Thành tiền: <b>{Number(lastReceipt.thanhTien).toLocaleString()}đ</b>
              </div>
            ) : (
              <div>
                Lý do: <b>{lastReceipt.lyDo}</b> · Hình thức xử lý: <b>{lastReceipt.hinhThuc}</b>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <h3 style={{ color: '#D32F2F' }}>TỒN KHO & CẢNH BÁO CẬN DATE</h3>
        <table>
          <thead>
            <tr>
              <th>Mã SP</th>
              <th>Tên SP</th>
              <th>HSD</th>
              <th>Tồn kho</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {products.map((sp) => {
              const warn = sp.CanDate || isNearExpiry(sp.HSD);
              return (
                <tr key={sp.MaSP} className={warn ? 'row-warning' : ''}>
                  <td>{sp.MaSP}</td>
                  <td><b>{sp.TenSP}</b></td>
                  <td>{sp.HSD ? String(sp.HSD).slice(0, 10) : '-'}</td>
                  <td><b>{sp.SoLuongTonKho}</b></td>
                  <td>
                    {warn ? (
                      <span className="badge-warning">Cận date - Cần giảm giá</span>
                    ) : (
                      'Bình thường'
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}