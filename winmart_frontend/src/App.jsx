import { useEffect, useRef, useState } from 'react';
import { getPosProductsApi, getPromotionsApi } from './api';
import {
  MEGA_MENU_GROUPS,
  findPosPathForCategory,
  matchesAccentInsensitive,
  normalizeVietnamese,
} from './utils/winmartHelpers.js';
import Login from './pages/Login.jsx';
import PosPage from './pages/PosPage.jsx';
import WarehousePage from './pages/WarehousePage.jsx';
import StaffShiftPage from './pages/StaffShiftPage.jsx';
import PromoReportPage from './pages/PromoReportPage.jsx';

const STORE_COUNTERS = [
  'WinMart+ Huế · Quầy 01',
  'WinMart+ Huế · Quầy 02',
  'WinMart Nguyễn Huệ · Quầy 03',
];

export function normalizeUser(raw) {
  const u = raw?.user ?? raw?.data ?? raw ?? {};
  return {
    ...u,
    MaNV: u.MaNV ?? u.manv ?? u.ma_nv ?? '',
    HoTen: u.HoTen ?? u.hoten ?? u.ho_ten ?? '',
    ChucVu: u.ChucVu ?? u.chucvu ?? u.chuc_vu ?? '',
    TenTK: u.TenTK ?? u.tentk ?? u.ten_tk ?? '',
  };
}

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

