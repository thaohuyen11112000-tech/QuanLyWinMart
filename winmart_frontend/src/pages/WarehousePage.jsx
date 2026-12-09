import { useEffect, useState } from 'react';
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
          <button type="button" className={tab === 'import' ? 'btn-red' : 'btn-outline'} onClick={() => setTab('import')}>
            Phiếu nhập hàng
          </button>
          <button type="button" className={tab === 'dispose' ? 'btn-red' : 'btn-outline'} onClick={() => setTab('dispose')}>
            Phiếu hủy hàng
          </button>
        </div>
        <form onSubmit={submitForm} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {tab === 'import' && <input value={maNCC} onChange={(e) => setMaNCC(e.target.value)} placeholder="Mã NCC" required />}
          <select value={maSP} onChange={(e) => setMaSP(e.target.value)}>
            {products.map((p) => (
              <option key={p.MaSP} value={p.MaSP}>{p.MaSP} - {p.TenSP}</option>
            ))}
          </select>
          <input type="number" min="1" value={soLuong} onChange={(e) => setSoLuong(e.target.value)} required />
          {tab === 'import' ? (
            <input type="number" min="0" value={donGia} onChange={(e) => setDonGia(e.target.value)} required />
          ) : (
            <input value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Lý do hủy" required />
          )}
          <button type="submit" className="btn-red">Xác nhận</button>
        </form>
      </div>

      <div className="card">
        <h3 style={{ color: '#D32F2F' }}>TỒN KHO & CẢNH BÁO CẬN DATE</h3>
        <table>
          <thead>
            <tr><th>Mã SP</th><th>Tên SP</th><th>HSD</th><th>Tồn kho</th><th>Trạng thái</th></tr>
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
