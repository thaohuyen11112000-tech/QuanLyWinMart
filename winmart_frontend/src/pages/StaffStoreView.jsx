import { useEffect, useMemo, useState } from 'react';
import { DetailModal } from '../components/HierarchyUi.jsx';
import ProductInteractiveStage from '../components/ProductInteractiveStage.jsx';
import StaffShiftPage from './StaffShiftPage.jsx';
import { loadSharedCatalog, subscribeSharedCatalog } from '../utils/catalogSync.js';
import { FULL_CATALOG_PRODUCTS } from '../data/fullCatalog.js';
import {
  getLowStockThresholdForProduct,
  loadLowStockConfig,
  subscribeLowStockConfig,
} from '../utils/lowStockConfig.js';
import {
  WINX_UPDATED_EVENT,
  normalizePhone,
  loadWinxMembers,
  findOrCreateWinxMember,
  calculateWinxCheckout,
  commitWinxOrderTransaction,
} from '../data/winxMemberStore.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const resolveStaffImg = (raw) => {
  if (!raw) return '/images/products/default-product.png';
  const s = String(raw).trim();
  if (!s || s.startsWith('blob:')) return '/images/products/default-product.png';
  if (/^(https?:\/\/|data:image\/)/i.test(s)) return s;
  if (s.startsWith('/public/')) return s.replace(/^\/public/, '');
  if (s.startsWith('/')) return s;
  return `/images/products/${s}`;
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
  const [activeTab, setActiveTab] = useState('POS');
  const [viewMode, setViewMode] = useState('TABLE');
  const [kpiFilter, setKpiFilter] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('DEFAULT');

  const [syncedProducts, setSyncedProducts] = useState(() =>
    loadSharedCatalog(products.length > 0 ? products : FULL_CATALOG_PRODUCTS)
  );
  const [lowStockConfig, setLowStockConfig] = useState(() => loadLowStockConfig());
  const [stageCode, setStageCode] = useState('');

  useEffect(() => {
    setSyncedProducts(loadSharedCatalog(products.length > 0 ? products : FULL_CATALOG_PRODUCTS));
  }, [products]);

  useEffect(() => {
    const unsubCat = subscribeSharedCatalog((nextList) => setSyncedProducts(nextList));
    const unsubLow = subscribeLowStockConfig((cfg) => setLowStockConfig(cfg));
    return () => {
      unsubCat();
      unsubLow();
    };
  }, []);

  const [posCart, setPosCart] = useState([]);
  const [memberPhone, setMemberPhone] = useState('');
  const [showCartModal, setShowCartModal] = useState(false);
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [winxTick, setWinxTick] = useState(0);
  useEffect(() => {
    const onUpdate = () => setWinxTick((t) => t + 1);
    window.addEventListener(WINX_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(WINX_UPDATED_EVENT, onUpdate);
  }, []);

  const accountLabel =
    staffInfo?.HoTen ||
    staffInfo?.TenNhanVien ||
    staffInfo?.TenTK ||
    staffInfo?.MaNV ||
    'Tài khoản';

  const promoProductSet = useMemo(() => {
    const set = new Set();
    promotions.forEach((row) => {
      const code = String(pick(row, 'MaSP', 'masp') ?? '').trim();
      if (code) set.add(code);
    });
    return set;
  }, [promotions]);

  const normalizedProducts = useMemo(() => {
    const sourceList = syncedProducts.length > 0 ? syncedProducts : products;
    return sourceList.map((p) => {
      const maSP = String(pick(p, 'MaSP', 'masp') ?? '');
      const tenSP = String(pick(p, 'TenSP', 'tensp') ?? '');
      const tenLoai = String(pick(p, 'TenLoai', 'tenloai') ?? 'Khác');
      const giaNhap = Number(pick(p, 'GiaNhap', 'gianhap') ?? 0);
      const giaBan = Number(pick(p, 'GiaBan', 'giaban') ?? 0);
      const tonKho = Number(pick(p, 'SoLuongTonKho', 'soluongtonkho') ?? 0);
      const donVi = String(pick(p, 'DonVi', 'donvi') ?? 'Sản phẩm');
      const hsd = String(pick(p, 'HanSuDung', 'hansudung', 'HSD', 'hsd') ?? '');
      const daysLeft = Number(pick(p, 'SoNgayConLai', 'songayconlai') ?? 999);
      const hinhAnh = resolveStaffImg(pick(p, 'HinhAnh', 'hinhanh', 'imageUrl', 'image'));
      const nhomBaoQuan = String(pick(p, 'NhomBaoQuan', 'nhombaoquan') ?? '');
      const lowThreshold = getLowStockThresholdForProduct(
        { TenLoai: tenLoai, NhomBaoQuan: nhomBaoQuan },
        lowStockConfig
      );
      return {
        raw: p,
        MaSP: maSP,
        TenSP: tenSP,
        TenLoai: tenLoai,
        HinhAnh: hinhAnh,
        GiaNhap: giaNhap,
        GiaBan: giaBan,
        TonKho: tonKho,
        DonVi: donVi,
        HanSuDung: hsd,
        DaysLeft: daysLeft,
        IsPromo: promoProductSet.has(maSP),
        IsLowStock: tonKho <= lowThreshold,
        LowStockThreshold: lowThreshold,
        IsExpiring: daysLeft <= 3,
      };
    });
  }, [syncedProducts, products, promoProductSet, lowStockConfig]);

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

  const activeStageProduct = useMemo(() => {
    if (stageCode) {
      const hit = filteredProducts.find((p) => p.MaSP === stageCode) ||
        normalizedProducts.find((p) => p.MaSP === stageCode);
      if (hit) return hit;
    }
    return filteredProducts[0] || normalizedProducts[0] || null;
  }, [stageCode, filteredProducts, normalizedProducts]);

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

  const activePosMember = useMemo(() => {
    void winxTick;
    const clean = normalizePhone(memberPhone);
    if (clean.length < 9) return null;
    return loadWinxMembers().find((m) => normalizePhone(m.phone) === clean) || null;
  }, [memberPhone, winxTick]);

  const posWinxCalc = useMemo(() => {
    const enriched = posCart.map((item) => ({
      ...item,
      GiaHoiVien: item.raw?.GiaHoiVien ?? Math.max(1000, Math.round((item.GiaBan * 0.95) / 100) * 100),
      IsWinExclusive: Boolean(item.raw?.IsWinExclusive || /wineco|meatdeli/i.test(`${item.TenSP} ${item.TenLoai}`)),
    }));
    return calculateWinxCheckout({
      cart: enriched,
      member: activePosMember,
      useMemberPricing: true,
      pointsToRedeem: redeemPoints,
    });
  }, [posCart, activePosMember, redeemPoints]);

  return (
    <div className="wm-staff-root">
      <style>{`
        .wm-staff-root { min-height: 100vh; background: #F4F6F8; color: #1F2937; display: flex; flex-direction: column; }
        .wm-staff-wrap { max-width: 1280px; width: 100%; margin: 0 auto; padding: 0 16px; }
        .wm-staff-status { background: #FFFFFF; border-bottom: 1px solid #FECACA; padding: 7px 0; font-size: 12.5px; }
        .wm-staff-topbar { background: linear-gradient(90deg, #B71C1C 0%, #D32F2F 55%, #E53935 100%); color: #FFFFFF; padding: 10px 0; position: sticky; top: 0; z-index: 850; }
        .wm-staff-subnav { background: #FFFFFF; border-bottom: 1px solid #E5E7EB; }
        .wm-staff-tab { background: transparent; border: none; border-bottom: 2px solid transparent; padding: 11px 4px; font-size: 13px; font-weight: 700; color: #374151; cursor: pointer; }
        .wm-staff-tab.active { color: #D32F2F; border-bottom-color: #D32F2F; }
        .wm-staff-kpi-strip { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin-top: 14px; }
        .wm-staff-kpi { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px; padding: 12px 14px; text-align: left; cursor: pointer; }
        .wm-staff-kpi.active { background: #FFF5F5; border-color: #D32F2F; }
        .wm-staff-main-grid { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 14px; align-items: start; margin-top: 14px; }
        .wm-staff-panel { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; padding: 16px; }
        .wm-staff-stage-box { border: 1px solid #FECACA; background: #FFF5F5; border-radius: 12px; padding: 14px; margin-bottom: 14px; }
        .wm-staff-badge { display: inline-block; white-space: nowrap; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; }
        .wm-staff-badge-ok { background: #FEF2F2; color: #B71C1C; border: 1px solid #FECACA; }
        .wm-staff-badge-warn { background: #FFF7ED; color: #9A3412; border: 1px solid #FED7AA; }
        .wm-staff-actions { display: flex; align-items: center; gap: 6px; flex-wrap: nowrap; }
        .wm-staff-mini-btn { white-space: nowrap; background: #FFFFFF; border: 1px solid #D1D5DB; color: #1F2937; border-radius: 7px; padding: 5px 9px; font-size: 12px; font-weight: 600; cursor: pointer; }
        .wm-staff-mini-btn:hover { border-color: #D32F2F; color: #D32F2F; background: #FFF5F5; }
        .wm-staff-shelf-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
        .wm-staff-user-chip { display: inline-flex; align-items: center; gap: 8px; color: #FFFFFF; font-weight: 700; font-size: 13px; white-space: nowrap; }
        .wm-staff-user-avatar { width: 30px; height: 30px; border-radius: 999px; border: 2px solid #FFFFFF; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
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
            <span style={{ background: '#D32F2F', color: '#FFFFFF', fontWeight: 800, padding: '2px 8px', borderRadius: '6px', fontSize: '11px' }}>CHE DO NHAN VIEN</span>
            <span>
              Đang thao tác nội bộ: <b>{accountLabel}</b>
              {staffInfo?.ChucVu ? ` · ${staffInfo.ChucVu}` : ''}
              {staffInfo?.MaNV ? ` (${staffInfo.MaNV})` : ''}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {typeof onSwitchToCustomer === 'function' && (
              <button type="button" className="wm-staff-mini-btn" onClick={onSwitchToCustomer}>Xem giao diện khách hàng</button>
            )}
            {typeof onLogout === 'function' && (
              <button type="button" className="btn-red" style={{ padding: '5px 12px', fontSize: '12px' }} onClick={onLogout}>Đăng xuất</button>
            )}
          </div>
        </div>
      </div>

      <header className="wm-staff-topbar">
        <div className="wm-staff-wrap" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ background: '#FFFFFF', color: '#D32F2F', fontWeight: 900, padding: '6px 10px', borderRadius: '8px' }}>WinMart</span>
            <div>
              <div style={{ fontWeight: 800, fontSize: '14px', lineHeight: 1.15 }}>WINMART POS &amp; STORE</div>
              <div style={{ fontSize: '11px', opacity: 0.92 }}>Quản lý nội bộ &amp; Bán hàng tại quầy</div>
            </div>
          </div>

          <div style={{ flex: '1 1 280px', display: 'flex', alignItems: 'center', background: '#FFFFFF', borderRadius: '999px', padding: '4px 6px 4px 14px', gap: '8px' }}>
            <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Tìm mã SP, tên sản phẩm, danh mục..." style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', fontSize: '13px', color: '#1F2937' }} />
            {searchText && <button type="button" className="wm-staff-mini-btn" style={{ border: 'none' }} onClick={() => setSearchText('')}>Xóa</button>}
            {typeof onReload === 'function' && <button type="button" className="wm-staff-mini-btn" onClick={onReload}>Làm mới</button>}
          </div>

          <button
            type="button"
            style={{ background: '#FFFFFF', color: '#D32F2F', border: 'none', borderRadius: '8px', padding: '8px 14px', fontWeight: 800, fontSize: '12.5px', cursor: 'pointer' }}
            onClick={() => setShowCartModal(true)}
          >
            Hóa đơn ({stats.cartItems})
          </button>

          <div className="wm-staff-user-chip" title={staffInfo?.ChucVu ? `${accountLabel} · ${staffInfo.ChucVu}` : accountLabel}>
            <span className="wm-staff-user-avatar">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                <circle cx="12" cy="8.5" r="4" />
                <path d="M4.5 20c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6" />
              </svg>
            </span>
            <span>{accountLabel}</span>
          </div>
        </div>
      </header>

      <nav className="wm-staff-subnav">
        <div className="wm-staff-wrap" style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
          <button type="button" className={`wm-staff-tab ${activeTab === 'POS' ? 'active' : ''}`} onClick={() => setActiveTab('POS')}>Bán hàng &amp; Kho</button>
          <button type="button" className={`wm-staff-tab ${activeTab === 'STAFF' ? 'active' : ''}`} onClick={() => setActiveTab('STAFF')}>Nhân sự &amp; Phân ca</button>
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
                { id: 'LOW_STOCK', label: 'SẮP HẾT HÀNG', val: `${stats.lowStock}`, sub: 'Theo ngưỡng từng loại' },
                { id: 'EXPIRING', label: 'SẮP HẾT HẠN', val: `${stats.expiring}`, sub: 'Còn <= 3 ngày' },
                { id: 'PROMO', label: 'KHUYẾN MÃI', val: `${stats.activePromoPrograms} CT`, sub: `${stats.promoCount} sản phẩm` },
                { id: 'CART', label: 'HÓA ĐƠN CHỜ', val: `${stats.cartItems} món`, sub: `${stats.cartTotal.toLocaleString()}đ` },
              ].map((kpi) => (
                <button key={kpi.id} type="button" className={`wm-staff-kpi ${kpiFilter === kpi.id ? 'active' : ''}`} onClick={() => (kpi.id === 'CART' ? setShowCartModal(true) : setKpiFilter(kpi.id))}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280' }}>{kpi.label}</div>
                  <div style={{ fontSize: '20px', fontWeight: 900, color: '#D32F2F', marginTop: '4px' }}>{kpi.val}</div>
                  <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '2px' }}>{kpi.sub}</div>
                </button>
              ))}
            </section>

            <div className="wm-staff-main-grid">
              <aside className="wm-staff-panel" style={{ padding: '12px' }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#B71C1C', paddingBottom: '8px', borderBottom: '1px solid #FECACA', marginBottom: '8px' }}>DANH MỤC NỘI BỘ</div>
                <button type="button" className="wm-staff-mini-btn" style={{ width: '100%', textAlign: 'left', marginBottom: '4px', background: selectedCategory === 'ALL' ? '#FFF5F5' : '#FFFFFF', borderColor: selectedCategory === 'ALL' ? '#D32F2F' : '#E5E7EB', color: selectedCategory === 'ALL' ? '#D32F2F' : '#1F2937' }} onClick={() => setSelectedCategory('ALL')}>
                  Tất cả ({normalizedProducts.length})
                </button>
                {categories.map(([cat, count]) => (
                  <button key={cat} type="button" className="wm-staff-mini-btn" style={{ width: '100%', textAlign: 'left', marginBottom: '4px', background: selectedCategory === cat ? '#FFF5F5' : '#FFFFFF', borderColor: selectedCategory === cat ? '#D32F2F' : '#E5E7EB', color: selectedCategory === cat ? '#D32F2F' : '#1F2937' }} onClick={() => setSelectedCategory(cat)}>
                    {cat} ({count})
                  </button>
                ))}
              </aside>

              <section className="wm-staff-panel">
                {activeStageProduct && (
                  <div className="wm-staff-stage-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
                      <div>
                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#991B1B' }}>
                          {activeStageProduct.MaSP} — {activeStageProduct.TenSP}
                        </div>
                        <div style={{ fontSize: '12px', color: '#4B5563' }}>
                          {activeStageProduct.TenLoai} · Giá bán: <b style={{ color: '#D32F2F' }}>{activeStageProduct.GiaBan.toLocaleString()}đ</b> · Tồn: <b>{activeStageProduct.TonKho}</b> {activeStageProduct.DonVi}
                        </div>
                      </div>
                      <div className="wm-staff-actions">
                        <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12px' }} disabled={activeStageProduct.TonKho <= 0} onClick={() => updatePosQty(activeStageProduct, 1)}>
                          + Hóa đơn
                        </button>
                        {typeof onOpenEditModal === 'function' && (
                          <button type="button" className="wm-staff-mini-btn" onClick={() => onOpenEditModal(activeStageProduct.raw)}>Sửa</button>
                        )}
                        {typeof onOpenRestockModal === 'function' && (
                          <button type="button" className="wm-staff-mini-btn" onClick={() => onOpenRestockModal(activeStageProduct.raw)}>Nhập thêm</button>
                        )}
                      </div>
                    </div>
                    <div style={{ width: '100%', minHeight: '320px' }}>
                      <ProductInteractiveStage
                        product={activeStageProduct.raw || activeStageProduct}
                        imageSrc={activeStageProduct.HinhAnh}
                        expanded
                      />
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: '#B71C1C' }}>
                    Quản lý hàng hóa &amp; POS ({filteredProducts.length})
                  </h2>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    {typeof onCloseShift === 'function' && <button type="button" className="wm-staff-mini-btn" onClick={onCloseShift}>Chốt ca thu ngân</button>}
                    <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={() => setShowCartModal(true)}>Hóa đơn &amp; Thanh toán ({stats.cartItems})</button>
                    <button type="button" className={viewMode === 'TABLE' ? 'btn-red' : 'wm-staff-mini-btn'} style={{ padding: '6px 10px', fontSize: '12px' }} onClick={() => setViewMode('TABLE')}>Bảng chi tiết</button>
                    <button type="button" className={viewMode === 'SHELF' ? 'btn-red' : 'wm-staff-mini-btn'} style={{ padding: '6px 10px', fontSize: '12px' }} onClick={() => setViewMode('SHELF')}>Kệ sản phẩm</button>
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
                          <tr><td colSpan={8} style={{ textAlign: 'center', color: '#6B7280' }}>Không có sản phẩm phù hợp bộ lọc.</td></tr>
                        ) : (
                          filteredProducts.map((sp) => {
                            const qty = getQty(sp.MaSP);
                            return (
                              <tr key={sp.MaSP} style={activeStageProduct?.MaSP === sp.MaSP ? { backgroundColor: '#FFF5F5' } : undefined} onClick={() => setStageCode(sp.MaSP)}>
                                <td><b>{sp.MaSP}</b> {sp.TenSP}<div style={{ fontSize: '11.5px', color: '#6B7280' }}>{sp.TenLoai}</div></td>
                                <td>{sp.GiaNhap.toLocaleString()}đ</td>
                                <td><b style={{ color: '#D32F2F' }}>{sp.GiaBan.toLocaleString()}đ</b> / {sp.DonVi}</td>
                                <td><b>{sp.TonKho}</b> {sp.DonVi}</td>
                                <td>{sp.HanSuDung ? formatDateVN(sp.HanSuDung) : '-'}{sp.DaysLeft < 999 && <div style={{ fontSize: '11px', color: '#6B7280' }}>Còn {sp.DaysLeft} ngày</div>}</td>
                                <td>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <span className={`wm-staff-badge ${sp.TonKho > 0 ? 'wm-staff-badge-ok' : 'wm-staff-badge-warn'}`}>{sp.TonKho > 0 ? 'Đang bán' : 'Hết hàng'}</span>
                                    {sp.IsPromo && <span className="wm-staff-badge wm-staff-badge-ok">Đang KM</span>}
                                    {sp.IsExpiring && <span className="wm-staff-badge wm-staff-badge-warn">Cận date</span>}
                                  </div>
                                </td>
                                <td>
                                  {qty > 0 ? (
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                      <button type="button" className="wm-staff-mini-btn" onClick={(e) => { e.stopPropagation(); updatePosQty(sp, -1); }}>-</button>
                                      <b style={{ minWidth: '18px', textAlign: 'center' }}>{qty}</b>
                                      <button type="button" className="wm-staff-mini-btn" onClick={(e) => { e.stopPropagation(); updatePosQty(sp, 1); }}>+</button>
                                    </div>
                                  ) : (
                                    <button type="button" className="btn-red" style={{ padding: '5px 10px', fontSize: '12px' }} disabled={sp.TonKho <= 0} onClick={(e) => { e.stopPropagation(); updatePosQty(sp, 1); }}>+ Hóa đơn</button>
                                  )}
                                </td>
                                <td>
                                  <div className="wm-staff-actions">
                                    {typeof onOpenEditModal === 'function' && <button type="button" className="wm-staff-mini-btn" onClick={(e) => { e.stopPropagation(); onOpenEditModal(sp.raw); }}>Sửa</button>}
                                    {typeof onOpenRestockModal === 'function' && <button type="button" className="wm-staff-mini-btn" onClick={(e) => { e.stopPropagation(); onOpenRestockModal(sp.raw); }}>Nhập thêm</button>}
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
                      <article
                        key={sp.MaSP}
                        role="button"
                        tabIndex={0}
                        style={{ border: activeStageProduct?.MaSP === sp.MaSP ? '1px solid #D32F2F' : '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: activeStageProduct?.MaSP === sp.MaSP ? '#FFF5F5' : '#FFFFFF', cursor: 'pointer' }}
                        onClick={() => setStageCode(sp.MaSP)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setStageCode(sp.MaSP);
                          }
                        }}
                      >
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#B71C1C' }}>{sp.MaSP} · {sp.TenLoai}</div>
                        <div style={{ fontWeight: 700, fontSize: '13.5px', marginTop: '4px' }}>{sp.TenSP}</div>
                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#D32F2F', marginTop: '6px' }}>{sp.GiaBan.toLocaleString()}đ / {sp.DonVi}</div>
                        <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '4px' }}>Nhập: {sp.GiaNhap.toLocaleString()}đ · Tồn: <b>{sp.TonKho}</b></div>
                        <div className="wm-staff-actions" style={{ marginTop: '10px' }}>
                          <button type="button" className="btn-red" style={{ padding: '5px 10px', fontSize: '12px', flex: 1 }} disabled={sp.TonKho <= 0} onClick={(e) => { e.stopPropagation(); updatePosQty(sp, 1); }}>+ Hóa đơn</button>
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

      {showCartModal && (
        <DetailModal title={`Hóa đơn POS (${stats.cartItems} món)`} subtitle={memberPhone ? `Hội viên: ${memberPhone}` : `Thu ngân: ${accountLabel}`} width="540px" onClose={() => setShowCartModal(false)}>
          <div style={{ marginBottom: '10px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>SĐT hội viên WinX (tùy chọn)</label>
            <div style={{ display: 'flex', gap: '6px' }}>
              <input value={memberPhone} onChange={(e) => { setMemberPhone(e.target.value); setRedeemPoints(0); }} placeholder="Nhập SĐT hội viên (VD: 0901234567)" style={{ flex: 1 }} />
              {normalizePhone(memberPhone).length >= 9 && !activePosMember && (
                <button type="button" className="wm-staff-mini-btn" onClick={() => { findOrCreateWinxMember(memberPhone); setWinxTick((t) => t + 1); }}>Kích hoạt WinX</button>
              )}
            </div>
            {activePosMember && (
              <div style={{ marginTop: '8px', background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 10px', fontSize: '12px', lineHeight: 1.5 }}>
                <div><b>{activePosMember.fullName}</b> · {activePosMember.tier} · Số dư: <b style={{ color: '#D32F2F' }}>{activePosMember.points.toLocaleString()} điểm</b></div>
                <div>Giảm giá WinX: <b>-{posWinxCalc.memberDiscount.toLocaleString()}đ</b></div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                  <span>Đổi điểm (tối đa {posWinxCalc.maxRedeemablePoints}):</span>
                  <input type="number" min="0" max={posWinxCalc.maxRedeemablePoints} value={redeemPoints} onChange={(e) => setRedeemPoints(e.target.value)} style={{ width: '74px', padding: '3px 6px' }} />
                  <span>(-{posWinxCalc.redeemDiscount.toLocaleString()}đ)</span>
                </div>
                <div style={{ color: '#166534', fontWeight: 700, marginTop: '4px' }}>Điểm tích lũy dự kiến: +{posWinxCalc.earnedPoints.toLocaleString()} điểm</div>
              </div>
            )}
          </div>
          {posCart.length === 0 ? (
            <div style={{ color: '#6B7280', padding: '16px 0' }}>Chưa có sản phẩm nào trong hóa đơn POS.</div>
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
                <button type="button" className="btn-red" onClick={() => {
                  const winxSummary = activePosMember ? {
                    phone: activePosMember.phone,
                    memberCode: activePosMember.memberCode,
                    memberDiscount: posWinxCalc.memberDiscount,
                    pointsUsed: posWinxCalc.validRedeemPoints,
                    redeemDiscount: posWinxCalc.redeemDiscount,
                    earnedPoints: posWinxCalc.earnedPoints,
                    finalPayable: posWinxCalc.finalPayable,
                    earnBreakdown: posWinxCalc.itemEarnBreakdown,
                  } : null;
                  if (activePosMember) {
                    commitWinxOrderTransaction({
                      phone: activePosMember.phone,
                      usedPoints: posWinxCalc.validRedeemPoints,
                      earnedPoints: posWinxCalc.earnedPoints,
                      finalPayable: posWinxCalc.finalPayable,
                      itemCount: stats.cartItems,
                    });
                  }
                  setShowCartModal(false);
                  setRedeemPoints(0);
                  onOpenProductModal(posCart, memberPhone, winxSummary);
                }}>
                  Tiến hành thanh toán tại quầy ({(activePosMember ? posWinxCalc.finalPayable : stats.cartTotal).toLocaleString()}đ)
                </button>
              )}
            </div>
          )}
        </DetailModal>
      )}
    </div>
  );
}