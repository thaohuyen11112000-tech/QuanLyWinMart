import { useEffect, useRef, useState } from 'react';
import {
  getPosProductsApi,
  getPromotionsApi,
  getRecentInvoicesApi,
  getStaffApi,
} from './api';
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

  const [tab, setTab] = useState('pos');
  const [selectedStore, setSelectedStore] = useState(
    () => localStorage.getItem('winmart_store') || STORE_COUNTERS[0]
  );

  // Tìm kiếm & điều hướng thông minh từ Header / Mega Menu
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [posLevel1Id, setPosLevel1Id] = useState('');
  const [posLevel2Id, setPosLevel2Id] = useState('');
  const [posInvoiceJump, setPosInvoiceJump] = useState(null); // { groupMode, groupKey, query }
  const [warehouseIntent, setWarehouseIntent] = useState(null); // { alertMode, search, ts }
  const [staffIntent, setStaffIntent] = useState(null); // { deptId, subGroupId, search, ts }
  const [promoIntent, setPromoIntent] = useState(null); // { search, maKM, ts }
  const [showMegaMenu, setShowMegaMenu] = useState(false);

  // Dữ liệu hỗ trợ gợi ý truy vấn thông minh
  const [quickProducts, setQuickProducts] = useState([]);
  const [quickPromos, setQuickPromos] = useState([]);
  const [quickInvoices, setQuickInvoices] = useState([]);
  const [quickStaff, setQuickStaff] = useState([]);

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
    getPosProductsApi().then((d) => setQuickProducts(Array.isArray(d) ? d : [])).catch(() => {});
    getPromotionsApi().then((d) => setQuickPromos(Array.isArray(d) ? d : [])).catch(() => {});
    getRecentInvoicesApi().then((d) => setQuickInvoices(Array.isArray(d) ? d : [])).catch(() => {});
    if ((user.ChucVu || '').toLowerCase().includes('cửa hàng trưởng')) {
      getStaffApi().then((d) => setQuickStaff(Array.isArray(d) ? d : [])).catch(() => {});
    } else {
      setQuickStaff([]);
    }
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

  const qNorm = normalizeVietnamese(globalSearch);

  // Thực thi truy vấn nhanh tự nhiên từ Header
  const executeSmartQuery = (rawQuery) => {
    const text = (rawQuery ?? globalSearch).trim();
    const norm = normalizeVietnamese(text);
    setSearchFocused(false);
    if (!norm) return;

    if (norm.includes('can date') || norm.includes('qua han') || norm.includes('het han') || norm.includes('sap het')) {
      const alertMode = norm.includes('qua han') || norm.includes('het han')
        ? 'EXPIRED'
        : norm.includes('sap het')
        ? 'LOW_STOCK'
        : 'NEAR_DATE';
      setWarehouseIntent({ alertMode, search: '', ts: Date.now() });
      setTab('warehouse');
      return;
    }

    if (isManager && (norm.includes('nhan vien') || norm.includes('ca 1') || norm.includes('ca 2') || norm.includes('chua cap') || norm.includes('tai khoan'))) {
      const subGroupId = norm.includes('ca 1')
        ? 'SHIFT_1'
        : norm.includes('ca 2')
        ? 'SHIFT_2'
        : norm.includes('chua cap')
        ? 'NO_ACCOUNT'
        : 'ALL';
      setStaffIntent({
        deptId: 'CASHIER_CS',
        subGroupId,
        search: norm.includes('ca ') || norm.includes('nhan vien') ? '' : text,
        ts: Date.now(),
      });
      setTab('staff');
      return;
    }

    if (norm.includes('hoa don') || norm.includes('tien mat') || norm.includes('ma qr') || norm.startsWith('hd')) {
      const groupKey = norm.includes('tien mat')
        ? 'Tiền mặt'
        : norm.includes('qr')
        ? 'Mã QR'
        : '';
      setPosInvoiceJump({
        groupMode: 'PAYMENT',
        groupKey,
        query: norm.startsWith('hd') ? text : '',
        ts: Date.now(),
      });
      setTab('pos');
      setTimeout(() => {
        const el = document.getElementById('pos-invoice-section');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return;
    }

    if (norm.includes('khuyen mai') || norm.includes('gia re') || norm.includes('uu dai')) {
      setGlobalSearch('');
      setPosLevel1Id('PROMO_GROUP');
      setPosLevel2Id(norm.includes('hoi vien') || norm.includes('win') ? 'PROMO_MEMBER' : 'PROMO_ACTIVE');
      setTab('pos');
      return;
    }

    setGlobalSearch(text);
    setTab('pos');
  };

  const quickQueryPresets = [
    { label: 'Hàng khuyến mãi', query: 'Hàng khuyến mãi' },
    { label: 'Thịt tươi MeatDeli', query: 'MeatDeli' },
    { label: 'Sữa tươi', query: 'Sữa tươi' },
    { label: 'Hàng cận date', query: 'Hàng cận date' },
    { label: 'Hóa đơn Tiền mặt', query: 'Hóa đơn Tiền mặt' },
    ...(isManager ? [{ label: 'Nhân viên Ca 1', query: 'Nhân viên Ca 1' }] : []),
  ];

  const matchedQuickProducts = qNorm
    ? quickProducts
        .filter((sp) =>
          matchesAccentInsensitive(
            `${pick(sp, 'MaSP', 'masp') ?? ''} ${pick(sp, 'TenSP', 'tensp') ?? ''} ${pick(sp, 'TenLoai', 'tenloai') ?? ''}`,
            qNorm
          )
        )
        .slice(0, 5)
    : [];

  const matchedQuickPromos = qNorm
    ? quickPromos
        .filter((km) =>
          matchesAccentInsensitive(
            `${pick(km, 'MaKM', 'makm') ?? ''} ${pick(km, 'TenCTKM', 'tenctkm') ?? ''} ${pick(km, 'TenSP', 'tensp') ?? ''}`,
            qNorm
          )
        )
        .slice(0, 3)
    : [];

  const matchedQuickInvoices = qNorm
    ? quickInvoices
        .filter((hd) =>
          matchesAccentInsensitive(
            `${pick(hd, 'MaHD', 'mahd') ?? ''} ${pick(hd, 'MaKH', 'makh') ?? ''} ${pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') ?? ''}`,
            qNorm
          )
        )
        .slice(0, 3)
    : [];

  const matchedQuickStaff =
    qNorm && isManager
      ? quickStaff
          .filter((nv) =>
            matchesAccentInsensitive(
              `${pick(nv, 'MaNV', 'manv') ?? ''} ${pick(nv, 'HoTen', 'hoten') ?? ''} ${pick(nv, 'ChucVu', 'chucvu') ?? ''}`,
              qNorm
            )
          )
          .slice(0, 3)
      : [];

  return (
    <div>
      <header>
        <div className="wm-topbar">
          <div className="wm-topbar-left">
            <button
              type="button"
              className="wm-logo-btn"
              onClick={handleGoHomePos}
              title="Về trang Bán hàng POS"
            >
              <span className="wm-logo-mark">WinMart</span>
              <span>
                <div className="wm-logo-title">WINMART POS &amp; STORE</div>
                <div className="wm-logo-sub">Quản lý &amp; Bán hàng thông minh</div>
              </span>
            </button>

            <div className="wm-location-pill">
              <span aria-hidden="true">📍</span>
              <label htmlFor="store-counter-select" style={{ position: 'absolute', left: '-9999px' }}>
                Chọn chi nhánh / quầy làm việc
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
            </div>
          </div>

          {/* Thanh tìm kiếm & truy vấn thông minh trung tâm */}
          <div className="wm-search-wrap" ref={searchRef}>
            <form
              className="wm-search-box"
              onSubmit={(e) => {
                e.preventDefault();
                executeSmartQuery();
              }}
            >
              <label htmlFor="header-quick-search" style={{ position: 'absolute', left: '-9999px' }}>
                Tìm kiếm và truy vấn nhanh dữ liệu WinMart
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
                placeholder="Tìm sản phẩm, khuyến mãi, cận date, hóa đơn, nhân viên..."
              />
              <button
                type="button"
                className="wm-search-suggest-btn"
                onClick={() => setSearchFocused((v) => !v)}
                title="Mở danh sách gợi ý truy vấn nhanh"
              >
                ✨ Gợi ý nhanh
              </button>
              <button type="submit" className="wm-search-submit">
                Tìm
              </button>
            </form>

            {searchFocused && (
              <div className="wm-search-dropdown" role="listbox" aria-label="Gợi ý và kết quả truy vấn nhanh">
                <div style={{ marginBottom: qNorm ? '10px' : 0 }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', marginBottom: '6px' }}>
                    TRUY VẤN GỢI Ý NHANH
                  </div>
                  <div className="wm-query-chips">
                    {quickQueryPresets.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        className="wm-query-chip"
                        onClick={() => executeSmartQuery(preset.query)}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {qNorm && (
                  <>
                    {matchedQuickProducts.length === 0 &&
                    matchedQuickPromos.length === 0 &&
                    matchedQuickInvoices.length === 0 &&
                    matchedQuickStaff.length === 0 ? (
                      <div style={{ padding: '8px 4px', fontSize: '13px', color: '#6B7280' }}>
                        Nhấn Enter để lọc theo từ khóa &ldquo;{globalSearch}&rdquo; hoặc chọn cụm gợi ý phía trên.
                      </div>
                    ) : (
                      <>
                        {matchedQuickProducts.length > 0 && (
                          <div style={{ marginBottom: '8px' }}>
                            <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', padding: '2px 6px' }}>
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
                                    <span style={{ color: '#6B7280', fontSize: '11.5px' }}>
                                      ({pathInfo.level1.title} / {pathInfo.level2.title})
                                    </span>
                                  </span>
                                  <b style={{ color: '#D32F2F', whiteSpace: 'nowrap' }}>
                                    {giaBan.toLocaleString()}đ
                                  </b>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {matchedQuickPromos.length > 0 && (
                          <div style={{ marginBottom: '8px' }}>
                            <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', padding: '2px 6px' }}>
                              CHƯƠNG TRÌNH KHUYẾN MÃI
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
                                      setPromoIntent({ maKM, search: '', ts: Date.now() });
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
                                  <span style={{ color: '#15803D', fontSize: '12px', fontWeight: 600 }}>
                                    Xem ưu đãi →
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {matchedQuickInvoices.length > 0 && (
                          <div style={{ marginBottom: matchedQuickStaff.length > 0 ? '8px' : 0 }}>
                            <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', padding: '2px 6px' }}>
                              HÓA ĐƠN GẦN ĐÂY
                            </div>
                            {matchedQuickInvoices.map((hd) => {
                              const maHD = String(pick(hd, 'MaHD', 'mahd') ?? '');
                              const ht = String(pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') ?? '');
                              const tong = Number(pick(hd, 'TongTien', 'tongtien') ?? 0);
                              return (
                                <button
                                  key={maHD}
                                  type="button"
                                  className="wm-search-item"
                                  onClick={() => {
                                    setSearchFocused(false);
                                    setPosInvoiceJump({ groupMode: 'PAYMENT', groupKey: ht, query: maHD, ts: Date.now() });
                                    setTab('pos');
                                    setTimeout(() => {
                                      const el = document.getElementById('pos-invoice-section');
                                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                    }, 80);
                                  }}
                                >
                                  <span>
                                    <b>{maHD}</b> · {ht}
                                  </span>
                                  <b style={{ color: '#D32F2F' }}>{tong.toLocaleString()}đ</b>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {matchedQuickStaff.length > 0 && (
                          <div>
                            <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', padding: '2px 6px' }}>
                              NHÂN SỰ
                            </div>
                            {matchedQuickStaff.map((nv) => {
                              const maNV = String(pick(nv, 'MaNV', 'manv') ?? '');
                              const hoTen = String(pick(nv, 'HoTen', 'hoten') ?? '');
                              const chucVu = String(pick(nv, 'ChucVu', 'chucvu') ?? '');
                              return (
                                <button
                                  key={maNV}
                                  type="button"
                                  className="wm-search-item"
                                  onClick={() => {
                                    setSearchFocused(false);
                                    setStaffIntent({ deptId: '', subGroupId: '', search: maNV, ts: Date.now() });
                                    setTab('staff');
                                  }}
                                >
                                  <span>
                                    <b>{maNV}</b> · {hoTen} ({chucVu})
                                  </span>
                                  <span style={{ color: '#0369A1', fontSize: '12px', fontWeight: 600 }}>
                                    Mở hồ sơ →
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="wm-utilities">
            <button type="button" className="wm-cart-pill" onClick={handleJumpToCart}>
              🛒 Giỏ hàng <span className="wm-cart-badge">{cartItemCount}</span>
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
          <div className="wm-subnav-left">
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

            <nav className="nav-links" aria-label="Điều hướng phân hệ">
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

          <div className="wm-subnav-quick" aria-label="Lối tắt truy vấn nhanh">
            <button
              type="button"
              className="wm-subnav-link"
              onClick={() => executeSmartQuery('Hàng khuyến mãi')}
            >
              🔥 Giá tốt đang KM
            </button>
            <button
              type="button"
              className="wm-subnav-link"
              onClick={() => executeSmartQuery('Ưu đãi hội viên WiN')}
            >
              👑 Đặc quyền WiN
            </button>
            <button
              type="button"
              className="wm-subnav-link"
              onClick={() => executeSmartQuery('Hàng cận date')}
            >
              ⏰ Hàng cận date
            </button>
          </div>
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
            invoiceJump={posInvoiceJump}
            onSmartQuery={executeSmartQuery}
          />
        )}
        {tab === 'warehouse' && <WarehousePage user={user} intent={warehouseIntent} />}
        {tab === 'staff' && isManager && <StaffShiftPage intent={staffIntent} />}
        {tab === 'promo_report' && isManager && <PromoReportPage intent={promoIntent} />}
      </main>
    </div>
  );
}
