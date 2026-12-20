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
import {
  BRAND_PROFILES,
  resolveProductBrandAndBanner,
} from './utils/brandBannerMapping.js';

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

// Lấy URL backend từ biến môi trường Vite/Vercel (để trống nếu chưa deploy backend public)
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

const DEFAULT_BRAND_IMAGE = '/images/brands/default-brand.png';

const BRAND_SVG_FALLBACK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="60" viewBox="0 0 160 60"><rect width="160" height="60" fill="#FFF5F5"/><text x="80" y="36" text-anchor="middle" fill="#B71C1C" font-family="Arial,sans-serif" font-size="13" font-weight="700">Brand</text></svg>'
  );

// Chuẩn hóa đường dẫn ảnh tĩnh nằm trong public/images/
const resolveAssetUrl = (rawPath, fallback = DEFAULT_BRAND_IMAGE) => {
  if (!rawPath) return fallback;
  const trimmed = String(rawPath).trim();
  if (!trimmed || trimmed.startsWith('blob:')) return fallback;
  if (/^(https?:\/\/|data:image\/)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/public/')) return trimmed.replace(/^\/public/, '');
  if (trimmed.startsWith('/')) return trimmed;
  return `/${trimmed}`;
};

// Fallback 2 tầng cho ảnh thương hiệu: file PNG dự phòng -> SVG nội tuyến (chặn lặp vô hạn)
const handleBrandImgError = (e) => {
  const img = e.currentTarget;
  const stage = img.dataset.imgStage || '0';

  if (stage === '0' && !img.src.endsWith(DEFAULT_BRAND_IMAGE)) {
    img.dataset.imgStage = '1';
    img.src = DEFAULT_BRAND_IMAGE;
    return;
  }

  if (stage !== '2') {
    img.dataset.imgStage = '2';
    img.src = BRAND_SVG_FALLBACK;
    return;
  }

  img.onerror = null;
};

// Danh sách thương hiệu mặc định (hiển thị ngay cả khi Vercel chưa nối backend FastAPI)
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

  // 'STAFF' | 'CUSTOMER' | 'LOGIN'
  const [viewMode, setViewMode] = useState(() => {
    const s = localStorage.getItem('winmart_user');
    return s ? 'STAFF' : 'CUSTOMER';
  });

  const [tab, setTab] = useState('pos');
  const [brands, setBrands] = useState(FALLBACK_BRANDS);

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
  const [searchFocused, setSearchFocused] = useState(false);
  const [posLevel1Id, setPosLevel1Id] = useState('');
  const [posLevel2Id, setPosLevel2Id] = useState('');
  const [posInvoiceJump, setPosInvoiceJump] = useState(null);
  const [warehouseIntent, setWarehouseIntent] = useState(null);
  const [staffIntent, setStaffIntent] = useState(null);
  const [promoIntent, setPromoIntent] = useState(null);
  const [showMegaMenu, setShowMegaMenu] = useState(false);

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
    if (!user || viewMode !== 'STAFF') return;
    getPosProductsApi().then((d) => setQuickProducts(Array.isArray(d) ? d : [])).catch(() => {});
    getPromotionsApi().then((d) => setQuickPromos(Array.isArray(d) ? d : [])).catch(() => {});
    getRecentInvoicesApi().then((d) => setQuickInvoices(Array.isArray(d) ? d : [])).catch(() => {});
    if ((user.ChucVu || '').toLowerCase().includes('cửa hàng trưởng')) {
      getStaffApi().then((d) => setQuickStaff(Array.isArray(d) ? d : [])).catch(() => {});
    } else {
      setQuickStaff([]);
    }
  }, [user, viewMode]);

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
    setViewMode('STAFF');
  };

  const handleLogout = () => {
    localStorage.removeItem('winmart_user');
    setTab('pos');
    setGlobalSearch('');
    setPosLevel1Id('');
    setPosLevel2Id('');
    setShowMegaMenu(false);
    setUser(null);
    setViewMode('CUSTOMER');
  };

  const handleSelectMegaItem = (item) => {
    setShowMegaMenu(false);
    setTab('pos');
    setGlobalSearch('');
    setPosLevel1Id(item.level1Id || '');
    setPosLevel2Id(item.level2Id || '');
  };

  const handleSelectBrand = (brand) => {
    const meta = resolveProductBrandAndBanner(brand);
    const profile = BRAND_PROFILES[meta.brandId];
    const filterKeyword =
      profile?.keywords?.[0] ||
      meta.brandName ||
      pick(brand, 'TenNCC', 'tenncc', 'MaNCC', 'mancc') ||
      '';

    setViewMode('STAFF');
    setTab('pos');
    setPosLevel1Id('');
    setPosLevel2Id('');
    setGlobalSearch(String(filterKeyword).trim());
    setSearchFocused(false);
    setShowMegaMenu(false);
  };

  const handleGoHomePos = () => {
    if (!user) {
      setViewMode('CUSTOMER');
      return;
    }
    setViewMode('STAFF');
    setTab('pos');
    setPosLevel1Id('');
    setPosLevel2Id('');
    setGlobalSearch('');
  };

  const handleJumpToCart = () => {
    setViewMode('STAFF');
    setTab('pos');
    setTimeout(() => {
      const el = document.getElementById('pos-cart-panel');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  if (viewMode === 'LOGIN') {
    return (
      <Login
        onLoginSuccess={handleLoginSuccess}
        onBackToCustomer={() => setViewMode('CUSTOMER')}
      />
    );
  }

  if (!user || viewMode === 'CUSTOMER') {
    return (
      <div style={{ minHeight: '100vh', background: '#F4F6F8' }}>
        {user && (
          <div
            style={{
              padding: '8px 18px',
              background: '#FFF5F5',
              borderBottom: '1px solid #FECACA',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '12.5px', color: '#B71C1C', fontWeight: 600 }}>
              Đang xem Giao diện Khách hàng · Nhân viên: <b>{user.HoTen || user.MaNV}</b>
            </span>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '4px 12px', fontSize: '12px', minHeight: 'auto', background: '#FFFFFF', whiteSpace: 'nowrap' }}
              onClick={() => setViewMode('STAFF')}
            >
              Quay lại View Nhân viên
            </button>
          </div>
        )}

        <CustomerStoreView onOpenStaffLogin={() => setViewMode(user ? 'STAFF' : 'LOGIN')} />
      </div>
    );
  }

  const isManager = (user.ChucVu || '').toLowerCase().includes('cửa hàng trưởng');
  const cartItemCount = cart.reduce((sum, item) => sum + Number(item.SoLuong || 0), 0);
  const qNorm = normalizeVietnamese(globalSearch);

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
    <div className="wm-app-shell">
      <style>{`
        .wm-app-shell {
          min-height: 100vh;
          background: #F4F6F8;
          color: #1F2937;
          display: flex;
          flex-direction: column;
        }
        .wm-shell-wrap {
          width: 100%;
          max-width: 1420px;
          margin: 0 auto;
          padding: 0 16px;
        }
        .wm-shell-status {
          background: #FFF5F5;
          border-bottom: 1px solid #FECACA;
          padding: 7px 0;
          font-size: 12.5px;
          color: #7F1D1D;
        }
        .wm-shell-status-inner {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }
        .wm-shell-mode-pill {
          background: #D32F2F;
          color: #FFFFFF;
          font-weight: 800;
          font-size: 11px;
          padding: 2px 9px;
          border-radius: 6px;
          letter-spacing: 0.2px;
          white-space: nowrap;
        }
        .wm-shell-sticky {
          position: sticky;
          top: 0;
          z-index: 900;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08);
        }
        .wm-shell-topbar {
          background: linear-gradient(90deg, #B71C1C 0%, #D32F2F 55%, #E53935 100%);
          color: #FFFFFF;
          padding: 10px 0;
        }
        .wm-shell-toprow {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }
        .wm-shell-brand {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: transparent;
          border: none;
          color: #FFFFFF;
          cursor: pointer;
          text-align: left;
          flex-shrink: 0;
        }
        .wm-shell-logo {
          background: #FFFFFF;
          color: #D32F2F;
          font-weight: 900;
          font-size: 15px;
          padding: 6px 10px;
          border-radius: 8px;
          line-height: 1;
        }
        .wm-shell-search-wrap {
          position: relative;
          flex: 1 1 300px;
          max-width: 540px;
        }
        .wm-shell-search-box {
          height: 40px;
          background: #FFFFFF;
          border-radius: 999px;
          padding: 0 6px 0 16px;
          display: flex;
          align-items: center;
          gap: 6px;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.14);
        }
        .wm-shell-search-box input {
          flex: 1;
          min-width: 0;
          border: none !important;
          outline: none !important;
          box-shadow: none !important;
          background: transparent !important;
          font-size: 13px;
          color: #1F2937;
          padding: 0 !important;
        }
        .wm-shell-suggest-btn {
          background: #FFF5F5;
          color: #B71C1C;
          border: 1px solid #FECACA;
          border-radius: 999px;
          padding: 4px 10px;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .wm-shell-submit-btn {
          background: #D32F2F;
          color: #FFFFFF;
          border: none;
          border-radius: 999px;
          padding: 6px 13px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .wm-shell-dropdown {
          position: absolute;
          top: calc(100% + 8px);
          left: 0;
          right: 0;
          background: #FFFFFF;
          color: #1F2937;
          border: 1px solid #E5E7EB;
          border-radius: 12px;
          padding: 12px;
          box-shadow: 0 14px 30px rgba(0, 0, 0, 0.16);
          z-index: 980;
          max-height: 420px;
          overflow-y: auto;
        }
        .wm-shell-drop-item {
          width: 100%;
          text-align: left;
          background: #FFFFFF;
          border: 1px solid #F3F4F6;
          border-radius: 8px;
          padding: 7px 10px;
          font-size: 12.5px;
          color: #1F2937;
          cursor: pointer;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          margin-top: 4px;
        }
        .wm-shell-drop-item:hover {
          background: #FFF5F5;
          border-color: #FECACA;
        }
        .wm-shell-utils {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-shrink: 0;
        }
        .wm-shell-cart-btn {
          background: #FFFFFF;
          color: #D32F2F;
          border: none;
          border-radius: 999px;
          padding: 7px 14px;
          font-size: 12.5px;
          font-weight: 800;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
        }
        .wm-shell-cart-count {
          background: #FFF5F5;
          border: 1px solid #FECACA;
          color: #B71C1C;
          border-radius: 999px;
          padding: 1px 7px;
          font-size: 11px;
        }
        .wm-shell-subnav {
          background: #FFFFFF;
          border-bottom: 1px solid #E5E7EB;
        }
        .wm-shell-subrow {
          display: flex;
          align-items: center;
          gap: 20px;
          flex-wrap: wrap;
          min-height: 44px;
        }
        .wm-shell-cat-wrap {
          position: relative;
        }
        .wm-shell-cat-btn {
          background: transparent;
          border: none;
          color: #1F2937;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          padding: 10px 2px;
          white-space: nowrap;
        }
        .wm-shell-cat-btn:hover {
          color: #D32F2F;
        }
        .wm-shell-megamenu {
          position: absolute;
          top: calc(100% + 2px);
          left: 0;
          width: min(680px, calc(100vw - 32px));
          background: #FFFFFF;
          border: 1px solid #FECACA;
          border-radius: 12px;
          box-shadow: 0 16px 34px rgba(0, 0, 0, 0.14);
          padding: 14px;
          z-index: 970;
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
          gap: 12px;
        }
        .wm-shell-mega-title {
          font-size: 11.5px;
          font-weight: 800;
          color: #B71C1C;
          text-transform: uppercase;
          margin-bottom: 6px;
        }
        .wm-shell-mega-item {
          display: block;
          width: 100%;
          text-align: left;
          background: transparent;
          border: none;
          border-radius: 6px;
          padding: 5px 7px;
          font-size: 12.5px;
          color: #374151;
          cursor: pointer;
        }
        .wm-shell-mega-item:hover {
          background: #FFF5F5;
          color: #D32F2F;
          font-weight: 600;
        }
        .wm-shell-nav {
          display: flex;
          align-items: center;
          gap: 18px;
          flex-wrap: wrap;
        }
        .wm-shell-nav-btn {
          background: transparent;
          border: none;
          border-bottom: 2px solid transparent;
          padding: 11px 2px;
          font-size: 13px;
          font-weight: 600;
          color: #374151;
          cursor: pointer;
          white-space: nowrap;
        }
        .wm-shell-nav-btn:hover,
        .wm-shell-nav-btn.active {
          color: #D32F2F;
          border-bottom-color: #D32F2F;
          font-weight: 700;
        }
        .wm-shell-main {
          flex: 1;
          width: 100%;
          max-width: 1420px;
          margin: 0 auto;
          padding: 16px;
        }
        .wm-staff-workspace {
          display: grid;
          grid-template-columns: 240px minmax(0, 1fr);
          gap: 16px;
          align-items: start;
        }
        .wm-kiot-sidebar {
          position: sticky;
          top: 146px;
        }
        .wm-kiot-cards {
          display: grid;
          grid-template-columns: 1fr;
          gap: 10px;
        }
        .wm-kiot-card {
          width: 100%;
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 12px;
          padding: 14px;
          display: flex;
          align-items: center;
          gap: 12px;
          text-align: left;
          cursor: pointer;
          transition: background-color 0.15s, border-color 0.15s, box-shadow 0.15s;
        }
        .wm-kiot-card:hover:not(:disabled):not(.active) {
          background: #FFF5F5;
          border-color: #FECACA;
        }
        .wm-kiot-card.active {
          background: #D32F2F;
          border-color: #B71C1C;
          color: #FFFFFF;
          box-shadow: 0 6px 16px rgba(211, 47, 47, 0.22);
        }
        .wm-kiot-card:disabled {
          opacity: 0.52;
          cursor: not-allowed;
          background: #F9FAFB;
        }
        .wm-kiot-num {
          font-size: 22px;
          font-weight: 900;
          font-style: italic;
          line-height: 1;
          color: #D32F2F;
          min-width: 32px;
          flex-shrink: 0;
        }
        .wm-kiot-card.active .wm-kiot-num {
          color: #FFFFFF;
        }
        .wm-kiot-title {
          font-size: 13.5px;
          font-weight: 800;
          color: #1F2937;
          line-height: 1.25;
        }
        .wm-kiot-card.active .wm-kiot-title {
          color: #FFFFFF;
        }
        .wm-kiot-sub {
          font-size: 11.5px;
          color: #6B7280;
          margin-top: 3px;
          line-height: 1.35;
        }
        .wm-kiot-card.active .wm-kiot-sub {
          color: rgba(255, 255, 255, 0.9);
        }
        .wm-staff-content {
          min-width: 0;
        }
        .wm-brands-strip {
          margin-top: 14px;
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 12px;
          padding: 12px;
        }
        .wm-brands-title {
          font-size: 12px;
          font-weight: 800;
          color: #374151;
          margin-bottom: 8px;
          text-transform: uppercase;
        }
        .wm-brands-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }
        .wm-brand-card {
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          padding: 8px 6px;
          border: 1px solid #F3F4F6;
          border-radius: 8px;
          background: #FAFAFA;
          cursor: pointer;
          font: inherit;
          transition: border-color 0.15s, background-color 0.15s;
        }
        .wm-brand-card:hover {
          border-color: #FECACA;
          background: #FFF5F5;
        }
        .wm-brand-img {
          width: 100%;
          height: 38px;
          object-fit: contain;
        }
        .wm-brand-name {
          font-size: 11px;
          font-weight: 600;
          color: #4B5563;
          text-align: center;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 100%;
        }
        .wm-shell-btn-ghost {
          background: #FFFFFF;
          color: #1F2937;
          border: 1px solid #D1D5DB;
          border-radius: 8px;
          padding: 5px 11px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }
        .wm-shell-btn-ghost:hover {
          border-color: #D32F2F;
          color: #D32F2F;
          background: #FFF5F5;
        }
        .wm-shell-btn-red {
          background: #D32F2F;
          color: #FFFFFF;
          border: none;
          border-radius: 8px;
          padding: 6px 12px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .wm-shell-btn-red:hover {
          background: #B71C1C;
        }
        .wm-shell-chips {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
        }
        .wm-shell-chip {
          background: #FFF5F5;
          color: #B71C1C;
          border: 1px solid #FECACA;
          border-radius: 999px;
          padding: 4px 10px;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
        }
        .wm-shell-chip:hover {
          background: #D32F2F;
          color: #FFFFFF;
          border-color: #D32F2F;
        }
        @media (max-width: 900px) {
          .wm-staff-workspace {
            grid-template-columns: 1fr;
            gap: 12px;
          }
          .wm-kiot-sidebar {
            position: static;
          }
          .wm-kiot-cards {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 760px) {
          .wm-shell-search-wrap {
            order: 3;
            flex: 1 1 100%;
            max-width: 100%;
          }
        }
      `}</style>

      <header className="wm-shell-sticky">
        <div className="wm-shell-status" role="region" aria-label="Trạng thái chế độ nhân viên">
          <div className="wm-shell-wrap wm-shell-status-inner">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="wm-shell-mode-pill">CHẾ ĐỘ NHÂN VIÊN</span>
              <span>
                Đang thao tác nội bộ: <b>{user.HoTen || 'Nhân viên'}</b> ·{' '}
                <b>{user.ChucVu || 'Chưa rõ chức vụ'}</b>
                {user.MaNV ? ` (${user.MaNV})` : ''}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="wm-shell-btn-ghost"
                onClick={() => setViewMode('CUSTOMER')}
              >
                Xem giao diện khách hàng
              </button>
              <button
                type="button"
                className="wm-shell-btn-red"
                onClick={handleLogout}
              >
                Đăng xuất
              </button>
            </div>
          </div>
        </div>

        <div className="wm-shell-topbar">
          <div className="wm-shell-wrap wm-shell-toprow">
            <button
              type="button"
              className="wm-shell-brand"
              onClick={handleGoHomePos}
              title="Về trang Bán hàng POS"
            >
              <span className="wm-shell-logo">WinMart</span>
              <span>
                <div style={{ fontSize: '13.5px', fontWeight: 800, lineHeight: 1.15 }}>WINMART POS &amp; STORE</div>
                <div style={{ fontSize: '11px', opacity: 0.92 }}>Quản lý nội bộ &amp; Bán hàng tại cửa hàng</div>
              </span>
            </button>

            <div className="wm-shell-search-wrap" ref={searchRef}>
              <form
                className="wm-shell-search-box"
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
                  className="wm-shell-suggest-btn"
                  onClick={() => setSearchFocused((v) => !v)}
                  title="Gợi ý truy vấn nhanh"
                >
                  Gợi ý nhanh
                </button>
                <button type="submit" className="wm-shell-submit-btn">
                  Tìm
                </button>
              </form>

              {searchFocused && (
                <div className="wm-shell-dropdown" role="listbox" aria-label="Gợi ý và kết quả truy vấn nhanh">
                  <div style={{ marginBottom: qNorm ? '10px' : 0 }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', marginBottom: '6px' }}>
                      GỢI Ý TRUY VẤN NHANH
                    </div>
                    <div className="wm-shell-chips">
                      {quickQueryPresets.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          className="wm-shell-chip"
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
                              <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', padding: '2px 4px' }}>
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
                                    className="wm-shell-drop-item"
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
                              <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', padding: '2px 4px' }}>
                                CHƯƠNG TRÌNH KHUYẾN MÃI
                              </div>
                              {matchedQuickPromos.map((km, idx) => {
                                const maKM = String(pick(km, 'MaKM', 'makm') ?? '');
                                const tenKM = String(pick(km, 'TenCTKM', 'tenctkm') ?? '');
                                return (
                                  <button
                                    key={`${maKM}-${idx}`}
                                    type="button"
                                    className="wm-shell-drop-item"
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
                                    <span style={{ color: '#D32F2F', fontSize: '12px', fontWeight: 700 }}>
                                      Xem ưu đãi
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {matchedQuickInvoices.length > 0 && (
                            <div style={{ marginBottom: matchedQuickStaff.length > 0 ? '8px' : 0 }}>
                              <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', padding: '2px 4px' }}>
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
                                    className="wm-shell-drop-item"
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
                              <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', padding: '2px 4px' }}>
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
                                    className="wm-shell-drop-item"
                                    onClick={() => {
                                      setSearchFocused(false);
                                      setStaffIntent({ deptId: '', subGroupId: '', search: maNV, ts: Date.now() });
                                      setTab('staff');
                                    }}
                                  >
                                    <span>
                                      <b>{maNV}</b> · {hoTen} ({chucVu})
                                    </span>
                                    <span style={{ color: '#374151', fontSize: '12px', fontWeight: 700 }}>
                                      Mở hồ sơ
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

            <div className="wm-shell-utils">
              <button type="button" className="wm-shell-cart-btn" onClick={handleJumpToCart}>
                <span>Giỏ hàng</span>
                <span className="wm-shell-cart-count">{cartItemCount}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="wm-shell-subnav">
          <div className="wm-shell-wrap wm-shell-subrow">
            <div className="wm-shell-cat-wrap" ref={menuRef}>
              <button
                type="button"
                className="wm-shell-cat-btn"
                aria-expanded={showMegaMenu}
                onClick={() => setShowMegaMenu((v) => !v)}
              >
                Danh mục sản phẩm {showMegaMenu ? '-' : '+'}
              </button>

              {showMegaMenu && (
                <div className="wm-shell-megamenu" role="menu" aria-label="Danh mục sản phẩm WinMart">
                  {MEGA_MENU_GROUPS.map((group) => (
                    <div key={group.title}>
                      <div className="wm-shell-mega-title">{group.title}</div>
                      {group.items.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          className="wm-shell-mega-item"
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

            <nav className="wm-shell-nav" aria-label="Điều hướng phân hệ">
              <button
                type="button"
                className={`wm-shell-nav-btn ${tab === 'pos' ? 'active' : ''}`}
                onClick={() => setTab('pos')}
              >
                Bán hàng (POS)
              </button>
              <button
                type="button"
                className={`wm-shell-nav-btn ${tab === 'warehouse' ? 'active' : ''}`}
                onClick={() => setTab('warehouse')}
              >
                Kho &amp; Hạn sử dụng
              </button>
              {isManager && (
                <>
                  <button
                    type="button"
                    className={`wm-shell-nav-btn ${tab === 'staff' ? 'active' : ''}`}
                    onClick={() => setTab('staff')}
                  >
                    Nhân sự &amp; Phân ca
                  </button>
                  <button
                    type="button"
                    className={`wm-shell-nav-btn ${tab === 'promo_report' ? 'active' : ''}`}
                    onClick={() => setTab('promo_report')}
                  >
                    Khuyến mãi &amp; Báo cáo
                  </button>
                </>
              )}
            </nav>
          </div>
        </div>
      </header>

      <main className="wm-shell-main">
        <div className="wm-staff-workspace">
          <aside className="wm-kiot-sidebar" aria-label="Điều hướng phân hệ nhân viên">
            <div className="wm-kiot-cards">
              {[
                {
                  num: '01',
                  id: 'pos',
                  title: 'Bán hàng (POS)',
                  sub: 'Quét mã, tạo hóa đơn & chốt ca',
                  locked: false,
                },
                {
                  num: '02',
                  id: 'warehouse',
                  title: 'Kho & Hạn sử dụng',
                  sub: 'Tồn kho, nhập hàng & xử lý cận date',
                  locked: false,
                },
                {
                  num: '03',
                  id: 'promo_report',
                  title: 'Khuyến mãi & Báo cáo',
                  sub: isManager ? 'CTKM hội viên & doanh thu ca' : 'Chỉ dành cho Cửa hàng trưởng',
                  locked: !isManager,
                },
                {
                  num: '04',
                  id: 'staff',
                  title: 'Nhân sự & Phân ca',
                  sub: isManager ? 'Hồ sơ nhân viên, tài khoản & phân ca' : 'Chỉ dành cho Cửa hàng trưởng',
                  locked: !isManager,
                },
              ].map((item) => {
                const isActive = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.locked}
                    className={`wm-kiot-card ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      if (!item.locked) setTab(item.id);
                    }}
                  >
                    <span className="wm-kiot-num">{item.num}</span>
                    <span>
                      <div className="wm-kiot-title">{item.title}</div>
                      <div className="wm-kiot-sub">{item.sub}</div>
                    </span>
                  </button>
                );
              })}
            </div>

            {brands.length > 0 && (
              <div className="wm-brands-strip" aria-label="Thương hiệu đối tác">
                <div className="wm-brands-title">Thương hiệu nổi bật</div>
                <div className="wm-brands-grid">
                  {brands.map((brand, idx) => {
                    const key = pick(brand, 'MaNCC', 'mancc', 'id') ?? idx;
                    const meta = resolveProductBrandAndBanner(brand);
                    const name = meta.brandName || pick(brand, 'TenNCC', 'tenncc', 'name') || 'WinMart';
                    const imgSrc = resolveAssetUrl(
                      meta.brandLogo || pick(brand, 'HinhAnhBrand', 'hinhanhbrand', 'logo'),
                      DEFAULT_BRAND_IMAGE
                    );
                    const keyword = BRAND_PROFILES[meta.brandId]?.keywords?.[0] || name;
                    const isSelected =
                      tab === 'pos' &&
                      Boolean(globalSearch.trim()) &&
                      normalizeVietnamese(globalSearch) === normalizeVietnamese(keyword);

                    return (
                      <button
                        key={key}
                        type="button"
                        className="wm-brand-card"
                        aria-pressed={isSelected}
                        style={
                          isSelected
                            ? { borderColor: '#D32F2F', background: '#FFF5F5' }
                            : undefined
                        }
                        title={`Lọc sản phẩm theo ${name}`}
                        onClick={() => handleSelectBrand(brand)}
                      >
                        <img
                          className="wm-brand-img"
                          src={imgSrc}
                          alt={name}
                          onError={handleBrandImgError}
                        />
                        <span className="wm-brand-name">{name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>

          <section className="wm-staff-content">
            {tab === 'pos' && (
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
              />
            )}
            {tab === 'warehouse' && <WarehousePage user={user} intent={warehouseIntent} />}
            {tab === 'staff' && isManager && <StaffShiftPage intent={staffIntent} />}
            {tab === 'promo_report' && isManager && <PromoReportPage intent={promoIntent} />}
          </section>
        </div>
      </main>
    </div>
  );
}