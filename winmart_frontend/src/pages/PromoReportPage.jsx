import { useEffect, useState } from 'react';
import {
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

const formatDateVN = (raw) => {
  if (!raw) return '-';
  const s = String(raw).slice(0, 10);
  const parts = s.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return s;
};

export default function PromoReportPage() {
  const [promotions, setPromotions] = useState([]);
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [promoSearch, setPromoSearch] = useState('');
  const [loadError, setLoadError] = useState('');

  // Form tạo khuyến mãi
  const [maKM, setMaKM] = useState('');
  const [tenCTKM, setTenCTKM] = useState('');
  const [loaiKM, setLoaiKM] = useState('Giảm theo phần trăm');
  const [mucGiam, setMucGiam] = useState('15');
  const [ngayBD, setNgayBD] = useState('2026-12-01');
  const [ngayKT, setNgayKT] = useState('2026-12-31');
  const [chiHoiVien, setChiHoiVien] = useState('0');
  const [promoMaSP, setPromoMaSP] = useState('');
  const [promoGiaKM, setPromoGiaKM] = useState('');
  const [savingPromo, setSavingPromo] = useState(false);

  const loadAll = async () => {
    setLoadError('');
    try {
      const [pr, pd, rp] = await Promise.all([
        getPromotionsApi(),
        getWarehouseProductsApi().catch(() => []),
        getReportSummaryApi(),
      ]);
      const pdList = Array.isArray(pd) ? pd : [];
      setPromotions(Array.isArray(pr) ? pr : []);
      setProducts(pdList);
      setSummary(rp || null);
      if (!promoMaSP && pdList.length > 0) {
        setPromoMaSP(String(pick(pdList[0], 'MaSP', 'masp') ?? ''));
      }
    } catch (err) {
      setLoadError(err.message || 'Không thể tải dữ liệu khuyến mãi và báo cáo thống kê.');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddPromo = async (e) => {
    e.preventDefault();
    if (savingPromo) return;
    const discountVal = Number(mucGiam);
    if (!Number.isFinite(discountVal) || discountVal <= 0) {
      alert('Mức giảm phải lớn hơn 0!');
      return;
    }
    if (loaiKM === 'Giảm theo phần trăm' && discountVal > 100) {
      alert('Mức giảm theo phần trăm không được vượt quá 100%!');
      return;
    }
    if (ngayKT && ngayBD && ngayKT < ngayBD) {
      alert('Ngày kết thúc không được sớm hơn ngày bắt đầu!');
      return;
    }
    if (promoMaSP && promoGiaKM !== '') {
      const giaKMNum = Number(promoGiaKM);
      const selectedSp = products.find((p) => String(pick(p, 'MaSP', 'masp') ?? '') === promoMaSP);
      const giaBanGoc = Number(pick(selectedSp, 'GiaBan', 'giaban') ?? 0);
      if (giaKMNum < 0 || (giaBanGoc > 0 && giaKMNum >= giaBanGoc)) {
        alert(
          `Giá khuyến mãi (${giaKMNum.toLocaleString()}đ) phải nhỏ hơn giá bán hiện tại (${giaBanGoc.toLocaleString()}đ)!`
        );
        return;
      }
    }

    setSavingPromo(true);
    try {
      const res = await createPromotionApi({
        MaKM: maKM.trim(),
        TenCTKM: tenCTKM.trim(),
        LoaiKM: loaiKM,
        MucGiam: discountVal,
        NgayBD: ngayBD,
        NgayKT: ngayKT,
        ChiHoiVien: Number(chiHoiVien),
        MaSP: promoMaSP || null,
        GiaKM: promoGiaKM !== '' ? Number(promoGiaKM) : null,
      });
      alert(res.message || 'Tạo chương trình khuyến mãi thành công!');
      setMaKM('');
      setTenCTKM('');
      setPromoGiaKM('');
      await loadAll();
    } catch (err) {
      alert('Lỗi tạo khuyến mãi: ' + err.message);
    } finally {
      setSavingPromo(false);
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const filteredPromotions = [...promotions]
    .filter((km) => {
      const q = promoSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        String(pick(km, 'MaKM', 'makm') ?? '').toLowerCase().includes(q) ||
        String(pick(km, 'TenCTKM', 'tenctkm') ?? '').toLowerCase().includes(q) ||
        String(pick(km, 'TenSP', 'tensp') ?? '').toLowerCase().includes(q) ||
        String(pick(km, 'MaSP', 'masp') ?? '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const ktA = String(pick(a, 'NgayKT', 'ngaykt') ?? '').slice(0, 10);
      const ktB = String(pick(b, 'NgayKT', 'ngaykt') ?? '').slice(0, 10);
      const expA = ktA && ktA < todayStr ? 1 : 0;
      const expB = ktB && ktB < todayStr ? 1 : 0;
      if (expA !== expB) return expA - expB;
      return String(pick(b, 'MaKM', 'makm') ?? '').localeCompare(String(pick(a, 'MaKM', 'makm') ?? ''), 'vi', {
        numeric: true,
      });
    });

  const topProducts = Array.isArray(summary?.SanPhamBanChay) ? summary.SanPhamBanChay : [];
  const revenueByDate = Array.isArray(summary?.DoanhThuTheoNgay) ? summary.DoanhThuTheoNgay : [];
  const chartRevenueByDate = [...revenueByDate].sort((a, b) =>
    String(pick(a, 'Ngay', 'ngay') ?? '').localeCompare(String(pick(b, 'Ngay', 'ngay') ?? ''))
  );
  const shiftList = Array.isArray(summary?.DanhSachCa) ? summary.DanhSachCa : [];

  const maxDayRevenue = Math.max(
    1,
    ...chartRevenueByDate.map((r) => Math.max(0, Number(pick(r, 'DoanhThuNgay', 'doanhthungay') ?? 0)))
  );
  const tongDoanhThuCa = shiftList.reduce(
    (s, ca) => s + Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0),
    0
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <style>{`
        .pr-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
        }
        .pr-two-col {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
        }
        @media (max-width: 960px) {
          .pr-kpi-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
        @media (max-width: 768px) {
          .pr-kpi-grid,
          .pr-two-col {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {loadError && (
        <div className="alert-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn-outline" onClick={loadAll}>
            Thử tải lại
          </button>
        </div>
      )}

      {/* PHẦN 1: BÁO CÁO THỐNG KÊ TỔNG HỢP (4 KPI + TOP SP + DOANH THU NGÀY/CA) */}
      <div className="pr-kpi-grid">
        <div className="card">
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>TỔNG DOANH THU</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#D32F2F', marginTop: '4px' }}>
            {Number(summary?.TongDoanhThu ?? 0).toLocaleString()}đ
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>TỔNG HÓA ĐƠN</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#111827', marginTop: '4px' }}>
            {Number(summary?.TongSoHoaDon ?? 0)}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>TỔNG TIỀN GIẢM GIÁ</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#15803d', marginTop: '4px' }}>
            {Number(summary?.TongGiamGia ?? 0).toLocaleString()}đ
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>MẶT HÀNG CẬN DATE (0–3 NGÀY)</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#d97706', marginTop: '4px' }}>
            {Number(summary?.SoHangCanDate ?? 0)}
          </div>
          {Number(summary?.SoHangHetHan ?? 0) > 0 && (
            <div style={{ fontSize: '12px', color: '#b91c1c', marginTop: '2px' }}>
              Đã quá hạn: <b>{Number(summary?.SoHangHetHan ?? 0)}</b> SP
            </div>
          )}
        </div>
      </div>

      {chartRevenueByDate.length > 0 && (
        <div className="card">
          <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>BIỂU ĐỒ DOANH THU THEO NGÀY (CŨ → MỚI)</h3>
          <div className="table-wrap">
            <svg
              viewBox={`0 0 ${Math.max(480, chartRevenueByDate.length * 76)} 175`}
              style={{ width: '100%', minWidth: '360px', height: '175px', display: 'block' }}
              role="img"
              aria-label="Biểu đồ doanh thu theo ngày"
            >
              {chartRevenueByDate.map((r, idx) => {
                const val = Math.max(0, Number(pick(r, 'DoanhThuNgay', 'doanhthungay') ?? 0));
                const barH = Math.round((val / maxDayRevenue) * 105);
                const x = 24 + idx * 74;
                const y = 130 - barH;
                const rawDate = String(pick(r, 'Ngay', 'ngay') ?? '').slice(0, 10);
                const label = rawDate.length === 10 ? `${rawDate.slice(8, 10)}/${rawDate.slice(5, 7)}` : `N${idx + 1}`;
                return (
                  <g key={pick(r, 'Ngay', 'ngay') || idx}>
                    <title>{`${formatDateVN(rawDate)}: ${val.toLocaleString()}đ`}</title>
                    <rect x={x} y={y} width="38" height={barH} rx="4" fill="#D32F2F" />
                    <text x={x + 19} y="150" textAnchor="middle" fontSize="11" fill="#374151">
                      {label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      <div className="pr-two-col">
        <div className="card">
          <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>TOP SẢN PHẨM BÁN CHẠY</h3>
          <div className="table-wrap">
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
                {topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: '#6b7280' }}>
                      Chưa có dữ liệu sản phẩm bán chạy.
                    </td>
                  </tr>
                ) : (
                  topProducts.map((p) => (
                    <tr key={pick(p, 'MaSP', 'masp')}>
                      <td><b>{pick(p, 'MaSP', 'masp')}</b></td>
                      <td>{pick(p, 'TenSP', 'tensp')}</td>
                      <td><b>{Number(pick(p, 'TongSoLuongBan', 'tongsoluongban') ?? 0)}</b></td>
                      <td>{Number(pick(p, 'DoanhThuSP', 'doanhthusp') ?? 0).toLocaleString()}đ</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>DOANH THU THEO NGÀY</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Số HĐ</th>
                  <th>Doanh thu</th>
                </tr>
              </thead>
              <tbody>
                {revenueByDate.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', color: '#6b7280' }}>
                      Chưa có dữ liệu doanh thu theo ngày.
                    </td>
                  </tr>
                ) : (
                  revenueByDate.map((r, idx) => (
                    <tr key={pick(r, 'Ngay', 'ngay') || idx}>
                      <td>{formatDateVN(pick(r, 'Ngay', 'ngay'))}</td>
                      <td>{Number(pick(r, 'SoHoaDon', 'sohoadon') ?? 0)}</td>
                      <td><b>{Number(pick(r, 'DoanhThuNgay', 'doanhthungay') ?? 0).toLocaleString()}đ</b></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
          <h3 style={{ color: '#D32F2F' }}>DOANH THU THEO CA LÀM VIỆC</h3>
          <span style={{ fontSize: '12.5px', color: '#4b5563' }}>
            Tổng các ca đã chốt: <b>{tongDoanhThuCa.toLocaleString()}đ</b>
          </span>
        </div>
        <div className="table-wrap">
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
              {shiftList.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: '#6b7280' }}>
                    Chưa có dữ liệu doanh thu theo ca.
                  </td>
                </tr>
              ) : (
                shiftList.map((ca, idx) => (
                  <tr key={pick(ca, 'MaCa', 'maca') || idx}>
                    <td><b>{pick(ca, 'MaCa', 'maca')}</b></td>
                    <td>{pick(ca, 'TenCa', 'tenca')}</td>
                    <td>{pick(ca, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv')}</td>
                    <td>{Number(pick(ca, 'TienKetDauCa', 'tienketdauca') ?? 0).toLocaleString()}đ</td>
                    <td><b>{Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0).toLocaleString()}đ</b></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* PHẦN 2: QUẢN LÝ CHƯƠNG TRÌNH KHUYẾN MÃI */}
      <form onSubmit={handleAddPromo} className="card">
        <h3 style={{ color: '#D32F2F', marginBottom: '12px' }}>TẠO CHƯƠNG TRÌNH KHUYẾN MÃI</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '10px' }}>
          <div>
            <label htmlFor="km-makm">Mã KM</label>
            <input
              id="km-makm"
              value={maKM}
              onChange={(e) => setMaKM(e.target.value)}
              placeholder="VD: KM13"
              required
              style={{ width: '100%' }}
            />
          </div>
          <div>
            <label htmlFor="km-ten">Tên chương trình</label>
            <input
              id="km-ten"
              value={tenCTKM}
              onChange={(e) => setTenCTKM(e.target.value)}
              placeholder="Tên CT khuyến mãi"
              required
              style={{ width: '100%' }}
            />
          </div>
          <div>
            <label htmlFor="km-loai">Hình thức khuyến mãi</label>
            <select
              id="km-loai"
              value={loaiKM}
              onChange={(e) => setLoaiKM(e.target.value)}
              style={{ width: '100%' }}
            >
              <option value="Giảm theo phần trăm">Giảm theo phần trăm</option>
              <option value="Giảm trực tiếp tiền mặt">Giảm trực tiếp tiền mặt</option>
              <option value="Tặng kèm sản phẩm">Tặng kèm sản phẩm</option>
            </select>
          </div>
          <div>
            <label htmlFor="km-muc">Mức giảm</label>
            <input
              id="km-muc"
              type="number"
              min="1"
              value={mucGiam}
              onChange={(e) => setMucGiam(e.target.value)}
              required
              style={{ width: '100%' }}
            />
          </div>
          <div>
            <label htmlFor="km-ngaybd">Ngày bắt đầu</label>
            <input
              id="km-ngaybd"
              type="date"
              value={ngayBD}
              onChange={(e) => setNgayBD(e.target.value)}
              required
              style={{ width: '100%' }}
            />
          </div>
          <div>
            <label htmlFor="km-ngaykt">Ngày kết thúc</label>
            <input
              id="km-ngaykt"
              type="date"
              value={ngayKT}
              onChange={(e) => setNgayKT(e.target.value)}
              required
              style={{ width: '100%' }}
            />
          </div>
          <div>
            <label htmlFor="km-hoivien">Đối tượng áp dụng</label>
            <select
              id="km-hoivien"
              value={chiHoiVien}
              onChange={(e) => setChiHoiVien(e.target.value)}
              style={{ width: '100%' }}
            >
              <option value="0">Mọi khách hàng</option>
              <option value="1">Chỉ hội viên WiN</option>
            </select>
          </div>
          <div>
            <label htmlFor="km-masp">Sản phẩm áp dụng (tùy chọn)</label>
            <select
              id="km-masp"
              value={promoMaSP}
              onChange={(e) => setPromoMaSP(e.target.value)}
              style={{ width: '100%' }}
            >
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
          </div>
          <div>
            <label htmlFor="km-giakm">Giá KM cho SP (nếu có)</label>
            <input
              id="km-giakm"
              type="number"
              min="0"
              value={promoGiaKM}
              onChange={(e) => setPromoGiaKM(e.target.value)}
              placeholder="VD: 15000"
              style={{ width: '100%' }}
            />
          </div>
        </div>
        <button type="submit" className="btn-red" style={{ marginTop: '12px' }} disabled={savingPromo}>
          {savingPromo ? 'Đang lưu...' : 'Lưu khuyến mãi'}
        </button>
      </form>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <h3 style={{ color: '#D32F2F' }}>DANH SÁCH CHƯƠNG TRÌNH KHUYẾN MÃI ({filteredPromotions.length})</h3>
          <input
            value={promoSearch}
            onChange={(e) => setPromoSearch(e.target.value)}
            placeholder="Tìm mã KM, tên CTKM hoặc sản phẩm..."
            style={{ minWidth: 0, flex: '0 1 280px' }}
          />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã KM</th>
                <th>Tên chương trình</th>
                <th>Hình thức / Mức</th>
                <th>Đối tượng</th>
                <th>Thời gian</th>
                <th>Sản phẩm áp dụng</th>
                <th>Giá KM</th>
              </tr>
            </thead>
            <tbody>
              {filteredPromotions.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: '#6b7280' }}>
                    Chưa có chương trình khuyến mãi nào phù hợp.
                  </td>
                </tr>
              ) : (
                filteredPromotions.map((km, idx) => {
                  const loai = String(pick(km, 'LoaiKM', 'loaikm') ?? '');
                  const muc = Number(pick(km, 'MucGiam', 'mucgiam') ?? 0);
                  const mucText = loai.toLowerCase().includes('phần trăm')
                    ? `${muc}%`
                    : `${muc.toLocaleString()}đ`;
                  const chiHoiVienVal = Number(pick(km, 'ChiHoiVien', 'chihoivien') ?? 0);
                  const bd = String(pick(km, 'NgayBD', 'ngaybd') ?? '').slice(0, 10);
                  const kt = String(pick(km, 'NgayKT', 'ngaykt') ?? '').slice(0, 10);
                  const isExpiredPromo = kt && kt < todayStr;
                  return (
                    <tr key={`${pick(km, 'MaKM', 'makm')}-${pick(km, 'MaSP', 'masp') || idx}`}>
                      <td><b>{pick(km, 'MaKM', 'makm')}</b></td>
                      <td>
                        <div>{pick(km, 'TenCTKM', 'tenctkm')}</div>
                        {isExpiredPromo && (
                          <span style={{ fontSize: '11px', color: '#9ca3af' }}>Đã hết hạn CTKM</span>
                        )}
                      </td>
                      <td>{loai} ({mucText})</td>
                      <td>{chiHoiVienVal ? 'Chỉ hội viên WiN' : 'Mọi khách hàng'}</td>
                      <td>
                        {formatDateVN(bd)} → {formatDateVN(kt)}
                      </td>
                      <td>{pick(km, 'TenSP', 'tensp') || pick(km, 'MaSP', 'masp') || 'Tất cả'}</td>
                      <td>
                        {pick(km, 'GiaKM', 'giakm') !== null && pick(km, 'GiaKM', 'giakm') !== undefined
                          ? `${Number(pick(km, 'GiaKM', 'giakm')).toLocaleString()}đ`
                          : '-'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
