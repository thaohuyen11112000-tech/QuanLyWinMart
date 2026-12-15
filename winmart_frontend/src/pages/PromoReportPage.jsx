import { useEffect, useMemo, useState } from 'react';
import {
  getPromotionsApi,
  createPromotionApi,
  attachPromotionProductApi,
  getWarehouseProductsApi,
  getReportSummaryApi,
  getReportDrilldownApi,
  getRecentInvoicesApi,
} from '../api';
import { BreadcrumbBar, DetailModal, SectionHeader } from '../components/HierarchyUi.jsx';
import {
  formatDateVN,
  matchesAccentInsensitive,
  normalizeVietnamese,
} from '../utils/winmartHelpers.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const getPromoStatus = (bd, kt, todayStr) => {
  if (bd && bd > todayStr) return { id: 'UPCOMING', label: 'Sắp diễn ra', badge: 'badge-warning' };
  if (kt && kt < todayStr) return { id: 'ENDED', label: 'Đã kết thúc', badge: 'badge-danger' };
  return { id: 'ACTIVE', label: 'Đang diễn ra', badge: 'badge-ok' };
};

export default function PromoReportPage({ intent }) {
  const [rawPromos, setRawPromos] = useState([]);
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Phân cấp 3 tầng cho Khuyến mãi
  const [promoDimension, setPromoDimension] = useState('TARGET'); // TARGET | TYPE | STATUS
  const [selectedPromoGroup, setSelectedPromoGroup] = useState(''); // Cấp 1 -> Cấp 2
  const [promoSearch, setPromoSearch] = useState('');
  const [activePromoMaKM, setActivePromoMaKM] = useState(''); // Cấp 3 Modal

  // Form tạo CTKM mới (Modal) & Gán thêm SP vào CTKM (trong Modal Cấp 3)
  const [showCreatePromoModal, setShowCreatePromoModal] = useState(false);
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

  const [attachMaSP, setAttachMaSP] = useState('');
  const [attachGiaKM, setAttachGiaKM] = useState('');
  const [attachingProduct, setAttachingProduct] = useState(false);

  // Phân cấp 3 tầng cho Báo cáo Thống kê (Drill-down)
  const [reportDimension, setReportDimension] = useState('BY_DATE'); // BY_DATE | BY_SHIFT | TOP_SP
  const [drilldownModal, setDrilldownModal] = useState(null); // { title, subtitle, rows, loading }

  const loadAll = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [pr, pd, rp] = await Promise.all([
        getPromotionsApi(),
        getWarehouseProductsApi().catch(() => []),
        getReportSummaryApi(),
      ]);
      const pdList = Array.isArray(pd) ? pd : [];
      setRawPromos(Array.isArray(pr) ? pr : []);
      setProducts(pdList);
      setSummary(rp || null);
      if (pdList.length > 0) {
        const firstCode = String(pick(pdList[0], 'MaSP', 'masp') ?? '');
        if (!promoMaSP) setPromoMaSP(firstCode);
        if (!attachMaSP) setAttachMaSP(firstCode);
      }
    } catch (err) {
      setLoadError(err.message || 'Không thể tải dữ liệu khuyến mãi và báo cáo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!intent) return;
    if (intent.maKM) setActivePromoMaKM(intent.maKM);
    if (intent.search !== undefined) setPromoSearch(intent.search);
  }, [intent]);

  const productPriceMap = useMemo(() => {
    const map = {};
    products.forEach((p) => {
      const code = String(pick(p, 'MaSP', 'masp') ?? '');
      if (code) map[code] = p;
    });
    return map;
  }, [products]);

  const todayStr = new Date().toISOString().slice(0, 10);

  // Gom dữ liệu khuyến mãi theo MaKM (tránh lặp dòng phẳng khi 1 CTKM áp dụng nhiều SP)
  const groupedPromotions = useMemo(() => {
    const map = {};
    rawPromos.forEach((row) => {
      const code = String(pick(row, 'MaKM', 'makm') ?? '');
      if (!code) return;
      if (!map[code]) {
        const bd = String(pick(row, 'NgayBD', 'ngaybd') ?? '').slice(0, 10);
        const kt = String(pick(row, 'NgayKT', 'ngaykt') ?? '').slice(0, 10);
        const loai = String(pick(row, 'LoaiKM', 'loaikm') ?? '');
        const muc = Number(pick(row, 'MucGiam', 'mucgiam') ?? 0);
        const chiHV = Number(pick(row, 'ChiHoiVien', 'chihoivien') ?? 0) === 1;
        const status = getPromoStatus(bd, kt, todayStr);
        map[code] = {
          MaKM: code,
          TenCTKM: String(pick(row, 'TenCTKM', 'tenctkm') ?? ''),
          LoaiKM: loai,
          MucGiam: muc,
          MucText: loai.toLowerCase().includes('phần trăm') ? `${muc}%` : `${muc.toLocaleString()}đ`,
          NgayBD: bd,
          NgayKT: kt,
          ChiHoiVien: chiHV,
          Status: status,
          Products: [],
        };
      }
      const spCode = String(pick(row, 'MaSP', 'masp') ?? '');
      if (spCode) {
        const prodInfo = productPriceMap[spCode];
        const giaBan = Number(pick(row, 'GiaBan', 'giaban') ?? pick(prodInfo, 'GiaBan', 'giaban') ?? 0);
        const giaKM = Number(pick(row, 'GiaKM', 'giakm') ?? 0);
        map[code].Products.push({
          MaSP: spCode,
          TenSP: String(pick(row, 'TenSP', 'tensp') ?? pick(prodInfo, 'TenSP', 'tensp') ?? spCode),
          GiaBan: giaBan,
          GiaKM: giaKM,
          TietKiem: giaBan > 0 ? giaBan - giaKM : 0,
        });
      }
    });
    return Object.values(map).sort((a, b) => b.MaKM.localeCompare(a.MaKM, 'vi', { numeric: true }));
  }, [rawPromos, productPriceMap, todayStr]);

  // Phân loại Cấp 1 cho Khuyến mãi
  const getPromoGroupKey = (km) => {
    if (promoDimension === 'TARGET') {
      return km.ChiHoiVien ? 'Đặc quyền Hội viên WiN' : 'Áp dụng Toàn bộ khách hàng';
    }
    if (promoDimension === 'TYPE') {
      return normalizeVietnamese(km.LoaiKM).includes('phan tram')
        ? 'Giảm theo phần trăm (%)'
        : 'Giảm trực tiếp tiền mặt / Tặng kèm';
    }
    return km.Status.label;
  };

  const promoLevel1Cards = useMemo(() => {
    const keys =
      promoDimension === 'TARGET'
        ? ['Đặc quyền Hội viên WiN', 'Áp dụng Toàn bộ khách hàng']
        : promoDimension === 'TYPE'
        ? ['Giảm theo phần trăm (%)', 'Giảm trực tiếp tiền mặt / Tặng kèm']
        : ['Đang diễn ra', 'Sắp diễn ra', 'Đã kết thúc'];

    return keys.map((k) => {
      const list = groupedPromotions.filter((km) => getPromoGroupKey(km) === k);
      const totalProducts = list.reduce((s, km) => s + km.Products.length, 0);
      return { key: k, programs: list, totalProducts };
    });
  }, [groupedPromotions, promoDimension]);

  const isPromoSearchMode = Boolean(promoSearch.trim());
  const promoLevel2List = useMemo(() => {
    if (!selectedPromoGroup && !isPromoSearchMode) return [];
    return groupedPromotions.filter((km) => {
      if (selectedPromoGroup && getPromoGroupKey(km) !== selectedPromoGroup) return false;
      if (isPromoSearchMode) {
        const spText = km.Products.map((p) => `${p.MaSP} ${p.TenSP}`).join(' ');
        return matchesAccentInsensitive(`${km.MaKM} ${km.TenCTKM} ${km.LoaiKM} ${spText}`, promoSearch);
      }
      return true;
    });
  }, [groupedPromotions, selectedPromoGroup, isPromoSearchMode, promoSearch, promoDimension]);

  const activePromo = groupedPromotions.find((km) => km.MaKM === activePromoMaKM) || null;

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
      const selectedSp = productPriceMap[promoMaSP];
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
      setShowCreatePromoModal(false);
      await loadAll();
    } catch (err) {
      alert('Lỗi tạo khuyến mãi: ' + err.message);
    } finally {
      setSavingPromo(false);
    }
  };

  const handleAttachProduct = async (e) => {
    e.preventDefault();
    if (!activePromo || attachingProduct) return;
    const giaNum = Number(attachGiaKM);
    if (!attachMaSP || attachGiaKM === '' || giaNum < 0) {
      alert('Vui lòng chọn sản phẩm và nhập giá KM hợp lệ!');
      return;
    }
    const prod = productPriceMap[attachMaSP];
    const giaBanGoc = Number(pick(prod, 'GiaBan', 'giaban') ?? 0);
    if (giaBanGoc > 0 && giaNum >= giaBanGoc) {
      alert(`Giá KM (${giaNum.toLocaleString()}đ) phải nhỏ hơn giá bán gốc (${giaBanGoc.toLocaleString()}đ)!`);
      return;
    }

    setAttachingProduct(true);
    try {
      const res = await attachPromotionProductApi(activePromo.MaKM, {
        MaSP: attachMaSP,
        GiaKM: giaNum,
      });
      alert(res.message || 'Đã gán sản phẩm vào chương trình!');
      setAttachGiaKM('');
      await loadAll();
    } catch (err) {
      alert('Không thể gán sản phẩm: ' + err.message);
    } finally {
      setAttachingProduct(false);
    }
  };

  // Dữ liệu Báo cáo thống kê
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
  const maxShiftRevenue = Math.max(
    1,
    ...shiftList.map((c) => Math.max(0, Number(pick(c, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0)))
  );
  const tongDoanhThuCa = shiftList.reduce(
    (s, ca) => s + Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0),
    0
  );

  // Khoan sâu Cấp 3 từ Ngày hoặc Ca cụ thể
  const openDrilldownByDate = async (ngayRaw) => {
    const ngay = String(ngayRaw || '').slice(0, 10);
    setDrilldownModal({
      title: `Hóa đơn phát sinh ngày ${formatDateVN(ngay)}`,
      subtitle: 'Chi tiết giao dịch trong ngày',
      rows: [],
      loading: true,
    });
    try {
      let rows = await getReportDrilldownApi({ ngay }).catch(() => null);
      if (!Array.isArray(rows)) {
        const recent = await getRecentInvoicesApi().catch(() => []);
        rows = (Array.isArray(recent) ? recent : []).filter(
          (hd) => String(pick(hd, 'NgayTao', 'ngaytao') ?? '').slice(0, 10) === ngay
        );
      }
      setDrilldownModal({
        title: `Hóa đơn phát sinh ngày ${formatDateVN(ngay)}`,
        subtitle: `Tìm thấy ${rows.length} hóa đơn`,
        rows,
        loading: false,
      });
    } catch {
      setDrilldownModal((prev) => prev && { ...prev, loading: false });
    }
  };

  const openDrilldownByShift = async (ca) => {
    const maCa = String(pick(ca, 'MaCa', 'maca') ?? '');
    const tenCa = String(pick(ca, 'TenCa', 'tenca') ?? '');
    const maNV = String(pick(ca, 'MaNV', 'manv') ?? '');
    const tenNV = String(pick(ca, 'TenNhanVien', 'tennhanvien') ?? maNV);
    setDrilldownModal({
      title: `Chi tiết Ca ${maCa} — ${tenCa}`,
      subtitle: `Nhân viên phụ trách: ${tenNV}`,
      rows: [],
      loading: true,
    });
    try {
      let rows = await getReportDrilldownApi({ maNV }).catch(() => null);
      if (!Array.isArray(rows)) {
        const recent = await getRecentInvoicesApi().catch(() => []);
        rows = (Array.isArray(recent) ? recent : []).filter(
          (hd) => String(pick(hd, 'MaNV', 'manv') ?? '') === maNV
        );
      }
      setDrilldownModal({
        title: `Chi tiết Ca ${maCa} — ${tenCa}`,
        subtitle: `Thu ngân ${tenNV} · ${rows.length} hóa đơn gần đây`,
        rows,
        loading: false,
      });
    } catch {
      setDrilldownModal((prev) => prev && { ...prev, loading: false });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <style>{`
        .pr-tier-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
          gap: 12px;
        }
        .pr-tier-card {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 10px;
          padding: 14px;
          text-align: left;
          cursor: pointer;
          transition: border-color 0.15s, box-shadow 0.15s;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 8px;
        }
        .pr-tier-card:hover {
          border-color: #D32F2F;
          box-shadow: 0 4px 12px rgba(211, 47, 47, 0.1);
        }
        .pr-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
        }
        .pr-kpi-card {
          cursor: pointer;
          transition: border-color 0.15s;
        }
        .pr-kpi-card:hover {
          border-color: #D32F2F;
        }
        @media (max-width: 960px) {
          .pr-kpi-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
        @media (max-width: 768px) {
          .pr-kpi-grid {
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

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <h3 style={{ color: '#D32F2F' }}>CHƯƠNG TRÌNH KHUYẾN MÃI</h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              value={promoSearch}
              onChange={(e) => setPromoSearch(e.target.value)}
              placeholder="Tìm mã KM, tên CTKM hoặc SP..."
              style={{ minWidth: '200px' }}
            />
            <button type="button" className="btn-red" onClick={() => setShowCreatePromoModal(true)}>
              + Tạo CTKM mới
            </button>
          </div>
        </div>

        <div className="wm-query-chips" style={{ marginBottom: '10px', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280', marginRight: '2px' }}>
            Gợi ý nhanh:
          </span>
          <button
            type="button"
            className={`wm-query-chip ${promoDimension === 'STATUS' && selectedPromoGroup === 'Đang diễn ra' ? 'active' : ''}`}
            onClick={() => {
              setPromoSearch('');
              setPromoDimension('STATUS');
              setSelectedPromoGroup('Đang diễn ra');
            }}
          >
            Đang diễn ra
          </button>
          <button
            type="button"
            className={`wm-query-chip ${promoDimension === 'TARGET' && selectedPromoGroup === 'Đặc quyền Hội viên WiN' ? 'active' : ''}`}
            onClick={() => {
              setPromoSearch('');
              setPromoDimension('TARGET');
              setSelectedPromoGroup('Đặc quyền Hội viên WiN');
            }}
          >
            Đặc quyền Hội viên WiN
          </button>
          <button
            type="button"
            className={`wm-query-chip ${promoDimension === 'TYPE' && selectedPromoGroup === 'Giảm theo phần trăm (%)' ? 'active' : ''}`}
            onClick={() => {
              setPromoSearch('');
              setPromoDimension('TYPE');
              setSelectedPromoGroup('Giảm theo phần trăm (%)');
            }}
          >
            Giảm theo %
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <button
            type="button"
            className={promoDimension === 'TARGET' ? 'btn-red' : 'btn-outline'}
            style={{ padding: '6px 12px', fontSize: '12.5px' }}
            onClick={() => {
              setPromoDimension('TARGET');
              setSelectedPromoGroup('');
            }}
          >
            Theo Đối tượng áp dụng
          </button>
          <button
            type="button"
            className={promoDimension === 'TYPE' ? 'btn-red' : 'btn-outline'}
            style={{ padding: '6px 12px', fontSize: '12.5px' }}
            onClick={() => {
              setPromoDimension('TYPE');
              setSelectedPromoGroup('');
            }}
          >
            Theo Hình thức ưu đãi
          </button>
          <button
            type="button"
            className={promoDimension === 'STATUS' ? 'btn-red' : 'btn-outline'}
            style={{ padding: '6px 12px', fontSize: '12.5px' }}
            onClick={() => {
              setPromoDimension('STATUS');
              setSelectedPromoGroup('');
            }}
          >
            Theo Trạng thái hiệu lực
          </button>
        </div>

        <BreadcrumbBar
          items={[
            {
              label: 'Tất cả nhóm khuyến mãi',
              onClick: () => {
                setSelectedPromoGroup('');
                setPromoSearch('');
              },
            },
            ...(selectedPromoGroup ? [{ label: selectedPromoGroup }] : []),
            ...(isPromoSearchMode ? [{ label: `Tìm kiếm: "${promoSearch}"` }] : []),
          ]}
          onBack={() => {
            if (isPromoSearchMode) setPromoSearch('');
            else setSelectedPromoGroup('');
          }}
        />

        {loading && groupedPromotions.length === 0 ? (
          <div style={{ padding: '24px 12px', textAlign: 'center', color: '#6B7280' }}>
            Đang tải danh sách chương trình khuyến mãi...
          </div>
        ) : !selectedPromoGroup && !isPromoSearchMode ? (
          <div>
            <SectionHeader
              title="Phân loại Chương trình khuyến mãi"
              description="Chọn nhóm để xem danh sách chương trình khuyến mãi trực thuộc"
              badge={`${groupedPromotions.length} chương trình`}
            />
            <div className="pr-tier-grid">
              {promoLevel1Cards.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  className="pr-tier-card"
                  style={{ borderTop: '4px solid #D32F2F' }}
                  onClick={() => setSelectedPromoGroup(g.key)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b style={{ fontSize: '15px', color: '#111827' }}>{g.key}</b>
                    <span style={{ fontSize: '12px', color: '#D32F2F', fontWeight: 700 }}>Xem →</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#4b5563', borderTop: '1px solid #f3f4f6', paddingTop: '8px' }}>
                    <span>Chương trình: <b>{g.programs.length}</b></span>
                    <span>SP áp dụng: <b>{g.totalProducts}</b></span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <SectionHeader
              title={selectedPromoGroup || 'Kết quả tìm kiếm CTKM'}
              description="Bấm vào từng chương trình để xem danh sách sản phẩm áp dụng và gán thêm sản phẩm"
              badge={`${promoLevel2List.length} chương trình`}
            />
            {promoLevel2List.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#6b7280' }}>
                Không có chương trình khuyến mãi nào trong nhóm này.
              </div>
            ) : (
              <div className="pr-tier-grid">
                {promoLevel2List.map((km) => (
                  <button
                    key={km.MaKM}
                    type="button"
                    className="pr-tier-card"
                    onClick={() => setActivePromoMaKM(km.MaKM)}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                        <b style={{ color: '#D32F2F', fontSize: '14px' }}>{km.MaKM}</b>
                        <span className={km.Status.badge}>{km.Status.label}</span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '14px', color: '#111827', marginBottom: '4px' }}>
                        {km.TenCTKM}
                      </div>
                      <div style={{ fontSize: '12px', color: '#4b5563' }}>
                        {km.LoaiKM}: <b>{km.MucText}</b> · {km.ChiHoiVien ? 'Hội viên WiN' : 'Mọi khách'}
                      </div>
                    </div>
                    <div style={{ fontSize: '12px', color: '#6b7280', borderTop: '1px solid #f3f4f6', paddingTop: '8px', display: 'flex', justifyContent: 'space-between' }}>
                      <span>{formatDateVN(km.NgayBD)} → {formatDateVN(km.NgayKT)}</span>
                      <b style={{ color: '#111827' }}>{km.Products.length} SP →</b>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ color: '#D32F2F', marginBottom: '12px' }}>BÁO CÁO THỐNG KÊ HOẠT ĐỘNG</h3>

        <SectionHeader
          title="Chỉ số tổng quan"
          description="Bấm vào từng thẻ KPI hoặc chọn chiều phân tích bên dưới để xem chi tiết"
        />

        <div className="pr-kpi-grid" style={{ marginBottom: '14px' }}>
          <div
            className="card pr-kpi-card"
            style={{ background: reportDimension === 'BY_DATE' ? '#fffafa' : '#fff' }}
            onClick={() => setReportDimension('BY_DATE')}
          >
            <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>TỔNG DOANH THU</div>
            <div style={{ fontSize: '22px', fontWeight: 700, color: '#D32F2F', marginTop: '4px' }}>
              {Number(summary?.TongDoanhThu ?? 0).toLocaleString()}đ
            </div>
            <div style={{ fontSize: '11.5px', color: '#D32F2F', marginTop: '4px' }}>Xem theo Ngày →</div>
          </div>

          <div
            className="card pr-kpi-card"
            style={{ background: reportDimension === 'BY_SHIFT' ? '#fffafa' : '#fff' }}
            onClick={() => setReportDimension('BY_SHIFT')}
          >
            <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>TỔNG SỐ HÓA ĐƠN</div>
            <div style={{ fontSize: '22px', fontWeight: 700, color: '#111827', marginTop: '4px' }}>
              {Number(summary?.TongSoHoaDon ?? 0)}
            </div>
            <div style={{ fontSize: '11.5px', color: '#0369a1', marginTop: '4px' }}>Xem theo Ca làm việc →</div>
          </div>

          <div
            className="card pr-kpi-card"
            style={{ background: reportDimension === 'TOP_SP' ? '#fffafa' : '#fff' }}
            onClick={() => setReportDimension('TOP_SP')}
          >
            <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>TỔNG TIỀN GIẢM GIÁ</div>
            <div style={{ fontSize: '22px', fontWeight: 700, color: '#15803d', marginTop: '4px' }}>
              {Number(summary?.TongGiamGia ?? 0).toLocaleString()}đ
            </div>
            <div style={{ fontSize: '11.5px', color: '#15803d', marginTop: '4px' }}>Xem Top Sản phẩm →</div>
          </div>

          <div className="card">
            <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>HÀNG CẬN DATE (0–3 NGÀY)</div>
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

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <button
            type="button"
            className={reportDimension === 'BY_DATE' ? 'btn-red' : 'btn-outline'}
            onClick={() => setReportDimension('BY_DATE')}
          >
            Doanh thu theo Ngày
          </button>
          <button
            type="button"
            className={reportDimension === 'BY_SHIFT' ? 'btn-red' : 'btn-outline'}
            onClick={() => setReportDimension('BY_SHIFT')}
          >
            Doanh thu theo Ca làm việc
          </button>
          <button
            type="button"
            className={reportDimension === 'TOP_SP' ? 'btn-red' : 'btn-outline'}
            onClick={() => setReportDimension('TOP_SP')}
          >
            Top Sản phẩm bán chạy
          </button>
        </div>

        {reportDimension === 'BY_DATE' && (
          <div>
            <SectionHeader
              title="Phân tích Doanh thu theo Ngày"
              description="Bấm vào một ngày để xem các hóa đơn phát sinh trong ngày đó"
              badge={`${revenueByDate.length} ngày`}
            />
            {chartRevenueByDate.length > 0 && (
              <div className="table-wrap" style={{ marginBottom: '12px' }}>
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
                      <g
                        key={rawDate || idx}
                        style={{ cursor: 'pointer' }}
                        onClick={() => openDrilldownByDate(rawDate)}
                      >
                        <title>{`${formatDateVN(rawDate)}: ${val.toLocaleString()}đ (Bấm xem hóa đơn)`}</title>
                        <rect x={x} y={y} width="38" height={barH} rx="4" fill="#D32F2F" />
                        <text x={x + 19} y="150" textAnchor="middle" fontSize="11" fill="#374151">
                          {label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Số hóa đơn</th>
                    <th>Doanh thu ngày</th>
                    <th>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {revenueByDate.length === 0 ? (
                    <tr><td colSpan={4} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có dữ liệu.</td></tr>
                  ) : (
                    revenueByDate.map((r, idx) => {
                      const rawDate = String(pick(r, 'Ngay', 'ngay') ?? '').slice(0, 10);
                      return (
                        <tr
                          key={rawDate || idx}
                          style={{ cursor: 'pointer' }}
                          onClick={() => openDrilldownByDate(rawDate)}
                        >
                          <td><b>{formatDateVN(rawDate)}</b></td>
                          <td>{Number(pick(r, 'SoHoaDon', 'sohoadon') ?? 0)}</td>
                          <td><b style={{ color: '#D32F2F' }}>{Number(pick(r, 'DoanhThuNgay', 'doanhthungay') ?? 0).toLocaleString()}đ</b></td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="btn-outline"
                              style={{ padding: '4px 10px', fontSize: '12px' }}
                              onClick={() => openDrilldownByDate(rawDate)}
                            >
                              Xem hóa đơn →
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {reportDimension === 'BY_SHIFT' && (
          <div>
            <SectionHeader
              title="Phân tích Doanh thu theo Ca làm việc"
              description={`Tổng các ca: ${tongDoanhThuCa.toLocaleString()}đ · Bấm vào từng ca để xem chi tiết giao dịch`}
              badge={`${shiftList.length} ca`}
            />
            {shiftList.length > 0 && (
              <div className="table-wrap" style={{ marginBottom: '12px' }}>
                <svg
                  viewBox={`0 0 ${Math.max(480, shiftList.length * 76)} 175`}
                  style={{ width: '100%', minWidth: '360px', height: '175px', display: 'block' }}
                  role="img"
                  aria-label="Biểu đồ doanh thu theo ca"
                >
                  {shiftList.map((ca, idx) => {
                    const val = Math.max(0, Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0));
                    const barH = Math.round((val / maxShiftRevenue) * 105);
                    const x = 24 + idx * 74;
                    const y = 130 - barH;
                    const label = String(pick(ca, 'MaCa', 'maca') ?? `C${idx + 1}`).slice(0, 8);
                    return (
                      <g
                        key={pick(ca, 'MaCa', 'maca') || idx}
                        style={{ cursor: 'pointer' }}
                        onClick={() => openDrilldownByShift(ca)}
                      >
                        <title>{`${pick(ca, 'TenCa', 'tenca')}: ${val.toLocaleString()}đ`}</title>
                        <rect x={x} y={y} width="38" height={barH} rx="4" fill="#D32F2F" />
                        <text x={x + 19} y="150" textAnchor="middle" fontSize="11" fill="#374151">
                          {label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mã ca</th>
                    <th>Tên ca</th>
                    <th>Nhân viên</th>
                    <th>Tiền két đầu ca</th>
                    <th>Doanh thu thực tế</th>
                    <th>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {shiftList.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có dữ liệu ca làm việc.</td></tr>
                  ) : (
                    shiftList.map((ca, idx) => (
                      <tr
                        key={pick(ca, 'MaCa', 'maca') || idx}
                        style={{ cursor: 'pointer' }}
                        onClick={() => openDrilldownByShift(ca)}
                      >
                        <td><b>{pick(ca, 'MaCa', 'maca')}</b></td>
                        <td>{pick(ca, 'TenCa', 'tenca')}</td>
                        <td>{pick(ca, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv')}</td>
                        <td>{Number(pick(ca, 'TienKetDauCa', 'tienketdauca') ?? 0).toLocaleString()}đ</td>
                        <td><b style={{ color: '#D32F2F' }}>{Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0).toLocaleString()}đ</b></td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ padding: '4px 10px', fontSize: '12px' }}
                            onClick={() => openDrilldownByShift(ca)}
                          >
                            Xem hóa đơn →
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {reportDimension === 'TOP_SP' && (
          <div>
            <SectionHeader
              title="Top Sản phẩm bán chạy"
              description="Xếp hạng theo tổng số lượng bán ra"
              badge={`Top ${topProducts.length}`}
            />
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mã SP</th>
                    <th>Tên sản phẩm</th>
                    <th>Số lượng đã bán</th>
                    <th>Doanh thu sản phẩm</th>
                    <th>Tồn hiện tại</th>
                  </tr>
                </thead>
                <tbody>
                  {topProducts.length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có dữ liệu.</td></tr>
                  ) : (
                    topProducts.map((p) => {
                      const code = String(pick(p, 'MaSP', 'masp') ?? '');
                      const prod = productPriceMap[code];
                      return (
                        <tr key={code}>
                          <td><b>{code}</b></td>
                          <td><b>{pick(p, 'TenSP', 'tensp')}</b></td>
                          <td><b>{Number(pick(p, 'TongSoLuongBan', 'tongsoluongban') ?? 0)}</b></td>
                          <td><b style={{ color: '#D32F2F' }}>{Number(pick(p, 'DoanhThuSP', 'doanhthusp') ?? 0).toLocaleString()}đ</b></td>
                          <td>{prod ? `${Number(pick(prod, 'SoLuongTonKho', 'soluongtonkho') ?? 0)} ${pick(prod, 'DonVi', 'donvi') || ''}` : '-'}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {activePromo && (
        <DetailModal
          title={`${activePromo.MaKM} — ${activePromo.TenCTKM}`}
          subtitle={`${activePromo.LoaiKM} (${activePromo.MucText}) · ${activePromo.ChiHoiVien ? 'Đặc quyền Hội viên WiN' : 'Mọi khách hàng'}`}
          width="680px"
          onClose={() => setActivePromoMaKM('')}
        >
          <div
            style={{
              background: '#f9fafb',
              border: '1px solid #e5e7eb',
              borderRadius: '8px',
              padding: '10px 12px',
              fontSize: '13.5px',
              marginBottom: '12px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <span>
              Hiệu lực: <b>{formatDateVN(activePromo.NgayBD)}</b> → <b>{formatDateVN(activePromo.NgayKT)}</b>
            </span>
            <span className={activePromo.Status.badge}>{activePromo.Status.label}</span>
          </div>

          <h4 style={{ color: '#D32F2F', marginBottom: '6px' }}>
            Sản phẩm đang áp dụng ({activePromo.Products.length})
          </h4>
          <div className="table-wrap" style={{ marginBottom: '14px' }}>
            <table>
              <thead>
                <tr>
                  <th>Mã SP</th>
                  <th>Tên sản phẩm</th>
                  <th>Giá bán gốc</th>
                  <th>Giá KM</th>
                  <th>Mức tiết kiệm</th>
                </tr>
              </thead>
              <tbody>
                {activePromo.Products.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: '#6b7280' }}>
                      Chưa gắn sản phẩm cụ thể cho chương trình này.
                    </td>
                  </tr>
                ) : (
                  activePromo.Products.map((sp) => (
                    <tr key={sp.MaSP}>
                      <td><b>{sp.MaSP}</b></td>
                      <td>{sp.TenSP}</td>
                      <td>{sp.GiaBan > 0 ? `${sp.GiaBan.toLocaleString()}đ` : '-'}</td>
                      <td><b style={{ color: '#D32F2F' }}>{sp.GiaKM.toLocaleString()}đ</b></td>
                      <td>
                        {sp.TietKiem > 0 ? (
                          <b style={{ color: '#15803d' }}>-{sp.TietKiem.toLocaleString()}đ</b>
                        ) : sp.GiaBan > 0 ? (
                          <span style={{ color: '#b91c1c' }}>Không hợp lệ (≥ giá gốc)</span>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <form
            onSubmit={handleAttachProduct}
            style={{
              borderTop: '1px solid #e5e7eb',
              paddingTop: '12px',
              display: 'flex',
              gap: '8px',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
            }}
          >
            <div style={{ flex: '1 1 220px' }}>
              <label htmlFor="att-sp">Gán thêm sản phẩm vào {activePromo.MaKM}</label>
              <select
                id="att-sp"
                value={attachMaSP}
                onChange={(e) => setAttachMaSP(e.target.value)}
                style={{ width: '100%' }}
              >
                {products.map((p) => {
                  const code = String(pick(p, 'MaSP', 'masp') ?? '');
                  const name = String(pick(p, 'TenSP', 'tensp') ?? '');
                  const price = Number(pick(p, 'GiaBan', 'giaban') ?? 0);
                  return (
                    <option key={code} value={code}>
                      {code} - {name} ({price.toLocaleString()}đ)
                    </option>
                  );
                })}
              </select>
            </div>
            <div style={{ flex: '0 1 140px' }}>
              <label htmlFor="att-gia">Giá KM (đ)</label>
              <input
                id="att-gia"
                type="number"
                min="0"
                required
                value={attachGiaKM}
                onChange={(e) => setAttachGiaKM(e.target.value)}
                placeholder="VD: 15000"
                style={{ width: '100%' }}
              />
            </div>
            <button type="submit" className="btn-red" disabled={attachingProduct}>
              {attachingProduct ? 'Đang gán...' : '+ Gán sản phẩm'}
            </button>
          </form>
        </DetailModal>
      )}

      {/* MODAL TẠO CHƯƠNG TRÌNH KHUYẾN MÃI MỚI */}
      {showCreatePromoModal && (
        <DetailModal title="TẠO CHƯƠNG TRÌNH KHUYẾN MÃI MỚI" width="660px" onClose={() => setShowCreatePromoModal(false)}>
          <form onSubmit={handleAddPromo}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: '10px' }}>
              <div>
                <label htmlFor="km-makm">Mã KM</label>
                <input id="km-makm" value={maKM} onChange={(e) => setMaKM(e.target.value)} placeholder="VD: KM13" required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="km-ten">Tên chương trình</label>
                <input id="km-ten" value={tenCTKM} onChange={(e) => setTenCTKM(e.target.value)} placeholder="Tên CT khuyến mãi" required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="km-loai">Hình thức khuyến mãi</label>
                <select id="km-loai" value={loaiKM} onChange={(e) => setLoaiKM(e.target.value)} style={{ width: '100%' }}>
                  <option value="Giảm theo phần trăm">Giảm theo phần trăm</option>
                  <option value="Giảm trực tiếp tiền mặt">Giảm trực tiếp tiền mặt</option>
                  <option value="Tặng kèm sản phẩm">Tặng kèm sản phẩm</option>
                </select>
              </div>
              <div>
                <label htmlFor="km-muc">Mức giảm</label>
                <input id="km-muc" type="number" min="1" value={mucGiam} onChange={(e) => setMucGiam(e.target.value)} required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="km-ngaybd">Ngày bắt đầu</label>
                <input id="km-ngaybd" type="date" value={ngayBD} onChange={(e) => setNgayBD(e.target.value)} required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="km-ngaykt">Ngày kết thúc</label>
                <input id="km-ngaykt" type="date" value={ngayKT} onChange={(e) => setNgayKT(e.target.value)} required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="km-hoivien">Đối tượng áp dụng</label>
                <select id="km-hoivien" value={chiHoiVien} onChange={(e) => setChiHoiVien(e.target.value)} style={{ width: '100%' }}>
                  <option value="0">Mọi khách hàng</option>
                  <option value="1">Chỉ hội viên WiN</option>
                </select>
              </div>
              <div>
                <label htmlFor="km-masp">Sản phẩm áp dụng (tùy chọn)</label>
                <select id="km-masp" value={promoMaSP} onChange={(e) => setPromoMaSP(e.target.value)} style={{ width: '100%' }}>
                  <option value="">-- Không gắn SP cụ thể --</option>
                  {products.map((p) => {
                    const code = String(pick(p, 'MaSP', 'masp') ?? '');
                    return (
                      <option key={code} value={code}>
                        {code} - {pick(p, 'TenSP', 'tensp')}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label htmlFor="km-giakm">Giá KM cho SP (nếu có)</label>
                <input id="km-giakm" type="number" min="0" value={promoGiaKM} onChange={(e) => setPromoGiaKM(e.target.value)} placeholder="VD: 15000" style={{ width: '100%' }} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowCreatePromoModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={savingPromo}>
                {savingPromo ? 'Đang lưu...' : 'Lưu khuyến mãi'}
              </button>
            </div>
          </form>
        </DetailModal>
      )}

      {/* CẤP 3 MODAL: KHOAN SÂU HÓA ĐƠN THEO NGÀY / THEO CA */}
      {drilldownModal && (
        <DetailModal
          title={drilldownModal.title}
          subtitle={drilldownModal.subtitle}
          width="700px"
          onClose={() => setDrilldownModal(null)}
        >
          {drilldownModal.loading ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#6b7280' }}>
              Đang truy vấn chi tiết hóa đơn...
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mã HĐ</th>
                    <th>Thời gian</th>
                    <th>Thu ngân</th>
                    <th>Khách hàng</th>
                    <th>Hình thức</th>
                    <th>Tổng tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {drilldownModal.rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: '#6b7280' }}>
                        Không có hóa đơn nào khớp trong tập dữ liệu hiện tại.
                      </td>
                    </tr>
                  ) : (
                    drilldownModal.rows.map((hd, idx) => (
                      <tr key={pick(hd, 'MaHD', 'mahd') || idx}>
                        <td><b>{pick(hd, 'MaHD', 'mahd')}</b></td>
                        <td>{pick(hd, 'NgayTao', 'ngaytao') ? new Date(pick(hd, 'NgayTao', 'ngaytao')).toLocaleString('vi-VN') : '-'}</td>
                        <td>{pick(hd, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv') || '-'}</td>
                        <td>{pick(hd, 'MaKH', 'makh') || 'Khách lẻ'}</td>
                        <td>{pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') || '-'}</td>
                        <td><b style={{ color: '#D32F2F' }}>{Number(pick(hd, 'TongTien', 'tongtien') ?? 0).toLocaleString()}đ</b></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </DetailModal>
      )}
    </div>
  );
}
