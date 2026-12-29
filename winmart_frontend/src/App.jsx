import { useEffect, useRef, useState } from 'react';
import {
  clearAuthToken,
  DEFAULT_USER_PREFERENCES,
  getAuthPreferencesApi,
  getPosProductsApi,
  getPromotionsApi,
  getRecentInvoicesApi,
  getStaffApi,
  getUserPreferencesLocal,
} from './api';
import AccountSettingsModal from './components/AccountSettingsModal.jsx';
import { normalizeVietnamese } from './utils/winmartHelpers.js';
import { FULL_CATALOG_PRODUCTS, syncUnifiedCatalog } from './data/fullCatalog.js';
import { loadSharedCatalog, subscribeSharedCatalog } from './utils/catalogSync.js';
import { WINX_ACTIVE_PHONE_KEY, findOrCreateWinxMember } from './data/winxMemberStore.js';

import Login from './pages/Login.jsx';
import PosPage from './pages/PosPage.jsx';
import WarehousePage from './pages/WarehousePage.jsx';
import StaffShiftPage from './pages/StaffShiftPage.jsx';
import PromoReportPage from './pages/PromoReportPage.jsx';
import CustomerStoreView from './pages/CustomerStoreView.jsx';

export function normalizeUser(raw) {
  const u = raw?.user ?? raw?.data ?? raw ?? {};
  return {
    ...u,
    MaNV: u.MaNV ?? u.manv ?? u.ma_nv ?? '',
    HoTen: u.HoTen ?? u.hoten ?? u.ho_ten ?? u.TenNhanVien ?? u.ten_nhan_vien ?? '',
    ChucVu: u.ChucVu ?? u.chucvu ?? u.chuc_vu ?? '',
    TenTK: u.TenTK ?? u.tentk ?? u.ten_tk ?? '',
  };
}

export const resolveStoreRole = (user) => {
  if (!user) return 'customer';
  const cv = normalizeVietnamese(user.ChucVu || user.role || '');
  if (user.is_customer || cv === 'khach hang' || cv === 'customer') return 'customer';
  if (cv.includes('cua hang truong') || cv.includes('quan ly') || cv === 'manager') return 'manager';
  if (cv.includes('kho') || cv === 'warehouse') return 'warehouse';
  if (cv.includes('thu ngan') || cv === 'cashier') return 'cashier';
  return 'cashier';
};

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const DEFAULT_BRAND_IMAGE = '/images/brands/default-brand.png';

