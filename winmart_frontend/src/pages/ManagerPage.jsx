import { useEffect, useState } from 'react';
import {
  getStaffApi,
  createStaffApi,
  assignShiftApi,
  getPromotionsApi,
  createPromotionApi,
  getWarehouseProductsApi,
  getReportSummaryApi,
} from '../api';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

export default function ManagerPage() {
  const [tab, setTab] = useState('STATS'); // STATS | STAFF | PROMO
  const [staffList, setStaffList] = useState([]);
  const [promotions, setPromotions] = useState([]);
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState(null);

  // Thêm nhân viên
  const [maNV, setMaNV] = useState('');
  const [hoTen, setHoTen] = useState('');
  const [ngaySinh, setNgaySinh] = useState('2004-01-01');
  const [soCCCD, setSoCCCD] = useState('');
  const [sdt, setSdt] = useState('');
  const [diaChi, setDiaChi] = useState('TP. Huế');
  const [chucVu, setChucVu] = useState('Nhân viên part-time');
  const [soTKNH, setSoTKNH] = useState('');
  const [ngayBatDau, setNgayBatDau] = useState('2026-12-01');
  const [tenTK, setTenTK] = useState('');
  const [hopDong, setHopDong] = useState('HDTV-2026-020');

  // Phân ca
  const [shiftNV, setShiftNV] = useState('');
  const [shiftTenCa, setShiftTenCa] = useState('Ca 1 (06:00 - 14:00) - 11/12/2026');
  const [shiftTienKet, setShiftTienKet] = useState('500000');

  // Khuyến mãi
  const [maKM, setMaKM] = useState('');
  const [tenCTKM, setTenCTKM] = useState('');
  const [loaiKM, setLoaiKM] = useState('Giảm theo phần trăm');
  const [mucGiam, setMucGiam] = useState('15');
  const [ngayBD, setNgayBD] = useState('2026-12-01');
  const [ngayKT, setNgayKT] = useState('2026-12-31');
  const [chiHoiVien, setChiHoiVien] = useState('0');
  const [promoMaSP, setPromoMaSP] = useState('');
  const [promoGiaKM, setPromoGiaKM] = useState('');

  const loadAll = async () => {
    try {
      const [st, pr, pd, rp] = await Promise.all([
        getStaffApi().catch(() => []),
        getPromotionsApi().catch(() => []),
        getWarehouseProductsApi().catch(() => []),
        getReportSummaryApi().catch(() => null),
      ]);
      const stList = Array.isArray(st) ? st : [];
      const pdList = Array.isArray(pd) ? pd : [];
      setStaffList(stList);
      setPromotions(Array.isArray(pr) ? pr : []);
      setProducts(pdList);
      setSummary(rp);

      if (!shiftNV && stList.length > 0) {
        setShiftNV(String(pick(stList[0], 'MaNV', 'manv') ?? ''));
      }
      if (!promoMaSP && pdList.length > 0) {
        setPromoMaSP(String(pick(pdList[0], 'MaSP', 'masp') ?? ''));
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddStaff = async (e) => {
    e.preventDefault();
    try {
      const res = await createStaffApi({
        MaNV: maNV,
        HoTen: hoTen,
        NgaySinh: ngaySinh,
        SoCCCD: soCCCD,
        SDT: sdt,
        DiaChi: diaChi,
        ChucVu: chucVu,
        SoTKNH: soTKNH,
        NgayBatDau: ngayBatDau,
        TenTK: tenTK,
        HopDongLaoDong: hopDong,
      });
      alert(res.message || 'Thêm nhân viên thành công!');
      setMaNV('');
      setHoTen('');
      setSoCCCD('');
      setSdt('');
      setTenTK('');
      await loadAll();
    } catch (err) {
      alert('Lỗi thêm nhân viên: ' + err.message);
    }
  };

  const handleAssignShift = async (e) => {
    e.preventDefault();
    try {
      const res = await assignShiftApi({
        MaNV: shiftNV,
        TenCa: shiftTenCa,
        TienKetDauCa: Number(shiftTienKet),
        DoanhThuTienMatThucTe: 0,
      });
      alert(res.message || 'Phân ca thành công!');
      await loadAll();
    } catch (err) {
      alert('Lỗi phân ca: ' + err.message);
    }
  };

  const handleAddPromo = async (e) => {
    e.preventDefault();
    try {
      const res = await createPromotionApi({
        MaKM: maKM,
        TenCTKM: tenCTKM,
        LoaiKM: loaiKM,
        MucGiam: Number(mucGiam),
        NgayBD: ngayBD,
        NgayKT: ngayKT,
        ChiHoiVien: Number(chiHoiVien),
        MaSP: promoMaSP || null,
        GiaKM: promoGiaKM !== '' ? Number(promoGiaKM) : null,
      });
      alert(res.message || 'Tạo khuyến mãi thành công!');
      setMaKM('');
      setTenCTKM('');
      setPromoGiaKM('');
      await loadAll();
    } catch (err) {
      alert('Lỗi tạo khuyến mãi: ' + err.message);
    }
  };

  const topProducts = Array.isArray(summary?.SanPhamBanChay) ? summary.SanPhamBanChay : [];
  const revenueByDate = Array.isArray(summary?.DoanhThuTheoNgay) ? summary.DoanhThuTheoNgay : [];
  const shiftList = Array.isArray(summary?.DanhSachCa) ? summary.DanhSachCa : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="card" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={tab === 'STATS' ? 'btn-red' : 'btn-outline'}
          onClick={() => setTab('STATS')}
        >
          Thống kê & Sản phẩm bán chạy
        </button>
        <button
          type="button"
          className={tab === 'STAFF' ? 'btn-red' : 'btn-outline'}
          onClick={() => setTab('STAFF')}
        >
          Nhân sự & Phân ca
        </button>
        <button
          type="button"
          className={tab === 'PROMO' ? 'btn-red' : 'btn-outline'}
          onClick={() => setTab('PROMO')}
        >
          Chương trình khuyến mãi
        </button>
      </div>

      {tab === 'STATS' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
            <div className="card">
              <div style={{ fontSize: '12px', color: '#666' }}>TỔNG DOANH THU</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#D32F2F', marginTop: '4px' }}>
                {Number(summary?.TongDoanhThu ?? 0).toLocaleString()}đ
              </div>
            </div>
            <div className="card">
              <div style={{ fontSize: '12px', color: '#666' }}>TỔNG SỐ HÓA ĐƠN</div>
              <div style={{ fontSize: '20px', fontWeight: 700, marginTop: '4px' }}>
                {Number(summary?.TongSoHoaDon ?? 0)}
              </div>
            </div>
            <div className="card">
              <div style={{ fontSize: '12px', color: '#666' }}>TỔNG TIỀN GIẢM GIÁ</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#15803d', marginTop: '4px' }}>
                {Number(summary?.TongGiamGia ?? 0).toLocaleString()}đ
              </div>
            </div>
            <div className="card">
              <div style={{ fontSize: '12px', color: '#666' }}>HÀNG CẬN DATE (&le; 3 NGÀY)</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#D32F2F', marginTop: '4px' }}>
                {Number(summary?.SoHangCanDate ?? 0)}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="card">
              <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>TOP SẢN PHẨM BÁN CHẠY</h3>
              <table>
                <thead>
                  <tr>
                    <th>Mã SP</th>
                    <th>Tên sản phẩm</th>
                    <th>SL bán</th>
                    <th>Doanh thu</th>
                  </tr>
                </thead>
                <tbody>
                  {topProducts.map((p) => (
                    <tr key={pick(p, 'MaSP', 'masp')}>
                      <td><b>{pick(p, 'MaSP', 'masp')}</b></td>
                      <td>{pick(p, 'TenSP', 'tensp')}</td>
                      <td><b>{Number(pick(p, 'TongSoLuongBan', 'tongsoluongban') ?? 0)}</b></td>
                      <td>{Number(pick(p, 'DoanhThuSP', 'doanhthusp') ?? 0).toLocaleString()}đ</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>DOANH THU THEO NGÀY</h3>
              <table>
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Số HĐ</th>
                    <th>Doanh thu</th>
                  </tr>
                </thead>
                <tbody>
                  {revenueByDate.map((r, idx) => (
                    <tr key={pick(r, 'Ngay', 'ngay') || idx}>
                      <td>{String(pick(r, 'Ngay', 'ngay') ?? '').slice(0, 10)}</td>
                      <td>{Number(pick(r, 'SoHoaDon', 'sohoadon') ?? 0)}</td>
                      <td><b>{Number(pick(r, 'DoanhThuNgay', 'doanhthungay') ?? 0).toLocaleString()}đ</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'STAFF' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '16px' }}>
            <form onSubmit={handleAddStaff} className="card">
              <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>THÊM NHÂN VIÊN & TÀI KHOẢN</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <input value={maNV} onChange={(e) => setMaNV(e.target.value)} placeholder="Mã NV (VD: NV13)" required />
                <input value={hoTen} onChange={(e) => setHoTen(e.target.value)} placeholder="Họ và tên" required />
                <input type="date" value={ngaySinh} onChange={(e) => setNgaySinh(e.target.value)} required />
                <input value={soCCCD} onChange={(e) => setSoCCCD(e.target.value)} placeholder="Số CCCD (12 số)" required />
                <input value={sdt} onChange={(e) => setSdt(e.target.value)} placeholder="Số điện thoại" required />
                <input value={diaChi} onChange={(e) => setDiaChi(e.target.value)} placeholder="Địa chỉ" />
                <select value={chucVu} onChange={(e) => setChucVu(e.target.value)}>
                  <option value="Nhân viên part-time">Nhân viên part-time</option>
                  <option value="Nhân viên full-time">Nhân viên full-time</option>
                  <option value="Cửa hàng trưởng">Cửa hàng trưởng</option>
                </select>
                <input value={soTKNH} onChange={(e) => setSoTKNH(e.target.value)} placeholder="Số TK ngân hàng" />
                <input type="date" value={ngayBatDau} onChange={(e) => setNgayBatDau(e.target.value)} required />
                <input value={tenTK} onChange={(e) => setTenTK(e.target.value)} placeholder="Tên TK đăng nhập (tùy chọn)" />
                <input value={hopDong} onChange={(e) => setHopDong(e.target.value)} placeholder="Mã hợp đồng lao động" style={{ gridColumn: '1 / -1' }} />
              </div>
              <button type="submit" className="btn-red" style={{ marginTop: '10px' }}>
                Lưu nhân viên
              </button>
            </form>

            <form onSubmit={handleAssignShift} className="card">
              <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>PHÂN CÔNG CA LÀM VIỆC</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <select value={shiftNV} onChange={(e) => setShiftNV(e.target.value)} required>
                  {staffList.map((nv) => {
                    const code = String(pick(nv, 'MaNV', 'manv') ?? '');
                    const name = String(pick(nv, 'HoTen', 'hoten') ?? '');
                    return (
                      <option key={code} value={code}>
                        {code} - {name}
                      </option>
                    );
                  })}
                </select>
                <input
                  value={shiftTenCa}
                  onChange={(e) => setShiftTenCa(e.target.value)}
                  placeholder="Tên ca (VD: Ca 1 (06:00 - 14:00) - 11/12/2026)"
                  required
                />
                <input
                  type="number"
                  min="0"
                  value={shiftTienKet}
                  onChange={(e) => setShiftTienKet(e.target.value)}
                  placeholder="Tiền két đầu ca"
                  required
                />
                <button type="submit" className="btn-red">Phân ca</button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>DANH SÁCH NHÂN SỰ</h3>
            <table>
              <thead>
                <tr>
                  <th>Mã NV</th>
                  <th>Họ tên</th>
                  <th>Chức vụ</th>
                  <th>SĐT</th>
                  <th>Tài khoản</th>
                  <th>Hợp đồng</th>
                </tr>
              </thead>
              <tbody>
                {staffList.map((nv) => (
                  <tr key={pick(nv, 'MaNV', 'manv')}>
                    <td><b>{pick(nv, 'MaNV', 'manv')}</b></td>
                    <td>{pick(nv, 'HoTen', 'hoten')}</td>
                    <td>{pick(nv, 'ChucVu', 'chucvu')}</td>
                    <td>{pick(nv, 'SDT', 'sdt')}</td>
                    <td>{pick(nv, 'TenTK', 'tentk') || '-'}</td>
                    <td>{pick(nv, 'HopDongLaoDong', 'hopdonglaodong') || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>DANH SÁCH CA LÀM VIỆC</h3>
            <table>
              <thead>
                <tr>
                  <th>Mã ca</th>
                  <th>Tên ca</th>
                  <th>Nhân viên</th>
                  <th>Tiền két đầu ca</th>
                  <th>Doanh thu thực tế</th>
                </tr>
              </thead>
              <tbody>
                {shiftList.map((ca) => (
                  <tr key={pick(ca, 'MaCa', 'maca')}>
                    <td><b>{pick(ca, 'MaCa', 'maca')}</b></td>
                    <td>{pick(ca, 'TenCa', 'tenca')}</td>
                    <td>{pick(ca, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv')}</td>
                    <td>{Number(pick(ca, 'TienKetDauCa', 'tienketdauca') ?? 0).toLocaleString()}đ</td>
                    <td><b>{Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0).toLocaleString()}đ</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'PROMO' && (
        <>
          <form onSubmit={handleAddPromo} className="card">
            <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>TẠO CHƯƠNG TRÌNH KHUYẾN MÃI</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '8px' }}>
              <input value={maKM} onChange={(e) => setMaKM(e.target.value)} placeholder="Mã KM (VD: KM13)" required />
              <input value={tenCTKM} onChange={(e) => setTenCTKM(e.target.value)} placeholder="Tên CT khuyến mãi" required />
              <select value={loaiKM} onChange={(e) => setLoaiKM(e.target.value)}>
                <option value="Giảm theo phần trăm">Giảm theo phần trăm</option>
                <option value="Giảm trực tiếp tiền mặt">Giảm trực tiếp tiền mặt</option>
                <option value="Tặng kèm sản phẩm">Tặng kèm sản phẩm</option>
              </select>
              <input type="number" min="0" value={mucGiam} onChange={(e) => setMucGiam(e.target.value)} placeholder="Mức giảm" required />
              <input type="date" value={ngayBD} onChange={(e) => setNgayBD(e.target.value)} required />
              <input type="date" value={ngayKT} onChange={(e) => setNgayKT(e.target.value)} required />
              <select value={chiHoiVien} onChange={(e) => setChiHoiVien(e.target.value)}>
                <option value="0">Mọi khách hàng</option>
                <option value="1">Chỉ hội viên WiN</option>
              </select>
              <select value={promoMaSP} onChange={(e) => setPromoMaSP(e.target.value)}>
                <option value="">-- Không gắn SP cụ thể --</option>
                {products.map((p) => {
                  const code = String(pick(p, 'MaSP', 'masp') ?? '');
                  const name = String(pick(p, 'TenSP', 'tensp') ?? '');
                  return (
                    <option key={code} value={code}>
                      {code} - {name}
                    </option>
                  );
                })}
              </select>
              <input
                type="number"
                min="0"
                value={promoGiaKM}
                onChange={(e) => setPromoGiaKM(e.target.value)}
                placeholder="Giá KM cho SP (nếu có)"
              />
            </div>
            <button type="submit" className="btn-red" style={{ marginTop: '10px' }}>
              Lưu khuyến mãi
            </button>
          </form>

          <div className="card">
            <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>DANH SÁCH CHƯƠNG TRÌNH KHUYẾN MÃI</h3>
            <table>
              <thead>
                <tr>
                  <th>Mã KM</th>
                  <th>Tên chương trình</th>
                  <th>Hình thức / Mức</th>
                  <th>Thời gian</th>
                  <th>Sản phẩm áp dụng</th>
                  <th>Giá KM</th>
                </tr>
              </thead>
              <tbody>
                {promotions.map((km, idx) => (
                  <tr key={`${pick(km, 'MaKM', 'makm')}-${pick(km, 'MaSP', 'masp') || idx}`}>
                    <td><b>{pick(km, 'MaKM', 'makm')}</b></td>
                    <td>{pick(km, 'TenCTKM', 'tenctkm')}</td>
                    <td>
                      {pick(km, 'LoaiKM', 'loaikm')} ({pick(km, 'MucGiam', 'mucgiam')})
                    </td>
                    <td>
                      {String(pick(km, 'NgayBD', 'ngaybd') ?? '').slice(0, 10)} →{' '}
                      {String(pick(km, 'NgayKT', 'ngaykt') ?? '').slice(0, 10)}
                    </td>
                    <td>{pick(km, 'TenSP', 'tensp') || pick(km, 'MaSP', 'masp') || 'Tất cả'}</td>
                    <td>
                      {pick(km, 'GiaKM', 'giakm') !== null && pick(km, 'GiaKM', 'giakm') !== undefined
                        ? `${Number(pick(km, 'GiaKM', 'giakm')).toLocaleString()}đ`
                        : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}