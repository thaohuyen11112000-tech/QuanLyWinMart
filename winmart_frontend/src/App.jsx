import { useEffect, useRef, useState } from 'react';
import {
  clearAuthToken,
  DEFAULT_USER_PREFERENCES,
  getAuthPreferencesApi,
  getCachedEInvoiceMeta,
  getInvoiceDetailApi,
  getPosProductsApi,
  getPromotionsApi,
  getRecentInvoicesApi,
  getStaffApi,
  getUserPreferencesLocal,
} from './api';
import AccountSettingsModal from './components/AccountSettingsModal.jsx';
import EInvoiceModal from './components/EInvoiceModal.jsx';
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
import DashboardOverviewPage from './pages/DashboardOverviewPage.jsx';
import CustomerWinClubPage from './pages/CustomerWinClubPage.jsx';
import AiAssistantPage from './pages/AiAssistantPage.jsx';
import AlertsCenterPage from './pages/AlertsCenterPage.jsx';
import DemandForecastPage from './pages/DemandForecastPage.jsx';
import ManagerOperationsPage from './pages/ManagerOperationsPage.jsx';
import SupplyChainSuitePage from './pages/SupplyChainSuitePage.jsx';
import OpsFinanceSuitePage from './pages/OpsFinanceSuitePage.jsx';
import { getAllMovements } from './utils/inventoryLedger.js';
import { loadLowStockConfig } from './utils/lowStockConfig.js';
import {
  ALERT_TYPE_META,
  evaluateStoreAlerts,
  loadAlertsState,
  resolveInvoiceLookupQuery,
  saveAlertsState,
} from './utils/winmartIntelligenceEngine.js';
import {
  STAFF_OPS_EVENT,
  loadAllSupportTickets,
  loadApprovalQueue,
  loadInternalNotices,
  loadStaffOnlineOrders,
} from './utils/staffOperationsStore.js';
import {
  WINMART_BRANCHES,
  ensureBranchStocks,
  loadSupplierPOs,
} from './utils/enterpriseOpsStore.js';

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

  // 'SHELF' (Khách hàng) | 'MODULE' (Cửa hàng trưởng / Thu ngân / Kho vào thẳng Dashboard quản lý) | 'LOGIN'
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window === 'undefined') return 'SHELF';
    const path = window.location.pathname.toLowerCase();
    const qs = new URLSearchParams(window.location.search);
    let savedUser = null;
    try {
      const raw = localStorage.getItem('winmart_user');
      if (raw) savedUser = normalizeUser(JSON.parse(raw));
    } catch {
      savedUser = null;
    }
    if (!savedUser && (path.endsWith('/login') || path.endsWith('/staff') || qs.get('staff') === '1' || qs.get('login') === '1')) {
      return 'LOGIN';
    }
    if (savedUser && resolveStoreRole(savedUser) !== 'customer') {
      return 'MODULE';
    }
    return 'SHELF';
  });
  const [staffTab, setStaffTab] = useState('overview'); // 'overview' | 'warehouse' | 'pos' | 'customers' | 'staff' | 'promo' | 'report' | 'promo_report'
  const [brands, setBrands] = useState(FALLBACK_BRANDS);
  const [showAccountSettings, setShowAccountSettings] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showAlertsPop, setShowAlertsPop] = useState(false);
  const [alertPopFilter, setAlertPopFilter] = useState('ALL');
  const [alertsState, setAlertsState] = useState(() => loadAlertsState());
  const [opsSyncTick, setOpsSyncTick] = useState(0);
  const [lockMessage, setLockMessage] = useState('');
  const [qrLookupInvoice, setQrLookupInvoice] = useState(null);
  const [showUniversalSearch, setShowUniversalSearch] = useState(false);
  const [universalQuery, setUniversalQuery] = useState('');

  useEffect(() => {
    const syncAlerts = () => setAlertsState(loadAlertsState());
    const syncOps = () => setOpsSyncTick((t) => t + 1);
    window.addEventListener('winmart:alerts-updated', syncAlerts);
    window.addEventListener(STAFF_OPS_EVENT, syncOps);
    window.addEventListener('storage', syncOps);
    return () => {
      window.removeEventListener('winmart:alerts-updated', syncAlerts);
      window.removeEventListener(STAFF_OPS_EVENT, syncOps);
      window.removeEventListener('storage', syncOps);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        setShowUniversalSearch((v) => !v);
      } else if (e.key === 'Escape') {
        setShowUniversalSearch(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search || '');
    const code = params.get('invoiceLookup');
    if (!code) return;
    let localPool = [...(quickInvoices || [])];
    try {
      const sync1 = JSON.parse(localStorage.getItem('winmart_pos_invoices_sync_v1') || '[]');
      const sync2 = JSON.parse(localStorage.getItem('winmart_local_synced_invoices_v1') || '[]');
      if (Array.isArray(sync1)) localPool = [...localPool, ...sync1];
      if (Array.isArray(sync2)) localPool = [...localPool, ...sync2];
    } catch {}
    const check = resolveInvoiceLookupQuery(window.location.href, localPool);
    if (check.error) return;
    const cached = getCachedEInvoiceMeta(check.invoiceCode);
    if (check.invoice || cached) {
      setQrLookupInvoice({ ...(cached || {}), ...(check.invoice || {}) });
    } else {
      getInvoiceDetailApi(check.invoiceCode)
        .then((detail) => {
          if (detail && (detail.MaHD || detail.mahd)) setQrLookupInvoice(detail);
        })
        .catch(() => {});
    }
  }, [quickInvoices]);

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
    setStaffTab(nextRole === 'cashier' ? 'pos' : nextRole === 'warehouse' ? 'warehouse' : 'overview');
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
    setViewMode(nextRole === 'customer' ? 'SHELF' : 'MODULE');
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

  const qrLookupModalNode = qrLookupInvoice && (
    <EInvoiceModal
      invoice={qrLookupInvoice}
      onClose={() => {
        setQrLookupInvoice(null);
        if (typeof window !== 'undefined' && window.history?.replaceState) {
          window.history.replaceState({}, '', '/');
        }
      }}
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
          onCustomerUserUpdated={(patch) => {
            setUser((prev) => {
              if (!prev) return prev;
              const next = { ...prev, ...patch };
              try {
                localStorage.setItem('winmart_user', JSON.stringify(next));
              } catch {}
              return next;
            });
          }}
          onOpenAuthLogin={!user ? () => { setLockMessage(''); setViewMode('LOGIN'); } : undefined}
          onExitCustomerAccount={isCustomerSignedIn ? handleLogout : undefined}
          onExitStaffMode={isInternalUser ? handleLogout : undefined}
          onOpenAccountSettings={user ? () => setShowAccountSettings(true) : undefined}
          onQuickUpdatePricing={handleQuickUpdatePricing}
          onOpenModule={
            isInternalUser
              ? (moduleTab) => {
                  const targetTab = moduleTab === 'promo_report' ? 'report' : moduleTab || 'overview';
                  if (targetTab === 'promo') {
                    setPromoIntent({ focusSection: 'PROMO', ts: Date.now() });
                  } else if (targetTab === 'report') {
                    setPromoIntent({ focusSection: 'REPORT', ts: Date.now() });
                  }
                  setStaffTab(targetTab);
                  setViewMode('MODULE');
                }
              : undefined
          }
        />
        {accountSettingsModalNode}
        {showUniversalSearch && (() => {
        const q = universalQuery.trim().toLowerCase();
        const branchStocks = ensureBranchStocks(quickProducts);
        const matchedProds = quickProducts
          .filter((p) => {
            if (!q) return true;
            return `${p.MaSP || ''} ${p.TenSP || ''} ${p.TenLoai || ''} ${p.TenNCC || ''}`.toLowerCase().includes(q);
          })
          .slice(0, 6);
        const matchedInvs = quickInvoices
          .filter((hd) => {
            if (!q) return true;
            const itemTxt = Array.isArray(hd.items) ? hd.items.map((x) => `${x.MaSP || ''} ${x.TenSP || ''}`).join(' ') : '';
            return `${hd.MaHD || ''} ${hd.TenKH || ''} ${hd.TenNhanVien || ''} ${itemTxt}`.toLowerCase().includes(q);
          })
          .slice(0, 5);
        const matchedPOs = loadSupplierPOs()
          .filter((po) => {
            if (!q) return true;
            return `${po.id} ${po.tenNCC} ${po.maNCC} ${po.items.map((x) => x.TenSP).join(' ')}`.toLowerCase().includes(q);
          })
          .slice(0, 5);
        const matchedAlerts = storeAlerts
          .filter((a) => !q || `${a.title} ${a.detail} ${a.productCode || ''}`.toLowerCase().includes(q))
          .slice(0, 5);
        const matchedSuppliers = [...new Set(quickProducts.map((p) => p.TenNCC || p.MaNCC).filter(Boolean))]
          .filter((s) => !q || String(s).toLowerCase().includes(q))
          .slice(0, 5);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tìm kiếm toàn hệ thống"
            style={{ position: 'fixed', inset: 0, zIndex: 1300, background: 'rgba(15, 23, 42, 0.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '48px 16px 16px' }}
            onClick={() => setShowUniversalSearch(false)}
          >
            <div className="card" style={{ maxWidth: '820px', width: '100%', maxHeight: '82vh', overflowY: 'auto', padding: '16px' }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', borderBottom: '1px solid #E5E7EB', paddingBottom: '10px', marginBottom: '12px' }}>
                <input
                  autoFocus
                  value={universalQuery}
                  onChange={(e) => setUniversalQuery(e.target.value)}
                  placeholder="Universal Search (Ctrl+K): Gõ tên sản phẩm (VD: sữa tươi), mã HĐ, PO, NCC hoặc cảnh báo..."
                  style={{ flex: 1, fontSize: '14px', padding: '8px 12px' }}
                />
                <button type="button" className="btn-outline" onClick={() => setShowUniversalSearch(false)}>Đóng (Esc)</button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '12px', fontSize: '12.5px' }}>
                <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px' }}>
                  <b style={{ color: '#D32F2F', display: 'block', marginBottom: '6px' }}>Sản phẩm &amp; Tồn các chi nhánh ({matchedProds.length})</b>
                  {matchedProds.map((p) => {
                    const code = String(p.MaSP || '').trim().toUpperCase();
                    const bMap = branchStocks[code] || {};
                    return (
                      <div key={code} style={{ padding: '6px 0', borderBottom: '1px dashed #F3F4F6' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                          <b style={{ cursor: 'pointer', color: '#111827' }} onClick={() => { setShowUniversalSearch(false); setWarehouseIntent({ search: code, ts: Date.now() }); navigateDashboardTab('warehouse'); }}>
                            {p.TenSP} ({code})
                          </b>
                          <b style={{ color: '#D32F2F' }}>{Number(p.GiaBan || 0).toLocaleString()}đ</b>
                        </div>
                        <div style={{ fontSize: '11px', color: '#6B7280' }}>
                          Kho chính: <b>{p.SoLuongTonKho ?? 0}</b> · {WINMART_BRANCHES.slice(0, 3).map((b) => `${b.code}: ${bMap[b.id] ?? p.SoLuongTonKho ?? 0}`).join(' | ')}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px' }}>
                  <b style={{ color: '#D32F2F', display: 'block', marginBottom: '6px' }}>Đơn nhập PO ({matchedPOs.length}) &amp; Lịch sử bán ({matchedInvs.length})</b>
                  {matchedPOs.map((po) => (
                    <div key={po.id} style={{ padding: '4px 0', borderBottom: '1px dashed #F3F4F6', cursor: 'pointer' }} onClick={() => { setShowUniversalSearch(false); navigateDashboardTab('supply_chain'); }}>
                      <b>PO {po.id}</b> · {po.tenNCC} <span className="badge-ok">{po.status}</span>
                    </div>
                  ))}
                  {matchedInvs.map((hd) => (
                    <div key={hd.MaHD} style={{ padding: '4px 0', borderBottom: '1px dashed #F3F4F6', cursor: 'pointer' }} onClick={() => { setShowUniversalSearch(false); navigateDashboardTab('pos'); }}>
                      <b>HĐ #{hd.MaHD}</b> · {Number(hd.TongTien || 0).toLocaleString()}đ · {hd.TenNhanVien || 'POS'}
                    </div>
                  ))}
                </div>

                <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px' }}>
                  <b style={{ color: '#D32F2F', display: 'block', marginBottom: '6px' }}>Nhà cung cấp ({matchedSuppliers.length}) &amp; Cảnh báo ({matchedAlerts.length})</b>
                  {matchedSuppliers.map((sup) => (
                    <div key={sup} style={{ padding: '3px 0', fontSize: '12px', color: '#374151', cursor: 'pointer' }} onClick={() => { setShowUniversalSearch(false); navigateDashboardTab('warehouse'); }}>
                      • NCC: <b>{sup}</b>
                    </div>
                  ))}
                  {matchedAlerts.map((al) => (
                    <div key={al.id} style={{ padding: '4px 0', fontSize: '11.5px', color: '#991B1B', cursor: 'pointer' }} onClick={() => { setShowUniversalSearch(false); navigateDashboardTab('alerts'); }}>
                      ! {al.title}
                    </div>
                  ))}
                </div>

                <div style={{ border: '1px solid #FECACA', background: '#FFF5F5', borderRadius: '8px', padding: '10px' }}>
                  <b style={{ color: '#B71C1C', display: 'block', marginBottom: '6px' }}>Đi nhanh theo ngữ cảnh</b>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {[
                      { label: 'Mở POS Bán hàng', tab: 'pos' },
                      { label: 'Điều chuyển chi nhánh', tab: 'supply_chain' },
                      { label: 'Đổi trả 7 bước', tab: 'ops_finance' },
                      { label: 'Dự báo & Bổ sung PO', tab: 'forecast' },
                      { label: 'Lịch điều hành KM', tab: 'promo' },
                      { label: 'Customer 360', tab: 'customers' },
                    ].map((sc) => (
                      <button key={sc.label} type="button" className="btn-outline" style={{ padding: '4px 9px', fontSize: '11.5px', background: '#FFFFFF' }} onClick={() => { setShowUniversalSearch(false); navigateDashboardTab(sc.tab); }}>
                        {sc.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {qrLookupModalNode}
      </>
    );
  }

  const navigateDashboardTab = (tabId) => {
    setShowAlertsPop(false);
    if (tabId === 'promo') {
      setPromoIntent({ focusSection: 'PROMO', ts: Date.now() });
    } else if (tabId === 'report') {
      setPromoIntent({ focusSection: 'REPORT', ts: Date.now() });
    }
    setStaffTab(tabId);
  };

  const storeAlerts = evaluateStoreAlerts({
    products: quickProducts,
    invoices: quickInvoices,
    movements: getAllMovements(),
    lowStockConfig: loadLowStockConfig(),
    alertsState,
  });
  const unresolvedStoreAlerts = storeAlerts.filter((a) => !a.isResolved);
  const filteredHeaderAlerts = unresolvedStoreAlerts.filter((a) => {
    if (alertPopFilter === 'STOCK') return a.type === 'LOW_STOCK' || a.type === 'OUT_OF_STOCK';
    if (alertPopFilter === 'HSD') return a.type === 'NEAR_DATE' || a.type === 'EXPIRED';
    if (alertPopFilter === 'TX') return a.type === 'UNPAID_TX' || a.type === 'ABNORMAL_INVOICE' || a.type === 'UNDERSTAFFED_SHIFT' || a.type === 'ABNORMAL_IMPORT';
    return true;
  });

  const handleResolveHeaderAlert = (alertId) => {
    const next = saveAlertsState({
      ...alertsState,
      readIds: [...new Set([...(alertsState.readIds || []), alertId])],
      resolvedIds: [...new Set([...(alertsState.resolvedIds || []), alertId])],
    });
    setAlertsState(next);
  };

  const pendingOnlineCount = loadStaffOnlineOrders(quickInvoices).filter(
    (o) => o.OrderStatus === 'Chờ xác nhận' || o.OrderStatus === 'Đã xác nhận'
  ).length + (opsSyncTick ? 0 : 0);
  const openTicketsCount = loadAllSupportTickets().filter((t) => t.status !== 'Đã giải quyết').length;
  const unreadNoticesCount = loadInternalNotices().filter(
    (n) => !Array.isArray(n.readBy) || (user?.MaNV && !n.readBy.includes(String(user.MaNV)))
  ).length;
  const pendingApprovalsCount = loadApprovalQueue().filter((a) => a.status === 'Chờ duyệt').length;

  const sidebarNavItems = [
    {
      id: 'overview',
      label: 'Tổng quan',
      visible: true,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z" />
        </svg>
      ),
    },
    {
      id: 'pos',
      label: 'Đơn hàng',
      badge: pendingOnlineCount,
      visible: canUsePos,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="20" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="18" cy="20" r="1.4" fill="currentColor" stroke="none" />
          <path d="M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L20.5 7H6.2" />
        </svg>
      ),
    },
    {
      id: 'warehouse',
      label: 'Sản phẩm',
      visible: true,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 8l-9-5-9 5v8l9 5 9-5V8Z" />
          <path d="M3.3 7.3 12 12l8.7-4.7" />
          <line x1="12" y1="22" x2="12" y2="12" />
        </svg>
      ),
    },
    {
      id: 'customers',
      label: 'Khách hàng',
      badge: openTicketsCount,
      visible: true,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2 19a7 7 0 0 1 14 0" />
          <circle cx="18" cy="9" r="2.5" />
          <path d="M16.5 19a5 5 0 0 1 5.5 0" />
        </svg>
      ),
    },
    {
      id: 'staff',
      label: isManager ? 'Nhân viên & Ca' : 'Ca làm & Nội bộ',
      badge: unreadNoticesCount,
      visible: true,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="9" cy="11" r="2.5" />
          <path d="M14 10h4M14 14h4M6 16c1-1.5 5-1.5 6 0" />
        </svg>
      ),
    },
    {
      id: 'promo',
      label: 'Khuyến mãi',
      visible: isManager,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="8" width="18" height="4" rx="1" />
          <path d="M5 12v8h14v-8M12 8v12" />
          <path d="M12 8H8.5a2 2 0 1 1 0-4C10.5 4 12 8 12 8ZM12 8h3.5a2 2 0 1 0 0-4C13.5 4 12 8 12 8Z" />
        </svg>
      ),
    },
    {
      id: 'report',
      label: 'Báo cáo',
      visible: isManager,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="20" x2="18" y2="10" />
          <line x1="12" y1="20" x2="12" y2="4" />
          <line x1="6" y1="20" x2="6" y2="14" />
        </svg>
      ),
    },
    {
      id: 'assistant',
      label: 'Trợ lý AI',
      visible: true,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l1.9 4.2L18 9l-4.1 1.8L12 15l-1.9-4.2L6 9l4.1-1.8L12 3Z" />
          <path d="M5 17l.9 2 .1.1 2 .9-2 .9-.1.1-.9 2-.9-2-.1-.1-2-.9 2-.9.1-.1.9-2Z" />
        </svg>
      ),
    },
    {
      id: 'alerts',
      label: 'Cảnh báo',
      badge: unresolvedStoreAlerts.length,
      visible: true,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      ),
    },
    {
      id: 'manager_ops',
      label: 'Điều hành & Duyệt',
      badge: pendingApprovalsCount,
      visible: isManager,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      ),
    },
    {
      id: 'forecast',
      label: 'Dự báo & Bổ sung',
      visible: isManager || isWarehouse,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
          <polyline points="16 7 22 7 22 13" />
        </svg>
      ),
    },
    {
      id: 'supply_chain',
      label: 'Điều chuyển & NCC',
      visible: isManager || isWarehouse,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <rect x="1" y="3" width="15" height="13" />
          <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
          <circle cx="5.5" cy="18.5" r="2.5" />
          <circle cx="18.5" cy="18.5" r="2.5" />
        </svg>
      ),
    },
    {
      id: 'ops_finance',
      label: 'Đổi trả & Tài chính',
      visible: isManager || canUsePos,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      ),
    },
  ].filter((item) => item.visible);

  // Giao diện Quản lý chính kiểu WinMart Dashboard (Sidebar đỏ trái + Top bar trắng)
  return (
    <div className="wm-admin-shell">
      <style>{`
        .wm-admin-shell {
          min-height: 100vh;
          display: grid;
          grid-template-columns: 222px minmax(0, 1fr);
          background: #F4F6FA;
        }
        .wm-admin-sidebar {
          background: linear-gradient(180deg, #DC1C24 0%, #C6151C 62%, #B71219 100%);
          color: #FFFFFF;
          padding: 18px 12px 14px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          position: sticky;
          top: 0;
          height: 100vh;
          overflow-y: auto;
          z-index: 950;
          box-shadow: 4px 0 18px rgba(183, 28, 28, 0.16);
        }
        .wm-admin-brand {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 4px 8px 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.16);
          margin-bottom: 12px;
          cursor: pointer;
          background: transparent;
          border-top: none;
          border-left: none;
          border-right: none;
          color: #FFFFFF;
          width: 100%;
        }
        .wm-admin-nav-list {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .wm-admin-nav-btn {
          width: 100%;
          border: none;
          background: transparent;
          color: rgba(255, 255, 255, 0.92);
          border-radius: 10px;
          padding: 10px 13px;
          font-size: 13.5px;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 11px;
          cursor: pointer;
          text-align: left;
          transition: all 0.15s ease;
        }
        .wm-admin-nav-btn:hover {
          background: rgba(255, 255, 255, 0.15);
          color: #FFFFFF;
        }
        .wm-admin-nav-btn.active {
          background: #FFFFFF;
          color: #D32F2F;
          font-weight: 800;
          box-shadow: 0 4px 12px rgba(127, 29, 29, 0.25);
        }
        .wm-admin-side-card {
          margin-top: 14px;
          background: linear-gradient(155deg, rgba(255, 255, 255, 0.96) 0%, #FEF2F2 100%);
          border-radius: 14px;
          padding: 12px;
          color: #991B1B;
          text-align: center;
          box-shadow: 0 6px 16px rgba(0, 0, 0, 0.14);
        }
        .wm-admin-main-col {
          min-width: 0;
          display: flex;
          flex-direction: column;
        }
        .wm-admin-topbar {
          position: sticky;
          top: 0;
          z-index: 900;
          background: #FFFFFF;
          border-bottom: 1px solid #E5E7EB;
          padding: 10px 22px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          flex-wrap: wrap;
        }
        .wm-admin-search-form {
          flex: 1 1 280px;
          max-width: 440px;
          height: 40px;
          background: #F3F4F6;
          border: 1px solid #E5E7EB;
          border-radius: 999px;
          padding: 0 14px;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .wm-admin-search-form input {
          border: none !important;
          outline: none !important;
          background: transparent !important;
          flex: 1;
          min-width: 0;
          font-size: 13px;
          color: #1F2937;
        }
        @media (max-width: 920px) {
          .wm-admin-shell { grid-template-columns: 1fr; }
          .wm-admin-sidebar {
            position: static;
            height: auto;
            padding: 12px;
          }
          .wm-admin-nav-list {
            flex-direction: row;
            overflow-x: auto;
            gap: 6px;
            padding-bottom: 4px;
          }
          .wm-admin-nav-btn { width: auto; white-space: nowrap; padding: 7px 12px; font-size: 12.5px; }
          .wm-admin-side-card { display: none; }
        }
      `}</style>

      <aside className="wm-admin-sidebar" aria-label="Menu quản lý WinMart">
        <div>
          <button
            type="button"
            className="wm-admin-brand"
            onClick={() => navigateDashboardTab('overview')}
          >
            <div style={{ fontSize: '27px', fontWeight: 900, letterSpacing: '-0.7px', lineHeight: 1 }}>
              WinMart<sup style={{ fontSize: '15px', fontWeight: 900, color: '#FDE047', marginLeft: '1px' }}>+</sup>
            </div>
            <div style={{ fontSize: '11.5px', fontWeight: 700, fontStyle: 'italic', opacity: 0.92, marginTop: '3px' }}>
              Tươi ngon mỗi ngày
            </div>
          </button>

          <nav className="wm-admin-nav-list">
            {sidebarNavItems.map((item) => {
              const isActive =
                staffTab === item.id ||
                (item.id === 'report' && staffTab === 'promo_report');
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`wm-admin-nav-btn ${isActive ? 'active' : ''}`}
                  onClick={() => navigateDashboardTab(item.id)}
                >
                  {item.icon}
                  <span style={{ flex: 1 }}>{item.label}</span>
                  {Number(item.badge || 0) > 0 && (
                    <span
                      style={{
                        background: isActive ? '#D32F2F' : 'rgba(255,255,255,0.22)',
                        color: '#FFFFFF',
                        borderRadius: '999px',
                        padding: '1px 7px',
                        fontSize: '10.5px',
                        fontWeight: 800,
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              className="wm-admin-nav-btn"
              onClick={() => setShowAccountSettings(true)}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
              </svg>
              <span>Cài đặt</span>
            </button>

            <button
              type="button"
              className="wm-admin-nav-btn"
              onClick={() => setShowHelpModal(true)}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" />
                <circle cx="12" cy="17" r="0.6" fill="currentColor" />
              </svg>
              <span>Trợ giúp</span>
            </button>
          </nav>
        </div>

        <div className="wm-admin-side-card">
          <div style={{ fontWeight: 900, fontSize: '13.5px', color: '#DC2626', lineHeight: 1.25 }}>
            WinMart Đồng hành cùng bạn! ♥
          </div>
          <img
            src="/images/ui/promo-cart-art.jpg"
            alt="WinMart Đồng hành cùng bạn"
            style={{ width: '92px', height: '72px', objectFit: 'contain', margin: '6px auto 8px', display: 'block', mixBlendMode: 'multiply' }}
          />
          <button
            type="button"
            onClick={() => setViewMode('SHELF')}
            style={{
              width: '100%',
              border: '1px solid #FCA5A5',
              background: '#FFFFFF',
              color: '#B91C1C',
              borderRadius: '8px',
              padding: '6px 8px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            ← Quay lại kệ hàng
          </button>
        </div>
      </aside>

      <div className="wm-admin-main-col">
        <header className="wm-admin-topbar">
          <form
            className="wm-admin-search-form"
            onSubmit={(e) => {
              e.preventDefault();
              executeSmartQuery(globalSearch);
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <line x1="16.5" y1="16.5" x2="21" y2="21" />
            </svg>
            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Tìm kiếm đơn hàng, sản phẩm, khách hàng..."
            />
            <button
              type="button"
              onClick={() => {
                setUniversalQuery(globalSearch);
                setShowUniversalSearch(true);
              }}
              title="Mở Tìm kiếm toàn hệ thống (Ctrl + K)"
              style={{
                border: '1px solid #D1D5DB',
                background: '#FFFFFF',
                color: '#374151',
                borderRadius: '6px',
                padding: '2px 7px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Ctrl+K
            </button>
          </form>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', position: 'relative' }}>
            <button
              type="button"
              aria-label="Thông báo cửa hàng"
              onClick={() => setShowAlertsPop((v) => !v)}
              style={{
                position: 'relative',
                width: '38px',
                height: '38px',
                borderRadius: '999px',
                border: '1px solid #E5E7EB',
                background: '#FFFFFF',
                color: '#374151',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {unresolvedStoreAlerts.length > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '-2px',
                    right: '-2px',
                    minWidth: '17px',
                    height: '17px',
                    borderRadius: '999px',
                    background: '#D32F2F',
                    color: '#FFFFFF',
                    fontSize: '10px',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 4px',
                  }}
                >
                  {unresolvedStoreAlerts.length}
                </span>
              )}
            </button>

            {showAlertsPop && (
              <div
                style={{
                  position: 'absolute',
                  top: '46px',
                  right: '140px',
                  width: '360px',
                  maxWidth: 'calc(100vw - 32px)',
                  background: '#FFFFFF',
                  border: '1px solid #E5E7EB',
                  borderRadius: '14px',
                  boxShadow: '0 16px 36px rgba(15, 23, 42, 0.16)',
                  padding: '12px',
                  zIndex: 980,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <b style={{ fontSize: '13px', color: '#111827' }}>Cảnh báo tự động ({unresolvedStoreAlerts.length})</b>
                  <button
                    type="button"
                    onClick={() => navigateDashboardTab('alerts')}
                    style={{ background: 'transparent', border: 'none', color: '#D32F2F', fontSize: '12px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                  >
                    Xem tất cả →
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginBottom: '8px' }}>
                  {[
                    { id: 'ALL', label: 'Tất cả' },
                    { id: 'STOCK', label: 'Tồn/Hết' },
                    { id: 'HSD', label: 'Hạn SD' },
                    { id: 'TX', label: 'HĐ/Ca' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAlertPopFilter(f.id)}
                      style={{
                        border: '1px solid #E5E7EB',
                        borderRadius: '999px',
                        padding: '3px 9px',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: alertPopFilter === f.id ? '#FEF2F2' : '#FFFFFF',
                        color: alertPopFilter === f.id ? '#D32F2F' : '#4B5563',
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '250px', overflowY: 'auto', marginBottom: '8px' }}>
                  {filteredHeaderAlerts.length === 0 ? (
                    <div style={{ textAlign: 'center', color: '#6B7280', fontSize: '12px', padding: '12px' }}>
                      Không có cảnh báo chưa xử lý ở nhóm này.
                    </div>
                  ) : (
                    filteredHeaderAlerts.slice(0, 8).map((a) => (
                      <div key={a.id} style={{ border: '1px solid #F3F4F6', borderRadius: '8px', padding: '7px 9px', fontSize: '12px', background: '#FAFAFA' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', alignItems: 'center' }}>
                          <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#B91C1C' }}>
                            {ALERT_TYPE_META[a.type]?.label || a.type}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleResolveHeaderAlert(a.id)}
                            style={{ background: '#FFFFFF', border: '1px solid #D1D5DB', borderRadius: '5px', padding: '2px 6px', fontSize: '10.5px', fontWeight: 700, color: '#166534', cursor: 'pointer' }}
                          >
                            ✓ Đã xử lý
                          </button>
                        </div>
                        <div style={{ fontWeight: 700, color: '#111827', marginTop: '2px' }}>{a.title}</div>
                      </div>
                    ))
                  )}
                </div>

                <button
                  type="button"
                  className="btn-red"
                  style={{ width: '100%', padding: '7px 10px', fontSize: '12px', minHeight: 'auto' }}
                  onClick={() => navigateDashboardTab('alerts')}
                >
                  Mở Trung tâm Cảnh báo
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowAccountSettings(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                background: '#F9FAFB',
                border: '1px solid #E5E7EB',
                borderRadius: '999px',
                padding: '4px 12px 4px 5px',
                cursor: 'pointer',
              }}
            >
              <span
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '999px',
                  background: '#FEE2E2',
                  color: '#D32F2F',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {accountLabel.charAt(0).toUpperCase()}
              </span>
              <span style={{ textAlign: 'left', lineHeight: 1.15 }}>
                <b style={{ display: 'block', fontSize: '12.5px', color: '#111827' }}>{accountLabel}</b>
                <span style={{ fontSize: '11px', color: '#6B7280' }}>{user.ChucVu || 'Nhân viên'}</span>
              </span>
            </button>

            <button
              type="button"
              className="btn-outline"
              style={{ padding: '6px 11px', fontSize: '12px', minHeight: 'auto', borderRadius: '999px' }}
              onClick={() => setViewMode('SHELF')}
            >
              ← Kệ hàng
            </button>

            <button
              type="button"
              className="btn-red"
              style={{ padding: '6px 12px', fontSize: '12px', minHeight: 'auto', borderRadius: '999px' }}
              onClick={handleLogout}
            >
              Đăng xuất
            </button>
          </div>
        </header>

        <main style={{ maxWidth: '1380px', width: '100%', margin: '0 auto', padding: '18px 20px' }} ref={searchRef}>
          {/* Contextual Actions Bar: Thay đổi linh hoạt theo phân hệ đang chọn */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              marginBottom: '12px',
              background: '#FFFFFF',
              border: '1px solid #E5E7EB',
              borderRadius: '10px',
              padding: '8px 12px',
            }}
          >
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>
              Thao tác ngữ cảnh nhanh:
            </span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {(staffTab === 'warehouse'
                ? [
                    { label: '+ Điều chuyển chi nhánh', action: () => navigateDashboardTab('supply_chain') },
                    { label: 'AI Kiểm soát HSD & OCR', action: () => navigateDashboardTab('supply_chain') },
                    { label: 'Trạm bổ sung hàng loạt', action: () => navigateDashboardTab('forecast') },
                  ]
                : staffTab === 'pos'
                ? [
                    { label: 'Xử lý Đổi trả 7 bước', action: () => navigateDashboardTab('ops_finance') },
                    { label: 'Tra cứu hội viên WinClub', action: () => navigateDashboardTab('customers') },
                    { label: 'Nhật ký hoạt động Live', action: () => navigateDashboardTab('ops_finance') },
                  ]
                : staffTab === 'promo' || staffTab === 'report' || staffTab === 'promo_report'
                ? [
                    { label: 'Phân tích hiệu suất chi nhánh', action: () => navigateDashboardTab('report') },
                    { label: 'Kiểm soát Ngân sách', action: () => navigateDashboardTab('ops_finance') },
                    { label: 'Trung tâm Kiểm soát giá', action: () => navigateDashboardTab('supply_chain') },
                  ]
                : [
                    { label: 'Tìm nhanh toàn hệ thống (Ctrl+K)', action: () => setShowUniversalSearch(true) },
                    ...(canUsePos ? [{ label: '+ Tạo hóa đơn POS', action: () => navigateDashboardTab('pos') }] : []),
                    { label: 'Hộp thư Thông báo', action: () => navigateDashboardTab('alerts') },
                    ...(isManager ? [{ label: 'Dự đoán thất thoát', action: () => navigateDashboardTab('ops_finance') }] : []),
                  ]
              ).map((act) => (
                <button
                  key={act.label}
                  type="button"
                  className="btn-outline"
                  style={{ padding: '4px 10px', fontSize: '12px', minHeight: 'auto', borderColor: '#FCA5A5', color: '#B71C1C', background: '#FFFDFD' }}
                  onClick={act.action}
                >
                  {act.label}
                </button>
              ))}
            </div>
          </div>

          {staffTab === 'overview' && (
            <DashboardOverviewPage
              quickData={{ quickProducts, quickPromos, quickInvoices, quickStaff }}
              user={user}
              storeRole={storeRole}
              canUsePos={canUsePos}
              isManager={isManager}
              onNavigateTab={navigateDashboardTab}
              onOpenShelf={() => setViewMode('SHELF')}
            />
          )}
          {staffTab === 'customers' && (
            <CustomerWinClubPage
              quickData={{ quickProducts, quickPromos, quickInvoices, quickStaff }}
              user={user}
              isManager={isManager}
              canUsePos={canUsePos}
              onOpenPos={() => navigateDashboardTab('pos')}
            />
          )}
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
          {staffTab === 'staff' && (
            <StaffShiftPage intent={staffIntent} user={user} storeRole={storeRole} isManager={isManager} />
          )}
          {(staffTab === 'promo' || staffTab === 'report' || staffTab === 'promo_report') && isManager && (
            <PromoReportPage intent={promoIntent} onNavigateInvoices={() => navigateDashboardTab('pos')} />
          )}
          {staffTab === 'assistant' && (
            <AiAssistantPage
              user={user}
              role={storeRole}
              quickData={{ quickProducts, quickPromos, quickInvoices, quickStaff }}
              onNavigateTab={navigateDashboardTab}
            />
          )}
          {staffTab === 'alerts' && (
            <AlertsCenterPage
              quickData={{ quickProducts, quickPromos, quickInvoices, quickStaff }}
              onNavigateTab={navigateDashboardTab}
              onInspectProduct={(maSP) => {
                setWarehouseIntent({ alertMode: '', search: maSP, ts: Date.now() });
                navigateDashboardTab('warehouse');
              }}
            />
          )}
          {staffTab === 'manager_ops' && isManager && (
            <ManagerOperationsPage
              user={user}
              quickData={{ quickProducts, quickPromos, quickInvoices, quickStaff }}
              onNavigateTab={navigateDashboardTab}
            />
          )}
          {staffTab === 'forecast' && (isManager || isWarehouse) && (
            <DemandForecastPage
              user={user}
              quickData={{ quickProducts, quickPromos, quickInvoices, quickStaff }}
              onOpenWarehouseProduct={(maSP) => {
                setWarehouseIntent({ alertMode: '', search: maSP, ts: Date.now() });
                navigateDashboardTab('warehouse');
              }}
            />
          )}
          {staffTab === 'supply_chain' && (isManager || isWarehouse) && (
            <SupplyChainSuitePage
              user={user}
              isManager={isManager}
              quickData={{ quickProducts, quickPromos, quickInvoices, quickStaff }}
            />
          )}
          {staffTab === 'ops_finance' && (isManager || canUsePos) && (
            <OpsFinanceSuitePage
              user={user}
              isManager={isManager}
              quickData={{ quickProducts, quickPromos, quickInvoices, quickStaff }}
            />
          )}
        </main>
      </div>

      {showHelpModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
          onClick={() => setShowHelpModal(false)}
        >
          <div className="card" style={{ maxWidth: '460px', width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ color: '#D32F2F', margin: '0 0 8px' }}>Hướng dẫn nhanh WinMart POS</h3>
            <div style={{ fontSize: '13px', color: '#374151', lineHeight: 1.6 }}>
              <div>• <b>Tổng quan:</b> Theo dõi doanh thu, đơn hàng, top sản phẩm bán chạy và cảnh báo kho.</div>
              <div>• <b>Đơn hàng:</b> Lập hóa đơn POS, thanh toán Tiền mặt / QR VNPAY và chốt ca thu ngân.</div>
              <div>• <b>Sản phẩm:</b> Quản lý tồn kho theo lô FEFO, ngưỡng tồn thấp và hạn sử dụng.</div>
              <div>• <b>Khuyến mãi &amp; Báo cáo:</b> Quản lý CTKM, xuất báo cáo CSV và biểu đồ thống kê.</div>
            </div>
            <div style={{ marginTop: '14px', textAlign: 'right' }}>
              <button type="button" className="btn-red" style={{ padding: '6px 14px', fontSize: '12.5px', minHeight: 'auto' }} onClick={() => setShowHelpModal(false)}>
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {showUniversalSearch && (() => {
        const q = universalQuery.trim().toLowerCase();
        const branchStocks = ensureBranchStocks(quickProducts);
        const matchedProds = quickProducts
          .filter((p) => {
            if (!q) return true;
            return `${p.MaSP || ''} ${p.TenSP || ''} ${p.TenLoai || ''} ${p.TenNCC || ''}`.toLowerCase().includes(q);
          })
          .slice(0, 6);
        const matchedInvs = quickInvoices
          .filter((hd) => {
            if (!q) return true;
            const itemTxt = Array.isArray(hd.items) ? hd.items.map((x) => `${x.MaSP || ''} ${x.TenSP || ''}`).join(' ') : '';
            return `${hd.MaHD || ''} ${hd.TenKH || ''} ${hd.TenNhanVien || ''} ${itemTxt}`.toLowerCase().includes(q);
          })
          .slice(0, 5);
        const matchedPOs = loadSupplierPOs()
          .filter((po) => {
            if (!q) return true;
            return `${po.id} ${po.tenNCC} ${po.maNCC} ${po.items.map((x) => x.TenSP).join(' ')}`.toLowerCase().includes(q);
          })
          .slice(0, 5);
        const matchedAlerts = storeAlerts
          .filter((a) => !q || `${a.title} ${a.detail} ${a.productCode || ''}`.toLowerCase().includes(q))
          .slice(0, 5);
        const matchedSuppliers = [...new Set(quickProducts.map((p) => p.TenNCC || p.MaNCC).filter(Boolean))]
          .filter((s) => !q || String(s).toLowerCase().includes(q))
          .slice(0, 5);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tìm kiếm toàn hệ thống"
            style={{ position: 'fixed', inset: 0, zIndex: 1300, background: 'rgba(15, 23, 42, 0.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '48px 16px 16px' }}
            onClick={() => setShowUniversalSearch(false)}
          >
            <div className="card" style={{ maxWidth: '820px', width: '100%', maxHeight: '82vh', overflowY: 'auto', padding: '16px' }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', borderBottom: '1px solid #E5E7EB', paddingBottom: '10px', marginBottom: '12px' }}>
                <input
                  autoFocus
                  value={universalQuery}
                  onChange={(e) => setUniversalQuery(e.target.value)}
                  placeholder="Universal Search (Ctrl+K): Gõ tên sản phẩm (VD: sữa tươi), mã HĐ, PO, NCC hoặc cảnh báo..."
                  style={{ flex: 1, fontSize: '14px', padding: '8px 12px' }}
                />
                <button type="button" className="btn-outline" onClick={() => setShowUniversalSearch(false)}>Đóng (Esc)</button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '12px', fontSize: '12.5px' }}>
                <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px' }}>
                  <b style={{ color: '#D32F2F', display: 'block', marginBottom: '6px' }}>Sản phẩm &amp; Tồn các chi nhánh ({matchedProds.length})</b>
                  {matchedProds.map((p) => {
                    const code = String(p.MaSP || '').trim().toUpperCase();
                    const bMap = branchStocks[code] || {};
                    return (
                      <div key={code} style={{ padding: '6px 0', borderBottom: '1px dashed #F3F4F6' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                          <b style={{ cursor: 'pointer', color: '#111827' }} onClick={() => { setShowUniversalSearch(false); setWarehouseIntent({ search: code, ts: Date.now() }); navigateDashboardTab('warehouse'); }}>
                            {p.TenSP} ({code})
                          </b>
                          <b style={{ color: '#D32F2F' }}>{Number(p.GiaBan || 0).toLocaleString()}đ</b>
                        </div>
                        <div style={{ fontSize: '11px', color: '#6B7280' }}>
                          Kho chính: <b>{p.SoLuongTonKho ?? 0}</b> · {WINMART_BRANCHES.slice(0, 3).map((b) => `${b.code}: ${bMap[b.id] ?? p.SoLuongTonKho ?? 0}`).join(' | ')}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px' }}>
                  <b style={{ color: '#D32F2F', display: 'block', marginBottom: '6px' }}>Đơn nhập PO ({matchedPOs.length}) &amp; Lịch sử bán ({matchedInvs.length})</b>
                  {matchedPOs.map((po) => (
                    <div key={po.id} style={{ padding: '4px 0', borderBottom: '1px dashed #F3F4F6', cursor: 'pointer' }} onClick={() => { setShowUniversalSearch(false); navigateDashboardTab('supply_chain'); }}>
                      <b>PO {po.id}</b> · {po.tenNCC} <span className="badge-ok">{po.status}</span>
                    </div>
                  ))}
                  {matchedInvs.map((hd) => (
                    <div key={hd.MaHD} style={{ padding: '4px 0', borderBottom: '1px dashed #F3F4F6', cursor: 'pointer' }} onClick={() => { setShowUniversalSearch(false); navigateDashboardTab('pos'); }}>
                      <b>HĐ #{hd.MaHD}</b> · {Number(hd.TongTien || 0).toLocaleString()}đ · {hd.TenNhanVien || 'POS'}
                    </div>
                  ))}
                </div>

                <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px' }}>
                  <b style={{ color: '#D32F2F', display: 'block', marginBottom: '6px' }}>Nhà cung cấp ({matchedSuppliers.length}) &amp; Cảnh báo ({matchedAlerts.length})</b>
                  {matchedSuppliers.map((sup) => (
                    <div key={sup} style={{ padding: '3px 0', fontSize: '12px', color: '#374151', cursor: 'pointer' }} onClick={() => { setShowUniversalSearch(false); navigateDashboardTab('warehouse'); }}>
                      • NCC: <b>{sup}</b>
                    </div>
                  ))}
                  {matchedAlerts.map((al) => (
                    <div key={al.id} style={{ padding: '4px 0', fontSize: '11.5px', color: '#991B1B', cursor: 'pointer' }} onClick={() => { setShowUniversalSearch(false); navigateDashboardTab('alerts'); }}>
                      ! {al.title}
                    </div>
                  ))}
                </div>

                <div style={{ border: '1px solid #FECACA', background: '#FFF5F5', borderRadius: '8px', padding: '10px' }}>
                  <b style={{ color: '#B71C1C', display: 'block', marginBottom: '6px' }}>Đi nhanh theo ngữ cảnh</b>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {[
                      { label: 'Mở POS Bán hàng', tab: 'pos' },
                      { label: 'Điều chuyển chi nhánh', tab: 'supply_chain' },
                      { label: 'Đổi trả 7 bước', tab: 'ops_finance' },
                      { label: 'Dự báo & Bổ sung PO', tab: 'forecast' },
                      { label: 'Lịch điều hành KM', tab: 'promo' },
                      { label: 'Customer 360', tab: 'customers' },
                    ].map((sc) => (
                      <button key={sc.label} type="button" className="btn-outline" style={{ padding: '4px 9px', fontSize: '11.5px', background: '#FFFFFF' }} onClick={() => { setShowUniversalSearch(false); navigateDashboardTab(sc.tab); }}>
                        {sc.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {qrLookupModalNode}
      {accountSettingsModalNode}
    </div>
  );
}