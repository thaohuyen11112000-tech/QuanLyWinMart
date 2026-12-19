import { useMemo, useState } from 'react';
import { DetailModal } from '../components/HierarchyUi.jsx';
import StaffShiftPage from './StaffShiftPage.jsx';
import { formatDateVN, matchesAccentInsensitive } from '../utils/winmartHelpers.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

export default function StaffStoreView({
  staffInfo,
  products = [],
  promotions = [],
  onReload,
  onSwitchToCustomer,
  onLogout,
  onOpenProductModal,
  onOpenRestockModal,
  onOpenEditModal,
  onCloseShift,
}) {
  const [activeTab, setActiveTab] = useState('POS'); // 'POS' | 'STAFF'
  const [viewMode, setViewMode] = useState('TABLE'); // 'TABLE' | 'SHELF'
  const [kpiFilter, setKpiFilter] = useState('ALL'); // 'ALL' | 'LOW_STOCK' | 'EXPIRING' | 'PROMO'
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('DEFAULT');

  const [posCart, setPosCart] = useState([]);
  const [memberPhone, setMemberPhone] = useState('');
  const [showCartModal, setShowCartModal] = useState(false);
  const [detailProduct, setDetailProduct] = useState(null);

  const promoProductSet = useMemo(() => {
    const set = new Set();
    promotions.forEach((row) => {
      const code = String(pick(row, 'MaSP', 'masp') ?? '').trim();
      if (code) set.add(code);
    });
    return set;
  }, [promotions]);

  const normalizedProducts = useMemo(() => {
    return products.map((p) => {
      const maSP = String(pick(p, 'MaSP', 'masp') ?? '');
      const tenSP = String(pick(p, 'TenSP', 'tensp') ?? '');
      const tenLoai = String(pick(p, 'TenLoai', 'tenloai') ?? 'Khác');
      const giaNhap = Number(pick(p, 'GiaNhap', 'gianhap') ?? 0);
      const giaBan = Number(pick(p, 'GiaBan', 'giaban') ?? 0);
      const tonKho = Number(pick(p, 'SoLuongTonKho', 'soluongtonkho') ?? 0);
      const donVi = String(pick(p, 'DonVi', 'donvi') ?? 'Sản phẩm');
      const hsd = String(pick(p, 'HanSuDung', 'hansudung') ?? '');
      const daysLeft = Number(pick(p, 'SoNgayConLai', 'songayconlai') ?? 999);
      const isPromo = promoProductSet.has(maSP);
      const isLowStock = tonKho <= 20;
      const isExpiring = daysLeft <= 3;

      return {
        raw: p,
        MaSP: maSP,
        TenSP: tenSP,
        TenLoai: tenLoai,
        GiaNhap: giaNhap,
        GiaBan: giaBan,
        TonKho: tonKho,
        DonVi: donVi,
        HanSuDung: hsd,
        DaysLeft: daysLeft,
        IsPromo: isPromo,
        IsLowStock: isLowStock,
        IsExpiring: isExpiring,
      };
    });
  }, [products, promoProductSet]);

  const categories = useMemo(() => {
    const map = {};
    normalizedProducts.forEach((p) => {
      map[p.TenLoai] = (map[p.TenLoai] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => a[0].localeCompare(b[0], 'vi'));
  }, [normalizedProducts]);

  const stats = useMemo(() => {
    const lowStock = normalizedProducts.filter((p) => p.IsLowStock).length;
    const expiring = normalizedProducts.filter((p) => p.IsExpiring).length;
    const promoCount = normalizedProducts.filter((p) => p.IsPromo).length;
    const cartItems = posCart.reduce((s, x) => s + x.qty, 0);
    const cartTotal = posCart.reduce((s, x) => s + x.qty * x.GiaBan, 0);
    return {
      total: normalizedProducts.length,
      lowStock,
      expiring,
      promoCount,
      activePromoPrograms: new Set(promotions.map((r) => pick(r, 'MaKM', 'makm')).filter(Boolean)).size,
      cartItems,
      cartTotal,
    };
  }, [normalizedProducts, promotions, posCart]);

  const filteredProducts = useMemo(() => {
    const list = normalizedProducts.filter((p) => {
      if (selectedCategory !== 'ALL' && p.TenLoai !== selectedCategory) return false;
      if (kpiFilter === 'LOW_STOCK' && !p.IsLowStock) return false;
      if (kpiFilter === 'EXPIRING' && !p.IsExpiring) return false;
      if (kpiFilter === 'PROMO' && !p.IsPromo) return false;
      if (searchText.trim()) {
        return matchesAccentInsensitive(`${p.MaSP} ${p.TenSP} ${p.TenLoai}`, searchText);
      }
      return true;
    });

    if (sortBy === 'STOCK_ASC') return [...list].sort((a, b) => a.TonKho - b.TonKho);
    if (sortBy === 'EXP_ASC') return [...list].sort((a, b) => a.DaysLeft - b.DaysLeft);
    if (sortBy === 'PRICE_DESC') return [...list].sort((a, b) => b.GiaBan - a.GiaBan);
    return list;
  }, [normalizedProducts, selectedCategory, kpiFilter, searchText, sortBy]);

  const updatePosQty = (item, delta) => {
    setPosCart((prev) => {
      const idx = prev.findIndex((x) => x.MaSP === item.MaSP);
      if (idx >= 0) {
        const nextQty = Math.min(Math.max(1, item.TonKho), prev[idx].qty + delta);
        if (nextQty <= 0) return prev.filter((x) => x.MaSP !== item.MaSP);
        const next = [...prev];
        next[idx] = { ...next[idx], qty: nextQty };
        return next;
      }
      if (delta <= 0 || item.TonKho <= 0) return prev;
      return [...prev, { ...item, qty: 1 }];
    });
  };

  const getQty = (maSP) => posCart.find((x) => x.MaSP === maSP)?.qty || 0;

  return (
    <div className="wm-staff-root">
      <style>{`
        .wm-staff-root {
          min-height: 100vh;
          background: #F4F6F8;
          color: #1F2937;
          display: flex;
          flex-direction: column;
        }
        .wm-staff-wrap {
          max-width: 1280px;
          width: 100%;
          margin: 0 auto;
          padding: 0 16px;
        }
        .wm-staff-status {
          background: #FFFFFF;
          border-bottom: 1px solid #FECACA;
          padding: 7px 0;
          font-size: 12.5px;
        }
        .wm-staff-topbar {
          background: linear-gradient(90deg, #B71C1C 0%, #D32F2F 55%, #E53935 100%);
          color: #FFFFFF;
          padding: 10px 0;
          position: sticky;
          top: 0;
          z-index: 850;
        }
        .wm-staff-subnav {
          background: #FFFFFF;
          border-bottom: 1px solid #E5E7EB;
        }
        .wm-staff-tab {
          background: transparent;
          border: none;
          border-bottom: 2px solid transparent;
          padding: 11px 4px;
          font-size: 13px;
          font-weight: 700;
          color: #374151;
          cursor: pointer;
        }
        .wm-staff-tab.active {
          color: #D32F2F;
          border-bottom-color: #D32F2F;
        }
        .wm-staff-kpi-strip {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 10px;
          margin-top: 14px;
        }
        .wm-staff-kpi {
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 10px;
          padding: 12px 14px;
          text-align: left;
          cursor: pointer;
        }
        .wm-staff-kpi.active {
          background: #FFF5F5;
          border-color: #D32F2F;
        }
        .wm-staff-main-grid {
          display: grid;
          grid-template-columns: 230px minmax(0, 1fr);
          gap: 14px;
          align-items: start;
          margin-top: 14px;
        }
        .wm-staff-panel {
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 12px;
          padding: 16px;
        }
        .wm-staff-badge {
          display: inline-block;
          white-space: nowrap;
          font-size: 11px;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 999px;
        }
        .wm-staff-badge-ok {
          background: #FEF2F2;
          color: #B71C1C;
          border: 1px solid #FECACA;
        }
        .wm-staff-badge-warn {
          background: #FFF7ED;
          color: #9A3412;
          border: 1px solid #FED7AA;
        }
        .wm-staff-actions {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: nowrap;
        }
        .wm-staff-mini-btn {
          white-space: nowrap;
          background: #FFFFFF;
          border: 1px solid #D1D5DB;
          color: #1F2937;
          border-radius: 7px;
          padding: 5px 9px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }
        .wm-staff-mini-btn:hover {
          border-color: #D32F2F;
          color: #D32F2F;
          background: #FFF5F5;
        }
        .wm-staff-shelf-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }
        @media (max-width: 1080px) {
          .wm-staff-kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .wm-staff-shelf-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 860px) {
          .wm-staff-main-grid { grid-template-columns: 1fr; }
        }
      `}</style>

      <div className="wm-staff-status">
        <div className="wm-staff-wrap" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ background: '#D32F2F', color: '#FFFFFF', fontWeight: 800, padding: '2px 8px', borderRadius: '6px', fontSize: '11px' }}>
              CHE DO NHAN VIEN
            </span>
            <span>
              Đang thao tác nội bộ: <b>{staffInfo?.HoTen || 'Nhân viên cửa hàng'}</b>
              {staffInfo?.ChucVu ? ` · ${staffInfo.ChucVu}` : ''}
              {staffInfo?.MaNV ? ` (${staffInfo.MaNV})` : ''}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {typeof onSwitchToCustomer === 'function' && (
              <button type="button" className="wm-staff-mini-btn" onClick={onSwitchToCustomer}>
                Xem giao diện khách hàng
              </button>
            )}
            {typeof onLogout === 'function' && (
              <button type="button" className="btn-red" style={{ padding: '5px 12px', fontSize: '12px' }} onClick={onLogout}>
                Đăng xuất
              </button>
            )}
          </div>
        </div>
      </div>

      <header className="wm-staff-topbar">
        <div className="wm-staff-wrap" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ background: '#FFFFFF', color: '#D32F2F', fontWeight: 900, padding: '6px 10px', borderRadius: '8px' }}>
              WinMart
            </span>
            <div>
              <div style={{ fontWeight: 800, fontSize: '14px', lineHeight: 1.15 }}>WINMART POS &amp; STORE</div>
              <div style={{ fontSize: '11px', opacity: 0.92 }}>Quản lý nội bộ &amp; Bán hàng tại quầy</div>
            </div>
          </div>

          <div style={{ flex: '1 1 280px', display: 'flex', alignItems: 'center', background: '#FFFFFF', borderRadius: '999px', padding: '4px 6px 4px 14px', gap: '8px' }}>
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm mã SP, tên sản phẩm, danh mục..."
              style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', fontSize: '13px', color: '#1F2937' }}
            />
            {searchText && (
              <button type="button" className="wm-staff-mini-btn" style={{ border: 'none' }} onClick={() => setSearchText('')}>
                Xóa
              </button>
            )}
            {typeof onReload === 'function' && (
              <button type="button" className="wm-staff-mini-btn" onClick={onReload}>
                Làm mới
              </button>
            )}
          </div>

          <button
            type="button"
            style={{ background: '#FFFFFF', color: '#D32F2F', border: 'none', borderRadius: '8px', padding: '8px 14px', fontWeight: 800, fontSize: '12.5px', cursor: 'pointer' }}
            onClick={() => setShowCartModal(true)}
          >
            Giỏ hàng ({stats.cartItems})
          </button>
        </div>
      </header>

      <nav className="wm-staff-subnav">
        <div className="wm-staff-wrap" style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
          <button type="button" className={`wm-staff-tab ${activeTab === 'POS' ? 'active' : ''}`} onClick={() => setActiveTab('POS')}>
            Bán hàng &amp; Kho
          </button>
          <button type="button" className={`wm-staff-tab ${activeTab === 'STAFF' ? 'active' : ''}`} onClick={() => setActiveTab('STAFF')}>
            Nhân sự &amp; Phân ca
          </button>
        </div>
      </nav>

      <main className="wm-staff-wrap" style={{ flex: 1, paddingBottom: '28px' }}>
        {activeTab === 'STAFF' ? (
          <div style={{ marginTop: '14px' }}>
            <StaffShiftPage intent={{}} />
          </div>
        ) : (
          <>
            <section className="wm-staff-kpi-strip">
              {[
                { id: 'ALL', label: 'TỔNG SẢN PHẨM', val: `${stats.total}`, sub: 'Danh mục tại quầy' },
                { id: 'LOW_STOCK', label: 'SẮP HẾT HÀNG', val: `${stats.lowStock}`, sub: 'Tồn kho <= 20' },
                { id: 'EXPIRING', label: 'SẮP HẾT HẠN', val: `${stats.expiring}`, sub: 'Còn <= 3 ngày' },
                { id: 'PROMO', label: 'KHUYẾN MÃI', val: `${stats.activePromoPrograms} CT`, sub: `${stats.promoCount} sản phẩm` },
                { id: 'CART', label: 'GIỎ CHỜ XỬ LÝ', val: `${stats.cartItems} món`, sub: `${stats.cartTotal.toLocaleString()}đ` },
              ].map((kpi) => (
                <button
                  key={kpi.id}
                  type="button"
                  className={`wm-staff-kpi ${kpiFilter === kpi.id ? 'active' : ''}`}
                  onClick={() => {
                    if (kpi.id === 'CART') return setShowCartModal(true);
                    setKpiFilter(kpi.id);
                  }}
                >
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280' }}>{kpi.label}</div>
                  <div style={{ fontSize: '20px', fontWeight: 900, color: '#D32F2F', marginTop: '4px' }}>{kpi.val}</div>
                  <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '2px' }}>{kpi.sub}</div>
                </button>
              ))}
            </section>

            <div className="wm-staff-main-grid">
              <aside className="wm-staff-panel" style={{ padding: '12px' }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#B71C1C', paddingBottom: '8px', borderBottom: '1px solid #FECACA', marginBottom: '8px' }}>
                  DANH MỤC NỘI BỘ
                </div>
                <button
                  type="button"
                  className="wm-staff-mini-btn"
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    marginBottom: '4px',
                    background: selectedCategory === 'ALL' ? '#FFF5F5' : '#FFFFFF',
                    borderColor: selectedCategory === 'ALL' ? '#D32F2F' : '#E5E7EB',
                    color: selectedCategory === 'ALL' ? '#D32F2F' : '#1F2937',
                  }}
                  onClick={() => setSelectedCategory('ALL')}
                >
                  Tất cả ({normalizedProducts.length})
                </button>
                {categories.map(([cat, count]) => (
                  <button
                    key={cat}
                    type="button"
                    className="wm-staff-mini-btn"
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      marginBottom: '4px',
                      background: selectedCategory === cat ? '#FFF5F5' : '#FFFFFF',
                      borderColor: selectedCategory === cat ? '#D32F2F' : '#E5E7EB',
                      color: selectedCategory === cat ? '#D32F2F' : '#1F2937',
                    }}
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {cat} ({count})
                  </button>
                ))}
              </aside>

              <section className="wm-staff-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: '#B71C1C' }}>
                      Quản lý hàng hóa &amp; POS ({filteredProducts.length})
                    </h2>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    {typeof onCloseShift === 'function' && (
                      <button type="button" className="wm-staff-mini-btn" onClick={onCloseShift}>
                        Chốt ca thu ngân
                      </button>
                    )}
                    <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={() => setShowCartModal(true)}>
                      Giỏ hàng &amp; Thanh toán ({stats.cartItems})
                    </button>
                    <button type="button" className={viewMode === 'TABLE' ? 'btn-red' : 'wm-staff-mini-btn'} style={{ padding: '6px 10px', fontSize: '12px' }} onClick={() => setViewMode('TABLE')}>
                      Bảng chi tiết
                    </button>
                    <button type="button" className={viewMode === 'SHELF' ? 'btn-red' : 'wm-staff-mini-btn'} style={{ padding: '6px 10px', fontSize: '12px' }} onClick={() => setViewMode('SHELF')}>
                      Kệ sản phẩm
                    </button>
                    <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={{ fontSize: '12.5px', padding: '5px 8px', borderRadius: '7px' }}>
                      <option value="DEFAULT">Sắp xếp: Mặc định</option>
                      <option value="STOCK_ASC">Tồn kho tăng dần</option>
                      <option value="EXP_ASC">Hạn dùng gần nhất</option>
                      <option value="PRICE_DESC">Giá bán cao đến thấp</option>
                    </select>
                  </div>
                </div>

                {viewMode === 'TABLE' ? (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Mã &amp; Tên sản phẩm</th>
                          <th>Giá nhập</th>
                          <th>Giá bán</th>
                          <th>Tồn kho</th>
                          <th>Hạn sử dụng</th>
                          <th>Trạng thái</th>
                          <th>Bán tại quầy</th>
                          <th>Thao tác nhanh</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredProducts.length === 0 ? (
                          <tr>
                            <td colSpan={8} style={{ textAlign: 'center', color: '#6B7280' }}>
                              Không có sản phẩm phù hợp bộ lọc.
                            </td>
                          </tr>
                        ) : (
                          filteredProducts.map((sp) => {
                            const qty = getQty(sp.MaSP);
                            return (
                              <tr key={sp.MaSP}>
                                <td>
                                  <b>{sp.MaSP}</b> {sp.TenSP}
                                  <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{sp.TenLoai}</div>
                                </td>
                                <td>{sp.GiaNhap.toLocaleString()}đ</td>
                                <td><b style={{ color: '#D32F2F' }}>{sp.GiaBan.toLocaleString()}đ</b> / {sp.DonVi}</td>
                                <td><b>{sp.TonKho}</b> {sp.DonVi}</td>
                                <td>
                                  {sp.HanSuDung ? formatDateVN(sp.HanSuDung) : '-'}
                                  {sp.DaysLeft < 999 && (
                                    <div style={{ fontSize: '11px', color: '#6B7280' }}>Còn {sp.DaysLeft} ngày</div>
                                  )}
                                </td>
                                <td>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <span className={`wm-staff-badge ${sp.TonKho > 0 ? 'wm-staff-badge-ok' : 'wm-staff-badge-warn'}`}>
                                      {sp.TonKho > 0 ? 'Đang bán' : 'Hết hàng'}
                                    </span>
                                    {sp.IsPromo && <span className="wm-staff-badge wm-staff-badge-ok">Đang KM</span>}
                                    {sp.IsExpiring && <span className="wm-staff-badge wm-staff-badge-warn">Cận date</span>}
                                  </div>
                                </td>
                                <td>
                                  {qty > 0 ? (
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                      <button type="button" className="wm-staff-mini-btn" onClick={() => updatePosQty(sp, -1)}>-</button>
                                      <b style={{ minWidth: '18px', textAlign: 'center' }}>{qty}</b>
                                      <button type="button" className="wm-staff-mini-btn" onClick={() => updatePosQty(sp, 1)}>+</button>
                                    </div>
                                  ) : (
                                    <button type="button" className="btn-red" style={{ padding: '5px 10px', fontSize: '12px' }} disabled={sp.TonKho <= 0} onClick={() => updatePosQty(sp, 1)}>
                                      + Giỏ
                                    </button>
                                  )}
                                </td>
                                <td>
                                  <div className="wm-staff-actions">
                                    <button type="button" className="wm-staff-mini-btn" onClick={() => setDetailProduct(sp)}>
                                      Xem chi tiết
                                    </button>
                                    {typeof onOpenEditModal === 'function' && (
                                      <button type="button" className="wm-staff-mini-btn" onClick={() => onOpenEditModal(sp.raw)}>
                                        Sửa
                                      </button>
                                    )}
                                    {typeof onOpenRestockModal === 'function' && (
                                      <button type="button" className="wm-staff-mini-btn" onClick={() => onOpenRestockModal(sp.raw)}>
                                        Nhập thêm
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="wm-staff-shelf-grid">
                    {filteredProducts.map((sp) => (
                      <article key={sp.MaSP} style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: '#FFFFFF' }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#B71C1C' }}>{sp.MaSP} · {sp.TenLoai}</div>
                        <div style={{ fontWeight: 700, fontSize: '13.5px', marginTop: '4px' }}>{sp.TenSP}</div>
                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#D32F2F', marginTop: '6px' }}>{sp.GiaBan.toLocaleString()}đ / {sp.DonVi}</div>
                        <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '4px' }}>
                          Nhập: {sp.GiaNhap.toLocaleString()}đ · Tồn: <b>{sp.TonKho}</b>
                        </div>
                        <div className="wm-staff-actions" style={{ marginTop: '10px' }}>
                          <button type="button" className="btn-red" style={{ padding: '5px 10px', fontSize: '12px', flex: 1 }} onClick={() => updatePosQty(sp, 1)}>
                            + Giỏ
                          </button>
                          <button type="button" className="wm-staff-mini-btn" onClick={() => setDetailProduct(sp)}>
                            Chi tiết
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </main>

      {detailProduct && (
        <DetailModal title={`${detailProduct.MaSP} — ${detailProduct.TenSP}`} subtitle={detailProduct.TenLoai} width="460px" onClose={() => setDetailProduct(null)}>
          <div style={{ fontSize: '13.5px', lineHeight: 1.8 }}>
            <div>Giá nhập: <b>{detailProduct.GiaNhap.toLocaleString()}đ</b></div>
            <div>Giá bán: <b style={{ color: '#D32F2F' }}>{detailProduct.GiaBan.toLocaleString()}đ</b> / {detailProduct.DonVi}</div>
            <div>Tồn kho: <b>{detailProduct.TonKho}</b> {detailProduct.DonVi}</div>
            <div>Hạn sử dụng: <b>{detailProduct.HanSuDung ? formatDateVN(detailProduct.HanSuDung) : '-'}</b></div>
          </div>
        </DetailModal>
      )}

      {showCartModal && (
        <DetailModal title={`Giỏ hàng POS (${stats.cartItems} món)`} subtitle={memberPhone ? `Hội viên: ${memberPhone}` : 'Khách lẻ tại quầy'} width="540px" onClose={() => setShowCartModal(false)}>
          <div style={{ marginBottom: '10px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>SĐT hội viên (tùy chọn)</label>
            <input value={memberPhone} onChange={(e) => setMemberPhone(e.target.value)} placeholder="Nhập SĐT hội viên" style={{ width: '100%' }} />
          </div>
          {posCart.length === 0 ? (
            <div style={{ color: '#6B7280', padding: '16px 0' }}>Chưa có sản phẩm nào trong giỏ POS.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {posCart.map((item) => (
                <div key={item.MaSP} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', borderBottom: '1px solid #F3F4F6', paddingBottom: '8px' }}>
                  <span><b>{item.TenSP}</b> x {item.qty}</span>
                  <b>{(item.qty * item.GiaBan).toLocaleString()}đ</b>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px', fontSize: '15px' }}>
                <b>Tạm tính</b>
                <b style={{ color: '#D32F2F' }}>{stats.cartTotal.toLocaleString()}đ</b>
              </div>
              {typeof onOpenProductModal === 'function' && (
                <button type="button" className="btn-red" onClick={() => { setShowCartModal(false); onOpenProductModal(posCart, memberPhone); }}>
                  Tiến hành thanh toán tại quầy
                </button>
              )}
            </div>
          )}
        </DetailModal>
      )}
    </div>
  );
}