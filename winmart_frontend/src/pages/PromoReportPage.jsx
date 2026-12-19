import { useEffect, useMemo, useState } from 'react';
import {
  getPromotionsApi,
  createPromotionApi,
  getReportSummaryApi,
  getWarehouseProductsApi,
} from '../api';
import { BreadcrumbBar, DetailModal, SectionHeader } from '../components/HierarchyUi.jsx';
import {
  matchesAccentInsensitive,
  normalizeVietnamese,
} from '../utils/winmartHelpers.js';

const PROMO_GROUPS = [
  { id: 'MEMBER', title: 'Ưu đãi hội viên' },
  { id: 'ALL_CUSTOMERS', title: 'Khuyến mãi toàn cửa hàng' },
  { id: 'OTHER', title: 'Chương trình khác' },
];

const classifyPromoGroup = (doiTuong) => {
  const norm = normalizeVietnamese(doiTuong);
  if (norm.includes('hoi vien') || norm.includes('thanh vien') || norm.includes('vip')) {
    return PROMO_GROUPS[0];
  }
  if (norm.includes('tat ca') || norm.includes('moi khach') || norm.includes('khach hang')) {
    return PROMO_GROUPS[1];
  }
  return PROMO_GROUPS[2];
};

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const REPORT_TABS = [
  { id: 'REVENUE_BY_DAY', title: 'Doanh thu theo ngày' },
  { id: 'REVENUE_BY_SHIFT', title: 'Doanh thu theo ca' },
  { id: 'TOP_PRODUCTS', title: 'Top sản phẩm bán chạy' },
  { id: 'INVENTORY_VALUE', title: 'Tổng hợp tồn kho' },
];

const escapeCsvCell = (val) => {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
};