const FALLBACK_BRANDS = [
  { MaNCC: 'ACECOOK', TenNCC: 'Acecook', HinhAnhBrand: '/images/brands/acecook.png' },
  { MaNCC: 'VINAMILK', TenNCC: 'Vinamilk', HinhAnhBrand: DEFAULT_BRAND_IMAGE },
  { MaNCC: 'MEATDELI', TenNCC: 'MeatDeli', HinhAnhBrand: DEFAULT_BRAND_IMAGE },
  { MaNCC: 'WINECO', TenNCC: 'WinEco', HinhAnhBrand: DEFAULT_BRAND_IMAGE },
];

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

  // 'SHELF' (mặc định: kệ sản phẩm WinMart cho cả khách, nhân viên, quản lý) | 'MODULE' | 'LOGIN'
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window === 'undefined') return 'SHELF';
    const path = window.location.pathname.toLowerCase();
    const qs = new URLSearchParams(window.location.search);
    if (!localStorage.getItem('winmart_user') && (path.endsWith('/login') || path.endsWith('/staff') || qs.get('staff') === '1' || qs.get('login') === '1')) {
      return 'LOGIN';
    }
    return 'SHELF';
  });
  const [staffTab, setStaffTab] = useState('warehouse'); // 'warehouse' | 'pos' | 'staff' | 'promo_report'
  const [brands, setBrands] = useState(FALLBACK_BRANDS);
  const [showAccountSettings, setShowAccountSettings] = useState(false);
  const [lockMessage, setLockMessage] = useState('');
  const [userPrefs, setUserPrefs] = useState(() =>
    user?.TenTK ? getUserPreferencesLocal(user.TenTK) : { ...DEFAULT_USER_PREFERENCES }
  );

  useEffect(() => {
    if (!user || !API_BASE_URL) return;
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/brands`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const list = Array.isArray(data) ? data : data.items || [];
        if (list.length > 0) setBrands(list);
      })
      .catch(() => {
        if (!cancelled) setBrands(FALLBACK_BRANDS);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const [globalSearch, setGlobalSearch] = useState('');
  const [posLevel1Id, setPosLevel1Id] = useState('');
  const [posLevel2Id, setPosLevel2Id] = useState('');
  const [posInvoiceJump, setPosInvoiceJump] = useState(null);
  const [warehouseIntent, setWarehouseIntent] = useState(null);
  const [staffIntent, setStaffIntent] = useState(null);
  const [promoIntent, setPromoIntent] = useState(null);

  const [quickProducts, setQuickProducts] = useState(() => loadSharedCatalog(FULL_CATALOG_PRODUCTS));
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
    const unsub = subscribeSharedCatalog((nextList) => setQuickProducts(nextList));
    if (!user || viewMode !== 'MODULE') return unsub;
    getPosProductsApi()
      .then((d) => {
        const list = Array.isArray(d) ? d : [];
        if (list.length > 0) setQuickProducts(syncUnifiedCatalog(list, {}, 'app-sync'));
      })
      .catch(() => {});
    getPromotionsApi().then((d) => setQuickPromos(Array.isArray(d) ? d : [])).catch(() => {});
    getRecentInvoicesApi().then((d) => setQuickInvoices(Array.isArray(d) ? d : [])).catch(() => {});
    if (resolveStoreRole(user) === 'manager') {
      getStaffApi().then((d) => setQuickStaff(Array.isArray(d) ? d : [])).catch(() => {});
    } else {
      setQuickStaff([]);
    }
    return unsub;
  }, [user, viewMode]);

  useEffect(() => {
    if (!user?.TenTK) {
      setUserPrefs({ ...DEFAULT_USER_PREFERENCES });
      document.body.classList.remove('wm-compact-tables');
      return;
    }
    setUserPrefs(getUserPreferencesLocal(user.TenTK));
    getAuthPreferencesApi(user.TenTK)
      .then((prefs) => {
        if (prefs) setUserPrefs(prefs);
      })
      .catch(() => {});
  }, [user?.TenTK]);

  useEffect(() => {
    const compact = Boolean(user && userPrefs?.compact_table);
    document.body.classList.toggle('wm-compact-tables', compact);
    return () => {
      document.body.classList.remove('wm-compact-tables');
    };
  }, [user, userPrefs?.compact_table]);

  useEffect(() => {
    const mins = Number(userPrefs?.auto_lock_minutes || 0);
    if (!user || mins <= 0) return undefined;
    let timerId = null;
    const resetTimer = () => {
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(() => {
        clearAuthToken();
        localStorage.removeItem('winmart_user');
        setShowAccountSettings(false);
        setUser(null);
        setLockMessage(`Màn hình đã tự động khóa sau ${mins} phút không thao tác. Vui lòng đăng nhập lại.`);
        setViewMode('LOGIN');
      }, mins * 60 * 1000);
    };
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (timerId) clearTimeout(timerId);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [user, userPrefs?.auto_lock_minutes]);

  const handleLoginSuccess = (rawUser) => {
    const cleanUser = normalizeUser(rawUser);
    const nextRole = resolveStoreRole(cleanUser);
    localStorage.setItem('winmart_user', JSON.stringify(cleanUser));
    setLockMessage('');
    setShowAccountSettings(false);
    setStaffTab(nextRole === 'cashier' ? 'pos' : 'warehouse');
    setGlobalSearch('');
    setPosLevel1Id('');
    setPosLevel2Id('');
    if (nextRole === 'customer') {
      const custPhone = cleanUser.SDT || cleanUser.MaKH || cleanUser.TenTK;
      if (custPhone) {
        try {
          findOrCreateWinxMember(custPhone, cleanUser.HoTen || cleanUser.TenKH);
          localStorage.setItem(WINX_ACTIVE_PHONE_KEY, custPhone);
        } catch {}
      }
    }
    if (cleanUser?.preferences) {
      setUserPrefs({ ...DEFAULT_USER_PREFERENCES, ...cleanUser.preferences });
    } else if (cleanUser?.TenTK) {
      setUserPrefs(getUserPreferencesLocal(cleanUser.TenTK));
    }
    setUser(cleanUser);
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState({}, '', '/');
    }
    setViewMode('SHELF');
  };

  const handleLogout = () => {
    const wasCustomer = resolveStoreRole(user) === 'customer';
    clearAuthToken();
    localStorage.removeItem('winmart_user');
    if (wasCustomer) {
      try {
        localStorage.removeItem(WINX_ACTIVE_PHONE_KEY);
      } catch {}
    }
    setShowAccountSettings(false);
    setLockMessage('');
    setStaffTab('warehouse');
    setGlobalSearch('');
    setPosLevel1Id('');
    setPosLevel2Id('');
    setUser(null);
    setViewMode('SHELF');
  };

  const storeRole = resolveStoreRole(user);
  const isCustomerSignedIn = Boolean(user && storeRole === 'customer');
  const isManager = storeRole === 'manager';
  const isWarehouse = storeRole === 'warehouse';
  const canUsePos = isManager || storeRole === 'cashier';
  const isInternalUser = Boolean(user && storeRole !== 'customer');
  const accountLabel = user?.HoTen || user?.TenTK || user?.MaNV || 'Nhân viên';

  const handleQuickUpdatePricing = async ({ maSP, mode, stock, price }) => {
    if (!user || !maSP) return;
    if (mode === 'price' && !isManager) return;
    if (mode === 'stock' && !isManager && !isWarehouse) return;
    setQuickProducts((prev) =>
      prev.map((item) => {
        const code = String(item?.MaSP ?? item?.masp ?? '').trim();
        if (code !== maSP) return item;
        if (mode === 'price') {
          return { ...item, GiaBan: price, giaban: price };
        }
        return { ...item, SoLuongTonKho: stock, soluongtonkho: stock };
      })
    );
  };

  const executeSmartQuery = (rawQuery) => {
    const text = (rawQuery ?? globalSearch).trim();
    const norm = normalizeVietnamese(text);
    if (!norm) return;

    if (norm.includes('can date') || norm.includes('qua han') || norm.includes('het han') || norm.includes('sap het')) {
      const alertMode = norm.includes('qua han') || norm.includes('het han')
        ? 'EXPIRED'
        : norm.includes('sap het')
        ? 'LOW_STOCK'
        : 'NEAR_DATE';
      setWarehouseIntent({ alertMode, search: '', ts: Date.now() });
      setStaffTab('warehouse');
      setViewMode('MODULE');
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
      setStaffTab('staff');
      setViewMode('MODULE');
      return;
    }

    if (canUsePos && (norm.includes('hoa don') || norm.includes('tien mat') || norm.includes('ma qr') || norm.startsWith('hd'))) {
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
      setStaffTab('pos');
      setViewMode('MODULE');
      return;
    }

    setGlobalSearch(text);
    setViewMode('SHELF');
  };

  if (viewMode === 'LOGIN') {
    return (
      <Login
        onLoginSuccess={handleLoginSuccess}
        onBackToCustomer={() => {
          if (typeof window !== 'undefined' && window.history?.replaceState) {
            window.history.replaceState({}, '', '/');
          }
          setViewMode('SHELF');
        }}
        lockMessage={lockMessage}
      />
    );
  }

  const accountSettingsModalNode = user && showAccountSettings && (
    <AccountSettingsModal
      user={user}
      isManager={isManager}
      preferences={userPrefs}
      onPreferencesChange={(nextPrefs) => setUserPrefs(nextPrefs)}
      onUserUpdated={(nextUser) => {
        const normalized = normalizeUser(nextUser);
        localStorage.setItem('winmart_user', JSON.stringify(normalized));
        setUser(normalized);
      }}
      onClose={() => setShowAccountSettings(false)}
    />
  );

  // Mặc định luôn dùng kệ sản phẩm WinMart cho cả Khách hàng, Nhân viên và Cửa hàng trưởng
  if (!isInternalUser || viewMode === 'SHELF') {
    return (
      <>
        <CustomerStoreView
          role={storeRole}
          staffUser={isInternalUser ? user : null}
          customerUser={isCustomerSignedIn ? user : null}
          onOpenAuthLogin={!user ? () => { setLockMessage(''); setViewMode('LOGIN'); } : undefined}
          onExitCustomerAccount={isCustomerSignedIn ? handleLogout : undefined}
          onExitStaffMode={isInternalUser ? handleLogout : undefined}
          onOpenAccountSettings={user ? () => setShowAccountSettings(true) : undefined}
          onQuickUpdatePricing={handleQuickUpdatePricing}
          onOpenModule={
            isInternalUser
              ? (moduleTab) => {
                  setStaffTab(moduleTab);
                  setViewMode('MODULE');
                }
              : undefined
          }
        />
        {accountSettingsModalNode}
      </>
    );
  }

  // Các mục tính năng riêng chỉ mở khi nhân viên/quản lý chủ động bấm chọn
  return (
    <div style={{ minHeight: '100vh', background: '#F4F6F8' }}>
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 950,
          background: '#FFFFFF',
          borderBottom: '2px solid #D32F2F',
          padding: '10px 16px',
        }}
      >
        <div
          style={{
            maxWidth: '1380px',
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-red"
              style={{ padding: '6px 12px', fontSize: '12.5px', minHeight: 'auto' }}
              onClick={() => setViewMode('SHELF')}
            >
              ← Quay lại bán hàng
            </button>
            <button
              type="button"
              className={staffTab === 'warehouse' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 12px', fontSize: '12.5px', minHeight: 'auto' }}
              onClick={() => setStaffTab('warehouse')}
            >
              Kho &amp; Hạn SD
            </button>
            {canUsePos && (
              <button
                type="button"
                className={staffTab === 'pos' ? 'btn-red' : 'btn-outline'}
                style={{ padding: '6px 12px', fontSize: '12.5px', minHeight: 'auto' }}
                onClick={() => setStaffTab('pos')}
              >
                Hóa đơn &amp; Chốt ca
              </button>
            )}
            {isManager && (
              <>
                <button
                  type="button"
                  className={staffTab === 'staff' ? 'btn-red' : 'btn-outline'}
                  style={{ padding: '6px 12px', fontSize: '12.5px', minHeight: 'auto' }}
                  onClick={() => setStaffTab('staff')}
                >
                  Nhân sự &amp; Phân ca
                </button>
                <button
                  type="button"
                  className={staffTab === 'promo_report' ? 'btn-red' : 'btn-outline'}
                  style={{ padding: '6px 12px', fontSize: '12.5px', minHeight: 'auto' }}
                  onClick={() => setStaffTab('promo_report')}
                >
                  Khuyến mãi &amp; Báo cáo
                </button>
              </>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12.5px', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#D32F2F" aria-hidden="true">
                <circle cx="12" cy="8.5" r="4" />
                <path d="M4.5 20c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6" />
              </svg>
              <b>{accountLabel}</b> · {user.ChucVu || 'Nhân viên'}
            </span>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '5px 11px', fontSize: '12px', minHeight: 'auto' }}
              onClick={() => setShowAccountSettings(true)}
            >
              Cài đặt tài khoản
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '5px 11px', fontSize: '12px', minHeight: 'auto' }}
              onClick={handleLogout}
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: '1380px', margin: '0 auto', padding: '16px' }} ref={searchRef}>
        {staffTab === 'warehouse' && <WarehousePage user={user} intent={warehouseIntent} />}
        {staffTab === 'pos' && canUsePos && (
          <PosPage
            user={user}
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
            brands={brands}
            quickData={{ quickProducts, quickPromos, quickInvoices, quickStaff }}
          />
        )}
        {staffTab === 'staff' && isManager && <StaffShiftPage intent={staffIntent} />}
        {staffTab === 'promo_report' && isManager && <PromoReportPage intent={promoIntent} />}
      </main>
      {accountSettingsModalNode}
    </div>
  );
}