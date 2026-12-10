import { useEffect, useState } from 'react';
import {
  getWarehouseProductsApi,
  getSuppliersApi,
  importWarehouseApi,
  disposeWarehouseApi,
} from '../api';

const FALLBACK_SUPPLIERS = [
  { MaNCC: 'NCC01', TenNCC: 'MeatDeli / WinEco' },
  { MaNCC: 'NCC02', TenNCC: 'Vinamilk / Fami' },
  { MaNCC: 'NCC03', TenNCC: 'Nam Ngu / Hao Hao' },
  { MaNCC: 'NCC04', TenNCC: 'PepsiCo / Orion' },
  { MaNCC: 'NCC05', TenNCC: 'Unilever OMO / C.P' },
];

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

export default function WarehousePage({ user }) {
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState(FALLBACK_SUPPLIERS);
  const [tab, setTab] = useState('import');
  const [maNCC, setMaNCC] = useState('NCC01');
  const [maSP, setMaSP] = useState('');
  const [soLuong, setSoLuong] = useState(10);
  const [donGia, setDonGia] = useState(10000);
  const [trangThaiKiemTra, setTrangThaiKiemTra] = useState('Đã đạt');
  const [lyDo, setLyDo] = useState('Hết hạn / cận date');
  const [hinhThucXuLy, setHinhThucXuLy] = useState('Tiêu hủy tại chỗ');
  const [lastReceipt, setLastReceipt] = useState(null);
  const [search, setSearch] = useState('');
  const [onlyNearExpiry, setOnlyNearExpiry] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const normalizeItem = (sp) => ({
    MaSP: String(pick(sp, 'MaSP', 'masp') ?? ''),
    TenSP: String(pick(sp, 'TenSP', 'tensp') ?? ''),
    TenLoai: String(pick(sp, 'TenLoai', 'tenloai') ?? ''),
    HSD: pick(sp, 'HSD', 'hsd') ?? null,
    SoNgayConLai: pick(sp, 'SoNgayConLai', 'songayconlai') ?? null,
    SoLuongTonKho: Number(pick(sp, 'SoLuongTonKho', 'soluongtonkho') ?? 0),
    CanDate: Boolean(pick(sp, 'CanDate', 'candate') ?? false),
  });

  const loadData = () =>
    getWarehouseProductsApi()
      .then((d) => {
        const list = (Array.isArray(d) ? d : []).map(normalizeItem);
        setProducts(list);
        if (list[0]) {
          setMaSP((prev) => prev || list[0].MaSP);
        }
      })
      .catch(console.error);

  useEffect(() => {
    loadData();
    getSuppliersApi()
      .then((d) => {
        if (Array.isArray(d) && d.length > 0) {
          setSuppliers(d);
          const firstCode = pick(d[0], 'MaNCC', 'mancc');
          if (firstCode) setMaNCC((prev) => prev || firstCode);
        }
      })
      .catch(() => {});
  }, []);

  const isNearExpiry = (sp) => {
    if (sp?.CanDate) return true;
    if (sp?.SoNgayConLai !== undefined && sp?.SoNgayConLai !== null) {
      return Number(sp.SoNgayConLai) <= 3;
    }
    return sp?.HSD && Math.ceil((new Date(sp.HSD) - new Date()) / 86400000) <= 3;
  };

  const activeMaSP = maSP || (products[0]?.MaSP ?? '');
  const selectedProduct = products.find((p) => p.MaSP === activeMaSP);

  const submitForm = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!activeMaSP) {
      alert('Chưa có sản phẩm nào để lập phiếu!');
      return;
    }

    const sl = Number(soLuong);
    setSubmitting(true);
    try {
      if (tab === 'import') {
        const gia = Number(donGia);
        const res = await importWarehouseApi({
          MaNCC: maNCC,
          MaSP: activeMaSP,
          SoLuongNhap: sl,
          DonGiaNhap: gia,
          TrangThaiKiemTra: trangThaiKiemTra,
        });
        setLastReceipt({
          loai: 'PHIẾU NHẬP HÀNG',
          maPhieu: pick(res, 'MaPhieu', 'maphieu') || 'PN-MỚI',
          thoiGian: new Date().toLocaleString('vi-VN'),
          nhanVien: pick(user, 'HoTen', 'hoten', 'MaNV', 'manv') || '-',
          maNCC,
          trangThai: trangThaiKiemTra,
          sanPham: selectedProduct ? `${selectedProduct.MaSP} - ${selectedProduct.TenSP}` : activeMaSP,
          soLuong: sl,
          donGia: gia,
          thanhTien: sl * gia,
        });
      } else {
        const res = await disposeWarehouseApi({
          MaSP: activeMaSP,
          SoLuongHuy: sl,
          LyDoHuy: lyDo.trim(),
          HinhThucXuLy: hinhThucXuLy,
        });
        setLastReceipt({
          loai: 'PHIẾU HỦY HÀNG',
          maPhieu: pick(res, 'MaPhieuHuy', 'maphieuhuy') || 'PH-MỚI',
          thoiGian: new Date().toLocaleString('vi-VN'),
          nhanVien: pick(user, 'HoTen', 'hoten', 'MaNV', 'manv') || '-',
          lyDo: lyDo.trim(),
          hinhThuc: hinhThucXuLy,
          sanPham: selectedProduct ? `${selectedProduct.MaSP} - ${selectedProduct.TenSP}` : activeMaSP,
          soLuong: sl,
        });
      }
      loadData();
    } catch (err) {
      alert('Lỗi: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const visibleProducts = products.filter((sp) => {
    const matchText =
      sp.TenSP.toLowerCase().includes(search.toLowerCase()) ||
      sp.MaSP.toLowerCase().includes(search.toLowerCase()) ||
      sp.TenLoai.toLowerCase().includes(search.toLowerCase());
    if (!matchText) return false;
    if (onlyNearExpiry) return isNearExpiry(sp);
    return true;
  });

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

        <form
          onSubmit={submitForm}
          style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}
        >
          {tab === 'import' && (
            <>
              <select value={maNCC} onChange={(e) => setMaNCC(e.target.value)}>
                {suppliers.map((ncc, idx) => {
                  const code = pick(ncc, 'MaNCC', 'mancc');
                  const name = pick(ncc, 'TenNCC', 'tenncc') || '';
                  return (
                    <option key={code || idx} value={code}>
                      {code} {name ? `- ${name}` : ''}
                    </option>
                  );
                })}
              </select>
              <select
                value={trangThaiKiemTra}
                onChange={(e) => setTrangThaiKiemTra(e.target.value)}
              >
                <option value="Đã đạt">Đã đạt</option>
                <option value="Ghi nợ">Ghi nợ</option>
                <option value="Lỗi đổi trả">Lỗi đổi trả</option>
              </select>
            </>
          )}

          <select value={activeMaSP} onChange={(e) => setMaSP(e.target.value)}>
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
              <select
                value={hinhThucXuLy}
                onChange={(e) => setHinhThucXuLy(e.target.value)}
              >
                <option value="Tiêu hủy tại chỗ">Tiêu hủy tại chỗ</option>
                <option value="Trả về nhà cung cấp">Trả về nhà cung cấp</option>
              </select>
            </>
          )}

          <button type="submit" className="btn-red" disabled={submitting}>
            {submitting ? 'Đang lưu...' : 'Xác nhận'}
          </button>
        </form>
      </div>

      {lastReceipt && (
        <div
          className="card"
          style={{ borderLeft: '5px solid #15803d', background: '#f0fdf4' }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '8px',
            }}
          >
            <h4 style={{ color: '#15803d' }}>
              ĐÃ LƯU {lastReceipt.loai} — MÃ PHIẾU: <u>{lastReceipt.maPhieu}</u>
            </h4>
            <button
              type="button"
              className="btn-outline"
              onClick={() => setLastReceipt(null)}
            >
              Ẩn
            </button>
          </div>
          <div style={{ fontSize: '14px', lineHeight: 1.7 }}>
            <div>
              Thời gian: <b>{lastReceipt.thoiGian}</b> · Người thao tác:{' '}
              <b>{lastReceipt.nhanVien}</b>
            </div>
            <div>
              Sản phẩm: <b>{lastReceipt.sanPham}</b> · Số lượng:{' '}
              <b>{lastReceipt.soLuong}</b>
            </div>
            {lastReceipt.loai === 'PHIẾU NHẬP HÀNG' ? (
              <div>
                Nhà cung cấp: <b>{lastReceipt.maNCC}</b> · Kiểm tra:{' '}
                <b>{lastReceipt.trangThai}</b> · Đơn giá:{' '}
                <b>{Number(lastReceipt.donGia).toLocaleString()}đ</b> · Thành tiền:{' '}
                <b>{Number(lastReceipt.thanhTien).toLocaleString()}đ</b>
              </div>
            ) : (
              <div>
                Lý do: <b>{lastReceipt.lyDo}</b> · Hình thức xử lý:{' '}
                <b>{lastReceipt.hinhThuc}</b>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '8px',
          }}
        >
          <h3 style={{ color: '#D32F2F' }}>TỒN KHO & CẢNH BÁO CẬN DATE</h3>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className={onlyNearExpiry ? 'btn-red' : 'btn-outline'}
              onClick={() => setOnlyNearExpiry((prev) => !prev)}
            >
              {onlyNearExpiry ? 'Đang lọc cận date' : 'Lọc hàng cận date'}
            </button>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã, tên hoặc loại SP..."
            />
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Mã SP</th>
              <th>Tên SP</th>
              <th>Loại SP</th>
              <th>HSD</th>
              <th>Tồn kho</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {visibleProducts.map((sp) => {
              const warn = isNearExpiry(sp);
              return (
                <tr key={sp.MaSP} className={warn ? 'row-warning' : ''}>
                  <td>{sp.MaSP}</td>
                  <td><b>{sp.TenSP}</b></td>
                  <td>{sp.TenLoai || '-'}</td>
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