export default function PromoReportPage({ intent, onNavigateInvoices }) {
  const [promotions, setPromotions] = useState([]);
  const [products, setProducts] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedPromoGroupId, setSelectedPromoGroupId] = useState('');
  const [promoSubTab, setPromoSubTab] = useState('ALL');
  const [promoSearch, setPromoSearch] = useState('');
  const [activePromo, setActivePromo] = useState(null);

  const [showCreatePromoModal, setShowCreatePromoModal] = useState(false);
  const [maKM, setMaKM] = useState('');
  const [tenCTKM, setTenCTKM] = useState('');
  const [hinhThucKM, setHinhThucKM] = useState('Giảm %');
  const [mucGiamGia, setMucGiamGia] = useState('10');
  const [doiTuongApDung, setDoiTuongApDung] = useState('Hội viên');
  const [ngayBD, setNgayBD] = useState('2026-12-01');
  const [ngayKT, setNgayKT] = useState('2026-12-31');
  const [selectedMaSP, setSelectedMaSP] = useState('');
  const [savingPromo, setSavingPromo] = useState(false);

  const [reportTab, setReportTab] = useState('REVENUE_BY_DAY');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [promos, rep, prods] = await Promise.all([
        getPromotionsApi(),
        getReportSummaryApi().catch(() => null),
        getWarehouseProductsApi().catch(() => []),
      ]);
      const promoList = Array.isArray(promos) ? promos : [];
      const prodList = Array.isArray(prods) ? prods : [];
      setPromotions(promoList);
      setReport(rep);
      setProducts(prodList);
      setSelectedMaSP((prev) => prev || String(pick(prodList[0], 'MaSP', 'masp') ?? ''));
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
    if (intent.promoGroupId !== undefined) setSelectedPromoGroupId(intent.promoGroupId);
    if (intent.reportTab !== undefined) setReportTab(intent.reportTab);
    if (intent.search !== undefined) setPromoSearch(intent.search);
  }, [intent]);

  const normalizedPromos = useMemo(() => {
    return promotions.map((km) => {
      const target = String(pick(km, 'DoiTuongApDung', 'doituongapdung') ?? '');
      const form = String(pick(km, 'HinhThucKM', 'hinhthuckm') ?? '');
      const status = String(pick(km, 'TrangThai', 'trangthai') ?? '');
      const grp = classifyPromoGroup(target);
      return {
        MaKM: String(pick(km, 'MaKM', 'makm') ?? ''),
        TenCTKM: String(pick(km, 'TenCTKM', 'tenctkm') ?? ''),
        HinhThucKM: form,
        MucGiamGia: Number(pick(km, 'MucGiamGia', 'mucgiamgia') ?? 0),
        DoiTuongApDung: target,
        NgayBD: String(pick(km, 'NgayBD', 'ngaybd') ?? ''),
        NgayKT: String(pick(km, 'NgayKT', 'ngaykt') ?? ''),
        TrangThai: status,
        DanhSachSP: String(pick(km, 'DanhSachSP', 'danhsachsp') ?? ''),
        SoSPApDung: Number(pick(km, 'SoSPApDung', 'sospapdung') ?? 0),
        GroupId: grp.id,
        GroupTitle: grp.title,
      };
    });
  }, [promotions]);

  const promoGroups = useMemo(() => {
    return PROMO_GROUPS.map((g) => {
      const items = normalizedPromos.filter((km) => km.GroupId === g.id);
      const productCount = items.reduce((s, km) => s + km.SoSPApDung, 0);
      return { ...g, items, productCount };
    });
  }, [normalizedPromos]);

  const activePromoGroup = promoGroups.find((g) => g.id === selectedPromoGroupId) || null;
  const isSearchMode = Boolean(promoSearch.trim());
  const showPromoTable = Boolean(activePromoGroup || isSearchMode);

  const filteredPromos = useMemo(() => {
    if (!showPromoTable) return [];
    return normalizedPromos.filter((km) => {
      if (activePromoGroup && km.GroupId !== activePromoGroup.id) return false;
      if (promoSubTab === 'ACTIVE' && !km.TrangThai.toLowerCase().includes('đang')) return false;
      if (promoSubTab === 'PERCENT' && !km.HinhThucKM.includes('%')) return false;
      if (isSearchMode) {
        return matchesAccentInsensitive(
          `${km.MaKM} ${km.TenCTKM} ${km.DoiTuongApDung} ${km.DanhSachSP} ${km.GroupTitle}`,
          promoSearch
        );
      }
      return true;
    });
  }, [showPromoTable, normalizedPromos, activePromoGroup, promoSubTab, isSearchMode, promoSearch]);

  const handleCreatePromo = async (e) => {
    e.preventDefault();
    if (savingPromo) return;
    if (!maKM.trim() || !tenCTKM.trim()) {
      alert('Vui lòng nhập mã khuyến mãi và tên chương trình.');
      return;
    }
    if (ngayBD && ngayKT && ngayKT < ngayBD) {
      alert('Ngày kết thúc không được nhỏ hơn ngày bắt đầu.');
      return;
    }
    setSavingPromo(true);
    try {
      const res = await createPromotionApi({
        MaKM: maKM.trim(),
        TenCTKM: tenCTKM.trim(),
        HinhThucKM: hinhThucKM,
        MucGiamGia: Number(mucGiamGia),
        DoiTuongApDung: doiTuongApDung,
        NgayBD: ngayBD,
        NgayKT: ngayKT,
        MaSP: selectedMaSP || null,
      });
      alert(res.message || 'Tạo chương trình khuyến mãi thành công.');
      setMaKM('');
      setTenCTKM('');
      setShowCreatePromoModal(false);
      await loadAll();
    } catch (err) {
      alert('Lỗi tạo khuyến mãi: ' + err.message);
    } finally {
      setSavingPromo(false);
    }
  };

  const dailyRows = useMemo(() => {
    const list = Array.isArray(report?.DoanhThuTheoNgay) ? report.DoanhThuTheoNgay : [];
    return list.filter((d) => {
      const day = String(pick(d, 'Ngay', 'ngay') ?? '').slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });
  }, [report, fromDate, toDate]);

  const shiftRows = Array.isArray(report?.DanhSachCa) ? report.DanhSachCa : [];
  const topProducts = Array.isArray(report?.TopSanPham) ? report.TopSanPham : [];
  const totalRevenue = Number(report?.TongDoanhThu ?? 0);
  const totalInvoices = Number(report?.TongSoHoaDon ?? 0);
  const totalDiscount = Number(report?.TongGiamGia ?? 0);

  const normalizedProducts = useMemo(() => {
    return products.map((p) => {
      const hsdVal = String(pick(p, 'HSD', 'hsd') ?? '').trim();
      const rawDays = pick(p, 'SoNgayConLai', 'songayconlai');
      let days = 999;
      if (
        rawDays !== undefined &&
        rawDays !== null &&
        String(rawDays).trim() !== '' &&
        !Number.isNaN(Number(rawDays))
      ) {
        days = Number(rawDays);
      } else if (hsdVal) {
        const parsed = new Date(hsdVal);
        if (!Number.isNaN(parsed.getTime())) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          parsed.setHours(0, 0, 0, 0);
          days = Math.round((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        }
      }
      const tonKho = Number(pick(p, 'SoLuongTonKho', 'soluongtonkho') ?? 0);
      const giaNhap = Number(pick(p, 'GiaNhap', 'gianhap') ?? 0);
      const giaBan = Number(pick(p, 'GiaBan', 'giaban') ?? 0);
      return {
        MaSP: String(pick(p, 'MaSP', 'masp') ?? ''),
        TenSP: String(pick(p, 'TenSP', 'tensp') ?? ''),
        TenLoai: String(pick(p, 'TenLoai', 'tenloai') ?? ''),
        DonVi: String(pick(p, 'DonVi', 'donvi') ?? 'SP'),
        SoLuongTonKho: tonKho,
        GiaNhap: giaNhap,
        GiaBan: giaBan,
        GiaTriTonKho: tonKho * giaNhap,
        hasHsd: Boolean(hsdVal),
        SoNgayConLai: days,
      };
    });
  }, [products]);

  const totalInventoryQty = useMemo(
    () => normalizedProducts.reduce((s, p) => s + p.SoLuongTonKho, 0),
    [normalizedProducts]
  );
  const totalInventoryValue = useMemo(
    () => normalizedProducts.reduce((s, p) => s + p.GiaTriTonKho, 0),
    [normalizedProducts]
  );

  const handleExportReportCsv = () => {
    const lines = [
      ['BAO CAO TONG HOP WINMART'],
      ['Tong doanh thu (VND)', totalRevenue],
      ['Tong so hoa don', totalInvoices],
      ['Tong giam gia (VND)', totalDiscount],
      ['Tong ton kho (SP)', totalInventoryQty],
      ['Tong gia tri ton kho (VND)', totalInventoryValue],
      [],
      ['BANG TONG HOP TON KHO & GIA TRI TON KHO'],
      ['Ma SP', 'Ten san pham', 'Loai hang', 'Don vi', 'Don gia nhap', 'Ton kho', 'Gia tri ton kho'],
      ...normalizedProducts.map((p) => [
        p.MaSP,
        p.TenSP,
        p.TenLoai,
        p.DonVi,
        p.GiaNhap,
        p.SoLuongTonKho,
        p.GiaTriTonKho,
      ]),
      [],
      ['DOANH THU THEO NGAY'],
      ['Ngay', 'So hoa don', 'Doanh thu'],
      ...dailyRows.map((d) => [
        pick(d, 'Ngay', 'ngay') ?? '',
        Number(pick(d, 'SoHoaDon', 'sohoadon') ?? 0),
        Number(pick(d, 'DoanhThu', 'doanhthu') ?? 0),
      ]),
    ];
    const csvContent = '\uFEFF' + lines.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `winmart-bao-cao-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const expiredCount = normalizedProducts.filter((p) => p.hasHsd && p.SoNgayConLai < 0).length;
  const nearDateCount = normalizedProducts.filter(
    (p) => p.hasHsd && p.SoNgayConLai >= 0 && p.SoNgayConLai <= 3
  ).length;

  const breadcrumbItems = [
    {
      label: 'Tất cả nhóm khuyến mãi',
      onClick: () => {
        setSelectedPromoGroupId('');
        setPromoSearch('');
      },
    },
  ];
  if (activePromoGroup) {
    breadcrumbItems.push({ label: activePromoGroup.title });
  } else if (isSearchMode) {
    breadcrumbItems.push({ label: `Tìm kiếm: "${promoSearch}"` });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <style>{`
        .pr-sidebar-layout {
          display: grid;
          grid-template-columns: 240px minmax(0, 1fr);
          gap: 14px;
          align-items: start;
        }
        .pr-side-item {
          width: 100%;
          text-align: left;
          background: transparent;
          border: none;
          border-radius: 6px;
          padding: 7px 10px;
          font-size: 13px;
          color: #1f2937;
          cursor: pointer;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 6px;
        }
        .pr-side-item:hover {
          background: #FFF5F5;
          color: #B71C1C;
        }
        .pr-side-item.active {
          background: #FFF5F5;
          border: 1px solid #FECACA;
          color: #D32F2F;
          font-weight: 700;
        }
        .promo-tier-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
          gap: 12px;
        }
        .promo-tier-card {
          background: #ffffff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          padding: 14px 16px;
          text-align: left;
          cursor: pointer;
          transition: border-color 0.15s;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 10px;
        }
        .promo-tier-card:hover {
          border-color: #D32F2F;
        }
        .report-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
          margin-bottom: 14px;
        }
        .report-kpi-card {
          background: #ffffff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          padding: 12px 14px;
          text-align: left;
          cursor: pointer;
          transition: border-color 0.12s;
        }
        .report-kpi-card:hover {
          border-color: #D32F2F;
        }
        @media (max-width: 960px) {
          .pr-sidebar-layout {
            grid-template-columns: 1fr;
          }
          .report-kpi-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
        @media (max-width: 520px) {
          .report-kpi-grid {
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

      <div className="pr-sidebar-layout">
        <aside className="card" style={{ padding: '12px' }}>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 700,
              color: '#D32F2F',
              textTransform: 'uppercase',
              padding: '4px 8px 8px 8px',
              borderBottom: '1px solid #e5e7eb',
              marginBottom: '8px',
            }}
          >
            Nhóm khuyến mãi
          </div>

          <button
            type="button"
            className={`pr-side-item ${!selectedPromoGroupId && !isSearchMode ? 'active' : ''}`}
            onClick={() => {
              setSelectedPromoGroupId('');
              setPromoSearch('');
            }}
          >
            <span>Tất cả nhóm KM</span>
            <span style={{ fontSize: '11.5px', color: '#6b7280' }}>{normalizedPromos.length}</span>
          </button>

          {promoGroups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`pr-side-item ${selectedPromoGroupId === g.id ? 'active' : ''}`}
              onClick={() => {
                setPromoSearch('');
                setSelectedPromoGroupId(selectedPromoGroupId === g.id ? '' : g.id);
              }}
            >
              <span>{g.title}</span>
              <span style={{ fontSize: '11.5px', color: '#6b7280' }}>{g.items.length}</span>
            </button>
          ))}

          <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280', padding: '0 8px 6px 8px' }}>
              Báo cáo thống kê
            </div>
            {REPORT_TABS.map((rt) => (
              <button
                key={rt.id}
                type="button"
                className={`pr-side-item ${reportTab === rt.id ? 'active' : ''}`}
                style={{ padding: '5px 8px', fontSize: '12px' }}
                onClick={() => setReportTab(rt.id)}
              >
                <span>{rt.title}</span>
              </button>
            ))}
          </div>
        </aside>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
              <h3 style={{ color: '#D32F2F', margin: 0 }}>Chương trình khuyến mãi</h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  value={promoSearch}
                  onChange={(e) => setPromoSearch(e.target.value)}
                  placeholder="Tìm mã KM, tên CTKM hoặc SP..."
                  style={{ minWidth: '195px', fontSize: '13px', padding: '6px 9px' }}
                />
                <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={() => setShowCreatePromoModal(true)}>
                  + Tạo CTKM
                </button>
              </div>
            </div>

            <div className="wm-query-chips" style={{ marginBottom: '10px', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#6b7280', marginRight: '2px' }}>
                Lọc nhanh:
              </span>
              <button
                type="button"
                className={`wm-query-chip ${promoSubTab === 'ALL' ? 'active' : ''}`}
                onClick={() => setPromoSubTab('ALL')}
              >
                Tất cả
              </button>
              <button
                type="button"
                className={`wm-query-chip ${promoSubTab === 'ACTIVE' ? 'active' : ''}`}
                onClick={() => setPromoSubTab((t) => (t === 'ACTIVE' ? 'ALL' : 'ACTIVE'))}
              >
                Đang diễn ra
              </button>
              <button
                type="button"
                className={`wm-query-chip ${promoSubTab === 'PERCENT' ? 'active' : ''}`}
                onClick={() => setPromoSubTab((t) => (t === 'PERCENT' ? 'ALL' : 'PERCENT'))}
              >
                Giảm theo %
              </button>
            </div>

            <BreadcrumbBar
              items={breadcrumbItems}
              onBack={() => {
                if (isSearchMode) setPromoSearch('');
                else if (selectedPromoGroupId) setSelectedPromoGroupId('');
              }}
            />

            {loading && normalizedPromos.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#6b7280' }}>
                Đang tải danh sách khuyến mãi...
              </div>
            ) : !showPromoTable ? (
              <div>
                <SectionHeader
                  title="Nhóm chương trình khuyến mãi"
                  description="Chọn nhóm để xem danh sách chương trình khuyến mãi"
                  badge={`${normalizedPromos.length} chương trình`}
                />
                <div className="promo-tier-grid">
                  {promoGroups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      className="promo-tier-card"
                      onClick={() => setSelectedPromoGroupId(g.id)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div style={{ fontWeight: 700, fontSize: '14.5px', color: '#111827' }}>{g.title}</div>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: '#D32F2F', whiteSpace: 'nowrap' }}>Xem chi tiết</span>
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#374151', borderTop: '1px solid #f3f4f6', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span>Chương trình: <b>{g.items.length}</b></span>
                        <span>SP áp dụng: <b>{g.productCount}</b></span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <SectionHeader
                  title={activePromoGroup ? activePromoGroup.title : 'Kết quả tìm kiếm khuyến mãi'}
                  description="Bấm vào từng chương trình để xem chi tiết và danh sách sản phẩm áp dụng"
                  badge={`${filteredPromos.length} CTKM`}
                />
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Mã KM</th>
                        <th>Tên chương trình</th>
                        <th>Hình thức / Mức giảm</th>
                        <th>Đối tượng</th>
                        <th>SP áp dụng</th>
                        <th>Trạng thái</th>
                        <th>Chi tiết</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPromos.length === 0 ? (
                        <tr>
                          <td colSpan={7} style={{ textAlign: 'center', color: '#6b7280' }}>
                            Không có chương trình khuyến mãi nào phù hợp.
                          </td>
                        </tr>
                      ) : (
                        filteredPromos.map((km, idx) => (
                          <tr
                            key={`${km.MaKM}-${idx}`}
                            style={{ cursor: 'pointer' }}
                            onClick={() => setActivePromo(km)}
                          >
                            <td><b>{km.MaKM}</b></td>
                            <td><b>{km.TenCTKM}</b></td>
                            <td>
                              {km.HinhThucKM} (<b>{km.MucGiamGia}</b>)
                            </td>
                            <td>{km.DoiTuongApDung}</td>
                            <td>
                              <div style={{ fontSize: '12px', maxWidth: '220px' }}>
                                {km.DanhSachSP || `${km.SoSPApDung} SP`}
                              </div>
                            </td>
                            <td>
                              <span className={km.TrangThai.toLowerCase().includes('đang') ? 'badge-ok' : 'badge-warning'}>
                                {km.TrangThai || 'Đang áp dụng'}
                              </span>
                            </td>
                            <td onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                className="btn-outline"
                                style={{ padding: '4px 10px', fontSize: '12px' }}
                                onClick={() => setActivePromo(km)}
                              >
                                Chi tiết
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
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <h3 style={{ color: '#D32F2F', margin: 0 }}>Báo cáo thống kê</h3>
              <button
                type="button"
                className="btn-red"
                style={{ padding: '7px 13px', fontSize: '12.5px', whiteSpace: 'nowrap' }}
                onClick={handleExportReportCsv}
              >
                Xuất báo cáo (.CSV)
              </button>
            </div>

            <div className="report-kpi-grid">
              <button
                type="button"
                className="report-kpi-card"
                style={{ borderColor: reportTab === 'REVENUE_BY_DAY' ? '#D32F2F' : '#e5e7eb' }}
                onClick={() => setReportTab('REVENUE_BY_DAY')}
              >
                <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Tổng doanh thu</div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#D32F2F', marginTop: '4px' }}>
                  {totalRevenue.toLocaleString()}đ
                </div>
                <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '4px' }}>Theo ngày</div>
              </button>

              <button
                type="button"
                className="report-kpi-card"
                style={{ borderColor: reportTab === 'REVENUE_BY_SHIFT' ? '#D32F2F' : '#e5e7eb' }}
                onClick={() => setReportTab('REVENUE_BY_SHIFT')}
              >
                <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Tổng số hóa đơn</div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#111827', marginTop: '4px' }}>
                  {totalInvoices}
                </div>
                <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '4px' }}>Theo ca làm việc</div>
              </button>

              <button
                type="button"
                className="report-kpi-card"
                style={{ borderColor: reportTab === 'INVENTORY_VALUE' ? '#D32F2F' : '#e5e7eb' }}
                onClick={() => setReportTab('INVENTORY_VALUE')}
              >
                <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Giá trị tồn kho</div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#D32F2F', marginTop: '4px' }}>
                  {totalInventoryValue.toLocaleString()}đ
                </div>
                <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '4px' }}>
                  {totalInventoryQty.toLocaleString()} SP · Giảm giá: {totalDiscount.toLocaleString()}đ
                </div>
              </button>

              <div
                className="report-kpi-card"
                onClick={() => onNavigateInvoices && onNavigateInvoices({})}
              >
                <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Hàng cận date (0–3 ngày)</div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#111827', marginTop: '4px' }}>
                  {nearDateCount}
                </div>
                <div style={{ fontSize: '12px', color: '#b91c1c', marginTop: '4px' }}>
                  Quá hạn: <b>{expiredCount} SP</b>
                </div>
              </div>
            </div>

            <div className="wm-query-chips" style={{ marginBottom: '12px' }}>
              {REPORT_TABS.map((rt) => (
                <button
                  key={rt.id}
                  type="button"
                  className={`wm-query-chip ${reportTab === rt.id ? 'active' : ''}`}
                  onClick={() => setReportTab(rt.id)}
                >
                  {rt.title}
                </button>
              ))}
            </div>

            {reportTab === 'REVENUE_BY_DAY' && (
              <div>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '10px' }}>
                  <div>
                    <label htmlFor="rep-from">Từ ngày</label>
                    <input id="rep-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="rep-to">Đến ngày</label>
                    <input id="rep-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                  </div>
                  {(fromDate || toDate) && (
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => {
                        setFromDate('');
                        setToDate('');
                      }}
                    >
                      Xóa lọc ngày
                    </button>
                  )}
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Ngày</th>
                        <th>Số hóa đơn</th>
                        <th>Tổng doanh thu</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dailyRows.length === 0 ? (
                        <tr>
                          <td colSpan={3} style={{ textAlign: 'center', color: '#6b7280' }}>
                            Chưa có dữ liệu doanh thu theo ngày.
                          </td>
                        </tr>
                      ) : (
                        dailyRows.map((d, idx) => (
                          <tr key={`${pick(d, 'Ngay', 'ngay') ?? 'day'}-${idx}`}>
                            <td><b>{pick(d, 'Ngay', 'ngay')}</b></td>
                            <td>{Number(pick(d, 'SoHoaDon', 'sohoadon') ?? 0)}</td>
                            <td><b style={{ color: '#D32F2F' }}>{Number(pick(d, 'DoanhThu', 'doanhthu') ?? 0).toLocaleString()}đ</b></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {reportTab === 'REVENUE_BY_SHIFT' && (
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
                    {shiftRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', color: '#6b7280' }}>
                          Chưa có dữ liệu ca làm việc.
                        </td>
                      </tr>
                    ) : (
                      shiftRows.map((ca, idx) => (
                        <tr key={`${pick(ca, 'MaCa', 'maca') ?? 'ca'}-${idx}`}>
                          <td><b>{pick(ca, 'MaCa', 'maca')}</b></td>
                          <td>{pick(ca, 'TenCa', 'tenca')}</td>
                          <td>{pick(ca, 'TenNhanVien', 'tennhanvien') || pick(ca, 'MaNV', 'manv')}</td>
                          <td>{Number(pick(ca, 'TienKetDauCa', 'tienketdauca') ?? 0).toLocaleString()}đ</td>
                          <td><b style={{ color: '#D32F2F' }}>{Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0).toLocaleString()}đ</b></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {reportTab === 'TOP_PRODUCTS' && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Mã SP</th>
                      <th>Tên sản phẩm</th>
                      <th>Số lượng bán</th>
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
                      topProducts.map((sp, idx) => (
                        <tr key={`${pick(sp, 'MaSP', 'masp') ?? 'sp'}-${idx}`}>
                          <td><b>{pick(sp, 'MaSP', 'masp')}</b></td>
                          <td><b>{pick(sp, 'TenSP', 'tensp')}</b></td>
                          <td>{Number(pick(sp, 'SoLuongBan', 'soluongban') ?? 0)}</td>
                          <td><b style={{ color: '#D32F2F' }}>{Number(pick(sp, 'DoanhThu', 'doanhthu') ?? 0).toLocaleString()}đ</b></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {reportTab === 'INVENTORY_VALUE' && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Sản phẩm</th>
                      <th>Đơn giá nhập</th>
                      <th>Tồn kho</th>
                      <th>Giá trị tồn kho</th>
                    </tr>
                  </thead>
                  <tbody>
                    {normalizedProducts.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', color: '#6b7280' }}>
                          Chưa có dữ liệu tồn kho.
                        </td>
                      </tr>
                    ) : (
                      <>
                        {normalizedProducts.map((p) => (
                          <tr key={p.MaSP}>
                            <td>
                              <b>{p.TenSP}</b>
                              <div style={{ fontSize: '11.5px', color: '#6b7280' }}>
                                {p.MaSP} · {p.TenLoai || 'Chưa phân loại'}
                              </div>
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>{p.GiaNhap.toLocaleString()}đ</td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <b>{p.SoLuongTonKho.toLocaleString()}</b> {p.DonVi}
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <b style={{ color: '#D32F2F' }}>{p.GiaTriTonKho.toLocaleString()}đ</b>
                            </td>
                          </tr>
                        ))}
                        <tr style={{ background: '#FFF5F5' }}>
                          <td colSpan={2}><b>Tổng cộng ({normalizedProducts.length} mặt hàng)</b></td>
                          <td style={{ whiteSpace: 'nowrap' }}><b>{totalInventoryQty.toLocaleString()}</b></td>
                          <td style={{ whiteSpace: 'nowrap' }}><b style={{ color: '#B71C1C' }}>{totalInventoryValue.toLocaleString()}đ</b></td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* BẢNG TỔNG HỢP TỒN KHO & GIÁ TRỊ TỒN KHO TÓM TẮT (KIỂU SAPO) */}
            {reportTab !== 'INVENTORY_VALUE' && (
              <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #E5E7EB' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                  <b style={{ fontSize: '14px', color: '#111827' }}>Tổng hợp tồn kho &amp; giá trị tồn kho</b>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ padding: '4px 10px', fontSize: '12px' }}
                    onClick={() => setReportTab('INVENTORY_VALUE')}
                  >
                    Xem toàn bộ ({normalizedProducts.length} SP)
                  </button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Sản phẩm</th>
                        <th>Tồn kho</th>
                        <th>Giá trị tồn kho</th>
                      </tr>
                    </thead>
                    <tbody>
                      {normalizedProducts.slice(0, 6).map((p) => (
                        <tr key={p.MaSP}>
                          <td>
                            <b>{p.TenSP}</b>{' '}
                            <span style={{ fontSize: '11.5px', color: '#6B7280' }}>({p.GiaNhap.toLocaleString()}đ)</span>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>{p.SoLuongTonKho} {p.DonVi}</td>
                          <td style={{ whiteSpace: 'nowrap' }}><b style={{ color: '#D32F2F' }}>{p.GiaTriTonKho.toLocaleString()}đ</b></td>
                        </tr>
                      ))}
                      <tr style={{ background: '#FFF5F5' }}>
                        <td><b>Tổng giá trị tồn kho hiện tại</b></td>
                        <td style={{ whiteSpace: 'nowrap' }}><b>{totalInventoryQty.toLocaleString()}</b></td>
                        <td style={{ whiteSpace: 'nowrap' }}><b style={{ color: '#B71C1C' }}>{totalInventoryValue.toLocaleString()}đ</b></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {activePromo && (
        <DetailModal
          title={`${activePromo.MaKM} — ${activePromo.TenCTKM}`}
          subtitle={activePromo.GroupTitle}
          width="540px"
          onClose={() => setActivePromo(null)}
        >
          <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '14px', fontSize: '14px', lineHeight: 1.8 }}>
            <div>Mã chương trình: <b>{activePromo.MaKM}</b></div>
            <div>Tên chương trình: <b>{activePromo.TenCTKM}</b></div>
            <div>Hình thức: <b>{activePromo.HinhThucKM}</b> · Mức giảm: <b>{activePromo.MucGiamGia}</b></div>
            <div>Đối tượng áp dụng: <b>{activePromo.DoiTuongApDung}</b></div>
            <div>
              Thời gian hiệu lực: <b>{activePromo.NgayBD || '-'}</b> đến <b>{activePromo.NgayKT || '-'}</b>
            </div>
            <div>Trạng thái: <b>{activePromo.TrangThai || 'Đang áp dụng'}</b></div>
            <div>Sản phẩm áp dụng: <b>{activePromo.DanhSachSP || `${activePromo.SoSPApDung} sản phẩm`}</b></div>
          </div>
        </DetailModal>
      )}

      {showCreatePromoModal && (
        <DetailModal title="Tạo chương trình khuyến mãi mới" width="540px" onClose={() => setShowCreatePromoModal(false)}>
          <form onSubmit={handleCreatePromo} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label htmlFor="km-makm">Mã KM</label>
                <input id="km-makm" value={maKM} onChange={(e) => setMaKM(e.target.value)} placeholder="VD: KM10" required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="km-ten">Tên chương trình</label>
                <input id="km-ten" value={tenCTKM} onChange={(e) => setTenCTKM(e.target.value)} placeholder="Tên CTKM" required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="km-hinhthuc">Hình thức KM</label>
                <select id="km-hinhthuc" value={hinhThucKM} onChange={(e) => setHinhThucKM(e.target.value)} style={{ width: '100%' }}>
                  <option value="Giảm %">Giảm %</option>
                  <option value="Giảm tiền">Giảm tiền</option>
                  <option value="Mua 1 tặng 1">Mua 1 tặng 1</option>
                  <option value="Tích điểm">Tích điểm</option>
                </select>
              </div>
              <div>
                <label htmlFor="km-muc">Mức giảm giá</label>
                <input id="km-muc" type="number" min="0" value={mucGiamGia} onChange={(e) => setMucGiamGia(e.target.value)} required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="km-doituong">Đối tượng áp dụng</label>
                <select id="km-doituong" value={doiTuongApDung} onChange={(e) => setDoiTuongApDung(e.target.value)} style={{ width: '100%' }}>
                  <option value="Hội viên">Hội viên</option>
                  <option value="Tất cả">Tất cả</option>
                </select>
              </div>
              <div>
                <label htmlFor="km-sp">Sản phẩm áp dụng (tùy chọn)</label>
                <select id="km-sp" value={selectedMaSP} onChange={(e) => setSelectedMaSP(e.target.value)} style={{ width: '100%' }}>
                  <option value="">-- Không gán SP cụ thể --</option>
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
                <label htmlFor="km-bd">Ngày bắt đầu</label>
                <input id="km-bd" type="date" value={ngayBD} onChange={(e) => setNgayBD(e.target.value)} required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="km-kt">Ngày kết thúc</label>
                <input id="km-kt" type="date" value={ngayKT} onChange={(e) => setNgayKT(e.target.value)} required style={{ width: '100%' }} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowCreatePromoModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={savingPromo}>
                {savingPromo ? 'Đang lưu...' : 'Lưu chương trình'}
              </button>
            </div>
          </form>
        </DetailModal>
      )}
    </div>
  );
}