export default function App() {
  const [user, setUser] = useState(() => {
    const s = localStorage.getItem('winmart_user');
    if (!s) return null;
    try {
      return normalizeUser(JSON.parse(s));
    } catch {
      return null;
    }
  });

  const [tab, setTab] = useState('pos'); // pos | warehouse | staff | promo_report
  const [selectedStore, setSelectedStore] = useState(
    () => localStorage.getItem('winmart_store') || STORE_COUNTERS[0]
  );

  // Tìm kiếm & điều hướng 3 tầng từ Header / Mega Menu
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [posLevel1Id, setPosLevel1Id] = useState('');
  const [posLevel2Id, setPosLevel2Id] = useState('');
  const [showMegaMenu, setShowMegaMenu] = useState(false);

  // Dữ liệu hỗ trợ ô tìm kiếm nhanh trên header
  const [quickProducts, setQuickProducts] = useState([]);
  const [quickPromos, setQuickPromos] = useState([]);

  // Giỏ hàng được quản lý tập trung theo nhân viên để nút Giỏ hàng trên header luôn đồng bộ
  const currentMaNV = String(user?.MaNV || 'guest');
  const cartStorageKey = `winmart_cart_${currentMaNV}`;
  const [cart, setCart] = useState(() => {
    try {
      const saved = sessionStorage.getItem(`winmart_cart_${String(user?.MaNV || 'guest')}`);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const menuRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(cartStorageKey);
      const parsed = saved ? JSON.parse(saved) : [];
      setCart(Array.isArray(parsed) ? parsed : []);
    } catch {
      setCart([]);
    }
  }, [cartStorageKey]);

  useEffect(() => {
    if (!user) return;
    try {
      sessionStorage.setItem(cartStorageKey, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart, cartStorageKey, user]);

  useEffect(() => {
    if (!user) return;
    getPosProductsApi()
      .then((d) => setQuickProducts(Array.isArray(d) ? d : []))
      .catch(() => {});
    getPromotionsApi()
      .then((d) => setQuickPromos(Array.isArray(d) ? d : []))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowMegaMenu(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleLoginSuccess = (rawUser) => {
    const cleanUser = normalizeUser(rawUser);
    localStorage.setItem('winmart_user', JSON.stringify(cleanUser));
    setTab('pos');
    setGlobalSearch('');
    setPosLevel1Id('');
    setPosLevel2Id('');
    setUser(cleanUser);
  };

  const handleLogout = () => {
    localStorage.removeItem('winmart_user');
    setTab('pos');
    setGlobalSearch('');
    setPosLevel1Id('');
    setPosLevel2Id('');
    setShowMegaMenu(false);
    setUser(null);
  };

  const handleSelectMegaItem = (item) => {
    setShowMegaMenu(false);
    setTab('pos');
    setGlobalSearch('');
    setPosLevel1Id(item.level1Id || '');
    setPosLevel2Id(item.level2Id || '');
  };

  const handleGoHomePos = () => {
    setTab('pos');
    setPosLevel1Id('');
    setPosLevel2Id('');
    setGlobalSearch('');
  };

  const handleJumpToCart = () => {
    setTab('pos');
    setTimeout(() => {
      const el = document.getElementById('pos-cart-panel');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  if (!user) return <Login onLoginSuccess={handleLoginSuccess} />;

  const isManager = (user.ChucVu || '').toLowerCase().includes('cửa hàng trưởng');
  const cartItemCount = cart.reduce((sum, item) => sum + Number(item.SoLuong || 0), 0);

  const q = normalizeVietnamese(globalSearch);
  const matchedQuickProducts = q
    ? quickProducts
        .filter((sp) => {
          const ma = String(pick(sp, 'MaSP', 'masp') ?? '');
          const ten = String(pick(sp, 'TenSP', 'tensp') ?? '');
          const loai = String(pick(sp, 'TenLoai', 'tenloai') ?? '');
          return matchesAccentInsensitive(`${ma} ${ten} ${loai}`, q);
        })
        .slice(0, 6)
    : [];

  const matchedQuickPromos = q
    ? quickPromos
        .filter((km) => {
          const ma = String(pick(km, 'MaKM', 'makm') ?? '');
          const ten = String(pick(km, 'TenCTKM', 'tenctkm') ?? '');
          const sp = String(pick(km, 'TenSP', 'tensp') ?? '');
          return matchesAccentInsensitive(`${ma} ${ten} ${sp}`, q);
        })
        .slice(0, 3)
    : [];

  return (
    <div>
      <header>
        <div className="wm-topbar">
          <button
            type="button"
            className="wm-logo-btn"
            onClick={handleGoHomePos}
            title="Về trang Bán hàng POS"
          >
            <span className="wm-logo-mark">WinMart</span>
            <span>
              <div className="wm-logo-title">WINMART POS &amp; STORE MANAGEMENT</div>
              <div className="wm-logo-sub">Hệ thống bán lẻ &amp; quản trị cửa hàng</div>
            </span>
          </button>

          <div className="wm-search-wrap" ref={searchRef}>
            <label htmlFor="header-quick-search" style={{ position: 'absolute', left: '-9999px' }}>
              Tìm kiếm nhanh sản phẩm, mã SP, khuyến mãi hoặc loại hàng
            </label>
            <input
              id="header-quick-search"
              className="wm-search-input"
              value={globalSearch}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                setSearchFocused(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && globalSearch.trim()) {
                  setTab('pos');
                  setSearchFocused(false);
                }
              }}
              placeholder="Tìm tên sản phẩm, mã SP, khuyến mãi hoặc loại hàng..."
            />

            {searchFocused && q && (
              <div className="wm-search-dropdown" role="listbox" aria-label="Kết quả tìm kiếm nhanh">
                {matchedQuickProducts.length === 0 && matchedQuickPromos.length === 0 ? (
                  <div style={{ padding: '8px 10px', fontSize: '13px', color: '#6b7280' }}>
                    Không thấy kết quả phù hợp cho &ldquo;{globalSearch}&rdquo;.
                  </div>
                ) : (
                  <>
                    {matchedQuickProducts.length > 0 && (
                      <div style={{ marginBottom: matchedQuickPromos.length > 0 ? '6px' : 0 }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#6b7280', padding: '2px 8px' }}>
                          SẢN PHẨM
                        </div>
                        {matchedQuickProducts.map((sp) => {
                          const maSP = String(pick(sp, 'MaSP', 'masp') ?? '');
                          const tenSP = String(pick(sp, 'TenSP', 'tensp') ?? '');
                          const tenLoai = String(pick(sp, 'TenLoai', 'tenloai') ?? '');
                          const giaBan = Number(pick(sp, 'GiaBan', 'giaban') ?? 0);
                          const pathInfo = findPosPathForCategory(tenLoai);
                          return (
                            <button
                              key={maSP}
                              type="button"
                              className="wm-search-item"
                              onClick={() => {
                                setGlobalSearch(maSP);
                                setPosLevel1Id(pathInfo.level1.id !== 'OTHER' ? pathInfo.level1.id : '');
                                setPosLevel2Id(pathInfo.level1.id !== 'OTHER' ? pathInfo.level2.id : '');
                                setTab('pos');
                                setSearchFocused(false);
                              }}
                            >
                              <span>
                                <b>{maSP}</b> · {tenSP}{' '}
                                <span style={{ color: '#6b7280', fontSize: '11.5px' }}>
                                  ({pathInfo.level1.title} › {pathInfo.level2.title})
                                </span>
                              </span>
                              <b style={{ color: '#d32f2f', whiteSpace: 'nowrap' }}>
                                {giaBan.toLocaleString()}đ
                              </b>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {matchedQuickPromos.length > 0 && (
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#6b7280', padding: '2px 8px' }}>
                          KHUYẾN MÃI
                        </div>
                        {matchedQuickPromos.map((km, idx) => {
                          const maKM = String(pick(km, 'MaKM', 'makm') ?? '');
                          const tenKM = String(pick(km, 'TenCTKM', 'tenctkm') ?? '');
                          return (
                            <button
                              key={`${maKM}-${idx}`}
                              type="button"
                              className="wm-search-item"
                              onClick={() => {
                                setSearchFocused(false);
                                if (isManager) {
                                  setTab('promo_report');
                                } else {
                                  setPosLevel1Id('PROMO_GROUP');
                                  setPosLevel2Id('PROMO_ACTIVE');
                                  setTab('pos');
                                }
                              }}
                            >
                              <span>
                                <b>{maKM}</b> · {tenKM}
                              </span>
                              <span style={{ color: '#15803d', fontSize: '12px', fontWeight: 600 }}>
                                Xem ưu đãi
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="wm-utilities">
            <label htmlFor="store-counter-select" style={{ position: 'absolute', left: '-9999px' }}>
              Chọn cửa hàng / quầy làm việc
            </label>
            <select
              id="store-counter-select"
              className="wm-store-select"
              value={selectedStore}
              onChange={(e) => {
                setSelectedStore(e.target.value);
                localStorage.setItem('winmart_store', e.target.value);
              }}
            >
              {STORE_COUNTERS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <button type="button" className="wm-cart-pill" onClick={handleJumpToCart}>
              Giỏ hàng <span className="wm-cart-badge">{cartItemCount}</span>
            </button>

            <div className="user-info">
              <span>
                <b>{user.HoTen || 'Nhân viên'}</b> ({user.ChucVu || 'Chưa rõ chức vụ'})
              </span>
              <button type="button" className="logout-btn" onClick={handleLogout}>
                Đăng xuất
              </button>
            </div>
          </div>
        </div>

        <div className="wm-subnav">
          <div className="wm-cat-dropdown-wrap" ref={menuRef}>
            <button
              type="button"
              className="wm-cat-trigger"
              aria-expanded={showMegaMenu}
              onClick={() => setShowMegaMenu((v) => !v)}
            >
              <span>☰ Danh mục sản phẩm</span>
              <span>{showMegaMenu ? '▲' : '▼'}</span>
            </button>

            {showMegaMenu && (
              <div className="wm-megamenu" role="menu" aria-label="Danh mục sản phẩm WinMart">
                {MEGA_MENU_GROUPS.map((group) => (
                  <div key={group.title}>
                    <div className="wm-mega-group-title">{group.title}</div>
                    {group.items.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        className="wm-mega-item"
                        onClick={() => handleSelectMegaItem(item)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          <nav className="nav-links" aria-label="Điều hướng phân hệ chính">
            <button
              type="button"
              className={`nav-btn ${tab === 'pos' ? 'active' : ''}`}
              onClick={() => setTab('pos')}
            >
              Bán hàng (POS)
            </button>
            <button
              type="button"
              className={`nav-btn ${tab === 'warehouse' ? 'active' : ''}`}
              onClick={() => setTab('warehouse')}
            >
              Kho &amp; Hạn sử dụng
            </button>
            {isManager && (
              <>
                <button
                  type="button"
                  className={`nav-btn ${tab === 'staff' ? 'active' : ''}`}
                  onClick={() => setTab('staff')}
                >
                  Nhân sự &amp; Phân ca
                </button>
                <button
                  type="button"
                  className={`nav-btn ${tab === 'promo_report' ? 'active' : ''}`}
                  onClick={() => setTab('promo_report')}
                >
                  Khuyến mãi &amp; Báo cáo
                </button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="container">
        {tab === 'pos' && (
          <PosPage
            user={user}
            selectedStore={selectedStore}
            cart={cart}
            setCart={setCart}
            search={globalSearch}
            setSearch={setGlobalSearch}
            level1Id={posLevel1Id}
            setLevel1Id={setPosLevel1Id}
            level2Id={posLevel2Id}
            setLevel2Id={setPosLevel2Id}
          />
        )}
        {tab === 'warehouse' && <WarehousePage user={user} />}
        {tab === 'staff' && isManager && <StaffShiftPage />}
        {tab === 'promo_report' && isManager && <PromoReportPage />}
      </main>
    </div>
  );
}
