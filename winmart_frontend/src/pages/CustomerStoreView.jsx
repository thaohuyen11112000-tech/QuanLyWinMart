import { useEffect, useMemo, useRef, useState } from 'react';
import { FULL_CATALOG_PRODUCTS, syncUnifiedCatalog } from '../data/fullCatalog.js';
import { loadSharedCatalog, saveSharedCatalog, subscribeSharedCatalog } from '../utils/catalogSync.js';
import {
  getPosProductsApi,
  getPromotionsApi,
  checkoutApi,
  cacheEInvoiceMeta,
  getCustomerByPhoneApi,
  recordLocalLoyaltyTx,
} from '../api';
import EInvoiceModal from '../components/EInvoiceModal.jsx';
import VnpayGatewayModal from '../components/VnpayGatewayModal.jsx';
import { BrandVectorMark } from '../utils/paymentBankLogos.jsx';
import { getProductImageSrc, handleProductImageError } from '../data/catalogImages.js';
import {
  FOOTER_INFO_CONTENT,
  PAYMENT_INFO_CONTENT,
  SOCIAL_CHANNELS,
} from '../data/footerInfoContent.js';
import {
  applyStoredPricingFallback,
  normalizeMaSP,
  PRICING_STORAGE_KEY,
  PRICING_UPDATED_EVENT,
  writeSavedPricingMap,
  readSavedPricingMap,
  getCatalogItemKey,
} from '../data/catalogPricingStore.js';
import { resolveCanonicalCategory } from '../utils/categoryCanonicalizer.js';
import {
  AREA_DIRECTORY,
  FALLBACK_VN_ADDRESS_TREE,
  GRAB_DELIVERY_TIERS,
  buildGoogleMapsUrls,
  buildGrabDispatchSession,
  calculateGrabShippingFee,
  findNearestStoreByCoords,
  findNearestStoresRanked,
  resolveStoreByArea,
} from '../data/winmartStores.js';
import {
  WINX_ACTIVE_PHONE_KEY,
  WINX_POINT_VALUE_VND,
  WINX_UPDATED_EVENT,
  normalizePhone,
  loadWinxMembers,
  saveWinxMembers,
  findOrCreateWinxMember,
  calculateWinxCheckout,
  commitWinxOrderTransaction,
} from '../data/winxMemberStore.js';
import { DetailModal } from '../components/HierarchyUi.jsx';
import ProductDetailView from '../components/ProductDetailView.jsx';
import CustomerPortalModal from '../components/CustomerPortalModal.jsx';
import GrabTrackingModal from '../components/GrabTrackingModal.jsx';
import CustomerEngagementSection from '../components/CustomerEngagementSection.jsx';
import {
  ENGAGEMENT_EVENT,
  buildBudgetSmartCart,
  loadClaimedRewardVouchers,
  recordMissionProgress,
  unlockOrderScratchCard,
} from '../utils/customerEngagementStore.js';
import {
  CUSTOMER_NOTIFS_KEY,
  clearSearchHistory,
  loadCustomerNotifications,
  loadSearchHistory,
  loadWishlistCodes,
  pushCustomerNotification,
  pushSearchHistory,
  toggleWishlistCode,
} from '../utils/customerPortalStore.js';
import { buildProductPath, parseProductCodeFromPath } from '../utils/productUrl.js';
import { formatDateVN, matchesAccentInsensitive } from '../utils/winmartHelpers.js';

const normalizeSocialUrl = (rawUrl) => {
  const val = String(rawUrl || '').trim();
  if (!val) return '#';
  if (/^https?:\/\//i.test(val)) return val;
  if (/^UC[\w-]{10,}$/.test(val)) return `https://www.youtube.com/channel/${val}`;
  return `https://${val.replace(/^\/+/, '')}`;
};

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const toSafeNumber = (val, fallback = 0) => {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};

const toLocalIsoDate = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const WEEKDAY_VN = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

const getTomorrowDateInfo = () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return {
    iso: toLocalIsoDate(tomorrow),
    dayLabel: WEEKDAY_VN[tomorrow.getDay()],
  };
};

const formatMMSS = (totalSeconds) => {
  const safe = Math.max(0, Math.floor(toSafeNumber(totalSeconds, 0)));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm} : ${ss}`;
};

const WINMART_VOUCHERS = [
  { code: 'WIN15K', title: 'Giảm 15.000đ cho đơn từ 150.000đ', type: 'amount', value: 15000, minOrder: 150000 },
  { code: 'WIN30K', title: 'Giảm 30.000đ cho đơn từ 300.000đ', type: 'amount', value: 30000, minOrder: 300000 },
  { code: 'WIN5PCT', title: 'Giảm 5% giá trị đơn hàng', type: 'percent', value: 5, minOrder: 0 },
];

const canonicalStoreCategory = (rawCategory, productName = '', storageGroup = '') =>
  resolveCanonicalCategory(rawCategory, productName, storageGroup);

const toFoldedKey = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const PRODUCT_NAME_MAP = {
  'banh choco pie orion hop 396g': 'Bánh Choco Pie Orion hộp 396g',
  'choco pie': 'Bánh Choco Pie Orion',
  'banh custas kem trung orion hop 276g': 'Bánh Custas kem trứng Orion hộp 276g',
  'banh dau hoang gia': 'Bánh đậu Hoàng Gia',
  'banh dau xanh hoang gia chinh dao truong tho 200g': 'Bánh đậu xanh Hoàng Gia chính đạo Trường Thọ 200g',
  'banh gao nhat ichi vi mat ong kameda goi 180g': 'Bánh gạo Nhật Ichi vị mật ong Kameda gói 180g',
};

const PRODUCT_WORD_REPLACEMENTS = [
  [/\bbanh\b/gi, 'Bánh'],
  [/\bkeo\b/gi, 'Kẹo'],
  [/\bhop\b/gi, 'Hộp'],
  [/\bgoi\b/gi, 'Gói'],
  [/\bchai\b/gi, 'Chai'],
  [/\blon\b/gi, 'Lon'],
  [/\bthung\b/gi, 'Thùng'],
  [/\bkem trung\b/gi, 'kem trứng'],
  [/\bmat ong\b/gi, 'mật ong'],
  [/\bdau xanh\b/gi, 'đậu xanh'],
  [/\bchoco pie\b/gi, 'Choco Pie'],
];

const hasDiacritics = (str) =>
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(str);

const formatVietnameseDisplayName = (raw) => {
  const text = String(raw ?? '').trim();
  if (!text || hasDiacritics(text)) return text;

  const folded = toFoldedKey(text);
  if (PRODUCT_NAME_MAP[folded]) return PRODUCT_NAME_MAP[folded];

  let out = text;
  for (const [re, rep] of PRODUCT_WORD_REPLACEMENTS) {
    out = out.replace(re, rep);
  }
  return out;
};

const inferBrandFromName = (name) => {
  const n = toFoldedKey(name);
  if (n.includes('th true') || n.startsWith('th ')) return 'TH true MILK';
  if (n.includes('vinamilk')) return 'Vinamilk';
  if (n.includes('dalat')) return 'DalatMilk';
  if (n.includes('anchor')) return 'Anchor';
  if (n.includes('dutch lady') || n.includes('co gai ha lan')) return 'Dutch Lady';
  if (n.includes('nutimilk')) return 'NutiMilk';
  if (n.includes('meatdeli')) return 'MEATDeli';
  if (n.includes('wineco')) return 'WinEco';
  if (n.includes('orion')) return 'Orion';
  if (n.includes('kameda') || n.includes('ichi')) return 'Kameda';
  return '';
};

const mergeProductsWithCatalog = (apiProducts) =>
  syncUnifiedCatalog(Array.isArray(apiProducts) ? apiProducts : [], {}, 'storefront-sync');

const formatPromoBadge = (hinhThuc, mucGiam) => {
  const form = String(hinhThuc ?? '').trim();
  const formLower = form.toLowerCase();
  const rawVal = mucGiam !== undefined && mucGiam !== null ? String(mucGiam).trim() : '';
  const num = Number(rawVal);

  if (Number.isFinite(num) && num > 0) {
    if (formLower.includes('%') || formLower.includes('phần trăm')) {
      return `Giảm ${Math.round(num)}%`;
    }
    if (formLower.includes('tiền') || formLower.includes('đồng giá')) {
      return `Giảm ${num.toLocaleString('vi-VN')}đ`;
    }
    return `Ưu đãi ${num.toLocaleString('vi-VN')}`;
  }
  if (form) return form;
  return 'Ưu đãi đặc biệt';
};

const formatPromoValue = (km) => {
  const hinhThuc = pick(km, 'LoaiKM', 'loaikm', 'HinhThucKM', 'hinhthuckm');
  const mucGiam = pick(km, 'MucGiam', 'mucgiam', 'MucGiamGia', 'mucgiamgia');
  const formLower = String(hinhThuc || '').toLowerCase();
  const num = Number(mucGiam);
  if (Number.isFinite(num) && num > 0) {
    if (formLower.includes('%') || formLower.includes('phần trăm')) {
      return `${Math.round(num)}%`;
    }
    return `${num.toLocaleString('vi-VN')}đ`;
  }
  return String(mucGiam || 'Theo chương trình');
};

const isPromoCurrentlyActive = (km, todayStr) => {
  const bd = String(pick(km, 'NgayBD', 'ngaybd') ?? '').slice(0, 10);
  const kt = String(pick(km, 'NgayKT', 'ngaykt') ?? '').slice(0, 10);
  if (bd && bd > todayStr) return false;
  if (kt && kt < todayStr) return false;
  const statusText = pick(km, 'TrangThai', 'trangthai');
  if (statusText !== undefined && statusText !== null) {
    const s = String(statusText).toLowerCase();
    if (s.includes('hết hạn') || s.includes('ngừng') || s.includes('hủy')) return false;
  }
  return true;
};

const revokeMessageUrls = (msgs) => {
  if (!Array.isArray(msgs)) return;
  msgs.forEach((m) => {
    if (m?.previewUrl) URL.revokeObjectURL(m.previewUrl);
  });
};

const TODAY_BUY_CHIPS = [
  { label: 'thịt sạch', keyword: 'MeatDeli' },
  { label: 'rau củ', keyword: 'WinEco' },
  { label: 'sữa tươi', keyword: 'Sữa' },
  { label: 'nước giặt', keyword: 'Giặt' },
  { label: 'dầu gội', keyword: 'Hóa mỹ phẩm' },
  { label: 'trái cây', keyword: 'Trái cây' },
];

const AI_QUICK_CHIPS = [
  'Tôi có 100.000đ, gợi ý thực đơn cho 2 người',
  'Gợi ý món ăn sáng nhanh dưới 50.000đ',
  'Sản phẩm nào đang được giảm giá?',
  'Tra cứu đơn hàng',
];

const createWelcomeMessage = () => ({
  id: `welcome-${Date.now()}`,
  role: 'bot',
  text: 'Xin chào anh chị, em là trợ lý mua sắm của WinMart. Em có thể giúp gì cho anh chị ạ?',
  suggestions: [],
});

const SHELF_PREVIEW_LIMIT = 10;

const writeStoredPricingEntry = (recordOrCode, patch) => {
  const code = normalizeMaSP(
    typeof recordOrCode === 'string' ? recordOrCode : pick(recordOrCode, 'MaSP', 'masp')
  );
  if (!code) return;
  const map = readSavedPricingMap();
  const key =
    typeof recordOrCode === 'object' && recordOrCode
      ? getCatalogItemKey(recordOrCode) || code
      : code;
  map[key] = {
    ...(map[key] || {}),
    MaSP: code,
    ...patch,
    updatedAt: Date.now(),
  };
  try {
    writeSavedPricingMap(map);
    window.dispatchEvent(new Event(PRICING_UPDATED_EVENT));
  } catch {
    // ignore storage quota errors
  }
};

const readActiveWinxPhone = () => {
  try {
    return localStorage.getItem(WINX_ACTIVE_PHONE_KEY) || '';
  } catch {
    return '';
  }
};

function WinMartAiMascotIcon() {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <img
        src="/images/winmart-ai-mascot.png"
        alt="WinMart AI"
        onError={() => setImgFailed(true)}
        className="wm-mm-mascot-img"
      />
    );
  }

  return (
    <svg width="352" height="352" viewBox="0 0 64 64" fill="none" aria-hidden="true" className="wm-mm-mascot-svg">
      <defs>
        <linearGradient id="wmAiHeadGrad" x1="10" y1="12" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FEE2E2" />
        </linearGradient>
        <linearGradient id="wmAiBodyGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#EF4444" />
          <stop offset="1" stopColor="#991B1B" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#wmAiBodyGrad)" stroke="#FFFFFF" strokeWidth="3" />
      <line x1="32" y1="10" x2="32" y2="17" stroke="#FEF08A" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="9" r="3.5" fill="#FDE047" />
      <rect x="11" y="28" width="6" height="12" rx="3" fill="#FCA5A5" />
      <rect x="47" y="28" width="6" height="12" rx="3" fill="#FCA5A5" />
      <rect x="16" y="18" width="32" height="28" rx="12" fill="url(#wmAiHeadGrad)" />
      <rect x="21" y="24" width="22" height="14" rx="7" fill="#1F2937" />
      <circle cx="27" cy="31" r="2.8" fill="#38BDF8" />
      <circle cx="37" cy="31" r="2.8" fill="#38BDF8" />
      <path d="M27 41.5C29 43.2 35 43.2 37 41.5" stroke="#B91C1C" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export default function CustomerStoreView({
  role = 'customer',
  staffUser = null,
  customerUser = null,
  onCustomerUserUpdated,
  onOpenAuthLogin,
  onOpenStaffLogin,
  onExitCustomerAccount,
  onExitStaffMode,
  onOpenAccountSettings,
  onOpenModule,
  onQuickUpdatePricing,
}) {
  const isManager = role === 'manager';
  const isWarehouse = role === 'warehouse';
  const isCashier = role === 'cashier';
  const isStaff = isManager || isWarehouse || isCashier || role === 'staff';
  const canEditStock = isManager || isWarehouse;
  const roleLabel = isManager
    ? 'Cửa hàng trưởng'
    : isWarehouse
    ? 'Nhân viên kho'
    : isCashier
    ? 'Thu ngân'
    : isStaff
    ? 'Nhân viên'
    : 'Khách hàng';
  const accountLabel =
    staffUser?.HoTen ||
    staffUser?.TenNhanVien ||
    staffUser?.TenTK ||
    staffUser?.MaNV ||
    '';

  const [products, setProducts] = useState(() => loadSharedCatalog(FULL_CATALOG_PRODUCTS));
  const [promotions, setPromotions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [vnAddressTree, setVnAddressTree] = useState(FALLBACK_VN_ADDRESS_TREE);
  const [selectedArea, setSelectedArea] = useState({
    province: 'Thành phố Hà Nội',
    district: 'Quận Hoàn Kiếm',
    ward: 'Phường Tràng Tiền',
    ...resolveStoreByArea('Thành phố Hà Nội', 'Quận Hoàn Kiếm', 'Phường Tràng Tiền'),
  });
  const [showAreaModal, setShowAreaModal] = useState(false);
  const [draftAreaProvince, setDraftAreaProvince] = useState('Thành phố Hà Nội');
  const [draftAreaDistrict, setDraftAreaDistrict] = useState('Quận Hoàn Kiếm');
  const [draftAreaWard, setDraftAreaWard] = useState('Phường Tràng Tiền');

  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedBrand, setSelectedBrand] = useState('ALL');
  const [sortBy, setSortBy] = useState('featured');
  const [expandedCategories, setExpandedCategories] = useState({});
  const [onlyPromo, setOnlyPromo] = useState(false);
  const [onlyExclusive, setOnlyExclusive] = useState(false);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [priceBand, setPriceBand] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [searchHistory, setSearchHistory] = useState(() => loadSearchHistory());
  const [showSuggestDropdown, setShowSuggestDropdown] = useState(false);
  const [wishlistCodes, setWishlistCodes] = useState(() => loadWishlistCodes());
  const [customerNotifs, setCustomerNotifs] = useState(() => loadCustomerNotifications());
  const [portalTab, setPortalTab] = useState('');
  const [substitutionMode, setSubstitutionMode] = useState('CALL_SUBSTITUTE');

  const [showCategoryMenu, setShowCategoryMenu] = useState(false);
  const [hoveredCategory, setHoveredCategory] = useState('');

  const [openSidebarGroups, setOpenSidebarGroups] = useState({
    categories: true,
    brands: true,
  });

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedPromoDetail, setSelectedPromoDetail] = useState(null);
  const [showPromoBanner, setShowPromoBanner] = useState(false);
  const [infoModal, setInfoModal] = useState(null);

  const openFooterInfo = (title, fallbackContent = '') => {
    const entry = FOOTER_INFO_CONTENT?.[title];
    if (entry && typeof entry === 'object') {
      setInfoModal({
        title,
        subtitle: entry.subtitle || '',
        summary: entry.summary || fallbackContent,
        highlights: Array.isArray(entry.highlights) ? entry.highlights : [],
        note: entry.note || '',
      });
      return;
    }
    setInfoModal({
      title,
      subtitle: '',
      summary: typeof entry === 'string' ? entry : fallbackContent,
      highlights: [],
      note: '',
    });
  };

  const [editingProduct, setEditingProduct] = useState(null);
  const [editMode, setEditMode] = useState('stock');
  const [draftStock, setDraftStock] = useState('0');
  const [draftPrice, setDraftPrice] = useState('0');
  const [staffToast, setStaffToast] = useState('');

  const [botHidden, setBotHidden] = useState(false);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiExpanded, setAiExpanded] = useState(false);
  const [aiLang, setAiLang] = useState('VI');
  const [aiInput, setAiInput] = useState('');
  const [aiAttachment, setAiAttachment] = useState(null);
  const [aiMessages, setAiMessages] = useState(() => [createWelcomeMessage()]);
  const [aiHistory, setAiHistory] = useState([]);
  const [showAiHistory, setShowAiHistory] = useState(false);

  const [cart, setCart] = useState([]);
  const [showCartModal, setShowCartModal] = useState(false);
  const [cartStep, setCartStep] = useState('CART');
  const [orderNotice, setOrderNotice] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt (COD)');
  const [vnpaySubOption, setVnpaySubOption] = useState('CHOOSE');
  const [pendingVnpaySession, setPendingVnpaySession] = useState(null);

  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [voucherError, setVoucherError] = useState('');
  const [showShipTooltip, setShowShipTooltip] = useState(false);

  const [receiverName, setReceiverName] = useState(() => accountLabel || 'Khách hàng WinMart');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [confirmedAddress, setConfirmedAddress] = useState(null);
  const [showAddAddressModal, setShowAddAddressModal] = useState(false);
  const [addrProvince, setAddrProvince] = useState('');
  const [addrDistrict, setAddrDistrict] = useState('');
  const [addrWard, setAddrWard] = useState('');
  const [addrDetail, setAddrDetail] = useState('');
  const [addrDefault, setAddrDefault] = useState(true);

  const [referrerStaffCode, setReferrerStaffCode] = useState(() => staffUser?.MaNV || '');
  const [deliveryDateOption, setDeliveryDateOption] = useState(() => (new Date().getHours() >= 19 ? 'Ngày mai' : 'Hôm nay'));
  const [deliveryWindow, setDeliveryWindow] = useState(() => {
    const hr = new Date().getHours();
    if (hr < 9) return '08:00 - 10:00';
    if (hr < 11) return '10:00 - 12:00';
    if (hr < 14) return '13:00 - 15:00';
    if (hr < 16) return '15:00 - 17:00';
    if (hr < 18) return '17:00 - 19:00';
    if (hr < 19) return '19:00 - 21:00';
    return '08:00 - 10:00';
  });
  const [gpsLocationNote, setGpsLocationNote] = useState('');
  const [checkoutGpsLocation, setCheckoutGpsLocation] = useState(null);
  const [selectedNearestStoreName, setSelectedNearestStoreName] = useState('');
  const [grabTierId, setGrabTierId] = useState('GRAB_EXPRESS_SAVER');
  const [showCheckoutMap, setShowCheckoutMap] = useState(true);
  const [activeGrabOrder, setActiveGrabOrder] = useState(null);
  const [lastPlacedOrder, setLastPlacedOrder] = useState(null);
  const [orderNote, setOrderNote] = useState('');
  const [requireVatInvoice, setRequireVatInvoice] = useState(false);
  const [vatType, setVatType] = useState('personal');
  const [showVatPersonalNotice, setShowVatPersonalNotice] = useState(false);
  const [showVatBusinessConfirm, setShowVatBusinessConfirm] = useState(false);
  const [vatCompanyName, setVatCompanyName] = useState('');
  const [vatEmail, setVatEmail] = useState('');
  const [vatTaxCode, setVatTaxCode] = useState('');
  const [vatCompanyAddress, setVatCompanyAddress] = useState('');
  const [checkoutCountdownSec, setCheckoutCountdownSec] = useState(600);
  const [checkoutMissingField, setCheckoutMissingField] = useState('');
  const [checkoutSubmitError, setCheckoutSubmitError] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [activeEInvoice, setActiveEInvoice] = useState(null);

  const [winxPhoneInput, setWinxPhoneInput] = useState(() => readActiveWinxPhone());
  const [winxNameInput, setWinxNameInput] = useState('');
  const [winxMember, setWinxMember] = useState(() => {
    const saved = readActiveWinxPhone();
    return loadWinxMembers().find((m) => normalizePhone(m.phone) === normalizePhone(saved)) || null;
  });
  const [useWinxPricing, setUseWinxPricing] = useState(true);
  const [winxRedeemInput, setWinxRedeemInput] = useState('0');
  const [winxNotice, setWinxNotice] = useState('');
  const [showCustomerAccountModal, setShowCustomerAccountModal] = useState(false);
  const [claimedVouchers, setClaimedVouchers] = useState(() => loadClaimedRewardVouchers());
  const [externalEngModalTab, setExternalEngModalTab] = useState('');

  useEffect(() => {
    const syncEng = () => setClaimedVouchers(loadClaimedRewardVouchers());
    window.addEventListener(ENGAGEMENT_EVENT, syncEng);
    return () => window.removeEventListener(ENGAGEMENT_EVENT, syncEng);
  }, []);

  useEffect(() => {
    if (customerUser || winxMember) {
      recordMissionProgress('login_today');
    }
  }, [customerUser, winxMember]);

  const handleLogoutWinxMember = () => {
    try {
      localStorage.removeItem(WINX_ACTIVE_PHONE_KEY);
    } catch {}
    setWinxMember(null);
    setWinxPhoneInput('');
    setWinxNameInput('');
    setWinxRedeemInput('0');
    setWinxNotice('Đã đăng xuất tài khoản hội viên WinX.');
  };

  const catMenuRef = useRef(null);
  const searchWrapRef = useRef(null);
  const shelfRef = useRef(null);
  const aiFileInputRef = useRef(null);
  const aiEndRef = useRef(null);
  const aiMessagesRef = useRef(aiMessages);
  const aiHistoryRef = useRef(aiHistory);
  const aiAttachmentRef = useRef(aiAttachment);
  const receiverNameInputRef = useRef(null);
  const receiverPhoneInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetch('/data/vietnam-addresses.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data) && data.length > 0) {
          setVnAddressTree(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    aiMessagesRef.current = aiMessages;
  }, [aiMessages]);

  useEffect(() => {
    aiHistoryRef.current = aiHistory;
  }, [aiHistory]);

  useEffect(() => {
    aiAttachmentRef.current = aiAttachment;
  }, [aiAttachment]);

  useEffect(() => {
    const syncWinx = () => {
      const activePhone = readActiveWinxPhone();
      const found = loadWinxMembers().find((m) => normalizePhone(m.phone) === normalizePhone(activePhone)) || null;
      setWinxMember(found);
    };
    window.addEventListener(WINX_UPDATED_EVENT, syncWinx);
    return () => window.removeEventListener(WINX_UPDATED_EVENT, syncWinx);
  }, []);

  useEffect(() => {
    if (!customerUser) return;
    let cancelled = false;
    const phone = String(customerUser.SDT || customerUser.MaKH || customerUser.TenTK || '').trim();
    const name = String(customerUser.HoTen || customerUser.TenKH || '').trim();
    if (phone.length >= 9) {
      const synced = findOrCreateWinxMember(phone, name);
      if (synced) {
        const dbPts = Number(customerUser.DiemTichLuy ?? customerUser.SoDuDiem);
        if (Number.isFinite(dbPts) && dbPts >= 0 && dbPts !== synced.points && !synced.lastOrderCode) {
          synced.points = dbPts;
          const all = loadWinxMembers();
          saveWinxMembers(all.map((m) => (normalizePhone(m.phone) === normalizePhone(synced.phone) ? { ...m, points: dbPts } : m)));
        }
        setWinxMember(synced);
        setWinxPhoneInput(synced.phone);
        if (!receiverPhone) setReceiverPhone(synced.phone);
        if (!receiverName || receiverName === 'Khách hàng WinMart') {
          setReceiverName(name || synced.fullName);
        }
      }
      getCustomerByPhoneApi(phone)
        .then((kh) => {
          if (cancelled || !kh) return;
          const livePts = Number(kh.SoDuDiem ?? kh.DiemTichLuy);
          if (!Number.isFinite(livePts)) return;
          const list = loadWinxMembers();
          const norm = normalizePhone(phone);
          let updatedMem = null;
          const nextList = list.map((m) => {
            if (normalizePhone(m.phone) !== norm) return m;
            updatedMem = { ...m, points: Math.max(0, Math.round(livePts)) };
            return updatedMem;
          });
          if (updatedMem) {
            saveWinxMembers(nextList);
            setWinxMember(updatedMem);
          }
          if (onCustomerUserUpdated && Number(customerUser.DiemTichLuy) !== livePts) {
            onCustomerUserUpdated({ DiemTichLuy: livePts, SoDuDiem: livePts });
          }
        })
        .catch(() => null);
    }
    return () => {
      cancelled = true;
    };
  }, [customerUser?.MaKH, customerUser?.SDT, customerUser?.TenTK]);

  const handleApplyWinxMember = async () => {
    const found = findOrCreateWinxMember(winxPhoneInput, winxNameInput);
    if (!found) {
      setWinxNotice('Vui lòng nhập SĐT hợp lệ (tối thiểu 9 chữ số).');
      return;
    }
    let resolvedMember = found;
    try {
      const apiKh = await getCustomerByPhoneApi(found.phone);
      const apiPts = Number(apiKh?.SoDuDiem ?? apiKh?.DiemTichLuy);
      if (apiKh && Number.isFinite(apiPts)) {
        resolvedMember = {
          ...found,
          fullName: apiKh.TenKH || found.fullName,
          points: Math.max(0, Math.round(apiPts)),
        };
        const list = loadWinxMembers();
        saveWinxMembers(
          list.map((m) =>
            normalizePhone(m.phone) === normalizePhone(found.phone) ? resolvedMember : m
          )
        );
      }
    } catch {
      // Fallback sang dữ liệu WinX nội bộ khi offline
    }
    try {
      localStorage.setItem(WINX_ACTIVE_PHONE_KEY, resolvedMember.phone);
    } catch {}
    setWinxMember(resolvedMember);
    setWinxRedeemInput('0');
    setWinxNotice(`Đã áp dụng ${resolvedMember.memberCode} · ${resolvedMember.fullName} (${resolvedMember.points.toLocaleString('vi-VN')} điểm).`);
    if (!receiverPhone) setReceiverPhone(resolvedMember.phone);
  };

  const loadStoreData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [prods, promos] = await Promise.all([
        getPosProductsApi().catch(() => []),
        getPromotionsApi().catch(() => []),
      ]);
      setProducts(mergeProductsWithCatalog(prods));
      setPromotions(Array.isArray(promos) ? promos : []);
    } catch (err) {
      setProducts(loadSharedCatalog(FULL_CATALOG_PRODUCTS));
      setLoadError(
        err?.message || 'Không thể tải dữ liệu sản phẩm; đang hiển thị danh mục đồng bộ nội bộ.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStoreData();
    return subscribeSharedCatalog((nextList) => {
      if (Array.isArray(nextList) && nextList.length > 0) {
        setProducts(nextList);
      }
    });
  }, []);

  useEffect(() => {
    const syncStoredPricing = () => {
      setProducts((prev) =>
        (prev.length > 0 ? prev : FULL_CATALOG_PRODUCTS).map(applyStoredPricingFallback)
      );
    };
    const onStorage = (e) => {
      if (!e.key || e.key === PRICING_STORAGE_KEY) syncStoredPricing();
    };
    window.addEventListener(PRICING_UPDATED_EVENT, syncStoredPricing);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PRICING_UPDATED_EVENT, syncStoredPricing);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (aiAttachmentRef.current?.previewUrl) {
        URL.revokeObjectURL(aiAttachmentRef.current.previewUrl);
      }
      revokeMessageUrls(aiMessagesRef.current);
      aiHistoryRef.current.forEach((h) => revokeMessageUrls(h.messages));
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (catMenuRef.current && !catMenuRef.current.contains(e.target)) {
        setShowCategoryMenu(false);
      }
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setShowSuggestDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!showCartModal || cartStep !== 'CHECKOUT') return undefined;
    setCheckoutCountdownSec(600);
    const timer = window.setInterval(() => {
      setCheckoutCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [showCartModal, cartStep]);

  const scrollToShelf = () => {
    setTimeout(() => {
      if (shelfRef.current) {
        shelfRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 40);
  };

  const todayStr = toLocalIsoDate();

  const effectiveProducts = useMemo(
    () =>
      (products.length > 0 ? products : FULL_CATALOG_PRODUCTS).map(
        applyStoredPricingFallback
      ),
    [products]
  );

  // Đồng bộ khuyến mãi thực tế vào toàn bộ danh mục kệ hàng (cả SP từ DB và GRBxxxx)
  const { activePromos, promoPriceByProduct, promoProductCodesByMaKM } = useMemo(() => {
    const fallbackPromos = [
      { MaKM: 'KM-MILK10', TenCTKM: 'Ưu đãi Sữa tươi Vinamilk - Giảm 10%', LoaiKM: 'Giảm theo phần trăm', MucGiam: 10, NgayBD: '2026-01-01', NgayKT: '2027-12-31', ChiHoiVien: 0 },
      { MaKM: 'KM-WINECO50', TenCTKM: 'Giảm sốc rau củ WinEco cuối ngày 50%', LoaiKM: 'Giảm theo phần trăm', MucGiam: 50, NgayBD: '2026-01-01', NgayKT: '2027-12-31', ChiHoiVien: 0 },
      { MaKM: 'KM-NEARDATE40', TenCTKM: 'Xả hàng cận date cuối ngày - Giảm 40%', LoaiKM: 'Giảm theo phần trăm', MucGiam: 40, NgayBD: '2026-01-01', NgayKT: '2027-12-31', ChiHoiVien: 0 },
      { MaKM: 'KM-MEAT20', TenCTKM: 'Đặc quyền Hội viên WiN - Giảm 20% MeatDeli', LoaiKM: 'Giảm theo phần trăm', MucGiam: 20, NgayBD: '2026-01-01', NgayKT: '2027-12-31', ChiHoiVien: 1 },
      { MaKM: 'KM-DRINK15', TenCTKM: 'Giải nhiệt Đồ uống & Trà giải khát - Giảm 15%', LoaiKM: 'Giảm theo phần trăm', MucGiam: 15, NgayBD: '2026-01-01', NgayKT: '2027-12-31', ChiHoiVien: 0 },
      { MaKM: 'KM-HOME12', TenCTKM: 'Chăm sóc gia đình & Hóa mỹ phẩm - Giảm 12%', LoaiKM: 'Giảm theo phần trăm', MucGiam: 12, NgayBD: '2026-01-01', NgayKT: '2027-12-31', ChiHoiVien: 0 },
    ];

    const apiRows = (Array.isArray(promotions) ? promotions : []).filter((r) => isPromoCurrentlyActive(r, todayStr));
    const sourceRows = apiRows.length > 0 ? [...apiRows] : [...fallbackPromos];
    const existingCodes = new Set(sourceRows.map((r) => normalizeMaSP(pick(r, 'MaKM', 'makm'))));
    fallbackPromos.forEach((fp) => {
      if (!existingCodes.has(fp.MaKM)) sourceRows.push(fp);
    });

    const promoMap = {};
    const productPromoMap = {};
    const promoCodesMap = {};

    const matchCatalogByPromoTitle = (kmObj) => {
      const title = toFoldedKey(kmObj.TenCTKM);
      const out = [];
      for (const p of effectiveProducts) {
        if (toSafeNumber(pick(p, 'SoNgayConLai', 'songayconlai'), 1) < 0) continue;
        const gia = toSafeNumber(pick(p, 'GiaBan', 'giaban'), 0);
        if (gia <= 0) continue;
        const ma = normalizeMaSP(pick(p, 'MaSP', 'masp'));
        const name = toFoldedKey(pick(p, 'TenSP', 'tensp'));
        const cat = toFoldedKey(canonicalStoreCategory(String(pick(p, 'TenLoai', 'tenloai') ?? ''), String(pick(p, 'TenSP', 'tensp') ?? ''), String(pick(p, 'NhomBaoQuan', 'nhombaoquan') ?? '')));
        const daysLeft = toSafeNumber(pick(p, 'SoNgayConLai', 'songayconlai'), 999);
        let hit = false;
        if (title.includes('vinamilk') && name.includes('vinamilk')) hit = true;
        else if ((title.includes('meatdeli') || title.includes('thit')) && (name.includes('meatdeli') || cat.includes('thit'))) hit = true;
        else if ((title.includes('wineco') || title.includes('rau cu')) && (name.includes('wineco') || cat.includes('rau'))) hit = true;
        else if ((title.includes('can date') || title.includes('xa hang')) && daysLeft <= 7) hit = true;
        else if ((title.includes('sua') || title.includes('fami')) && cat.includes('sua')) hit = true;
        else if ((title.includes('omo') || title.includes('giat') || title.includes('hoa my pham') || title.includes('gia dinh')) && (cat.includes('hoa pham') || cat.includes('cham soc ca nhan'))) hit = true;
        else if ((title.includes('orion') || title.includes('banh')) && (name.includes('orion') || cat.includes('banh keo'))) hit = true;
        else if ((title.includes('pepsi') || title.includes('do uong') || title.includes('giai nhiet')) && (name.includes('pepsi') || cat.includes('do uong'))) hit = true;
        else if ((title.includes('mi ') || title.includes('hao hao')) && cat.includes('mi thuc pham')) hit = true;
        else if ((title.includes('win') || title.includes('hoi vien')) && (name.includes('meatdeli') || name.includes('wineco'))) hit = true;
        if (hit) out.push({ MaSP: ma, TenSP: String(pick(p, 'TenSP', 'tensp') ?? ''), GiaBan: gia });
        if (out.length >= 18) break;
      }
      return out;
    };

    const registerPromoPrice = (maSP, giaKM, chiHoiVien, badgeLabel) => {
      if (!maSP || !(giaKM > 0)) return;
      if (!productPromoMap[maSP]) {
        productPromoMap[maSP] = { publicMin: null, memberMin: null, badge: badgeLabel };
      }
      if (!chiHoiVien) {
        if (productPromoMap[maSP].publicMin === null || giaKM < productPromoMap[maSP].publicMin) {
          productPromoMap[maSP].publicMin = giaKM;
          productPromoMap[maSP].badge = badgeLabel;
        }
      }
      if (productPromoMap[maSP].memberMin === null || giaKM < productPromoMap[maSP].memberMin) {
        productPromoMap[maSP].memberMin = giaKM;
      }
    };

    sourceRows.forEach((row) => {
      const maKM = normalizeMaSP(pick(row, 'MaKM', 'makm'));
      if (!maKM) return;

      const chiHoiVien = Number(pick(row, 'ChiHoiVien', 'chihoivien') ?? 0) === 1;
      const hinhThuc = pick(row, 'LoaiKM', 'loaikm', 'HinhThucKM', 'hinhthuckm');
      const mucGiam = toSafeNumber(pick(row, 'MucGiam', 'mucgiam', 'MucGiamGia', 'mucgiamgia'), 0);
      const badgeLabel = formatPromoBadge(hinhThuc, mucGiam);

      if (!promoMap[maKM]) {
        promoMap[maKM] = {
          MaKM: maKM,
          TenCTKM: String(pick(row, 'TenCTKM', 'tenctkm') ?? 'Chương trình ưu đãi'),
          HinhThucKM: String(hinhThuc || '-'),
          LoaiKM: String(hinhThuc || ''),
          MucGiam: mucGiam,
          MucGiamDisplay: formatPromoValue(row),
          BadgeLabel: badgeLabel,
          DoiTuongApDung: String(
            pick(row, 'DoiTuongApDung', 'doituongapdung') ??
              (chiHoiVien ? 'Hội viên WinClub (WiN)' : 'Tất cả khách hàng')
          ),
          ChiHoiVien: chiHoiVien,
          NgayBD: String(pick(row, 'NgayBD', 'ngaybd') ?? '').slice(0, 10),
          NgayKT: String(pick(row, 'NgayKT', 'ngaykt') ?? '').slice(0, 10),
          Products: [],
        };
        promoCodesMap[maKM] = new Set();
      }

      const maSP = normalizeMaSP(pick(row, 'MaSP', 'masp'));
      const tenSP = formatVietnameseDisplayName(String(pick(row, 'TenSP', 'tensp') ?? ''));
      const giaKM = toSafeNumber(pick(row, 'GiaKM', 'giakm'), 0);

      if (maSP) {
        promoMap[maKM].Products.push({ MaSP: maSP, TenSP: tenSP || maSP, GiaKM: giaKM });
        promoCodesMap[maKM].add(maSP);
        registerPromoPrice(maSP, giaKM, chiHoiVien, badgeLabel);
      }
    });

    // Ánh xạ sản phẩm thực tế cho các CTKM đang hiệu lực trên kệ hàng (tránh 0 sản phẩm khi lọc Khuyến mãi)
    Object.values(promoMap).forEach((km) => {
      const matched = matchCatalogByPromoTitle(km);
      const isPct = String(km.LoaiKM || '').toLowerCase().includes('%') || String(km.LoaiKM || '').toLowerCase().includes('phần trăm');
      const isCash = String(km.LoaiKM || '').toLowerCase().includes('tiền');
      const pct = isPct && km.MucGiam > 0 && km.MucGiam <= 80 ? km.MucGiam : 12;
      matched.forEach((m) => {
        if (promoCodesMap[km.MaKM].has(m.MaSP)) return;
        const computedPrice = isCash && km.MucGiam > 0 && m.GiaBan - km.MucGiam >= 2000
          ? Math.round((m.GiaBan - km.MucGiam) / 100) * 100
          : Math.max(1000, Math.round((m.GiaBan * (1 - pct / 100)) / 100) * 100);
        if (computedPrice < m.GiaBan) {
          km.Products.push({ MaSP: m.MaSP, TenSP: m.TenSP, GiaKM: computedPrice });
          promoCodesMap[km.MaKM].add(m.MaSP);
          registerPromoPrice(m.MaSP, computedPrice, km.ChiHoiVien, km.BadgeLabel);
        }
      });
    });

    return {
      activePromos: Object.values(promoMap),
      promoPriceByProduct: productPromoMap,
      promoProductCodesByMaKM: promoCodesMap,
    };
  }, [promotions, todayStr, effectiveProducts]);

  const publicProducts = useMemo(() => {
    return effectiveProducts
      .filter((p) => toSafeNumber(pick(p, 'SoNgayConLai', 'songayconlai'), 1) >= 0)
      .map((p) => {
        const maSP = normalizeMaSP(pick(p, 'MaSP', 'masp'));
        const tenSP = formatVietnameseDisplayName(String(pick(p, 'TenSP', 'tensp') ?? ''));
        const rawTenLoai = String(pick(p, 'TenLoai', 'tenloai') ?? 'Khác');
        const nhomBaoQuan = String(pick(p, 'NhomBaoQuan', 'nhombaoquan') ?? '');
        const tenLoai = canonicalStoreCategory(rawTenLoai, tenSP, nhomBaoQuan);
        const giaNiemYet = toSafeNumber(pick(p, 'GiaBan', 'giaban'), 0);
        const promoInfo = promoPriceByProduct[maSP];

        const hasPublicDiscount =
          promoInfo &&
          promoInfo.publicMin !== null &&
          promoInfo.publicMin > 0 &&
          giaNiemYet > 0 &&
          promoInfo.publicMin < giaNiemYet;

        const giaBanHienThi = hasPublicDiscount ? promoInfo.publicMin : giaNiemYet;
        const giaGoc = hasPublicDiscount ? giaNiemYet : 0;
        const discountPercent =
          hasPublicDiscount && giaNiemYet > 0
            ? Math.round(((giaNiemYet - giaBanHienThi) / giaNiemYet) * 100)
            : 0;

        const hasMemberPromo =
          promoInfo &&
          promoInfo.memberMin !== null &&
          promoInfo.memberMin > 0 &&
          giaBanHienThi > 0 &&
          promoInfo.memberMin < giaBanHienThi;

        const giaHoiVien = hasMemberPromo
          ? promoInfo.memberMin
          : giaBanHienThi > 0
          ? Math.max(1000, Math.round((giaBanHienThi * 0.95) / 100) * 100)
          : 0;

        const tonKho = Math.max(
          0,
          Math.floor(toSafeNumber(pick(p, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon', 'MaxQty'), 0))
        );
        const source = String(pick(p, 'Source', 'source') ?? 'local');
        const isOffItem = source === 'open_food_facts';
        const effectiveMaxQty = tonKho > 0 ? tonKho : isOffItem ? 20 : 0;

        const rawImage = String(
          pick(p, 'localImage', 'HinhAnh', 'hinhanh', 'HinhAnhSP', 'imageUrl', 'image') ?? ''
        ).trim();
        const sourceImageUrl = String(pick(p, 'sourceImageUrl', 'source_image_url') ?? '').trim();
        const sourceUrl = String(pick(p, 'sourceUrl', 'source_url') ?? '').trim();

        const isWinExclusive =
          matchesAccentInsensitive(tenSP, 'wineco') ||
          matchesAccentInsensitive(tenSP, 'meatdeli') ||
          matchesAccentInsensitive(tenLoai, 'wineco') ||
          matchesAccentInsensitive(tenLoai, 'meatdeli');

        const brand =
          String(pick(p, 'ThuongHieu', 'Brand', 'thuonghieu') ?? '').trim() ||
          inferBrandFromName(tenSP);

        const rawRecord = {
          ...p,
          MaSP: maSP,
          TenSP: tenSP,
          TenLoai: tenLoai,
          GiaBan: giaBanHienThi,
          HinhAnh: rawImage,
          localImage: rawImage,
          sourceImageUrl,
          sourceUrl,
        };

        return {
          raw: rawRecord,
          MaSP: maSP,
          Barcode: String(pick(p, 'Barcode', 'MaVach', 'barcode') ?? ''),
          ThuongHieu: brand,
          QuyCach: String(pick(p, 'QuyCach', 'quycach') ?? ''),
          Source: source,
          Verified: Boolean(pick(p, 'Verified', 'verified') ?? !isOffItem),
          InteractionType: pick(p, 'InteractionType', 'interactionType') ?? null,
          PackCount: pick(p, 'PackCount', 'packCount') ?? null,
          TenSP: tenSP,
          HinhAnh: getProductImageSrc(rawRecord),
          localImage: rawImage,
          sourceImageUrl,
          sourceUrl,
          TenLoai: tenLoai,
          RawTenLoai: rawTenLoai,
          GiaBan: giaBanHienThi,
          GiaGoc: giaGoc,
          DiscountPercent: discountPercent,
          GiaHoiVien: giaHoiVien,
          HasMemberPromo: Boolean(hasMemberPromo),
          IsWinExclusive: isWinExclusive,
          DonVi: String(pick(p, 'DonVi', 'donvi') ?? 'Sản phẩm'),
          InStock: isOffItem ? effectiveMaxQty > 0 : tonKho > 0 && giaBanHienThi > 0,
          MaxQty: effectiveMaxQty,
          NhomBaoQuan: String(pick(p, 'NhomBaoQuan', 'nhombaoquan') ?? ''),
          HSD: String(pick(p, 'HSD', 'hsd') ?? ''),
          SoNgayConLai: (() => {
            const explicit = pick(p, 'SoNgayConLai', 'songayconlai');
            if (explicit !== undefined && explicit !== null && explicit !== '') {
              return toSafeNumber(explicit, 999);
            }
            const hsdRaw = pick(p, 'HSD', 'hsd');
            if (!hsdRaw) return 999;
            const d = new Date(hsdRaw);
            if (Number.isNaN(d.getTime())) return 999;
            return Math.ceil((d.getTime() - Date.now()) / 86400000);
          })(),
        };
      });
  }, [effectiveProducts, promoPriceByProduct]);

  const openProductDetail = (sp) => {
    recordMissionProgress('view_product', sp?.MaSP);
    setSelectedProduct(sp);
    const nextUrl = buildProductPath(sp);
    const current = window.location.pathname + window.location.search;
    if (current !== nextUrl) {
      window.history.pushState({ maSP: sp.MaSP }, '', nextUrl);
    }
  };

  const closeProductDetail = () => {
    setSelectedProduct(null);
    if (window.location.pathname.startsWith('/products/')) {
      window.history.pushState({}, '', '/');
    }
  };

  useEffect(() => {
    if (publicProducts.length === 0) return;
    const syncFromUrl = () => {
      const code = parseProductCodeFromPath(window.location.pathname);
      if (!code) {
        setSelectedProduct(null);
        return;
      }
      const found = publicProducts.find((p) => p.MaSP.toUpperCase() === code);
      setSelectedProduct(found || null);
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [publicProducts]);

  const { categories, categoryCounts, featuredCategories, brandsByCategory } = useMemo(() => {
    const counts = {};
    const bByCat = {};
    publicProducts.forEach((p) => {
      const cat = p.TenLoai || 'Khác';
      counts[cat] = (counts[cat] || 0) + 1;
      if (p.ThuongHieu) {
        if (!bByCat[cat]) bByCat[cat] = {};
        bByCat[cat][p.ThuongHieu] = (bByCat[cat][p.ThuongHieu] || 0) + 1;
      }
    });
    const list = Object.keys(counts).sort((a, b) => a.localeCompare(b, 'vi'));
    const top3 = [...list].sort((a, b) => (counts[b] || 0) - (counts[a] || 0)).slice(0, 3);
    return { categories: list, categoryCounts: counts, featuredCategories: top3, brandsByCategory: bByCat };
  }, [publicProducts]);

  const currentCategoryBrands = useMemo(() => {
    if (selectedCategory === 'ALL') return [];
    const map = brandsByCategory[selectedCategory] || {};
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))
      .map(([name, count]) => ({ name, count }));
  }, [brandsByCategory, selectedCategory]);

  const activeMenuCat = hoveredCategory || categories[0] || '';
  const activeMenuProducts = useMemo(
    () => publicProducts.filter((p) => p.TenLoai === activeMenuCat),
    [publicProducts, activeMenuCat]
  );
  const activeMenuPreviewProduct = activeMenuProducts[0] || null;
  const activeMenuBrands = useMemo(() => {
    const map = brandsByCategory[activeMenuCat] || {};
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([name]) => name);
  }, [brandsByCategory, activeMenuCat]);

  const showCategorySidebar = selectedCategory !== 'ALL';

  useEffect(() => {
    const syncNotifs = () => setCustomerNotifs(loadCustomerNotifications());
    window.addEventListener(CUSTOMER_NOTIFS_KEY, syncNotifs);
    return () => window.removeEventListener(CUSTOMER_NOTIFS_KEY, syncNotifs);
  }, []);

  const filteredProducts = useMemo(() => {
    const list = publicProducts.filter((p) => {
      if (selectedCategory !== 'ALL' && p.TenLoai !== selectedCategory) return false;
      if (selectedBrand !== 'ALL' && p.ThuongHieu !== selectedBrand) return false;
      if (onlyPromo && p.DiscountPercent <= 0 && !p.HasMemberPromo) return false;
      if (onlyExclusive && !p.IsWinExclusive) return false;
      if (onlyInStock && !p.InStock) return false;
      if (priceBand === 'UNDER_50K' && (p.GiaBan <= 0 || p.GiaBan >= 50000)) return false;
      if (priceBand === '50K_150K' && (p.GiaBan < 50000 || p.GiaBan > 150000)) return false;
      if (priceBand === 'OVER_150K' && p.GiaBan <= 150000) return false;
      if (searchText.trim()) {
        return matchesAccentInsensitive(
          `${p.MaSP} ${p.TenSP} ${p.TenLoai} ${p.RawTenLoai} ${p.ThuongHieu}`,
          searchText
        );
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => (a.GiaBan || Infinity) - (b.GiaBan || Infinity));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => (b.GiaBan || 0) - (a.GiaBan || 0));
    }
    if (sortBy === 'discount_desc') {
      return [...list].sort((a, b) => (b.DiscountPercent || 0) - (a.DiscountPercent || 0));
    }
    return list;
  }, [publicProducts, selectedCategory, selectedBrand, onlyPromo, onlyExclusive, onlyInStock, priceBand, searchText, sortBy]);

  const hasActiveFilter =
    selectedCategory !== 'ALL' ||
    selectedBrand !== 'ALL' ||
    onlyPromo ||
    onlyExclusive ||
    onlyInStock ||
    priceBand !== 'ALL' ||
    Boolean(searchText.trim());

  const sectionsToRender = useMemo(() => {
    if (hasActiveFilter) {
      const parts = [];
      if (selectedCategory !== 'ALL') parts.push(selectedCategory);
      if (selectedBrand !== 'ALL') parts.push(`Thương hiệu ${selectedBrand}`);
      if (onlyExclusive) parts.push('Chỉ có tại WinMart');
      if (onlyPromo) parts.push('Đang khuyến mãi');
      if (searchText.trim()) parts.push(`"${searchText.trim()}"`);

      return [
        {
          key: 'FILTERED',
          title: parts.length > 0 ? parts.join(' · ') : 'Kết quả lọc',
          items: filteredProducts,
          isFiltered: true,
        },
      ];
    }

    return categories
      .map((cat) => ({
        key: cat,
        title: cat,
        items: publicProducts.filter((p) => p.TenLoai === cat),
        isFiltered: false,
      }))
      .filter((sec) => sec.items.length > 0);
  }, [
    categories,
    filteredProducts,
    hasActiveFilter,
    onlyExclusive,
    onlyPromo,
    publicProducts,
    searchText,
    selectedBrand,
    selectedCategory,
  ]);

  const selectSpecificCategory = (cat, brand = 'ALL') => {
    closeProductDetail();
    setSelectedCategory(cat);
    setSelectedBrand(brand);
    setOnlyPromo(false);
    setOnlyExclusive(false);
    setSearchText('');
    setShowCategoryMenu(false);
    scrollToShelf();
  };

  const addToCart = (item, delta = 1) => {
    if (!item.InStock || item.GiaBan <= 0) return;
    setOrderNotice('');
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.MaSP === item.MaSP);
      if (idx >= 0) {
        const next = [...prev];
        const nextQty = Math.min(item.MaxQty || 99, Math.max(0, next[idx].qty + delta));
        if (nextQty <= 0) return next.filter((x) => x.MaSP !== item.MaSP);
        next[idx] = {
          ...next[idx],
          qty: nextQty,
          HinhAnh: item.HinhAnh || next[idx].HinhAnh,
          localImage: item.localImage || next[idx].localImage,
          sourceImageUrl: item.sourceImageUrl || next[idx].sourceImageUrl,
        };
        return next;
      }
      if (delta <= 0) return prev;
      const initialQty = Math.min(item.MaxQty || 99, Math.max(1, delta));
      return [...prev, { ...item, qty: initialQty }];
    });
  };

  const removeFromCart = (maSP) => setCart((prev) => prev.filter((x) => x.MaSP !== maSP));
  const getCartQty = (maSP) => cart.find((x) => x.MaSP === maSP)?.qty || 0;

  const finalizeCustomerOrder = async (
    { methodLabel = paymentMethod, orderCode = '' } = {},
    explicitSnapshot = null
  ) => {
    const snap = explicitSnapshot;
    if (!snap || !Array.isArray(snap.cart) || snap.cart.length === 0) return;

    setSubmittingOrder(true);
    setCheckoutSubmitError('');
    const tomorrowInfo = getTomorrowDateInfo();
    const chosenDateOpt = snap.deliveryDateOption ?? deliveryDateOption;
    const chosenWindow = snap.deliveryWindow ?? deliveryWindow;
    const dateChosenLabel =
      chosenDateOpt === 'Hôm nay'
        ? `Hôm nay ${formatDateVN(todayStr)}`
        : `${tomorrowInfo.dayLabel} ${formatDateVN(tomorrowInfo.iso)}`;
    const deliveryWindowFull = `${dateChosenLabel} (${chosenWindow})`;
    const isOnlinePay = /online|vnpay|qr|thẻ nội địa|thẻ quốc tế/i.test(methodLabel);
    const apiPaymentMethod = isOnlinePay ? 'Mã QR' : 'Tiền mặt';
    const totalDiscount = (snap.voucherDiscount || 0) + (snap.winxCalc?.memberDiscount || 0);

    const snapReceiverName = (snap.receiverName ?? receiverName).trim();
    const snapReceiverPhone = (snap.receiverPhone ?? receiverPhone).trim();
    const snapOrderNote = (snap.orderNote ?? orderNote).trim();
    const snapReferrer = (snap.referrerStaffCode ?? referrerStaffCode).trim();
    const snapArea = snap.selectedArea ?? selectedArea;
    const snapGrabTierId = snap.grabTierId || 'GRAB_EXPRESS_SAVER';
    const snapShippingCarrier = snap.shippingCarrier || snapArea.storeName;
    const snapVat = snap.vat ?? {
      required: requireVatInvoice,
      type: vatType,
      companyName: vatCompanyName.trim(),
      email: vatEmail.trim(),
      taxCode: vatTaxCode.trim(),
      companyAddress: vatCompanyAddress.trim(),
    };

    const cartSnapshot = snap.cart.map((item) => ({
      MaSP: item.MaSP,
      TenSP: item.TenSP,
      DonVi: item.DonVi || 'SP',
      SoLuong: item.qty,
      DonGia: item.GiaBan,
      ThanhTien: item.GiaBan * item.qty,
    }));

    let createdInv = null;
    const resolvedMemberMaKH =
      String(
        snap.winxMember?.phone ||
          customerUser?.MaKH ||
          customerUser?.SDT ||
          snap.winxMember?.memberCode ||
          ''
      ).trim() || null;
    const requestedRedeemPts = resolvedMemberMaKH ? Number(snap.winxCalc?.validRedeemPoints || 0) : 0;
    const availableMemPts = Number(snap.winxMember?.points ?? customerUser?.DiemTichLuy ?? 0);
    if (resolvedMemberMaKH && requestedRedeemPts > availableMemPts) {
      setPendingVnpaySession(null);
      setCheckoutSubmitError(
        `Số điểm muốn dùng (${requestedRedeemPts}) vượt quá số dư hiện có (${availableMemPts}).`
      );
      setSubmittingOrder(false);
      return;
    }

    try {
      const res = await checkoutApi({
        MaHD: orderCode || undefined,
        MaNV: staffUser?.MaNV || snapReferrer || 'ONLINE',
        MaChongTrung: orderCode ? `ONL-${orderCode}` : undefined,
        MaKH: resolvedMemberMaKH,
        TenKH: snap.winxMember?.fullName || customerUser?.HoTen || snapReceiverName,
        SDT: snap.winxMember?.phone || snapReceiverPhone,
        HinhThucThanhToan: apiPaymentMethod,
        TongTien: snap.finalTotal,
        SoTienGiamGia: totalDiscount,
        DiemSuDung: requestedRedeemPts,
        TienGiamTuDiem: resolvedMemberMaKH ? Number(snap.winxCalc?.redeemDiscount || 0) : 0,
        DiemCong: resolvedMemberMaKH ? Number(snap.winxCalc?.earnedPoints || 0) : 0,
        KenhBanHang: 'Online',
        DiaChiGiaoHang: snap.confirmedAddressFull,
        DonViVanChuyen: snapShippingCarrier,
        ThoiGianGiaoHang: deliveryWindowFull,
        TrangThaiThanhToan: isOnlinePay ? 'Đã thanh toán' : 'Chờ thanh toán (COD)',
        items: cartSnapshot.map((it) => ({
          MaSP: it.MaSP,
          TenSP: it.TenSP,
          DonVi: it.DonVi,
          SoLuong: it.SoLuong,
          DonGia: it.DonGia,
        })),
      });
      createdInv = {
        ...res,
        MaHD: res?.MaHD || orderCode,
        NguoiNhan: snapReceiverName,
        SDTNhanHang: snapReceiverPhone,
        GhiChu: snapOrderNote,
        PhiVanChuyen: snap.shippingFee,
        GiamVoucher: snap.voucherDiscount,
        TamTinh: snap.totalCartAmount,
        SoTienGiamGia: totalDiscount,
        HinhThucThanhToan: methodLabel,
        TrangThaiThanhToan: isOnlinePay ? 'Đã thanh toán qua VNPAY' : 'Tiền mặt khi nhận hàng (COD)',
        KenhBanHang: 'Online',
        DiaChiGiaoHang: snap.confirmedAddressFull,
        DonViVanChuyen: snapShippingCarrier,
        ThoiGianGiaoHang: deliveryWindowFull,
        ThongTinHoaDonDo: snapVat.required
          ? {
              type: snapVat.type,
              companyName: snapVat.companyName,
              email: snapVat.email,
              taxCode: snapVat.taxCode,
              companyAddress: snapVat.companyAddress,
            }
          : null,
        items: res?.items || cartSnapshot,
      };
    } catch (err) {
      const msg = String(err?.message || '');
      const status = Number(err?.status || 0);
      const isCatalogOnlyMissing =
        !status ||
        status >= 500 ||
        ((status === 400 || status === 404) && /sản phẩm .* không tồn tại/i.test(msg)) ||
        /kết nối|failed to fetch|network|phản hồi quá lâu|timeout|lỗi máy chủ|502|503|504/i.test(msg);
      if (!isCatalogOnlyMissing) {
        setPendingVnpaySession(null);
        setCheckoutSubmitError('Không lưu được lên máy chủ: ' + msg);
        setSubmittingOrder(false);
        return;
      }
    }

    if (!createdInv) {
      const tmpMaHD = orderCode || `${isStaff ? 'HD' : 'WM'}${String(Date.now()).slice(-6)}`;
      createdInv = {
        MaHD: tmpMaHD,
        NgayTao: new Date().toISOString(),
        MaNV: snapReferrer || staffUser?.MaNV || 'ONLINE',
        TenNhanVien: staffUser?.HoTen || staffUser?.TenNhanVien || `Đơn Online · ${snapArea.storeName}`,
        MaKH: snap.winxMember?.memberCode || null,
        TenKH: snap.winxMember?.fullName || snapReceiverName,
        NguoiNhan: snapReceiverName,
        SDTNhanHang: snapReceiverPhone,
        GhiChu: snapOrderNote,
        HinhThucThanhToan: methodLabel,
        KenhBanHang: 'Online',
        DiaChiGiaoHang: snap.confirmedAddressFull,
        DonViVanChuyen: snapShippingCarrier,
        ThoiGianGiaoHang: deliveryWindowFull,
        TrangThaiThanhToan: isOnlinePay ? 'Đã thanh toán qua VNPAY' : 'Tiền mặt khi nhận hàng (COD)',
        TamTinh: snap.totalCartAmount,
        PhiVanChuyen: snap.shippingFee,
        GiamVoucher: snap.voucherDiscount,
        TongTien: snap.finalTotal,
        SoTienGiamGia: totalDiscount,
        DiemSuDung: snap.winxCalc?.validRedeemPoints || 0,
        TienGiamTuDiem: snap.winxCalc?.redeemDiscount || 0,
        DiemCong: snap.winxCalc?.earnedPoints || 0,
        DiemConLai: snap.winxMember?.points ?? 0,
        WinxEarnBreakdown: snap.winxCalc?.itemEarnBreakdown || [],
        ThongTinHoaDonDo: snapVat.required
          ? {
              type: snapVat.type,
              companyName: snapVat.companyName,
              email: snapVat.email,
              taxCode: snapVat.taxCode,
              companyAddress: snapVat.companyAddress,
            }
          : null,
        items: cartSnapshot,
      };
    }

    const soldByCode = new Map(cartSnapshot.map((it) => [normalizeMaSP(it.MaSP), it.SoLuong]));
    const baseProducts = snap.effectiveProducts ?? effectiveProducts;
    const nextShared = (baseProducts.length > 0 ? baseProducts : FULL_CATALOG_PRODUCTS).map((p) => {
      const code = normalizeMaSP(pick(p, 'MaSP', 'masp'));
      const soldQty = soldByCode.get(code) || 0;
      if (!soldQty) return p;
      const nextStock = Math.max(
        0,
        toSafeNumber(pick(p, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon'), 0) - soldQty
      );
      return {
        ...p,
        SoLuongTonKho: nextStock,
        SoLuongTon: nextStock,
        LocalOverride: true,
        UpdatedAt: Date.now(),
      };
    });
    saveSharedCatalog(nextShared, 'storefront-sale');
    setProducts(nextShared);

    try {
      const savedPricing = readSavedPricingMap();
      nextShared.forEach((p) => {
        const code = normalizeMaSP(pick(p, 'MaSP', 'masp'));
        if (!soldByCode.has(code)) return;
        const k = getCatalogItemKey(p);
        if (k) {
          savedPricing[k] = {
            ...(savedPricing[k] || {}),
            MaSP: code,
            SoLuongTonKho: p.SoLuongTonKho,
            SoLuongTon: p.SoLuongTonKho,
          };
        }
      });
      writeSavedPricingMap(savedPricing, { silent: true });
    } catch {
      // ignore
    }

    const usedPtsApplied = Number(createdInv?.DiemSuDung ?? snap.winxCalc?.validRedeemPoints ?? 0);
    const earnedPtsApplied = Number(createdInv?.DiemCong ?? snap.winxCalc?.earnedPoints ?? 0);
    let authoritativeBalance =
      createdInv?.DiemConLai !== undefined && createdInv?.DiemConLai !== null
        ? Number(createdInv.DiemConLai)
        : null;

    if (snap.winxMember) {
      const updatedMember = commitWinxOrderTransaction({
        phone: snap.winxMember.phone,
        usedPoints: usedPtsApplied,
        earnedPoints: earnedPtsApplied,
        finalPayable: snap.finalTotal,
        itemCount: cartSnapshot.reduce((s, x) => s + x.SoLuong, 0),
        orderCode: createdInv.MaHD,
      });
      if (updatedMember) {
        if (authoritativeBalance !== null && Number.isFinite(authoritativeBalance)) {
          updatedMember.points = Math.max(0, Math.round(authoritativeBalance));
          const list = loadWinxMembers();
          saveWinxMembers(
            list.map((m) =>
              normalizePhone(m.phone) === normalizePhone(updatedMember.phone)
                ? { ...m, points: updatedMember.points }
                : m
            )
          );
        } else {
          authoritativeBalance = updatedMember.points;
        }
        createdInv = {
          ...createdInv,
          DiemSuDung: usedPtsApplied,
          DiemCong: earnedPtsApplied,
          DiemConLai: updatedMember.points,
        };
        setWinxMember(updatedMember);
      }
    }
    if (resolvedMemberMaKH && authoritativeBalance !== null) {
      if (usedPtsApplied > 0) {
        recordLocalLoyaltyTx({
          customer_code: resolvedMemberMaKH,
          invoice_code: createdInv.MaHD,
          tx_type: 'REDEEM',
          points_delta: -usedPtsApplied,
          vnd_equivalent: -Number(createdInv.TienGiamTuDiem || snap.winxCalc?.redeemDiscount || 0),
          balance_after: Math.max(0, availableMemPts - usedPtsApplied),
          idempotency_key: `REDEEM:${createdInv.MaHD}`,
          note: `Tiêu ${usedPtsApplied} điểm cho đơn Online ${createdInv.MaHD}`,
        });
      }
      if (earnedPtsApplied > 0) {
        recordLocalLoyaltyTx({
          customer_code: resolvedMemberMaKH,
          invoice_code: createdInv.MaHD,
          tx_type: 'EARN',
          points_delta: earnedPtsApplied,
          vnd_equivalent: 0,
          balance_after: authoritativeBalance,
          idempotency_key: `EARN:${createdInv.MaHD}`,
          note: `Tích +${earnedPtsApplied} điểm từ đơn Online ${createdInv.MaHD}`,
        });
      }
      if (onCustomerUserUpdated) {
        onCustomerUserUpdated({ DiemTichLuy: authoritativeBalance, SoDuDiem: authoritativeBalance });
      }
    }
    setWinxRedeemInput('0');
    const grabTracking = buildGrabDispatchSession({
      orderCode: createdInv.MaHD,
      storeName: snapArea.storeName,
      storeAddress: snapArea.storeAddress,
      storeLat: snapArea.storeLat,
      storeLng: snapArea.storeLng,
      destAddress: snap.confirmedAddressFull,
      destLat: snap.destLat ?? snapArea.destLat,
      destLng: snap.destLng ?? snapArea.destLng,
      distanceKm: snap.activeDistanceKm,
      tierId: snapGrabTierId,
      initialStage: isOnlinePay ? 1 : 0,
    });
    createdInv = {
      ...createdInv,
      StoreName: snapArea.storeName,
      StoreAddress: snapArea.storeAddress,
      StoreLat: snapArea.storeLat,
      StoreLng: snapArea.storeLng,
      DestLat: snap.destLat ?? snapArea.destLat,
      DestLng: snap.destLng ?? snapArea.destLng,
      DistanceKm: snap.activeDistanceKm,
      DonViVanChuyen: snapShippingCarrier,
      GrabTracking: grabTracking,
      OrderStatus: isOnlinePay ? 'Đã xác nhận' : 'Chờ xác nhận',
      SubstitutionPreference: substitutionMode,
    };
    try {
      ['winmart_pos_invoices_sync_v1', 'winmart_local_synced_invoices_v1'].forEach((k) => {
        const prevSync = JSON.parse(localStorage.getItem(k) || '[]');
        const nextSync = [createdInv, ...(Array.isArray(prevSync) ? prevSync.filter((x) => x.MaHD !== createdInv.MaHD) : [])].slice(0, 60);
        localStorage.setItem(k, JSON.stringify(nextSync));
      });
    } catch {}
    pushCustomerNotification({
      type: isOnlinePay ? 'PAYMENT' : 'ORDER',
      title: `Đơn hàng #${createdInv.MaHD} · ${createdInv.OrderStatus}`,
      message: `${snapArea.storeName} đã tiếp nhận đơn ${snap.finalTotal.toLocaleString('vi-VN')}đ (${methodLabel}).`,
    });
    recordMissionProgress('place_order');
    unlockOrderScratchCard(createdInv.MaHD, snap.finalTotal);
    cacheEInvoiceMeta(createdInv);
    setLastPlacedOrder(createdInv);
    setPendingVnpaySession(null);
    setShowCartModal(false);
    setActiveEInvoice(createdInv);
    setOrderNotice(`Đã đặt hàng thành công #${createdInv.MaHD} (${snapArea.storeName}) · ${snap.finalTotal.toLocaleString('vi-VN')} ₫.`);
    setCart([]);
    setCartStep('CART');
    setAppliedVoucher(null);
    setVoucherCodeInput('');
    setSubmittingOrder(false);
  };

  const resetFilters = () => {
    setSelectedCategory('ALL');
    setSelectedBrand('ALL');
    setSortBy('featured');
    setOnlyPromo(false);
    setOnlyExclusive(false);
    setOnlyInStock(false);
    setPriceBand('ALL');
    setSearchText('');
  };

  const openQuickEditModal = (sp, mode) => {
    if (!isStaff) return;
    if (mode === 'price' && !isManager) return;
    if (mode === 'stock' && !canEditStock) return;
    setEditingProduct(sp);
    setEditMode(mode);
    setDraftStock(String(sp.MaxQty ?? 0));
    setDraftPrice(String(sp.GiaGoc > 0 ? sp.GiaGoc : sp.GiaBan || 0));
  };

  const handleSaveQuickEdit = async (e) => {
    e.preventDefault();
    if (!editingProduct) return;
    const code = normalizeMaSP(editingProduct.MaSP);
    const nextStock = Math.max(0, Math.floor(toSafeNumber(draftStock, 0)));
    const nextPrice = Math.max(0, Math.round(toSafeNumber(draftPrice, 0)));

    const patch =
      editMode === 'price' && isManager
        ? { GiaBan: nextPrice, giaban: nextPrice }
        : { SoLuongTonKho: nextStock, soluongtonkho: nextStock, MaxQty: nextStock };

    writeStoredPricingEntry(editingProduct.raw || code, patch);

    setProducts((prev) =>
      prev.map((item) => {
        const itemCode = normalizeMaSP(pick(item, 'MaSP', 'masp'));
        if (itemCode !== code) return item;
        return { ...item, ...patch };
      })
    );

    if (typeof onQuickUpdatePricing === 'function') {
      try {
        await onQuickUpdatePricing({ maSP: code, mode: editMode, stock: nextStock, price: nextPrice });
      } catch {
        // local fallback already applied
      }
    }

    setStaffToast(
      editMode === 'price' && isManager
        ? `Đã cập nhật giá ${code} -> ${nextPrice.toLocaleString('vi-VN')}đ`
        : `Đã cập nhật tồn kho ${code} -> ${nextStock} ${editingProduct.DonVi}`
    );
    setEditingProduct(null);
    setTimeout(() => setStaffToast(''), 3500);
  };

  const buildAiReply = (rawQuery, fileName) => {
    const q = (rawQuery || '').trim();
    const qLower = q.toLowerCase();

    if (fileName && !q) {
      return {
        text: `Em đã nhận tệp "${fileName}". Anh chị muốn tìm sản phẩm tương tự hay kiểm tra ưu đãi nào ạ?`,
        suggestions: publicProducts.filter((p) => p.InStock && p.GiaBan > 0).slice(0, 3),
        action: null,
      };
    }

    if (qLower.includes('đơn hàng') || qLower.includes('hóa đơn') || qLower.includes('giao')) {
      const areaLabel = `${selectedArea.ward}, ${selectedArea.district}, ${selectedArea.province}`;
      return {
        text: `Khu vực giao hàng hiện tại "${areaLabel}" (${selectedArea.storeName}). Giỏ hàng hiện có ${cart.reduce((s, x) => s + x.qty, 0)} món.`,
        suggestions: [],
        action: { label: 'Mở giỏ hàng', type: 'CART' },
      };
    }

    if (
      qLower.includes('ngân sách') ||
      qLower.includes('thực đơn') ||
      qLower.includes('ăn sáng') ||
      qLower.includes('3 ngày') ||
      /\d+\s*k\b|\d[\d.,]{3,}\s*(?:đ|vnd|d)?/.test(qLower)
    ) {
      const smartCart = buildBudgetSmartCart(q, publicProducts);
      if (smartCart.items.length > 0) {
        return {
          text: `Em đã chọn ${smartCart.items.length} sản phẩm cho "${smartCart.themeLabel}" trong ngân sách ${smartCart.budgetVnd.toLocaleString('vi-VN')}đ (Tổng: ${smartCart.totalCost.toLocaleString('vi-VN')}đ):`,
          suggestions: [],
          smartCart,
          action: { label: 'Mở trình tạo giỏ ngân sách', type: 'BUDGET_MODAL' },
        };
      }
    }

    if (qLower.includes('thay thế') || qLower.includes('tương tự')) {
      const refProduct = selectedProduct || cart[0] || publicProducts.find((p) => p.InStock && p.GiaBan > 0);
      const alts = refProduct
        ? publicProducts.filter((p) => p.InStock && p.GiaBan > 0 && p.TenLoai === refProduct.TenLoai && p.MaSP !== refProduct.MaSP).slice(0, 3)
        : [];
      if (alts.length > 0) {
        return {
          text: `Các sản phẩm thay thế cùng nhóm "${refProduct.TenLoai}" còn hàng:`,
          suggestions: alts,
          action: null,
        };
      }
    }

    if (qLower.includes('ưu đãi') || qLower.includes('khuyến mãi') || qLower.includes('giảm giá') || qLower.includes('hot')) {
      if (activePromos.length === 0) {
        return { text: 'Hiện chưa có chương trình khuyến mãi nào đang áp dụng.', suggestions: [], action: null };
      }
      const lines = activePromos.slice(0, 4).map((km) => `- ${km.TenCTKM} (${km.BadgeLabel})`).join('\n');
      return {
        text: `Các ưu đãi nổi bật hiện tại:\n${lines}`,
        suggestions: publicProducts.filter((p) => p.DiscountPercent > 0 || p.HasMemberPromo).slice(0, 3),
        action: { label: 'Lọc hàng khuyến mãi', type: 'PROMO' },
      };
    }

    if (qLower.includes('chỉ có tại') || qLower.includes('wineco') || qLower.includes('meatdeli')) {
      return {
        text: 'Dòng sản phẩm độc quyền WinMart (MeatDeli & WinEco):',
        suggestions: publicProducts.filter((p) => p.IsWinExclusive).slice(0, 3),
        action: { label: 'Xem tất cả độc quyền', type: 'EXCLUSIVE' },
      };
    }

    const keywords = qLower.includes('thịt gà') ? ['thịt', 'gà', 'bò', 'heo', 'meatdeli'] : [q];
    const matched = publicProducts.filter((sp) =>
      keywords.some((kw) => matchesAccentInsensitive(`${sp.MaSP} ${sp.TenSP} ${sp.TenLoai}`, kw))
    );

    if (matched.length > 0) {
      return {
        text: `Em tìm thấy ${matched.length} sản phẩm phù hợp với "${q}":`,
        suggestions: matched.slice(0, 3),
        action: { label: 'Hiển thị trên kệ', type: 'SEARCH', query: q },
      };
    }

    return { text: `Em chưa tìm thấy sản phẩm khớp "${q}".`, suggestions: [], action: null };
  };

  const handleSendAiMessage = (overrideText) => {
    const text = (overrideText ?? aiInput).trim();
    const fileName = aiAttachment?.name || '';
    const previewUrl = aiAttachment?.previewUrl || '';
    if (!text && !fileName) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: text || `Đã gửi tệp: ${fileName}`,
      fileName: fileName || undefined,
      previewUrl: previewUrl || undefined,
    };
    const botMsg = { id: `b-${Date.now() + 1}`, role: 'bot', ...buildAiReply(text, fileName) };

    setAiMessages((prev) => [...prev, userMsg, botMsg]);
    setShowAiHistory(false);
    if (!overrideText) setAiInput('');
    setAiAttachment(null);
    setTimeout(() => aiEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
  };

  const handleNewAiChat = () => {
    if (aiMessages.length > 1) {
      const firstUser = aiMessages.find((m) => m.role === 'user')?.text || 'Cuộc trò chuyện';
      const snapshot = aiMessages.map((m) => ({ ...m, previewUrl: undefined }));
      revokeMessageUrls(aiMessages);
      setAiHistory((prev) =>
        [{ id: `h-${Date.now()}`, title: firstUser.slice(0, 42), messages: snapshot }, ...prev].slice(0, 8)
      );
    } else {
      revokeMessageUrls(aiMessages);
    }
    setAiMessages([createWelcomeMessage()]);
    setShowAiHistory(false);
  };

  const handleAiVoice = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setAiMessages((prev) => [
        ...prev,
        { id: `voice-err-${Date.now()}`, role: 'bot', text: 'Trình duyệt hiện tại chưa hỗ trợ nhận diện giọng nói.', suggestions: [] },
      ]);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = aiLang === 'EN' ? 'en-US' : 'vi-VN';
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) setAiInput(transcript);
    };
    rec.onerror = () => {
      setAiMessages((prev) => [
        ...prev,
        { id: `voice-err-${Date.now()}`, role: 'bot', text: 'Không thể ghi âm. Vui lòng kiểm tra quyền micro.', suggestions: [] },
      ]);
    };
    rec.start();
  };

  const handleAiAction = (action) => {
    if (!action) return;
    setShowAiPanel(false);
    if (action.type === 'CART') return setShowCartModal(true);
    if (action.type === 'BUDGET_MODAL') return setExternalEngModalTab('BUDGET');
    closeProductDetail();
    resetFilters();
    if (action.type === 'PROMO') setOnlyPromo(true);
    if (action.type === 'EXCLUSIVE') setOnlyExclusive(true);
    if (action.type === 'SEARCH' && action.query) setSearchText(action.query);
    scrollToShelf();
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalCartAmount = cart.reduce((sum, item) => sum + item.qty * item.GiaBan, 0);
  const promoProductsCount = publicProducts.filter((p) => p.DiscountPercent > 0 || p.HasMemberPromo).length;
  const exclusiveProductsCount = publicProducts.filter((p) => p.IsWinExclusive).length;

  const hideFloatingAssistant =
    showCartModal ||
    showCustomerAccountModal ||
    Boolean(portalTab) ||
    Boolean(pendingVnpaySession) ||
    Boolean(activeEInvoice);

  const renderSortAndFilterBar = (showCategoryCrumbs = false) => (
    <div className="wm-mm-sort-bar">
      <div className="wm-mm-sort-tabs">
        <button type="button" className={`wm-mm-sort-btn ${sortBy === 'featured' ? 'active' : ''}`} onClick={() => setSortBy('featured')}>Nổi bật</button>
        <button type="button" className={`wm-mm-sort-btn ${sortBy === 'discount_desc' ? 'active' : ''}`} onClick={() => setSortBy('discount_desc')}>Khuyến mãi tốt nhất</button>
        <button type="button" className={`wm-mm-sort-btn ${sortBy === 'price_asc' ? 'active' : ''}`} onClick={() => setSortBy('price_asc')}>Giá tăng dần</button>
        <button type="button" className={`wm-mm-sort-btn ${sortBy === 'price_desc' ? 'active' : ''}`} onClick={() => setSortBy('price_desc')}>Giá giảm dần</button>
        <select value={priceBand} onChange={(e) => setPriceBand(e.target.value)} aria-label="Khoảng giá" style={{ fontSize: '12px', padding: '5px 8px', borderRadius: '6px', border: '1px solid #D1D5DB', background: '#FFFFFF' }}>
          <option value="ALL">Mọi mức giá</option>
          <option value="UNDER_50K">Dưới 50.000đ</option>
          <option value="50K_150K">50.000đ – 150.000đ</option>
          <option value="OVER_150K">Trên 150.000đ</option>
        </select>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: 600, color: '#374151', cursor: 'pointer', padding: '0 4px' }}>
          <input type="checkbox" checked={onlyInStock} onChange={(e) => setOnlyInStock(e.target.checked)} style={{ accentColor: '#D32F2F' }} />
          Còn hàng
        </label>
      </div>
      <div style={{ fontSize: '12.5px', color: '#6B7280', fontWeight: 600 }}>
        {showCategoryCrumbs ? (
          <>
            <button type="button" onClick={resetFilters} style={{ background: 'transparent', border: 'none', color: '#374151', fontWeight: 600, cursor: 'pointer', padding: 0 }}>Trang chủ</button>
            {' / '}
            <span style={{ color: '#D32F2F' }}>{selectedCategory}</span>
            {selectedBrand !== 'ALL' ? ` / ${selectedBrand}` : ''}
          </>
        ) : (
          <span>Tìm thấy <b style={{ color: '#D32F2F' }}>{filteredProducts.length}</b> sản phẩm</span>
        )}
      </div>
    </div>
  );

  const renderProductCard = (sp) => {
    const qtyInCart = getCartQty(sp.MaSP);
    const storageNorm = sp.NhomBaoQuan.toLowerCase();
    const storageBadge = storageNorm.includes('đông')
      ? 'ĐÔNG LẠNH'
      : storageNorm.includes('mát') || storageNorm.includes('lạnh')
      ? 'HÀNG MÁT'
      : '';
    const canAddToCart = sp.InStock && sp.GiaBan > 0;

    return (
      <article key={sp.MaSP} className="wm-mm-prod-card">
        <div>
          <div className="wm-mm-thumb" onClick={() => openProductDetail(sp)}>
            <img
              src={getProductImageSrc(sp.raw)}
              alt={sp.TenSP}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => handleProductImageError(e, sp.raw)}
            />
            {storageBadge && <span className="wm-mm-storage-tag">{storageBadge}</span>}
          </div>

          <div style={{ marginTop: '10px' }}>
            <div style={{ fontSize: '17px', fontWeight: 800, color: '#1F2937', lineHeight: 1.25 }}>
              {sp.GiaBan > 0 ? (
                <>
                  {sp.GiaBan.toLocaleString('vi-VN')} <span style={{ textDecoration: 'underline' }}>đ</span>{' '}
                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#6B7280' }}>/ {sp.DonVi}</span>
                </>
              ) : (
                <span style={{ fontSize: '14px', color: '#6B7280' }}>Chưa có giá</span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minHeight: '20px', marginTop: '2px' }}>
              {sp.DiscountPercent > 0 && sp.GiaGoc > sp.GiaBan && (
                <>
                  <span style={{ fontSize: '12px', color: '#9CA3AF', textDecoration: 'line-through' }}>{sp.GiaGoc.toLocaleString('vi-VN')} đ</span>
                  <span style={{ background: '#FEE2E2', color: '#D32F2F', fontSize: '11px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px' }}>-{sp.DiscountPercent}%</span>
                </>
              )}
            </div>
          </div>

          <div className="wm-mm-prod-title" onClick={() => openProductDetail(sp)} title={sp.TenSP}>{sp.TenSP}</div>

          <div className="wm-mm-member-box">
            <div style={{ fontSize: '10.5px', color: '#6B7280', fontWeight: 600 }}>{sp.HasMemberPromo ? 'Đặc quyền Hội viên WiN' : 'Giá thành viên WinMart'}</div>
            <div style={{ color: '#D32F2F', fontSize: '14.5px', fontWeight: 800, marginTop: '1px' }}>
              {sp.GiaHoiVien > 0 ? (
                <>
                  {sp.GiaHoiVien.toLocaleString('vi-VN')} <span style={{ textDecoration: 'underline' }}>đ</span>{' '}
                  <span style={{ fontSize: '11.5px', fontWeight: 600 }}>/ {sp.DonVi}</span>
                </>
              ) : (
                <span style={{ fontSize: '12.5px', color: '#6B7280' }}>Liên hệ quầy</span>
              )}
            </div>
            <div style={{ fontSize: '11px', color: sp.InStock ? '#B71C1C' : '#6B7280', fontWeight: 600 }}>
              {sp.InStock ? `Giao hàng tận nơi · Còn ${sp.MaxQty} ${sp.DonVi}` : 'Tạm hết hàng'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {!isStaff && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {qtyInCart > 0 ? (
                <div className="wm-mm-qty-stepper">
                  <button type="button" onClick={() => addToCart(sp, -1)}>-</button>
                  <b style={{ fontSize: '13px', color: '#D32F2F' }}>{qtyInCart}</b>
                  <button type="button" onClick={() => addToCart(sp, 1)}>+</button>
                </div>
              ) : (
                <button type="button" className="wm-mm-add-btn" disabled={!canAddToCart} onClick={() => addToCart(sp, 1)}>
                  {canAddToCart ? 'Thêm vào giỏ' : sp.GiaBan <= 0 ? 'Chưa có giá' : 'Tạm hết hàng'}
                </button>
              )}
            </div>
          )}

          {isStaff && (canEditStock || isManager) && (
            <div className="wm-mm-staff-actions">
              {canEditStock && (
                <button type="button" className="wm-mm-staff-mini-btn" onClick={() => openQuickEditModal(sp, 'stock')}>
                  Sửa tồn
                </button>
              )}
              {isManager && (
                <button type="button" className="wm-mm-staff-mini-btn manager" onClick={() => openQuickEditModal(sp, 'price')}>
                  Sửa giá
                </button>
              )}
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="wm-mm-root">
      <style>{`
        .wm-mm-root { min-height: 100vh; background: #F4F6F8; color: #1F2937; display: flex; flex-direction: column; }
        .wm-mm-container { width: 100%; max-width: 1320px; margin: 0 auto; padding: 0 16px; }
        .wm-mm-sticky { position: sticky; top: 0; z-index: 900; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08); }
        .wm-mm-topbar { background: #E3181F; color: #FFFFFF; padding: 12px 0; }
        .wm-mm-toprow { display: flex; align-items: center; justify-content: space-between; gap: 20px; flex-wrap: nowrap; }
        .wm-mm-brand { display: inline-flex; align-items: center; background: transparent; border: none; color: #FFFFFF; cursor: pointer; padding: 0; flex-shrink: 0; }
        .wm-mm-search-wrap { position: relative; flex: 1 1 360px; max-width: 480px; }
        .wm-mm-search-box { height: 44px; background: #FFFFFF; border-radius: 999px; padding: 0 18px; display: flex; align-items: center; gap: 10px; }
        .wm-mm-search-box input { border: none !important; outline: none !important; background: transparent !important; flex: 1; min-width: 0; font-size: 14px; color: #1F2937; }
        .wm-mm-search-box input::placeholder { color: #6B7280; }
        .wm-mm-suggest-pop { position: absolute; top: calc(100% + 8px); left: 0; right: 0; background: #FFFFFF; color: #1F2937; border: 1px solid #E5E7EB; border-radius: 12px; padding: 12px; z-index: 980; }
        .wm-mm-right-group { display: flex; align-items: center; gap: 20px; flex-shrink: 0; }
        .wm-mm-delivery-pill { height: 44px; background: #FFFFFF; border: none; border-radius: 999px; padding: 0 22px 0 16px; color: #E3181F; font-size: 14px; font-weight: 700; display: inline-flex; align-items: center; gap: 8px; cursor: pointer; white-space: nowrap; }
        .wm-mm-delivery-pill:hover { background: #FFF5F5; }
        .wm-mm-inline-btn { background: transparent; border: none; color: #FFFFFF; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 700; padding: 4px 2px; white-space: nowrap; }
        .wm-mm-inline-btn:hover { opacity: 0.9; }
        .wm-mm-user-avatar { width: 34px; height: 34px; border-radius: 999px; border: 2px solid #FFFFFF; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .wm-mm-subnav { background: #FFFFFF; border-bottom: 1px solid #E5E7EB; padding: 7px 0; position: relative; }
        .wm-mm-subrow { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: nowrap; }
        .wm-mm-subleft { display: flex; align-items: center; gap: 9px; flex-wrap: nowrap; min-width: 0; flex: 1 1 auto; overflow-x: auto; scrollbar-width: none; }
        .wm-mm-subleft::-webkit-scrollbar { display: none; }
        .wm-mm-cat-btn { background: #FEF2F2; border: 1px solid #FECACA; color: #B91C1C; border-radius: 8px; padding: 5px 9px; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; gap: 5px; flex-shrink: 0; }
        .wm-mm-cat-btn.open { background: #D32F2F; border-color: #D32F2F; color: #FFFFFF; }
        .wm-mm-sublink { background: transparent; border: none; font-size: 12px; font-weight: 600; color: #374151; cursor: pointer; white-space: nowrap; padding: 4px 1px; flex-shrink: 0; }
        .wm-mm-sublink.active { color: #D32F2F; font-weight: 700; }
        .wm-mm-staff-cta { background: #D32F2F; color: #FFFFFF; border: none; border-radius: 8px; padding: 6px 12px; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
        .wm-mm-megamenu { position: absolute; top: 100%; left: 0; right: 0; z-index: 990; display: flex; justify-content: center; pointer-events: none; }
        .wm-mm-megamenu-inner { pointer-events: auto; width: min(1288px, calc(100vw - 32px)); background: #FFFFFF; border: 1px solid #E5E7EB; border-top: none; border-radius: 0 0 14px 14px; box-shadow: 0 18px 40px rgba(15, 23, 42, 0.16); display: grid; grid-template-columns: 260px 1fr 340px; min-height: 440px; max-height: calc(100vh - 140px); overflow: hidden; }
        .wm-mm-mega-left { border-right: 1px solid #F1F5F9; overflow-y: auto; padding: 6px 0; background: #FFFFFF; }
        .wm-mm-mega-parent { width: 100%; border: none; background: transparent; padding: 10px 16px; font-size: 13.5px; font-weight: 600; color: #1F2937; cursor: pointer; display: flex; align-items: center; justify-content: space-between; text-align: left; }
        .wm-mm-mega-parent:hover, .wm-mm-mega-parent.active { background: #E3181F; color: #FFFFFF; }
        .wm-mm-mega-mid { padding: 18px 24px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
        .wm-mm-mega-sublink { background: transparent; border: none; padding: 6px 0; font-size: 14px; font-weight: 600; color: #1F2937; cursor: pointer; text-align: left; }
        .wm-mm-mega-sublink:hover { color: #D32F2F; }
        .wm-mm-mega-right { display: flex; align-items: center; justify-content: center; padding: 24px; background: #FFFFFF; }
        .wm-mm-mega-circle { width: 260px; height: 260px; border-radius: 999px; background: #F5F5F5; display: flex; align-items: center; justify-content: center; padding: 28px; overflow: hidden; }
        .wm-mm-mega-circle img { width: 100%; height: 100%; object-fit: contain; }
        .wm-mm-body-shell { display: grid; grid-template-columns: 272px minmax(0, 1fr); gap: 18px; align-items: start; margin-top: 12px; }
        .wm-mm-sidebar { position: sticky; top: 112px; max-height: calc(100vh - 128px); overflow-y: auto; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 12px; scrollbar-width: thin; }
        .wm-mm-sidebar-section { border-bottom: 1px solid #F3F4F6; padding-bottom: 10px; }
        .wm-mm-sidebar-section:last-child { border-bottom: none; padding-bottom: 0; }
        .wm-mm-sidebar-head { width: 100%; background: transparent; border: none; padding: 6px 4px; display: flex; align-items: center; justify-content: space-between; font-size: 14px; font-weight: 800; color: #111827; cursor: pointer; }
        .wm-mm-sidebar-list { display: flex; flex-direction: column; gap: 5px; margin-top: 6px; }
        .wm-mm-sidebar-item { width: 100%; text-align: left; background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px; padding: 9px 11px; font-size: 13px; font-weight: 600; color: #374151; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 8px; transition: all 0.14s ease; }
        .wm-mm-sidebar-item:hover { border-color: #FCA5A5; background: #FFF5F5; color: #B91C1C; }
        .wm-mm-sidebar-item.active { background: #FEF2F2; border-color: #D32F2F; color: #B91C1C; font-weight: 700; }
        .wm-mm-sidebar-count { font-size: 11.5px; color: #6B7280; background: #FFFFFF; padding: 1px 6px; border-radius: 999px; border: 1px solid #E5E7EB; }
        .wm-mm-brand-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; margin-top: 8px; }
        .wm-mm-brand-tile { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 8px; padding: 8px 6px; font-size: 11.5px; font-weight: 800; color: #1F2937; cursor: pointer; text-align: center; line-height: 1.25; }
        .wm-mm-brand-tile:hover { border-color: #FCA5A5; background: #FFF5F5; }
        .wm-mm-brand-tile.active { border-color: #D32F2F; background: #FEF2F2; color: #B91C1C; }
        .wm-mm-clear-filter-btn { width: 100%; background: #FFF5F5; border: 1px solid #FCA5A5; color: #B91C1C; border-radius: 8px; padding: 7px 10px; font-size: 12px; font-weight: 700; cursor: pointer; }
        .wm-mm-today-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 12px 0 6px; }
        .wm-mm-today-label { font-size: 13.5px; font-weight: 700; color: #B71C1C; }
        .wm-mm-today-pill { background: #D32F2F; color: #FFFFFF; border: none; border-radius: 999px; padding: 5px 13px; font-size: 12px; font-weight: 600; cursor: pointer; }
        .wm-mm-today-pill.active { background: #991B1B; }
        .wm-mm-banner-grid { display: grid; grid-template-columns: 1.38fr 1fr 0.92fr; gap: 12px; margin-top: 6px; }
        .wm-mm-banner-card { border-radius: 12px; padding: 18px; display: flex; flex-direction: column; justify-content: space-between; min-height: 145px; overflow: hidden; }
        .wm-mm-banner-left { min-height: 298px; background: linear-gradient(90deg, rgba(127, 29, 29, 0.72) 0%, rgba(183, 28, 28, 0.28) 48%, rgba(183, 28, 28, 0) 80%), url('/images/banners/promo-01-tuoi-song.jpg') center / cover no-repeat; color: #FFFFFF; }
        .wm-mm-banner-mid-col { display: grid; grid-template-rows: 1fr 1fr; gap: 12px; }
        .wm-mm-banner-mid-top { background: linear-gradient(90deg, rgba(255, 255, 255, 0.78) 0%, rgba(255, 255, 255, 0.25) 45%, rgba(255, 255, 255, 0) 78%), url('/images/banners/promo-02-hoa-my-pham.jpg') center / cover no-repeat; border: 1px solid #FECACA; }
        .wm-mm-banner-mid-bot { background: linear-gradient(90deg, rgba(127, 29, 29, 0.72) 0%, rgba(183, 28, 28, 0.25) 48%, rgba(183, 28, 28, 0) 80%), url('/images/banners/promo-03-meatdeli-wineco.jpg') center / cover no-repeat; color: #FFFFFF; }
        .wm-mm-banner-right { min-height: 298px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.78) 0%, rgba(255, 255, 255, 0.22) 45%, rgba(255, 255, 255, 0) 75%), url('/images/banners/promo-04-combo-tet.jpg') center / cover no-repeat; border: 1px solid #FCA5A5; }
        .wm-mm-banner-text-dark { text-shadow: 0 1px 4px rgba(255, 255, 255, 0.92); }
        .wm-mm-banner-text-light { text-shadow: 0 1px 5px rgba(0, 0, 0, 0.55); }
        .wm-mm-buy-now-btn { background: #B71C1C; color: #FFFFFF; border: none; border-radius: 999px; padding: 8px 18px; font-size: 12.5px; font-weight: 800; cursor: pointer; align-self: flex-start; }
        .wm-mm-buy-now-white { background: #FFFFFF; color: #D32F2F; }
        .wm-mm-cat-strip { display: flex; gap: 8px; overflow-x: auto; padding: 14px 0 4px; }
        .wm-mm-cat-chip { background: #FFFFFF; border: 1px solid #FECACA; color: #B71C1C; border-radius: 999px; padding: 6px 14px; font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }
        .wm-mm-cat-chip.active { background: #D32F2F; border-color: #D32F2F; color: #FFFFFF; }
        .wm-mm-sort-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px; padding: 10px 14px; }
        .wm-mm-sort-tabs { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .wm-mm-sort-btn { background: #F9FAFB; border: 1px solid #E5E7EB; color: #374151; border-radius: 8px; padding: 6px 12px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
        .wm-mm-sort-btn.active { background: #FEF2F2; border-color: #D32F2F; color: #B91C1C; font-weight: 700; }
        .wm-mm-shelf { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; padding: 16px; margin-top: 12px; }
        .wm-mm-shelf-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #F3F4F6; }
        .wm-mm-grid-5 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
        .wm-mm-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
        .wm-mm-prod-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; }
        .wm-mm-thumb { height: 126px; border-radius: 8px; background: #F9FAFB; border: 1px solid #FECACA; display: flex; align-items: center; justify-content: center; position: relative; padding: 8px; cursor: pointer; overflow: hidden; }
        .wm-mm-thumb img { width: 100%; height: 100%; object-fit: contain; }
        .wm-mm-storage-tag { position: absolute; bottom: 6px; right: 6px; background: #FEE2E2; color: #B71C1C; border: 1px solid #FECACA; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; }
        .wm-mm-prod-title { font-size: 13.5px; font-weight: 600; color: #1F2937; line-height: 1.38; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 37px; cursor: pointer; margin-top: 4px; }
        .wm-mm-member-box { background: #FFF5F5; border: 1px solid #FECACA; border-radius: 8px; padding: 8px 10px; margin-top: 8px; }
        .wm-mm-add-btn { flex: 1; height: 36px; border-radius: 8px; border: 1px solid #D32F2F; background: #FEF2F2; color: #D32F2F; font-size: 12.5px; font-weight: 700; cursor: pointer; }
        .wm-mm-add-btn:hover:not(:disabled) { background: #D32F2F; color: #FFFFFF; }
        .wm-mm-add-btn:disabled { opacity: 0.45; cursor: not-allowed; }
        .wm-mm-qty-stepper { flex: 1; height: 36px; border-radius: 8px; border: 1px solid #D32F2F; background: #FFF5F5; display: flex; align-items: center; justify-content: space-between; padding: 0 4px; }
        .wm-mm-qty-stepper button { width: 28px; height: 28px; border: none; border-radius: 6px; background: #FFFFFF; color: #D32F2F; font-weight: 800; cursor: pointer; }
        .wm-mm-staff-actions { display: flex; gap: 6px; }
        .wm-mm-staff-mini-btn { flex: 1; height: 30px; border-radius: 6px; border: 1px solid #FECACA; background: #FFF5F5; color: #991B1B; font-size: 11.5px; font-weight: 700; cursor: pointer; }
        .wm-mm-staff-mini-btn.manager { border-color: #B71C1C; background: #FEE2E2; color: #7F1D1D; }
        .wm-mm-col-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-top: 14px; }
        .wm-mm-col-card { background: #FFF5F5; border: 1px solid #FECACA; border-radius: 10px; padding: 14px 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
        .wm-mm-footer { background: #FEF2F2; border-top: 1px solid #FECACA; padding: 26px 0; margin-top: 24px; }
        .wm-mm-footer-grid { display: grid; grid-template-columns: 1.3fr 1fr 1fr 1.15fr; gap: 24px; }
        .wm-mm-footer-link { display: block; background: transparent; border: none; padding: 4px 0; text-align: left; font-size: 13px; color: #374151; cursor: pointer; }
        .wm-mm-commit-bar { background: #FFFFFF; border-top: 1px solid #FECACA; padding: 14px 0; }
        .wm-mm-commit-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
        .wm-mm-float-stack { position: fixed; right: 18px; bottom: 18px; z-index: 1060; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; overflow: visible; }
        .wm-mm-bot-reopen { background: #FFFFFF; color: #B91C1C; border: 1.5px solid #FCA5A5; border-radius: 999px; padding: 7px 14px; font-size: 12px; font-weight: 800; cursor: pointer; box-shadow: 0 6px 18px rgba(15, 23, 42, 0.14); }
        .wm-mm-bot-reopen:hover { background: #FEF2F2; }
        .wm-mm-bot-x-btn { position: absolute; top: 6px; right: 6px; z-index: 5; width: 28px; height: 28px; border-radius: 999px; background: #FFFFFF; color: #374151; border: 1px solid #D1D5DB; font-size: 16px; font-weight: 800; line-height: 1; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.16); }
        .wm-mm-bot-x-btn:hover { background: #FEF2F2; color: #B91C1C; border-color: #FCA5A5; }
        .wm-mm-ai-drawer { width: min(440px, calc(100vw - 32px)); height: min(520px, calc(100vh - 120px)); max-height: calc(100vh - 120px); background: #FFFFFF; border: 2px solid #FCA5A5; border-radius: 18px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 18px 44px rgba(15, 23, 42, 0.25); position: relative; z-index: 3; }
        .wm-mm-ai-drawer.expanded { width: min(640px, calc(100vw - 32px)); height: min(660px, calc(100vh - 120px)); }
        .wm-mm-ai-head { position: relative; z-index: 2; min-height: 54px; background: linear-gradient(90deg, #FFF5F5 0%, #FEE2E2 100%); border-bottom: 1px solid #FECACA; padding: 10px 14px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-shrink: 0; }
        .wm-mm-ai-toolbtn { background: #FFFFFF; border: 1px solid #FCA5A5; color: #1F2937; border-radius: 7px; padding: 4px 8px; font-size: 11.5px; font-weight: 700; cursor: pointer; white-space: nowrap; }
        .wm-mm-ai-toolbtn:hover { background: #FEF2F2; color: #B91C1C; }
        .wm-mm-ai-body { flex: 1; min-height: 0; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: #FCFDFE; }
        .wm-mm-ai-bot { background: #F1F5F9; color: #0F172A; padding: 10px 13px; border-radius: 14px; font-size: 13.5px; white-space: pre-line; }
        .wm-mm-ai-user { align-self: flex-end; background: #D32F2F; color: #FFFFFF; padding: 9px 13px; border-radius: 14px; font-size: 13.5px; max-width: 82%; }
        .wm-mm-ai-chip { background: #FFFFFF; border: 1px solid #FCA5A5; color: #1F2937; border-radius: 999px; padding: 5px 11px; font-size: 12px; font-weight: 600; cursor: pointer; }
        .wm-mm-ai-footer { position: relative; z-index: 2; padding: 10px 12px; background: #FFFFFF; border-top: 1px solid #E5E7EB; flex-shrink: 0; }
        .wm-mm-ai-inputbox { display: flex; align-items: center; gap: 6px; border: 1.5px solid #93C5FD; border-radius: 999px; padding: 4px 6px 4px 12px; background: #FFFFFF; }
        .wm-mm-ai-inputbox input { flex: 1; min-width: 0; border: none !important; outline: none !important; background: transparent !important; font-size: 13px; color: #111827; }
        .wm-mm-ai-iconbtn { background: transparent; border: none; cursor: pointer; color: #1F2937; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 999px; padding: 0; }
        .wm-mm-ai-iconbtn:hover { background: #FEF2F2; color: #D32F2F; }
        .wm-mm-assistant-row { position: relative; display: flex; align-items: flex-end; gap: 12px; overflow: visible; }
        .wm-mm-mascot-btn { display: inline-flex; align-items: center; justify-content: center; padding: 0; border: none; background: transparent; color: #B91C1C; cursor: pointer; transition: transform 0.18s ease; flex-shrink: 0; overflow: visible; }
        .wm-mm-mascot-btn:hover { transform: translateY(-6px) scale(1.06); }
        .wm-mm-mascot-img { width: 380px; height: 380px; max-width: none; max-height: none; object-fit: contain; background: transparent; display: block; flex-shrink: 0; pointer-events: none; filter: drop-shadow(0 12px 22px rgba(185, 28, 28, 0.34)); }
        .wm-mm-mascot-svg { width: 352px; height: 352px; max-width: none; max-height: none; display: block; flex-shrink: 0; pointer-events: none; }
        .wm-mm-support-fab { background: #D32F2F; color: #FFFFFF; border: 2px solid #FFFFFF; border-radius: 10px; padding: 8px 14px; min-width: 72px; cursor: pointer; font-size: 12px; font-weight: 700; box-shadow: 0 6px 16px rgba(185, 28, 28, 0.2); }
        @media (max-width: 1100px) { .wm-mm-banner-grid { grid-template-columns: 1fr 1fr; } .wm-mm-banner-left { grid-column: 1 / -1; min-height: 220px; } .wm-mm-grid-5, .wm-mm-grid-4 { grid-template-columns: repeat(3, minmax(0, 1fr)); } .wm-mm-footer-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .wm-mm-megamenu-inner { grid-template-columns: 220px 1fr; } .wm-mm-mega-right { display: none; } }
        @media (max-width: 960px) { .wm-mm-body-shell { grid-template-columns: minmax(0, 1fr); } .wm-mm-sidebar { position: static; max-height: 300px; } }
        @media (max-width: 900px) { .wm-mm-toprow { flex-wrap: wrap; gap: 12px; } .wm-mm-search-wrap { order: 3; flex: 1 1 100%; max-width: 100%; } .wm-mm-right-group { gap: 12px; } .wm-mm-delivery-pill { padding: 0 14px; font-size: 13px; } }
        @media (max-width: 760px) { .wm-mm-banner-grid, .wm-mm-col-3, .wm-mm-commit-grid, .wm-mm-footer-grid { grid-template-columns: 1fr; } .wm-mm-grid-5, .wm-mm-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } .wm-mm-mascot-img { width: 264px; height: 264px; } .wm-mm-mascot-svg { width: 264px; height: 264px; } .wm-mm-megamenu-inner { grid-template-columns: 1fr; } .wm-mm-mega-mid { display: none; } }
        @media (max-width: 440px) { .wm-mm-grid-5, .wm-mm-grid-4 { grid-template-columns: 1fr; } }
      `}</style>

      <div className="wm-mm-sticky">
        <div className="wm-mm-topbar">
          <div className="wm-mm-container wm-mm-toprow">
            <button
              type="button"
              className="wm-mm-brand"
              aria-label="Trang chủ WinMart"
              style={{ flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1 }}
              onClick={() => {
                closeProductDetail();
                resetFilters();
                setShowCategoryMenu(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <svg width="146" height="31" viewBox="0 0 166 36" fill="none" aria-hidden="true">
                <text x="0" y="28" fill="#FFFFFF" fontSize="30" fontWeight="900" fontFamily="Arial, Helvetica, sans-serif" letterSpacing="-0.5">
                  WinMart
                </text>
                <text x="121" y="16" fill="#FDE047" fontSize="18" fontWeight="900" fontFamily="Arial, Helvetica, sans-serif">
                  +
                </text>
              </svg>
              <span style={{ fontSize: '9.5px', fontWeight: 800, letterSpacing: '0.4px', color: 'rgba(255,255,255,0.92)', marginTop: '1px' }}>
                TƯƠI NGON THƯỢNG HẠNG!
              </span>
            </button>

            <div className="wm-mm-search-wrap" ref={searchWrapRef}>
              <form
                className="wm-mm-search-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  closeProductDetail();
                  if (searchText.trim()) setSearchHistory(pushSearchHistory(searchText));
                  setShowSuggestDropdown(false);
                  scrollToShelf();
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <line x1="16.5" y1="16.5" x2="21" y2="21" />
                </svg>
                <input
                  value={searchText}
                  onFocus={() => setShowSuggestDropdown(true)}
                  onClick={() => setShowSuggestDropdown(true)}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setShowSuggestDropdown(true);
                  }}
                  placeholder="Tìm sản phẩm, thương hiệu, mã SKU (hỗ trợ không dấu)..."
                />
                {searchText && (
                  <button type="button" onClick={() => { setSearchText(''); setShowSuggestDropdown(true); }} style={{ background: 'transparent', border: 'none', color: '#6B7280', cursor: 'pointer', fontSize: '12px', fontWeight: 700 }}>
                    Xóa
                  </button>
                )}
              </form>

              {showSuggestDropdown && (
                <div className="wm-mm-suggest-pop">
                  {searchHistory.length > 0 && (
                    <div style={{ marginBottom: '10px', paddingBottom: '8px', borderBottom: '1px solid #F3F4F6' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280' }}>TÌM KIẾM GẦN ĐÂY</span>
                        <button type="button" onClick={() => setSearchHistory(clearSearchHistory())} style={{ background: 'transparent', border: 'none', color: '#D32F2F', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}>Xóa lịch sử</button>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {searchHistory.map((term) => (
                          <button
                            key={term}
                            type="button"
                            className="wm-mm-today-pill"
                            onClick={() => {
                              closeProductDetail();
                              setSearchText(term);
                              setSelectedCategory('ALL');
                              setSelectedBrand('ALL');
                              setShowSuggestDropdown(false);
                              scrollToShelf();
                            }}
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6B7280', marginBottom: '8px' }}>
                    GỢI Ý TÌM KIẾM NHANH TẠI WINMART
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {TODAY_BUY_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        className="wm-mm-today-pill"
                        onClick={() => {
                          closeProductDetail();
                          setSearchText(chip.keyword);
                          setSearchHistory(pushSearchHistory(chip.keyword));
                          setSelectedCategory('ALL');
                          setSelectedBrand('ALL');
                          setShowSuggestDropdown(false);
                          scrollToShelf();
                        }}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="wm-mm-right-group">
              <button
                type="button"
                className="wm-mm-delivery-pill"
                title={`${selectedArea.ward}, ${selectedArea.district}, ${selectedArea.province}`}
                onClick={() => {
                  setDraftAreaProvince(selectedArea.province);
                  setDraftAreaDistrict(selectedArea.district);
                  setDraftAreaWard(selectedArea.ward);
                  setShowAreaModal(true);
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#E3181F" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" />
                  <circle cx="12" cy="11" r="2.2" />
                </svg>
                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.15 }}>
                  <span>Giao Hàng</span>
                  <small style={{ fontSize: '10.5px', fontWeight: 500, opacity: 0.9, maxWidth: '175px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {selectedArea.ward}, {selectedArea.district}, {selectedArea.province}
                  </small>
                </span>
              </button>

              <button type="button" className="wm-mm-inline-btn" onClick={() => setShowCartModal(true)}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="9" cy="20" r="1.4" fill="#FFFFFF" stroke="none" />
                  <circle cx="18" cy="20" r="1.4" fill="#FFFFFF" stroke="none" />
                  <path d="M3 4h2l2.2 10.5a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L20.5 7H6.2" />
                </svg>
                <span>{isStaff ? `Hóa đơn (${totalCartItems})` : `Giỏ hàng (${totalCartItems})`}</span>
              </button>

              {isStaff ? (
                <button
                  type="button"
                  className="wm-mm-inline-btn"
                  onClick={() => typeof onOpenModule === 'function' && onOpenModule('overview')}
                  title={accountLabel ? `${roleLabel} · ${accountLabel} (Vào Tổng quan)` : roleLabel}
                >
                  <span className="wm-mm-user-avatar">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                      <circle cx="12" cy="8.5" r="4" />
                      <path d="M4.5 20c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6" />
                    </svg>
                  </span>
                  <span>{accountLabel || roleLabel}</span>
                </button>
              ) : customerUser ? (
                <button
                  type="button"
                  className="wm-mm-inline-btn"
                  onClick={() => {
                    setWinxNotice('');
                    setShowCustomerAccountModal(true);
                  }}
                >
                  <span className="wm-mm-user-avatar">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                      <circle cx="12" cy="8.5" r="4" />
                      <path d="M4.5 20c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6" />
                    </svg>
                  </span>
                  <span>{customerUser?.HoTen || customerUser?.TenKH || winxMember?.fullName || 'Tài khoản'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="wm-mm-inline-btn"
                  onClick={() => {
                    if (typeof onOpenAuthLogin === 'function') {
                      onOpenAuthLogin();
                    } else if (typeof onOpenStaffLogin === 'function') {
                      onOpenStaffLogin();
                    } else {
                      setWinxNotice('');
                      setShowCustomerAccountModal(true);
                    }
                  }}
                >
                  <span className="wm-mm-user-avatar">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                      <circle cx="12" cy="8.5" r="4" />
                      <path d="M4.5 20c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6" />
                    </svg>
                  </span>
                  <span>{winxMember?.fullName || 'Đăng nhập / Đăng ký'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="wm-mm-subnav" ref={catMenuRef}>
          <div className="wm-mm-container wm-mm-subrow">
            <div className="wm-mm-subleft">
              <button
                type="button"
                className={`wm-mm-cat-btn ${showCategoryMenu ? 'open' : ''}`}
                aria-expanded={showCategoryMenu}
                onClick={() => {
                  setHoveredCategory((prev) => prev || (selectedCategory !== 'ALL' ? selectedCategory : categories[0] || ''));
                  setShowCategoryMenu((v) => !v);
                }}
              >
                <span aria-hidden="true">☰</span>
                <span>Danh mục sản phẩm</span>
              </button>

              <button
                type="button"
                className={`wm-mm-sublink ${onlyPromo ? 'active' : ''}`}
                onClick={() => {
                  closeProductDetail();
                  setSelectedCategory('ALL');
                  setSelectedBrand('ALL');
                  setOnlyPromo((v) => !v);
                  setOnlyExclusive(false);
                  scrollToShelf();
                }}
              >
                Khuyến mãi
              </button>
              <button
                type="button"
                className={`wm-mm-sublink ${onlyExclusive ? 'active' : ''}`}
                onClick={() => {
                  closeProductDetail();
                  setSelectedCategory('ALL');
                  setSelectedBrand('ALL');
                  setOnlyExclusive((v) => !v);
                  setOnlyPromo(false);
                  scrollToShelf();
                }}
              >
                Chỉ có tại WinMart ({exclusiveProductsCount})
              </button>
              <button type="button" className={`wm-mm-sublink ${showPromoBanner ? 'active' : ''}`} onClick={() => setShowPromoBanner((v) => !v)}>
                Ấn phẩm khuyến mãi ({activePromos.length})
              </button>

              {!isStaff && (
                <>
                  <button type="button" className={`wm-mm-sublink ${portalTab === 'orders' ? 'active' : ''}`} onClick={() => setPortalTab('orders')}>
                    Đơn hàng của tôi
                  </button>
                  <button type="button" className={`wm-mm-sublink ${portalTab === 'wishlist' ? 'active' : ''}`} onClick={() => setPortalTab('wishlist')}>
                    Yêu thích ({wishlistCodes.length})
                  </button>
                  <button type="button" className={`wm-mm-sublink ${portalTab === 'notifications' ? 'active' : ''}`} onClick={() => setPortalTab('notifications')}>
                    Thông báo{customerNotifs.filter((n) => !n.isRead).length > 0 ? ` (${customerNotifs.filter((n) => !n.isRead).length})` : ''}
                  </button>
                  <button type="button" className={`wm-mm-sublink ${portalTab === 'support' ? 'active' : ''}`} onClick={() => setPortalTab('support')}>
                    Hỗ trợ
                  </button>
                </>
              )}

              {isStaff && typeof onOpenModule === 'function' && (
                <>
                  <button type="button" className="wm-mm-sublink" onClick={() => onOpenModule('warehouse')}>Kho &amp; Hạn SD</button>
                  {!isWarehouse && (
                    <button type="button" className="wm-mm-sublink" onClick={() => onOpenModule('pos')}>Hóa đơn &amp; Chốt ca</button>
                  )}
                  {isManager && (
                    <>
                      <button type="button" className="wm-mm-sublink" onClick={() => onOpenModule('staff')}>Nhân sự &amp; Phân ca</button>
                      <button type="button" className="wm-mm-sublink" onClick={() => onOpenModule('promo_report')}>Khuyến mãi &amp; Báo cáo</button>
                    </>
                  )}
                  {typeof onOpenAccountSettings === 'function' && (
                    <button type="button" className="wm-mm-sublink" onClick={onOpenAccountSettings}>Cài đặt tài khoản</button>
                  )}
                </>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#4B5563', whiteSpace: 'nowrap' }}>VN</span>
              {isStaff && typeof onExitStaffMode === 'function' && (
                <button
                  type="button"
                  className="wm-mm-staff-cta"
                  onClick={onExitStaffMode}
                  title={accountLabel ? `${roleLabel} · ${accountLabel}` : roleLabel}
                >
                  Đăng xuất
                </button>
              )}
            </div>
          </div>

          {showCategoryMenu && (
            <div className="wm-mm-megamenu" role="menu">
              <div className="wm-mm-megamenu-inner">
                <div className="wm-mm-mega-left">
                  <button
                    type="button"
                    className={`wm-mm-mega-parent ${selectedCategory === 'ALL' && onlyPromo ? 'active' : ''}`}
                    onClick={() => { resetFilters(); setOnlyPromo(true); setShowCategoryMenu(false); scrollToShelf(); }}
                  >
                    <span>Giá Siêu Rẻ</span>
                  </button>
                  <button
                    type="button"
                    className={`wm-mm-mega-parent ${selectedCategory === 'ALL' && onlyExclusive ? 'active' : ''}`}
                    onClick={() => { resetFilters(); setOnlyExclusive(true); setShowCategoryMenu(false); scrollToShelf(); }}
                  >
                    <span>Ưu Đãi Hội Viên</span>
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`wm-mm-mega-parent ${activeMenuCat === cat ? 'active' : ''}`}
                      onMouseEnter={() => setHoveredCategory(cat)}
                      onFocus={() => setHoveredCategory(cat)}
                      onClick={() => selectSpecificCategory(cat)}
                    >
                      <span>{cat}</span>
                      <span aria-hidden="true">›</span>
                    </button>
                  ))}
                </div>

                <div className="wm-mm-mega-mid">
                  <button
                    type="button"
                    className="wm-mm-mega-sublink"
                    style={{ color: '#D32F2F', fontWeight: 800, fontSize: '15px' }}
                    onClick={() => selectSpecificCategory(activeMenuCat)}
                  >
                    Xem tất cả {activeMenuCat} ({categoryCounts[activeMenuCat] || 0})
                  </button>
                  {activeMenuBrands.map((brand) => (
                    <button key={brand} type="button" className="wm-mm-mega-sublink" onClick={() => selectSpecificCategory(activeMenuCat, brand)}>
                      {brand}
                    </button>
                  ))}
                  {activeMenuBrands.length === 0 &&
                    activeMenuProducts.slice(0, 7).map((sp) => (
                      <button key={sp.MaSP} type="button" className="wm-mm-mega-sublink" onClick={() => { setShowCategoryMenu(false); openProductDetail(sp); }}>
                        {sp.TenSP}
                      </button>
                    ))}
                </div>

                <div className="wm-mm-mega-right">
                  {activeMenuPreviewProduct && (
                    <div className="wm-mm-mega-circle">
                      <img
                        src={getProductImageSrc(activeMenuPreviewProduct.raw)}
                        alt={activeMenuCat}
                        referrerPolicy="no-referrer"
                        onError={(e) => handleProductImageError(e, activeMenuPreviewProduct.raw)}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="wm-mm-container" style={{ flex: 1, paddingBottom: '20px' }}>
        {staffToast && (
          <div style={{ background: '#F0FDF4', border: '1px solid #86EFAC', color: '#166534', borderRadius: '8px', padding: '10px 14px', fontSize: '13px', fontWeight: 700, marginTop: '12px' }}>
            {staffToast}
          </div>
        )}
        {loadError && (
          <div className="alert-error" role="alert" style={{ marginTop: '12px' }}>
            <span>{loadError}</span>
            <button type="button" className="btn-outline" onClick={loadStoreData}>Thử lại</button>
          </div>
        )}

        {selectedProduct ? (
          <ProductDetailView
            product={selectedProduct}
            relatedProducts={publicProducts.filter((p) => p.TenLoai === selectedProduct.TenLoai && p.MaSP !== selectedProduct.MaSP).slice(0, 4)}
            onBack={closeProductDetail}
            onSelectProduct={openProductDetail}
            onAddToCart={addToCart}
            onBuyNow={(sp, q) => {
              addToCart(sp, q);
              setCartStep('CHECKOUT');
              setShowCartModal(true);
            }}
            isFavorite={wishlistCodes.includes(selectedProduct.MaSP)}
            onToggleFavorite={(code) => {
              const wasFav = wishlistCodes.includes(code);
              setWishlistCodes(toggleWishlistCode(code));
              if (!wasFav) recordMissionProgress('add_favorite');
            }}
            resolveProductImageSrc={getProductImageSrc}
            handleProductImgError={handleProductImageError}
          />
        ) : showCategorySidebar ? (
          <div className="wm-mm-body-shell">
            <aside className="wm-mm-sidebar" aria-label="Thanh bên danh mục sản phẩm">
              <div className="wm-mm-sidebar-section">
                <button type="button" className="wm-mm-sidebar-head" onClick={() => setOpenSidebarGroups((g) => ({ ...g, categories: !g.categories }))}>
                  <span>{selectedCategory}</span>
                  <span>{openSidebarGroups.categories ? '⌄' : '›'}</span>
                </button>
                {openSidebarGroups.categories && (
                  <div className="wm-mm-sidebar-list">
                    <button type="button" className="wm-mm-sidebar-item" onClick={() => resetFilters()}><span>← Về trang chủ</span></button>
                    {categories.map((cat) => (
                      <button key={cat} type="button" className={`wm-mm-sidebar-item ${selectedCategory === cat ? 'active' : ''}`} onClick={() => selectSpecificCategory(cat)}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat}</span>
                        <span className="wm-mm-sidebar-count">{categoryCounts[cat] || 0}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {currentCategoryBrands.length > 0 && (
                <div className="wm-mm-sidebar-section">
                  <button type="button" className="wm-mm-sidebar-head" onClick={() => setOpenSidebarGroups((g) => ({ ...g, brands: !g.brands }))}>
                    <span>Thương hiệu</span>
                    <span>{openSidebarGroups.brands ? '⌄' : '›'}</span>
                  </button>
                  {openSidebarGroups.brands && (
                    <div className="wm-mm-brand-grid">
                      {currentCategoryBrands.map((b) => (
                        <button key={b.name} type="button" className={`wm-mm-brand-tile ${selectedBrand === b.name ? 'active' : ''}`} onClick={() => { setSelectedBrand((prev) => (prev === b.name ? 'ALL' : b.name)); scrollToShelf(); }}>
                          <div>{b.name}</div>
                          <div style={{ fontSize: '10px', fontWeight: 600, color: '#6B7280', marginTop: '2px' }}>{b.count} SP</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <button type="button" className="wm-mm-clear-filter-btn" onClick={resetFilters}>Xem tất cả danh mục</button>
            </aside>

            <main style={{ minWidth: 0 }} ref={shelfRef}>
              {renderSortAndFilterBar(true)}

              {sectionsToRender.map((sec) => (
                <section key={sec.key} className="wm-mm-shelf">
                  <div className="wm-mm-shelf-head">
                    <h2 style={{ fontSize: '16.5px', fontWeight: 800, color: '#D32F2F', textTransform: 'uppercase' }}>{sec.title} ({sec.items.length})</h2>
                    {selectedBrand !== 'ALL' && (
                      <button type="button" className="btn-outline" style={{ padding: '4px 12px', fontSize: '12px', minHeight: 'auto' }} onClick={() => setSelectedBrand('ALL')}>Bỏ lọc {selectedBrand}</button>
                    )}
                  </div>
                  {sec.items.length === 0 ? (
                    <div style={{ padding: '32px', textAlign: 'center', color: '#6B7280' }}>Không có sản phẩm nào phù hợp.</div>
                  ) : (
                    <div className="wm-mm-grid-4">{sec.items.map(renderProductCard)}</div>
                  )}
                </section>
              ))}
            </main>
          </div>
        ) : (
          <main>
            <div className="wm-mm-today-bar">
              <span className="wm-mm-today-label">Hôm nay mua gì?</span>
              {TODAY_BUY_CHIPS.map((chip) => {
                const isActive = searchText.toLowerCase() === chip.keyword.toLowerCase();
                return (
                  <button key={chip.label} type="button" className={`wm-mm-today-pill ${isActive ? 'active' : ''}`} onClick={() => { resetFilters(); setSearchText(isActive ? '' : chip.keyword); scrollToShelf(); }}>
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div className="wm-mm-banner-grid">
              <div className="wm-mm-banner-card wm-mm-banner-left">
                <div className="wm-mm-banner-text-light">
                  <div style={{ display: 'inline-block', background: '#FFFFFF', color: '#D32F2F', fontWeight: 900, fontSize: '11.5px', padding: '4px 10px', borderRadius: '6px', marginBottom: '10px', textShadow: 'none' }}>WinMart · ĐẶC QUYỀN HỘI VIÊN WiN</div>
                  <h2 style={{ fontSize: '26px', fontWeight: 900, lineHeight: 1.2, marginBottom: '8px' }}>Tươi Ngon Thượng Hạng<br />Rinh Khuyến Mãi Mỗi Ngày</h2>
                  <p style={{ fontSize: '13.5px', opacity: 0.96 }}>X5 điểm tích lũy WinClub · Giảm sốc {promoProductsCount} sản phẩm đang áp dụng ưu đãi.</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginTop: '12px' }}>
                  <button type="button" className="wm-mm-buy-now-btn wm-mm-buy-now-white" onClick={() => { resetFilters(); setOnlyPromo(true); scrollToShelf(); }}>MUA NGAY</button>
                  <span style={{ fontSize: '11.5px', fontWeight: 700, background: 'rgba(0,0,0,0.38)', padding: '5px 10px', borderRadius: '999px' }}>Click &amp; Get · Giao nhanh 2-4h</span>
                </div>
              </div>

              <div className="wm-mm-banner-mid-col">
                <div className="wm-mm-banner-card wm-mm-banner-mid-top">
                  <div className="wm-mm-banner-text-dark">
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#D32F2F', marginBottom: '4px' }}>SĂN ƯU ĐÃI CHĂM SÓC GIA ĐÌNH</div>
                    <div style={{ fontSize: '18px', fontWeight: 900, color: '#991B1B' }}>Hóa Mỹ Phẩm &amp; Giặt Tẩy Giá Tốt</div>
                  </div>
                  <button type="button" className="wm-mm-buy-now-btn" onClick={() => selectSpecificCategory('Chăm Sóc Cá Nhân')}>MUA NGAY</button>
                </div>

                <div className="wm-mm-banner-card wm-mm-banner-mid-bot">
                  <div className="wm-mm-banner-text-light">
                    <div style={{ fontSize: '11px', fontWeight: 800, opacity: 0.95, marginBottom: '4px' }}>CHỈ CÓ TẠI WINMART</div>
                    <div style={{ fontSize: '18px', fontWeight: 900 }}>Thịt Sạch MeatDeli &amp; Rau WinEco</div>
                  </div>
                  <button type="button" className="wm-mm-buy-now-btn wm-mm-buy-now-white" onClick={() => { resetFilters(); setOnlyExclusive(true); scrollToShelf(); }}>MUA NGAY</button>
                </div>
              </div>

              <div className="wm-mm-banner-card wm-mm-banner-right">
                <div className="wm-mm-banner-text-dark">
                  <div style={{ display: 'inline-block', background: '#D32F2F', color: '#FFFFFF', fontSize: '11px', fontWeight: 800, padding: '4px 10px', borderRadius: '999px', marginBottom: '8px', textShadow: 'none' }}>ẤN PHẨM KHUYẾN MÃI</div>
                  <div style={{ fontSize: '21px', fontWeight: 900, color: '#991B1B', marginBottom: '8px' }}>Săn Deal Nóng<br />Tiết Kiệm Tối Đa</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', textShadow: 'none' }}>
                    {activePromos.slice(0, 3).map((km) => (
                      <div key={km.MaKM} onClick={() => setSelectedPromoDetail(km)} style={{ background: 'rgba(255,255,255,0.92)', border: '1px solid #FECACA', borderRadius: '8px', padding: '6px 9px', fontSize: '11.5px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                        <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{km.TenCTKM}</span>
                        <b style={{ color: '#D32F2F', whiteSpace: 'nowrap' }}>{km.BadgeLabel}</b>
                      </div>
                    ))}
                  </div>
                </div>
                <button type="button" className="wm-mm-buy-now-btn" style={{ alignSelf: 'center', marginTop: '10px' }} onClick={() => { setShowPromoBanner(true); setOnlyPromo(true); scrollToShelf(); }}>MUA NGAY</button>
              </div>
            </div>

            <div className="wm-mm-cat-strip">
              <button type="button" className="wm-mm-cat-chip active" onClick={resetFilters}>
                Tất cả ({publicProducts.length} / {effectiveProducts.length})
              </button>
              {categories.map((cat) => (
                <button key={cat} type="button" className="wm-mm-cat-chip" onClick={() => selectSpecificCategory(cat)}>
                  {cat} ({categoryCounts[cat] || 0})
                </button>
              ))}
            </div>

            {!hasActiveFilter && (
              <CustomerEngagementSection
                products={publicProducts}
                wishlistCodes={wishlistCodes}
                winxMember={winxMember}
                isSignedIn={Boolean(customerUser || staffUser)}
                onAddToCart={addToCart}
                onAddManyToCart={(list) => (list || []).forEach(({ product, qty }) => addToCart(product, qty))}
                onSelectProduct={openProductDetail}
                resolveProductImageSrc={getProductImageSrc}
                handleProductImgError={handleProductImageError}
                externalModalTab={externalEngModalTab}
                onExternalModalClose={() => setExternalEngModalTab('')}
                onToast={(msg) => setOrderNotice(msg)}
              />
            )}

            {(showPromoBanner || onlyPromo) && activePromos.length > 0 && (
              <section className="wm-mm-shelf" style={{ background: '#FFF5F5', borderColor: '#FECACA' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '14px', fontWeight: 800, color: '#D32F2F' }}>ẤN PHẨM KHUYẾN MÃI &amp; ƯU ĐÃI HỘI VIÊN</div>
                  <span style={{ fontSize: '12px', color: '#6B7280' }}>Bấm vào chương trình để xem chi tiết</span>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {activePromos.map((km) => (
                    <button key={km.MaKM} type="button" onClick={() => setSelectedPromoDetail(km)} style={{ background: '#FFFFFF', border: '1px solid #FCA5A5', borderRadius: '8px', padding: '7px 12px', fontSize: '12.5px', fontWeight: 600, color: '#1F2937', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ background: '#FEE2E2', color: '#D32F2F', padding: '1px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>{km.BadgeLabel}</span>
                      <span>{km.TenCTKM}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <div ref={shelfRef}>
              {hasActiveFilter && renderSortAndFilterBar(false)}
              {loading ? (
                <section className="wm-mm-shelf"><div style={{ padding: '32px', textAlign: 'center', color: '#6B7280' }}>Đang tải sản phẩm...</div></section>
              ) : sectionsToRender.length === 0 || sectionsToRender.every((s) => s.items.length === 0) ? (
                <section className="wm-mm-shelf"><div style={{ padding: '32px', textAlign: 'center', color: '#6B7280' }}>Không có sản phẩm nào phù hợp.</div></section>
              ) : (
                sectionsToRender.map((sec) => {
                  const isExpanded = sec.isFiltered || Boolean(expandedCategories[sec.key]);
                  const visibleItems = isExpanded ? sec.items : sec.items.slice(0, SHELF_PREVIEW_LIMIT);
                  const hasMore = !sec.isFiltered && sec.items.length > SHELF_PREVIEW_LIMIT;

                  return (
                    <section key={sec.key} className="wm-mm-shelf">
                      <div className="wm-mm-shelf-head">
                        <h2 style={{ fontSize: '16.5px', fontWeight: 800, color: '#D32F2F', textTransform: 'uppercase' }}>{sec.title} ({sec.items.length})</h2>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          {!sec.isFiltered && (
                            <button type="button" className="btn-outline" style={{ padding: '4px 12px', fontSize: '12px', minHeight: 'auto' }} onClick={() => selectSpecificCategory(sec.key)}>Mở danh mục</button>
                          )}
                          {hasMore && (
                            <button type="button" className="btn-outline" style={{ padding: '4px 12px', fontSize: '12px', minHeight: 'auto' }} onClick={() => setExpandedCategories((prev) => ({ ...prev, [sec.key]: !prev[sec.key] }))}>
                              {isExpanded ? 'Thu gọn' : 'Xem tất cả'}
                            </button>
                          )}
                          {hasActiveFilter && (
                            <button type="button" className="btn-outline" style={{ padding: '4px 12px', fontSize: '12px', minHeight: 'auto' }} onClick={resetFilters}>Xem tất cả danh mục</button>
                          )}
                        </div>
                      </div>
                      <div className="wm-mm-grid-5">{visibleItems.map(renderProductCard)}</div>
                    </section>
                  );
                })
              )}
            </div>

            {featuredCategories.length > 0 && (
              <div className="wm-mm-col-3">
                {featuredCategories.map((cat) => (
                  <div key={cat} className="wm-mm-col-card">
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '13.5px', color: '#D32F2F', textTransform: 'uppercase' }}>{cat}</div>
                      <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '2px' }}>{categoryCounts[cat] || 0} sản phẩm</div>
                    </div>
                    <button type="button" style={{ background: '#FFFFFF', border: '1px solid #FCA5A5', color: '#D32F2F', fontSize: '12px', fontWeight: 700, padding: '6px 14px', borderRadius: '999px', cursor: 'pointer', whiteSpace: 'nowrap' }} onClick={() => selectSpecificCategory(cat)}>
                      Xem thêm
                    </button>
                  </div>
                ))}
              </div>
            )}
          </main>
        )}
      </div>

      <footer className="wm-mm-footer">
        <div className="wm-mm-container wm-mm-footer-grid">
          <div>
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#D32F2F', marginBottom: '8px' }}>WinMart <span style={{ fontSize: '12px', fontWeight: 700, color: '#B71C1C' }}>CLICK &amp; GET</span></div>
            <div style={{ fontSize: '13.5px', fontWeight: 700, marginBottom: '4px' }}>{selectedArea.storeName}</div>
            <div style={{ fontSize: '12.5px', color: '#4B5563', marginBottom: '8px' }}>
              {selectedArea.ward}, {selectedArea.district}, {selectedArea.province}
            </div>
            <div style={{ fontSize: '12.5px', color: '#374151', marginBottom: '12px' }}>
              <div>Mua Online: <b>0247 1066866</b></div>
              <div>Email: <b>cskh@winmart.masangroup.com</b></div>
            </div>
            <button
              type="button"
              onClick={() => {
                setDraftAreaProvince(selectedArea.province);
                setDraftAreaDistrict(selectedArea.district);
                setDraftAreaWard(selectedArea.ward);
                setShowAreaModal(true);
              }}
              style={{ background: '#FFFFFF', border: '1px solid #FCA5A5', color: '#D32F2F', borderRadius: '999px', padding: '7px 14px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
            >
              Đổi địa chỉ giao hàng
            </button>
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 800, marginBottom: '10px' }}>Thông tin cửa hàng</div>
            {[
              'Giới thiệu WinMart',
              'Lịch sử hình thành',
              'Hệ sinh thái Masan',
              'Hệ thống cửa hàng',
              'Quản lý chất lượng',
              'Quy trình xử lý khiếu nại',
              'Chính sách bảo mật',
              'Điều khoản sử dụng',
            ].map((label) => (
              <button
                key={label}
                type="button"
                className="wm-mm-footer-link"
                onClick={() => openFooterInfo(label, `Thông tin chi tiết về "${label}" tại cửa hàng WinMart.`)}
              >
                {label}
              </button>
            ))}
            {!isStaff && typeof (onOpenAuthLogin || onOpenStaffLogin) === 'function' && !customerUser && (
              <button
                type="button"
                className="wm-mm-footer-link"
                onClick={onOpenAuthLogin || onOpenStaffLogin}
                style={{ color: '#6B7280', fontSize: '12px' }}
              >
                Đăng nhập / Đăng ký tài khoản WinMart
              </button>
            )}
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 800, marginBottom: '10px' }}>Hỗ trợ khách hàng</div>
            {[
              'Ấn phẩm khuyến mãi',
              'Hướng dẫn mua hàng',
              'Chính sách đổi - trả',
              'Chính sách giao hàng',
              'Câu hỏi thường gặp',
              'Cách tích điểm hội viên WiN',
            ].map((label) => (
              <button
                key={label}
                type="button"
                className="wm-mm-footer-link"
                onClick={() => openFooterInfo(label, `Hướng dẫn và quy định cho mục "${label}" tại WinMart Click & Get.`)}
              >
                {label}
              </button>
            ))}
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 800, marginBottom: '10px' }}>Kết nối với chúng tôi</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
              {Object.values(SOCIAL_CHANNELS).map((ch) => (
                <a
                  key={ch.label}
                  href={normalizeSocialUrl(ch.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={ch.description}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    textDecoration: 'none',
                    background: '#FFFFFF',
                    border: '1px solid #E5E7EB',
                    borderRadius: '6px',
                    padding: '5px 9px',
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#D32F2F',
                  }}
                >
                  {ch.label}
                </a>
              ))}
            </div>
            <div style={{ fontSize: '14px', fontWeight: 800, marginBottom: '10px' }}>Phương thức thanh toán</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {['VISA', 'MASTERCARD', 'VIETQR', 'VNPAY', 'MOMO', 'TIỀN MẶT'].map((pay) => (
                <button
                  key={pay}
                  type="button"
                  onClick={() =>
                    openFooterInfo(
                      `Thanh toán bằng ${pay}`,
                      PAYMENT_INFO_CONTENT[pay] || `Hỗ trợ thanh toán qua ${pay}.`
                    )
                  }
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #E5E7EB',
                    borderRadius: '6px',
                    padding: '5px 9px',
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#1F2937',
                    cursor: 'pointer',
                  }}
                >
                  {pay}
                </button>
              ))}
            </div>
          </div>
        </div>
      </footer>

      <div className="wm-mm-commit-bar">
        <div className="wm-mm-container wm-mm-commit-grid">
          <div style={{ fontSize: '13px' }}><div>Giao hàng sau</div><b style={{ color: '#D32F2F' }}>2 - 4 giờ</b></div>
          <div style={{ fontSize: '13px' }}><div>Đơn hàng từ <b>8:00 - 14:00</b></div><b>sẽ giao trong ngày</b></div>
          <div style={{ fontSize: '13px' }}><div>Đơn hàng sau <b>14:00</b></div><b>sẽ giao vào ngày hôm sau</b></div>
        </div>
      </div>

      {!hideFloatingAssistant && (
        <div className="wm-mm-float-stack">
          {botHidden ? (
            <button
              type="button"
              className="wm-mm-bot-reopen"
              onClick={() => setBotHidden(false)}
            >
              Chat với AI
            </button>
          ) : (
            <>
              {showAiPanel && (
                <div className={`wm-mm-ai-drawer ${aiExpanded ? 'expanded' : ''}`} role="dialog" aria-label="WinMart AI">
                  <div className="wm-mm-ai-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '16px', fontWeight: 800, color: '#D32F2F' }}>WinMart AI</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <button type="button" className="wm-mm-ai-toolbtn" onClick={handleNewAiChat}>Mới</button>
                      <button type="button" className="wm-mm-ai-toolbtn" onClick={() => setShowAiHistory((v) => !v)}>Lịch sử</button>
                      <button type="button" className="wm-mm-ai-toolbtn" onClick={() => setAiExpanded((v) => !v)}>{aiExpanded ? 'Thu nhỏ' : 'Mở rộng'}</button>
                      <button type="button" className="wm-mm-ai-toolbtn" onClick={() => { setShowAiPanel(false); setShowAiHistory(false); }}>Đóng</button>
                    </div>
                  </div>

                  {showAiHistory ? (
                    <div className="wm-mm-ai-body">
                      {aiHistory.length === 0 ? (
                        <div style={{ fontSize: '13px', color: '#6B7280' }}>Chưa có cuộc trò chuyện nào được lưu.</div>
                      ) : (
                        aiHistory.map((item) => (
                          <button key={item.id} type="button" onClick={() => { setAiMessages(item.messages.map((m) => ({ ...m, previewUrl: undefined }))); setShowAiHistory(false); }} style={{ textAlign: 'left', background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: '10px', padding: '10px 12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
                            {item.title}
                          </button>
                        ))
                      )}
                    </div>
                  ) : (
                    <div className="wm-mm-ai-body">
                      {aiMessages.map((msg, idx) => (
                        <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div className={msg.role === 'user' ? 'wm-mm-ai-user' : 'wm-mm-ai-bot'}>
                            {msg.previewUrl && <img src={msg.previewUrl} alt={msg.fileName || 'Ảnh đính kèm'} style={{ maxWidth: '180px', maxHeight: '120px', borderRadius: '8px', display: 'block', marginBottom: '6px' }} />}
                            {msg.text}
                          </div>
                          {idx === 0 && (
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              {AI_QUICK_CHIPS.map((chip) => (
                                <button key={chip} type="button" className="wm-mm-ai-chip" onClick={() => handleSendAiMessage(chip)}>{chip}</button>
                              ))}
                            </div>
                          )}
                          {Array.isArray(msg.suggestions) && msg.suggestions.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              {msg.suggestions.map((sp) => (
                                <div key={`${msg.id}-${sp.MaSP}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: '10px', padding: '8px 10px', fontSize: '12.5px' }}>
                                  <div style={{ minWidth: 0 }}>
                                    <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sp.TenSP}</b>
                                    <span style={{ color: '#D32F2F', fontWeight: 700 }}>{sp.GiaBan.toLocaleString('vi-VN')}đ / {sp.DonVi}</span>
                                  </div>
                                  {!isStaff && (
                                    <button type="button" className="btn-red" disabled={!sp.InStock || sp.GiaBan <= 0} style={{ padding: '4px 10px', fontSize: '11.5px', minHeight: 'auto' }} onClick={() => addToCart(sp, 1)}>+ Giỏ</button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                          {msg.smartCart && Array.isArray(msg.smartCart.items) && msg.smartCart.items.length > 0 && (
                            <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '10px', padding: '9px 10px', display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12px' }}>
                              {msg.smartCart.items.map((sp) => (
                                <div key={`${msg.id}-sc-${sp.MaSP}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>• {sp.TenSP}</span>
                                  <b style={{ color: '#D32F2F', whiteSpace: 'nowrap' }}>{sp.GiaBan.toLocaleString('vi-VN')}đ</b>
                                </div>
                              ))}
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px dashed #FECACA', paddingTop: '6px', marginTop: '3px', gap: '8px' }}>
                                <span>Tổng dự kiến: <b style={{ color: '#B71C1C' }}>{msg.smartCart.totalCost.toLocaleString('vi-VN')}đ</b></span>
                                {!isStaff && (
                                  <button
                                    type="button"
                                    className="btn-red"
                                    style={{ padding: '4px 9px', fontSize: '11px', minHeight: 'auto' }}
                                    onClick={() => {
                                      msg.smartCart.items.forEach((sp) => addToCart(sp, 1));
                                      setOrderNotice(`Đã thêm ${msg.smartCart.items.length} món từ Giỏ hàng thông minh AI!`);
                                    }}
                                  >
                                    + Thêm toàn bộ vào giỏ
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                          {msg.action && (
                            <button type="button" className="btn-outline" style={{ alignSelf: 'flex-start', padding: '4px 11px', fontSize: '12px', minHeight: 'auto' }} onClick={() => handleAiAction(msg.action)}>
                              {msg.action.label}
                            </button>
                          )}
                        </div>
                      ))}
                      <div ref={aiEndRef} />
                    </div>
                  )}

                  <form className="wm-mm-ai-footer" onSubmit={(e) => { e.preventDefault(); handleSendAiMessage(); }}>
                    {aiAttachment && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '5px 10px', fontSize: '12px', marginBottom: '6px' }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Tệp: {aiAttachment.name}</span>
                        <button type="button" onClick={() => { if (aiAttachment.previewUrl) URL.revokeObjectURL(aiAttachment.previewUrl); setAiAttachment(null); }} style={{ background: 'transparent', border: 'none', color: '#D32F2F', fontWeight: 700, cursor: 'pointer' }}>Xóa</button>
                      </div>
                    )}
                    <input
                      ref={aiFileInputRef}
                      type="file"
                      accept="image/*,.pdf"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (aiAttachmentRef.current?.previewUrl) URL.revokeObjectURL(aiAttachmentRef.current.previewUrl);
                        setAiAttachment({ name: file.name, previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : '' });
                        e.target.value = '';
                      }}
                    />
                    <div className="wm-mm-ai-inputbox">
                      <button
                        type="button"
                        className="wm-mm-ai-iconbtn"
                        aria-label="Đính kèm tệp"
                        title="Đính kèm tệp"
                        onClick={() => aiFileInputRef.current?.click()}
                      >
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                        </svg>
                      </button>
                      <input value={aiInput} onChange={(e) => setAiInput(e.target.value)} placeholder="Nhập nội dung cần tìm..." />
                      <button
                        type="button"
                        className="wm-mm-ai-iconbtn"
                        aria-label="Nhập giọng nói"
                        title="Nhập giọng nói"
                        onClick={handleAiVoice}
                      >
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3Z" />
                          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                          <line x1="12" y1="19" x2="12" y2="23" />
                          <line x1="8" y1="23" x2="16" y2="23" />
                        </svg>
                      </button>
                      <button type="submit" style={{ background: aiInput.trim() || aiAttachment ? '#D32F2F' : '#CBD5E1', color: '#FFFFFF', border: 'none', borderRadius: '999px', padding: '0 12px', height: '30px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>Gửi</button>
                    </div>
                  </form>
                </div>
              )}

              {!showAiPanel && (
                <div className="wm-mm-assistant-row">
                  <button
                    type="button"
                    className="wm-mm-bot-x-btn"
                    aria-label="Tắt bot AI"
                    title="Tắt bot AI"
                    onClick={() => {
                      setBotHidden(true);
                      setShowAiPanel(false);
                      setShowAiHistory(false);
                    }}
                  >
                    ×
                  </button>
                  <button
                    type="button"
                    className="wm-mm-mascot-btn"
                    aria-label="Mở WinMart AI"
                    title="WinMart AI - Trợ lý mua sắm"
                    onClick={() => setShowAiPanel(true)}
                  >
                    <WinMartAiMascotIcon />
                  </button>
                </div>
              )}
              <button type="button" className="wm-mm-support-fab" onClick={() => setShowAiPanel(true)}>Chat với AI</button>
            </>
          )}
        </div>
      )}

      {(showCustomerAccountModal || Boolean(portalTab)) && !isStaff && (
        <CustomerPortalModal
          initialTab={portalTab || 'account'}
          onClose={() => {
            setShowCustomerAccountModal(false);
            setPortalTab('');
          }}
          products={publicProducts}
          wishlistCodes={wishlistCodes}
          onWishlistChange={(nextCodes) => setWishlistCodes(nextCodes)}
          onAddProductToCart={(sp, q) => {
            addToCart(sp, q);
            setOrderNotice(`Đã thêm "${sp.TenSP}" vào giỏ hàng.`);
          }}
          onReorderItems={(list) => {
            (list || []).forEach(({ product, qty }) => addToCart(product, qty));
            setPortalTab('');
            setShowCustomerAccountModal(false);
            setShowCartModal(true);
            setCartStep('CART');
          }}
          onSelectDeliveryAddress={(ad) => {
            const info = resolveStoreByArea(ad.province, ad.district, ad.ward);
            setConfirmedAddress({
              province: ad.province,
              district: ad.district,
              ward: ad.ward,
              detail: ad.detail,
              full: ad.full,
              distanceKm: info.distanceKm,
              destLat: info.destLat,
              destLng: info.destLng,
              isDefault: ad.isDefault,
            });
            setSelectedArea({
              province: ad.province,
              district: ad.district,
              ward: ad.ward,
              ...info,
            });
          }}
          onOpenEInvoice={(hd) => setActiveEInvoice(hd)}
          onTrackGrab={(hd) => {
            setShowCustomerAccountModal(false);
            setPortalTab('');
            setActiveGrabOrder(hd);
          }}
          onCancelOrder={async (maHD, reason) => {
            try {
              const rawList = JSON.parse(localStorage.getItem('winmart_pos_invoices_sync_v1') || '[]');
              const target = rawList.find((x) => x.MaHD === maHD);
              const nextList = rawList.map((x) =>
                x.MaHD === maHD ? { ...x, OrderStatus: 'Đã hủy', TrangThaiThanhToan: 'Đã hủy', CancelReason: reason } : x
              );
              localStorage.setItem('winmart_pos_invoices_sync_v1', JSON.stringify(nextList));
              if (target && Array.isArray(target.items)) {
                const returnMap = new Map(target.items.map((it) => [normalizeMaSP(it.MaSP), Number(it.SoLuong || 0)]));
                const restored = effectiveProducts.map((p) => {
                  const add = returnMap.get(normalizeMaSP(pick(p, 'MaSP', 'masp'))) || 0;
                  if (!add) return p;
                  const nextQty = toSafeNumber(pick(p, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon'), 0) + add;
                  return { ...p, SoLuongTonKho: nextQty, SoLuongTon: nextQty, LocalOverride: true, UpdatedAt: Date.now() };
                });
                saveSharedCatalog(restored, 'customer-cancel-restore');
                setProducts(restored);
              }
              pushCustomerNotification({
                type: 'ORDER',
                title: `Đã hủy đơn hàng #${maHD}`,
                message: `Lý do: ${reason}. Tồn kho đã được hoàn về cửa hàng.`,
              });
            } catch {}
          }}
          vnAddressTree={vnAddressTree}
          winxMember={winxMember}
          winxPhoneInput={winxPhoneInput}
          setWinxPhoneInput={setWinxPhoneInput}
          winxNameInput={winxNameInput}
          setWinxNameInput={setWinxNameInput}
          useWinxPricing={useWinxPricing}
          setUseWinxPricing={setUseWinxPricing}
          winxNotice={winxNotice}
          onApplyWinxMember={handleApplyWinxMember}
          onLogoutWinxMember={handleLogoutWinxMember}
          onOpenAccountSettings={onOpenAccountSettings}
          onExitCustomerAccount={onExitCustomerAccount}
        />
      )}

      {editingProduct && (
        <DetailModal title={editMode === 'price' ? `Cập nhật giá: ${editingProduct.TenSP}` : `Cập nhật tồn kho: ${editingProduct.TenSP}`} onClose={() => setEditingProduct(null)}>
          <form onSubmit={handleSaveQuickEdit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ fontSize: '13px', color: '#4B5563' }}>Mã SP: <b>{editingProduct.MaSP}</b> · ĐVT: <b>{editingProduct.DonVi}</b></div>
            {editMode === 'price' && isManager ? (
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 700 }}>
                Giá niêm yết mới (VNĐ)
                <input type="number" min="0" step="100" value={draftPrice} onChange={(e) => setDraftPrice(e.target.value)} style={{ border: '1px solid #D1D5DB', borderRadius: '8px', padding: '8px 10px', fontSize: '14px' }} required />
              </label>
            ) : (
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 700 }}>
                Số lượng tồn kho mới ({editingProduct.DonVi})
                <input type="number" min="0" step="1" value={draftStock} onChange={(e) => setDraftStock(e.target.value)} style={{ border: '1px solid #D1D5DB', borderRadius: '8px', padding: '8px 10px', fontSize: '14px' }} required />
              </label>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <button type="button" className="btn-outline" onClick={() => setEditingProduct(null)}>Hủy</button>
              <button type="submit" className="btn-red">Lưu thay đổi</button>
            </div>
          </form>
        </DetailModal>
      )}

      {selectedPromoDetail && (
        <DetailModal title={selectedPromoDetail.TenCTKM} onClose={() => setSelectedPromoDetail(null)}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', marginBottom: '12px', fontSize: '13px' }}>
            <div><b>Mã CT:</b> {selectedPromoDetail.MaKM}</div>
            <div><b>Hình thức:</b> {selectedPromoDetail.HinhThucKM}</div>
            <div><b>Mức giảm:</b> {selectedPromoDetail.MucGiamDisplay}</div>
            <div><b>Áp dụng:</b> {selectedPromoDetail.DoiTuongApDung}</div>
            <div><b>Bắt đầu:</b> {formatDateVN(selectedPromoDetail.NgayBD)}</div>
            <div><b>Kết thúc:</b> {formatDateVN(selectedPromoDetail.NgayKT)}</div>
          </div>
          {selectedPromoDetail.Products.length > 0 && (
            <table className="data-table">
              <thead><tr><th>Mã SP</th><th>Tên sản phẩm</th><th>Giá KM</th></tr></thead>
              <tbody>
                {selectedPromoDetail.Products.map((p, idx) => (
                  <tr key={`${p.MaSP}-${idx}`}><td>{p.MaSP}</td><td>{p.TenSP}</td><td style={{ color: '#D32F2F', fontWeight: 700 }}>{p.GiaKM > 0 ? `${p.GiaKM.toLocaleString('vi-VN')}đ` : '-'}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </DetailModal>
      )}

      {infoModal && (
        <DetailModal title={infoModal.title} onClose={() => setInfoModal(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13.5px', lineHeight: 1.65, color: '#374151' }}>
            {infoModal.subtitle && (
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#B71C1C', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 12px' }}>
                {infoModal.subtitle}
              </div>
            )}
            {infoModal.summary && <p style={{ margin: 0 }}>{infoModal.summary}</p>}
            {Array.isArray(infoModal.highlights) && infoModal.highlights.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {infoModal.highlights.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
            {infoModal.note && (
              <div style={{ fontSize: '12.5px', color: '#4B5563', background: '#F9FAFB', border: '1px dashed #D1D5DB', borderRadius: '8px', padding: '8px 12px' }}>
                {infoModal.note}
              </div>
            )}
          </div>
        </DetailModal>
      )}

      {showAreaModal && (() => {
        const provObj = vnAddressTree.find((p) => p.n === draftAreaProvince);
        const distList = provObj?.d || [];
        const distObj = distList.find((d) => d.n === draftAreaDistrict);
        const wardList = distObj?.w || [];
        const canConfirmArea = Boolean(draftAreaProvince && draftAreaDistrict && draftAreaWard);

        return (
          <div
            role="dialog"
            aria-modal="true"
            style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1150, padding: '16px' }}
            onClick={() => setShowAreaModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ width: '100%', maxWidth: '500px', background: '#FFFFFF', borderRadius: '10px', overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}
            >
              <div style={{ background: '#D42323', color: '#FFFFFF', padding: '12px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '17px', fontWeight: 700 }}>Chọn khu vực giao hàng</span>
                <button
                  type="button"
                  onClick={() => setShowAreaModal(false)}
                  style={{ background: 'transparent', border: 'none', color: '#FFFFFF', fontSize: '20px', fontWeight: 700, cursor: 'pointer', lineHeight: 1 }}
                >
                  ×
                </button>
              </div>
              <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ fontSize: '12.5px', color: '#4B5563', background: '#F8FAFC', border: '1px solid #E5E7EB', borderRadius: '6px', padding: '8px 10px', lineHeight: 1.5 }}>
                  Chọn khu vực giao hàng để xem tồn kho và giá theo địa bàn. Khi đặt hàng, bạn có thể dùng Google Maps để ghim tọa độ chính xác và tìm siêu thị gần nhất.
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                  <span style={{ fontSize: '13px', color: '#111827', minWidth: '145px' }}>Tỉnh/Thành phố (*)</span>
                  <select
                    value={draftAreaProvince}
                    onChange={(e) => {
                      setDraftAreaProvince(e.target.value);
                      setDraftAreaDistrict('');
                      setDraftAreaWard('');
                    }}
                    style={{ flex: 1, border: '1px solid #D1D5DB', borderRadius: '6px', padding: '9px 10px', fontSize: '13.5px', background: '#FFFFFF' }}
                  >
                    <option value="">Chọn tỉnh/thành phố</option>
                    {vnAddressTree.map((p) => (
                      <option key={p.n} value={p.n}>{p.n}</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                  <span style={{ fontSize: '13px', color: '#111827', minWidth: '145px' }}>Quận/Huyện (*)</span>
                  <select
                    value={draftAreaDistrict}
                    disabled={!draftAreaProvince}
                    onChange={(e) => {
                      setDraftAreaDistrict(e.target.value);
                      setDraftAreaWard('');
                    }}
                    style={{ flex: 1, border: '1px solid #D1D5DB', borderRadius: '6px', padding: '9px 10px', fontSize: '13.5px', background: '#FFFFFF' }}
                  >
                    <option value="">Chọn quận/huyện</option>
                    {distList.map((d) => (
                      <option key={d.n} value={d.n}>{d.n}</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                  <span style={{ fontSize: '13px', color: '#111827', minWidth: '145px' }}>Phường/Xã (*)</span>
                  <select
                    value={draftAreaWard}
                    disabled={!draftAreaDistrict}
                    onChange={(e) => setDraftAreaWard(e.target.value)}
                    style={{ flex: 1, border: '1px solid #D1D5DB', borderRadius: '6px', padding: '9px 10px', fontSize: '13.5px', background: '#FFFFFF' }}
                  >
                    <option value="">Chọn phường/xã</option>
                    {wardList.map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </div>

                {draftAreaProvince && (() => {
                  const previewStore = resolveStoreByArea(draftAreaProvince, draftAreaDistrict, draftAreaWard);
                  return (
                    <div style={{ border: '1px solid #FECACA', background: '#FFF5F5', borderRadius: '8px', padding: '9px 12px', fontSize: '12px', color: '#1F2937', lineHeight: 1.5 }}>
                      <div>
                        Khu vực phục vụ mặc định: <b style={{ color: '#B71C1C' }}>{previewStore.storeName}</b>
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#4B5563' }}>{previewStore.storeAddress}</div>
                    </div>
                  );
                })()}

                <div style={{ display: 'flex', justifyContent: 'center', marginTop: '6px' }}>
                  <button
                    type="button"
                    disabled={!canConfirmArea}
                    onClick={() => {
                      const info = resolveStoreByArea(draftAreaProvince, draftAreaDistrict, draftAreaWard);
                      setSelectedArea({
                        province: draftAreaProvince,
                        district: draftAreaDistrict,
                        ward: draftAreaWard,
                        ...info,
                      });
                      setConfirmedAddress((prev) => {
                        if (!prev) return null;
                        if (prev.province !== draftAreaProvince || prev.district !== draftAreaDistrict) return null;
                        return prev;
                      });
                      setCheckoutGpsLocation(null);
                      setSelectedNearestStoreName('');
                      setGpsLocationNote('');
                      setShowAreaModal(false);
                    }}
                    style={{
                      minWidth: '132px',
                      background: canConfirmArea ? '#D42323' : '#BDBDBD',
                      color: '#FFFFFF',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '10px 24px',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      cursor: canConfirmArea ? 'pointer' : 'not-allowed',
                    }}
                  >
                    Xác nhận
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {showCartModal && (() => {
        const activeProv = confirmedAddress?.province || checkoutGpsLocation?.province || selectedArea.province;
        const activeDist = confirmedAddress?.district || checkoutGpsLocation?.district || selectedArea.district;
        const activeWard = confirmedAddress?.ward || checkoutGpsLocation?.ward || selectedArea.ward;
        const activeDestLat = checkoutGpsLocation?.lat ?? confirmedAddress?.destLat ?? selectedArea.destLat;
        const activeDestLng = checkoutGpsLocation?.lng ?? confirmedAddress?.destLng ?? selectedArea.destLng;

        const rankedNearestStores = findNearestStoresRanked({
          lat: activeDestLat,
          lng: activeDestLng,
          province: activeProv,
          district: activeDist,
          ward: activeWard,
          limit: 3,
        });
        const handlingStore =
          rankedNearestStores.find((s) => s.storeName === selectedNearestStoreName) ||
          rankedNearestStores[0] || {
            province: activeProv,
            district: activeDist,
            ward: activeWard,
            ...resolveStoreByArea(activeProv, activeDist, activeWard),
          };
        const isVoucherEligible = Boolean(
          appliedVoucher && totalCartAmount >= Number(appliedVoucher.minOrder || 0)
        );
        const voucherDiscount = isVoucherEligible
          ? Math.min(
              totalCartAmount,
              appliedVoucher.type === 'percent'
                ? Math.round((totalCartAmount * appliedVoucher.value) / 100)
                : Number(appliedVoucher.value || 0)
            )
          : 0;
        const winxCalc = calculateWinxCheckout({
          cart: cart.map((it) => ({
            MaSP: it.MaSP,
            TenSP: it.TenSP,
            TenLoai: it.TenLoai,
            GiaBan: it.GiaBan,
            GiaHoiVien: it.GiaHoiVien,
            IsWinExclusive: it.IsWinExclusive,
            SoLuong: it.qty,
            ThanhTien: it.GiaBan * it.qty,
          })),
          member: winxMember,
          useMemberPricing: useWinxPricing,
          pointsToRedeem: winxRedeemInput,
          voucherDiscount,
        });

        const afterDiscounts = Math.max(
          0,
          totalCartAmount - voucherDiscount - winxCalc.memberDiscount - winxCalc.redeemDiscount
        );
        const activeDistanceKm = handlingStore.distanceKm ?? confirmedAddress?.distanceKm ?? selectedArea.distanceKm ?? 2;
        const shipCalc = calculateGrabShippingFee({
          subtotalAfterDiscounts: afterDiscounts,
          distanceKm: activeDistanceKm,
          itemCount: totalCartItems,
          tierId: grabTierId,
        });
        const shippingFee = shipCalc.fee;
        const finalTotal = afterDiscounts + shippingFee;
        const tomorrowInfo = getTomorrowDateInfo();
        const checkoutDestAddress =
          confirmedAddress?.full ||
          checkoutGpsLocation?.fullLabel ||
          [activeWard, activeDist, activeProv].filter(Boolean).join(', ');
        const isGpsActive = Boolean(confirmedAddress?.isGpsPin || checkoutGpsLocation);
        const mapDestQuery = isGpsActive && Number.isFinite(activeDestLat) && Number.isFinite(activeDestLng)
          ? `${activeDestLat},${activeDestLng}`
          : checkoutDestAddress;
        const mapStoreOrigin = `${handlingStore.storeName || 'Siêu thị WinMart'}, ${handlingStore.storeAddress || ''}`.trim();
        const checkoutMaps = buildGoogleMapsUrls({
          storeName: handlingStore.storeName,
          storeAddress: handlingStore.storeAddress,
          storeLat: isGpsActive ? handlingStore.storeLat : undefined,
          storeLng: isGpsActive ? handlingStore.storeLng : undefined,
          destAddress: mapDestQuery || mapStoreOrigin,
          destLat: isGpsActive ? activeDestLat ?? handlingStore.destLat : undefined,
          destLng: isGpsActive ? activeDestLng ?? handlingStore.destLng : undefined,
        });

        const handleApplyVoucher = (v) => {
          if (totalCartAmount < v.minOrder) {
            setVoucherError(`Mã ${v.code} yêu cầu đơn hàng tối thiểu ${v.minOrder.toLocaleString('vi-VN')} ₫.`);
            return;
          }
          setAppliedVoucher(v);
          setVoucherCodeInput(v.code);
          setVoucherError('');
          setShowVoucherModal(false);
        };

        const handleProceedToCheckout = () => {
          if (cart.length === 0) return;
          setOrderNotice('');
          setShowShipTooltip(false);
          setCheckoutMissingField('');
          setCheckoutSubmitError('');
          setCartStep('CHECKOUT');
        };

        const handlePlaceOrder = async (e) => {
          e.preventDefault();
          if (cart.length === 0 || submittingOrder) return;
          setCheckoutMissingField('');
          setCheckoutSubmitError('');

          const missing = [];
          if (!receiverName.trim()) missing.push('Họ và tên');
          if (!receiverPhone.trim()) missing.push('Số điện thoại');
          if (missing.length > 0) {
            setCheckoutMissingField(`Vui lòng nhập đầy đủ: ${missing.join(', ')}.`);
            if (!receiverName.trim()) receiverNameInputRef.current?.focus();
            else receiverPhoneInputRef.current?.focus();
            return;
          }

          const finalDeliveryAddress = checkoutDestAddress;

          if (requireVatInvoice && vatType === 'business') {
            if (
              !vatCompanyName.trim() ||
              !vatEmail.trim() ||
              !vatTaxCode.trim() ||
              !vatCompanyAddress.trim()
            ) {
              setCheckoutMissingField('Vui lòng điền đầy đủ thông tin Xuất hóa đơn doanh nghiệp (*) hoặc bỏ chọn.');
              return;
            }
          }

          const snapshot = {
            cart: cart.map((x) => ({ ...x })),
            totalCartAmount,
            shippingFee,
            voucherDiscount,
            finalTotal,
            activeDistanceKm,
            confirmedAddressFull: finalDeliveryAddress,
            destLat: activeDestLat ?? handlingStore.destLat,
            destLng: activeDestLng ?? handlingStore.destLng,
            grabTierId,
            shippingCarrier: shipCalc.carrierLabel,
            receiverName: receiverName.trim(),
            receiverPhone: receiverPhone.trim(),
            orderNote: orderNote.trim(),
            referrerStaffCode: referrerStaffCode.trim(),
            deliveryDateOption,
            deliveryWindow,
            selectedArea: handlingStore,
            effectiveProducts,
            winxMember,
            winxCalc,
            vat: {
              required: requireVatInvoice,
              type: vatType,
              companyName: vatCompanyName.trim(),
              email: vatEmail.trim(),
              taxCode: vatTaxCode.trim(),
              companyAddress: vatCompanyAddress.trim(),
            },
          };

          if (paymentMethod === 'Thanh toán online') {
            const generatedOrderCode = `WM${String(Date.now()).slice(-6)}`;
            setPendingVnpaySession({
              orderCode: generatedOrderCode,
              amount: finalTotal,
              subOption: vnpaySubOption || 'VNPAY_QR',
              customerName: receiverName.trim(),
              snapshot,
            });
            return;
          }

          await finalizeCustomerOrder({ methodLabel: 'Tiền mặt (COD)' }, snapshot);
        };

        const provObj = vnAddressTree.find((p) => p.n === addrProvince);
        const distList = provObj?.d || [];
        const distObj = distList.find((d) => d.n === addrDistrict);
        const wardList = distObj?.w || [];

        const renderWinxCompactBox = () => (
          <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '10px 12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <b style={{ fontSize: '12.5px', color: '#B71C1C' }}>Hội viên WinX / WiN</b>
              {winxMember && (
                <span style={{ fontSize: '11.5px', color: '#166534', fontWeight: 700 }}>
                  {winxMember.memberCode} · {winxMember.points.toLocaleString('vi-VN')} điểm
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <input value={winxPhoneInput} onChange={(e) => setWinxPhoneInput(e.target.value)} placeholder="SĐT tích điểm" style={{ flex: '1 1 120px', border: '1px solid #D1D5DB', borderRadius: '6px', padding: '6px 8px', fontSize: '12.5px', background: '#fff' }} />
              <input value={winxNameInput} onChange={(e) => setWinxNameInput(e.target.value)} placeholder="Tên (nếu mới)" style={{ flex: '1 1 110px', border: '1px solid #D1D5DB', borderRadius: '6px', padding: '6px 8px', fontSize: '12.5px', background: '#fff' }} />
              <button type="button" onClick={handleApplyWinxMember} style={{ background: '#D42323', color: '#fff', border: 'none', borderRadius: '6px', padding: '6px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>Áp dụng</button>
            </div>
            {winxNotice && <div style={{ fontSize: '11.5px', color: '#166534', marginTop: '4px' }}>{winxNotice}</div>}
            {winxMember && (() => {
              const currentBalance = Number(winxCalc.availablePoints ?? winxMember.points ?? 0);
              const maxPts = Number(winxCalc.maxRedeemablePoints ?? 0);
              const usedPts = Number(winxCalc.validRedeemPoints ?? 0);
              const earnPts = Number(winxCalc.earnedPoints ?? 0);
              const afterBalance = Math.max(0, currentBalance - usedPts + earnPts);
              return (
                <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={useWinxPricing} onChange={(e) => setUseWinxPricing(e.target.checked)} />
                    Áp dụng giá hội viên (-{winxCalc.memberDiscount.toLocaleString('vi-VN')} ₫)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span>Dùng điểm (1đ = {WINX_POINT_VALUE_VND}đ):</span>
                    <input
                      type="number"
                      min="0"
                      max={maxPts}
                      value={winxRedeemInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') {
                          setWinxRedeemInput('');
                          return;
                        }
                        const num = Math.max(0, Math.floor(Number(raw) || 0));
                        setWinxRedeemInput(String(Math.min(maxPts, num)));
                      }}
                      style={{ width: '74px', border: '1px solid #D1D5DB', borderRadius: '5px', padding: '3px 6px', fontSize: '12px' }}
                    />
                    <button type="button" onClick={() => setWinxRedeemInput(String(maxPts))} style={{ fontSize: '11px', border: '1px solid #FCA5A5', background: '#fff', color: '#B71C1C', borderRadius: '5px', padding: '2px 7px', cursor: 'pointer', fontWeight: 700 }}>
                      Tối đa ({maxPts} điểm)
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 8px', background: '#FFFFFF', border: '1px dashed #FECACA', borderRadius: '6px', padding: '6px 8px', fontSize: '11.5px', color: '#374151' }}>
                    <div>Số dư hiện có: <b>{currentBalance.toLocaleString('vi-VN')} điểm</b> <span style={{ color: '#6B7280' }}>(≈ {(currentBalance * WINX_POINT_VALUE_VND).toLocaleString('vi-VN')}đ)</span></div>
                    <div>Điểm dùng đơn này: <b style={{ color: '#B71C1C' }}>-{usedPts.toLocaleString('vi-VN')} điểm</b></div>
                    <div>Điểm cộng dự kiến: <b style={{ color: '#166534' }}>+{earnPts.toLocaleString('vi-VN')} điểm</b></div>
                    <div>Số dư sau GD: <b style={{ color: '#D32F2F' }}>{afterBalance.toLocaleString('vi-VN')} điểm</b></div>
                  </div>
                </div>
              );
            })()}
            <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px dashed #FECACA', fontSize: '11px', color: '#6B7280', lineHeight: 1.45 }}>
              <b>Quy tắc điểm WinX:</b> Tích 1.000đ = 1 điểm (x2 với hàng MeatDeli/WinEco), cộng khi đơn hoàn tất · Đổi 1 điểm = {WINX_POINT_VALUE_VND}đ (tối đa 50% giá trị đơn, khóa chống trừ trùng <code>idempotency_key</code>).
            </div>
          </div>
        );

        return (
          <>
            <div
              role="dialog"
              aria-modal="true"
              style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '16px' }}
              onClick={() => setShowCartModal(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{ width: '100%', maxWidth: cartStep === 'CART' ? '1040px' : '1120px', maxHeight: '92vh', background: '#F4F6F8', borderRadius: '10px', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 60px rgba(0,0,0,0.3)' }}
              >
                <div style={{ background: '#FFFFFF', borderBottom: '1px solid #E5E7EB', padding: '12px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {cartStep === 'CHECKOUT' && (
                      <button type="button" onClick={() => setCartStep('CART')} style={{ border: '1px solid #E5E7EB', background: '#FFFFFF', borderRadius: '6px', padding: '5px 10px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}>
                        ← Quay lại giỏ hàng
                      </button>
                    )}
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#1F2937' }}>
                      {cartStep === 'CART' ? `Giỏ hàng (${totalCartItems} sản phẩm)` : 'Đặt hàng & Thanh toán · WinMart'}
                    </h3>
                  </div>
                  <button type="button" onClick={() => setShowCartModal(false)} style={{ background: 'transparent', border: 'none', fontSize: '20px', fontWeight: 700, color: '#6B7280', cursor: 'pointer' }}>×</button>
                </div>

                <div style={{ padding: '16px', overflowY: 'auto', flex: 1 }}>
                  {cart.length === 0 ? (
                    <div style={{ background: '#FFFFFF', borderRadius: '8px', padding: '36px', textAlign: 'center', color: '#6B7280' }}>
                      <div style={{ fontSize: '15px', fontWeight: 700, marginBottom: '6px' }}>Giỏ hàng của bạn đang trống.</div>
                      <button type="button" className="btn-red" onClick={() => setShowCartModal(false)} style={{ marginTop: '8px' }}>Tiếp tục mua hàng</button>
                    </div>
                  ) : cartStep === 'CART' ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.65fr) minmax(300px, 1fr)', gap: '14px', alignItems: 'start' }}>
                      <div style={{ background: '#FFFFFF', borderRadius: '8px', overflow: 'hidden', border: '1px solid #E5E7EB' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', alignItems: 'center', padding: '10px 16px', borderBottom: '1px solid #F1F5F9', fontSize: '12.5px', fontWeight: 700 }}>
                          <span style={{ color: '#D42323' }}>{selectedArea.storeName}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button type="button" onClick={() => setShowCartModal(false)} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '4px', padding: '5px 12px', fontSize: '12px', cursor: 'pointer' }}>Tiếp tục mua hàng</button>
                            <button type="button" onClick={() => { setCart([]); setAppliedVoucher(null); }} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '4px', padding: '5px 12px', fontSize: '12px', cursor: 'pointer' }}>Xóa giỏ hàng</button>
                          </div>
                        </div>
                        {cart.map((item) => (
                          <div key={item.MaSP} style={{ display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr) 110px 110px', gap: '12px', alignItems: 'center', padding: '14px 16px', borderBottom: '1px solid #F1F5F9' }}>
                            <img src={getProductImageSrc(item.raw || item)} alt={item.TenSP} onError={(e) => handleProductImageError(e, item.raw || item)} style={{ width: '60px', height: '60px', objectFit: 'contain', borderRadius: '6px', border: '1px solid #F3F4F6' }} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#1F2937' }}>{item.TenSP}</div>
                              <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '2px' }}>ĐVT: {item.DonVi}</div>
                              <button type="button" onClick={() => removeFromCart(item.MaSP)} style={{ background: 'transparent', border: 'none', color: '#9CA3AF', fontSize: '12px', cursor: 'pointer', padding: '2px 0 0' }}>Xóa khỏi giỏ hàng</button>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: '14px', fontWeight: 800, color: '#111827' }}>{(item.GiaBan * item.qty).toLocaleString('vi-VN')} ₫</div>
                              {item.GiaGoc > item.GiaBan && <div style={{ fontSize: '12px', color: '#9CA3AF', textDecoration: 'line-through' }}>{(item.GiaGoc * item.qty).toLocaleString('vi-VN')} ₫</div>}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #E5E7EB', borderRadius: '4px', height: '32px' }}>
                              <button type="button" onClick={() => addToCart(item, -1)} style={{ width: '28px', height: '100%', border: 'none', background: 'transparent', fontWeight: 700, cursor: 'pointer' }}>-</button>
                              <span style={{ flex: 1, textAlign: 'center', fontSize: '13px', fontWeight: 700 }}>{item.qty}</span>
                              <button type="button" onClick={() => addToCart(item, 1)} style={{ width: '28px', height: '100%', border: 'none', background: 'transparent', fontWeight: 700, cursor: 'pointer' }}>+</button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #E5E7EB', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {afterDiscounts < 300000 ? (
                            <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '6px', padding: '7px 10px', fontSize: '12px', color: '#B71C1C' }}>
                              Mua thêm <b>{(300000 - afterDiscounts).toLocaleString('vi-VN')} ₫</b> để được <b>Miễn phí giao hàng nội thành (≤ 5km)</b>
                              <div style={{ marginTop: '5px', height: '5px', background: '#FEE2E2', borderRadius: '999px', overflow: 'hidden' }}>
                                <div style={{ width: `${Math.min(100, Math.round((afterDiscounts / 300000) * 100))}%`, height: '100%', background: '#D32F2F' }} />
                              </div>
                            </div>
                          ) : (
                            <div style={{ background: '#F0FDF4', border: '1px solid #86EFAC', borderRadius: '6px', padding: '7px 10px', fontSize: '12px', color: '#166534', fontWeight: 700 }}>
                              Đơn hàng đã đạt mức ưu đãi Freeship nội thành WinMart (từ 300.000đ)
                            </div>
                          )}
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px' }}>
                            <span style={{ color: '#4B5563' }}>Tạm tính giỏ hàng:</span>
                            <b>{totalCartAmount.toLocaleString('vi-VN')} ₫</b>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13.5px', position: 'relative' }}>
                            <span style={{ color: '#4B5563', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              Phí vận chuyển:
                              <button type="button" onClick={() => setShowShipTooltip((v) => !v)} style={{ width: '16px', height: '16px', borderRadius: '999px', border: '1px solid #6B7280', background: '#fff', fontSize: '10px', fontWeight: 800, cursor: 'pointer', lineHeight: 1 }}>i</button>
                            </span>
                            <b>{shippingFee.toLocaleString('vi-VN')} ₫</b>
                          </div>
                          {showShipTooltip && (
                            <div style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '6px', padding: '8px 10px', fontSize: '11.5px', color: '#334155', lineHeight: 1.5 }}>
• Nội thành (&le; 5km): Đơn từ 300.000đ <b>Miễn phí</b> · Dưới 300.000đ phí <b>25.000đ</b>.<br />
• Lân cận (5–15km): Phụ thu 5.000đ/km vượt 5km (trần tối đa 45.000đ–55.000đ).<br />
• Giao liên huyện (&gt; 15km): Đồng giá hỗ trợ cước <b>35.000đ</b> (hoặc <b>15.000đ</b> với đơn từ 300.000đ).
                            </div>
                          )}
                          <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13.5px' }}>
                            <span style={{ color: '#4B5563' }}>Mã giảm giá:</span>
                            <button type="button" onClick={() => { setVoucherError(''); setShowVoucherModal(true); }} style={{ border: '1px solid #D42323', background: '#FFF5F5', color: '#D42323', borderRadius: '5px', padding: '4px 10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
                              {appliedVoucher ? `${appliedVoucher.code} (-${voucherDiscount.toLocaleString('vi-VN')}₫)` : 'Chọn mã giảm giá'}
                            </button>
                          </div>
                          {winxCalc.memberDiscount > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#166534' }}>
                              <span>Ưu đãi hội viên WinX:</span>
                              <b>-{winxCalc.memberDiscount.toLocaleString('vi-VN')} ₫</b>
                            </div>
                          )}
                          {winxCalc.redeemDiscount > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#166534' }}>
                              <span>Trừ điểm WinX:</span>
                              <b>-{winxCalc.redeemDiscount.toLocaleString('vi-VN')} ₫</b>
                            </div>
                          )}
                          <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', fontSize: '15px' }}>
                            <b>Thành tiền:</b>
                            <b style={{ color: '#D42323' }}>{finalTotal.toLocaleString('vi-VN')} ₫</b>
                          </div>
                          <div style={{ textAlign: 'right', fontSize: '11px', color: '#6B7280' }}>(Giá đã bao gồm VAT)</div>
                          <button type="button" onClick={handleProceedToCheckout} style={{ width: '100%', background: '#D42323', color: '#FFFFFF', border: 'none', borderRadius: '6px', padding: '12px', fontSize: '13.5px', fontWeight: 800, cursor: 'pointer' }}>
                            THANH TOÁN {finalTotal.toLocaleString('vi-VN')} ₫
                          </button>
                        </div>
                        {renderWinxCompactBox()}
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handlePlaceOrder} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.45fr) minmax(330px, 1fr)', gap: '14px', alignItems: 'start' }}>
                      <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #E5E7EB', padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <div style={{ fontSize: '13px', fontWeight: 800, color: '#D42323' }}>
                            Giao Hàng từ {handlingStore.storeName}
                          </div>
                          <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#007A33', background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: '999px', padding: '2px 10px' }}>
                            Đối tác GrabExpress · {handlingStore.etaMinutes ? `~${handlingStore.etaMinutes} phút` : 'Siêu tốc'}
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                          <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px', fontWeight: 600 }}>
                            Họ và tên *
                            <input
                              ref={receiverNameInputRef}
                              value={receiverName}
                              onChange={(e) => { setReceiverName(e.target.value); setCheckoutMissingField(''); }}
                              placeholder="Nhập họ tên người nhận"
                              style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '8px 10px', fontSize: '13px' }}
                            />
                          </label>
                          <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px', fontWeight: 600 }}>
                            Số điện thoại *
                            <input
                              ref={receiverPhoneInputRef}
                              value={receiverPhone}
                              onChange={(e) => { setReceiverPhone(e.target.value); setCheckoutMissingField(''); }}
                              placeholder="Nhập số điện thoại nhận hàng"
                              style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '8px 10px', fontSize: '13px' }}
                            />
                          </label>
                        </div>

                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '5px' }}>
                            <span style={{ fontSize: '12.5px', fontWeight: 600 }}>Địa chỉ giao hàng &amp; Định vị Google Maps</span>
                            <button
                              type="button"
                              onClick={() => {
                                if (!navigator.geolocation) {
                                  setGpsLocationNote('Trình duyệt không hỗ trợ GPS. Vui lòng chọn địa chỉ thủ công.');
                                  return;
                                }
                                setGpsLocationNote('Đang lấy tọa độ GPS chính xác từ Google Maps...');
                                navigator.geolocation.getCurrentPosition(
                                  (pos) => {
                                    const lat = pos.coords.latitude;
                                    const lng = pos.coords.longitude;
                                    const nearest = findNearestStoreByCoords(lat, lng);
                                    if (!nearest) return;
                                    const nextProv = nearest.province || selectedArea.province;
                                    const nextDist = nearest.district || selectedArea.district;
                                    const nextWard = nearest.ward || selectedArea.ward;
                                    const gpsLabel = [nextWard, nextDist, nextProv].filter(Boolean).join(', ');
                                    const gpsFull = `Vị trí GPS (${lat.toFixed(4)}, ${lng.toFixed(4)}) · ${gpsLabel}`;
                                    setCheckoutGpsLocation({
                                      lat,
                                      lng,
                                      province: nextProv,
                                      district: nextDist,
                                      ward: nextWard,
                                      fullLabel: gpsFull,
                                    });
                                    setConfirmedAddress({
                                      province: nextProv,
                                      district: nextDist,
                                      ward: nextWard,
                                      detail: `Ghim GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
                                      full: gpsFull,
                                      distanceKm: nearest.distanceKm,
                                      destLat: lat,
                                      destLng: lng,
                                      isDefault: false,
                                      isGpsPin: true,
                                    });
                                    setSelectedArea((prev) => ({
                                      ...prev,
                                      province: nextProv,
                                      district: nextDist,
                                      ward: nextWard,
                                      ...nearest,
                                    }));
                                    setSelectedNearestStoreName(nearest.storeName);
                                    setShowCheckoutMap(true);
                                    setGpsLocationNote(
                                      `Đã ghim Google Maps (${lat.toFixed(4)}, ${lng.toFixed(4)}) → Gợi ý gần nhất: ${nearest.storeName} (~${nearest.distanceKm}km · Grab ~${nearest.etaMinutes} phút).`
                                    );
                                  },
                                  () => {
                                    setGpsLocationNote('Trình duyệt chưa cấp quyền vị trí GPS. Bạn vẫn có thể chọn/nhập địa chỉ giao hàng bên dưới.');
                                  },
                                  { timeout: 6000 }
                                );
                              }}
                              style={{ border: '1px solid #00B14F', background: '#F0FDF4', color: '#007A33', borderRadius: '999px', padding: '4px 10px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Định vị GPS chính xác (Google Maps)
                            </button>
                          </div>
                          {confirmedAddress ? (
                            <div style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '9px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
                              <span>{confirmedAddress.full}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setAddrProvince(confirmedAddress.province || selectedArea.province);
                                  setAddrDistrict(confirmedAddress.district || selectedArea.district);
                                  setAddrWard(confirmedAddress.ward || selectedArea.ward);
                                  setAddrDetail(confirmedAddress.isGpsPin ? '' : confirmedAddress.detail || '');
                                  setShowAddAddressModal(true);
                                }}
                                style={{ border: 'none', background: 'transparent', color: '#D42323', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                              >
                                Thay đổi
                              </button>
                            </div>
                          ) : (
                            <div style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '9px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
                              <span>{checkoutDestAddress} <span style={{ color: '#6B7280', fontSize: '11.5px' }}>(mặc định từ khu vực giao hàng)</span></span>
                              <button
                                type="button"
                                onClick={() => {
                                  setAddrProvince(selectedArea.province);
                                  setAddrDistrict(selectedArea.district);
                                  setAddrWard(selectedArea.ward);
                                  setShowAddAddressModal(true);
                                }}
                                style={{ border: 'none', background: 'transparent', color: '#D42323', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                              >
                                + Thêm chi tiết
                              </button>
                            </div>
                          )}
                          {gpsLocationNote && (
                            <div style={{ marginTop: '6px', fontSize: '12px', background: '#F0FDF4', border: '1px solid #86EFAC', color: '#166534', borderRadius: '6px', padding: '7px 10px' }}>
                              {gpsLocationNote}
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#111827' }}>
                              Gợi ý cửa hàng WinMart gần nhất (Google Maps)
                            </span>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                              <a
                                href={checkoutMaps.directionsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ fontSize: '11.5px', fontWeight: 700, color: '#D42323', textDecoration: 'none' }}
                              >
                                Mở lộ trình Google Maps ↗
                              </a>
                              <button
                                type="button"
                                onClick={() => setShowCheckoutMap((v) => !v)}
                                style={{ border: '1px solid #D1D5DB', background: '#FFFFFF', borderRadius: '5px', padding: '2px 8px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', color: '#374151' }}
                              >
                                {showCheckoutMap ? 'Ẩn bản đồ' : 'Hiện Google Maps'}
                              </button>
                            </div>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {rankedNearestStores.map((st, idx) => {
                              const isPicked = st.storeName === handlingStore.storeName;
                              return (
                                <button
                                  key={st.storeName}
                                  type="button"
                                  onClick={() => setSelectedNearestStoreName(st.storeName)}
                                  style={{
                                    textAlign: 'left',
                                    border: isPicked ? '1.5px solid #D32F2F' : '1px solid #E5E7EB',
                                    background: isPicked ? '#FFF5F5' : '#FFFFFF',
                                    borderRadius: '8px',
                                    padding: '8px 11px',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: '10px',
                                  }}
                                >
                                  <div style={{ minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '12.5px', fontWeight: 800, color: '#111827' }}>
                                      <span>{st.storeName}</span>
                                      {idx === 0 && (
                                        <span style={{ fontSize: '10.5px', fontWeight: 800, background: '#DCFCE7', color: '#166534', borderRadius: '999px', padding: '1px 7px' }}>
                                          Gần nhất · Đề xuất
                                        </span>
                                      )}
                                    </div>
                                    <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '2px' }}>{st.storeAddress}</div>
                                  </div>
                                  <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                    <div style={{ fontSize: '12px', fontWeight: 800, color: '#B71C1C' }}>~{st.distanceKm} km</div>
                                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#007A33' }}>Grab ~{st.etaMinutes}p</div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {showCheckoutMap && (
                            <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', overflow: 'hidden', background: '#F8FAFC' }}>
                              <iframe
                                key={checkoutMaps.embedRouteUrl}
                                title="Bản đồ Google Maps lộ trình giao hàng WinMart"
                                src={checkoutMaps.embedRouteUrl}
                                style={{ width: '100%', height: '210px', border: 0, display: 'block' }}
                                loading="lazy"
                                referrerPolicy="no-referrer-when-downgrade"
                              />
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#111827' }}>Dịch vụ giao hàng (GrabExpress &amp; WinMart)</span>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: '#007A33' }}>Theo dõi tài xế trực tiếp</span>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {GRAB_DELIVERY_TIERS.map((tier) => {
                              const active = grabTierId === tier.id;
                              const tierPreview = calculateGrabShippingFee({
                                subtotalAfterDiscounts: afterDiscounts,
                                distanceKm: activeDistanceKm,
                                itemCount: totalCartItems,
                                tierId: tier.id,
                              });
                              const isGrab = tier.id.startsWith('GRAB_');
                              return (
                                <label
                                  key={tier.id}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: '10px',
                                    border: active ? (isGrab ? '1.5px solid #00B14F' : '1.5px solid #D32F2F') : '1px solid #E5E7EB',
                                    background: active ? (isGrab ? '#F0FDF4' : '#FFF5F5') : '#FFFFFF',
                                    borderRadius: '8px',
                                    padding: '8px 11px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', minWidth: 0 }}>
                                    <input
                                      type="radio"
                                      checked={active}
                                      onChange={() => setGrabTierId(tier.id)}
                                      style={{ accentColor: isGrab ? '#00B14F' : '#D32F2F', marginTop: '3px' }}
                                    />
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '12.5px', fontWeight: 800, color: '#111827' }}>
                                        <span>{tier.name}</span>
                                        <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '1px 7px', borderRadius: '999px', background: isGrab ? '#DCFCE7' : '#FEE2E2', color: isGrab ? '#166534' : '#B71C1C' }}>
                                          {tier.etaText} · {tier.badge}
                                        </span>
                                      </div>
                                      <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '2px' }}>{tier.description}</div>
                                    </div>
                                  </div>
                                  <div style={{ fontSize: '13px', fontWeight: 800, color: tierPreview.fee === 0 ? '#166534' : '#111827', whiteSpace: 'nowrap' }}>
                                    {tierPreview.fee === 0 ? 'Miễn phí' : `${tierPreview.fee.toLocaleString('vi-VN')} ₫`}
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px', fontWeight: 600 }}>
                          Mã nhân viên giới thiệu
                          <input value={referrerStaffCode} onChange={(e) => setReferrerStaffCode(e.target.value)} placeholder="Mã nhân viên giới thiệu (nếu có)" style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '8px 10px', fontSize: '13px' }} />
                        </label>

                        <div>
                          <div style={{ fontSize: '12.5px', fontWeight: 600, marginBottom: '6px' }}>Thời gian giao hàng</div>
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                            {['Hôm nay', 'Ngày mai'].map((opt) => {
                              const label = opt === 'Hôm nay' ? `Hôm nay ${formatDateVN(todayStr)}` : `${tomorrowInfo.dayLabel} ${formatDateVN(tomorrowInfo.iso)}`;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => {
                                    setDeliveryDateOption(opt);
                                    if (opt === 'Hôm nay') {
                                      const curHr = new Date().getHours();
                                      const firstValid = [
                                        { slot: '08:00 - 10:00', endHr: 10 },
                                        { slot: '10:00 - 12:00', endHr: 12 },
                                        { slot: '13:00 - 15:00', endHr: 15 },
                                        { slot: '15:00 - 17:00', endHr: 17 },
                                        { slot: '17:00 - 19:00', endHr: 19 },
                                        { slot: '19:00 - 21:00', endHr: 21 },
                                      ].find((x) => x.endHr > curHr);
                                      if (firstValid) setDeliveryWindow(firstValid.slot);
                                    }
                                  }}
                                  style={{ padding: '6px 12px', borderRadius: '6px', fontSize: '12.5px', fontWeight: 700, border: deliveryDateOption === opt ? '1px solid #D42323' : '1px solid #D1D5DB', background: deliveryDateOption === opt ? '#FFF5F5' : '#FFFFFF', color: deliveryDateOption === opt ? '#D42323' : '#374151', cursor: 'pointer' }}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                          <select value={deliveryWindow} onChange={(e) => setDeliveryWindow(e.target.value)} style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '8px 10px', fontSize: '13px', minWidth: '180px' }}>
                            {[
                              { slot: '08:00 - 10:00', endHr: 10 },
                              { slot: '10:00 - 12:00', endHr: 12 },
                              { slot: '13:00 - 15:00', endHr: 15 },
                              { slot: '15:00 - 17:00', endHr: 17 },
                              { slot: '17:00 - 19:00', endHr: 19 },
                              { slot: '19:00 - 21:00', endHr: 21 },
                            ].map((item) => {
                              const isPastToday = deliveryDateOption === 'Hôm nay' && item.endHr <= new Date().getHours();
                              return (
                                <option key={item.slot} value={item.slot} disabled={isPastToday}>
                                  {item.slot}{isPastToday ? ' (Đã qua giờ)' : ''}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px', fontWeight: 600 }}>
                          Ghi chú đơn hàng
                          <textarea value={orderNote} onChange={(e) => setOrderNote(e.target.value)} rows={2} placeholder="Ghi chú giao hàng (tầng, số phòng, hướng dẫn tìm đường)..." style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '8px 10px', fontSize: '13px', resize: 'vertical' }} />
                        </label>

                        <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px 12px', background: '#F9FAFB', fontSize: '12.5px' }}>
                          <div style={{ fontWeight: 700, color: '#111827', marginBottom: '6px' }}>Xử lý nếu sản phẩm tạm hết hàng lúc soạn đơn:</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                              <input type="radio" name="subMode" checked={substitutionMode === 'CALL_SUBSTITUTE'} onChange={() => setSubstitutionMode('CALL_SUBSTITUTE')} style={{ accentColor: '#D42323' }} />
                              <span>Nhân viên WinMart gọi điện đề xuất sản phẩm thay thế (chỉ đổi khi bạn đồng ý)</span>
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                              <input type="radio" name="subMode" checked={substitutionMode === 'NO_SUBSTITUTE'} onChange={() => setSubstitutionMode('NO_SUBSTITUTE')} style={{ accentColor: '#D42323' }} />
                              <span>Không thay thế — chỉ giao các sản phẩm còn đủ tồn kho</span>
                            </label>
                          </div>
                        </div>

                        <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '12px' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}>
                            <input type="checkbox" checked={requireVatInvoice} onChange={(e) => setRequireVatInvoice(e.target.checked)} style={{ accentColor: '#D42323' }} />
                            <span>Xuất hóa đơn công ty / VAT</span>
                          </label>
                          {requireVatInvoice && (
                            <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                              <div style={{ display: 'flex', gap: '16px', fontSize: '12.5px', fontWeight: 600 }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                  <input type="radio" name="vatType" checked={vatType === 'personal'} onChange={() => { setVatType('personal'); setShowVatPersonalNotice(true); }} /> Cá nhân
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                  <input type="radio" name="vatType" checked={vatType === 'business'} onChange={() => { setVatType('business'); setShowVatBusinessConfirm(true); }} /> Doanh nghiệp
                                </label>
                              </div>
                              {vatType === 'business' && (
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                  <input value={vatCompanyName} onChange={(e) => setVatCompanyName(e.target.value)} placeholder="Tên công ty (*)" style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '7px 9px', fontSize: '12.5px' }} />
                                  <input value={vatTaxCode} onChange={(e) => setVatTaxCode(e.target.value)} placeholder="Mã số thuế (*)" style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '7px 9px', fontSize: '12.5px' }} />
                                  <input value={vatEmail} onChange={(e) => setVatEmail(e.target.value)} placeholder="Email nhận hóa đơn (*)" style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '7px 9px', fontSize: '12.5px' }} />
                                  <input value={vatCompanyAddress} onChange={(e) => setVatCompanyAddress(e.target.value)} placeholder="Địa chỉ công ty (*)" style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '7px 9px', fontSize: '12.5px' }} />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #E5E7EB', padding: '14px 16px' }}>
                          <div style={{ fontSize: '13.5px', fontWeight: 800, marginBottom: '10px' }}>Sản phẩm ({totalCartItems})</div>
                          <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {cart.map((item) => (
                              <div key={item.MaSP} style={{ display: 'flex', gap: '10px', alignItems: 'center', fontSize: '12.5px' }}>
                                <img src={getProductImageSrc(item.raw || item)} alt={item.TenSP} onError={(e) => handleProductImageError(e, item.raw || item)} style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: '4px', border: '1px solid #F3F4F6' }} />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.TenSP}</div>
                                  <div style={{ color: '#6B7280' }}>SL: {item.qty}</div>
                                </div>
                                <b style={{ whiteSpace: 'nowrap' }}>{(item.GiaBan * item.qty).toLocaleString('vi-VN')} ₫</b>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #E5E7EB', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                            <b>Phương thức thanh toán</b>
                            <span style={{ fontSize: '11.5px', color: '#D42323', fontWeight: 700 }}>Giao dịch hết hạn sau: {formatMMSS(checkoutCountdownSec)}</span>
                          </div>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', border: paymentMethod === 'Tiền mặt (COD)' ? '1.5px solid #D42323' : '1px solid #E5E7EB', borderRadius: '6px', padding: '9px 12px', cursor: 'pointer', fontSize: '13px', fontWeight: 700 }}>
                            <input type="radio" checked={paymentMethod === 'Tiền mặt (COD)'} onChange={() => setPaymentMethod('Tiền mặt (COD)')} style={{ accentColor: '#D42323' }} />
                            <span>Thanh toán khi nhận hàng (COD)</span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', border: paymentMethod === 'Thanh toán online' ? '1.5px solid #005BAA' : '1px solid #E5E7EB', borderRadius: '6px', padding: '9px 12px', cursor: 'pointer', fontSize: '13px', fontWeight: 700 }}>
                            <input
                              type="radio"
                              checked={paymentMethod === 'Thanh toán online'}
                              onChange={() => {
                                setPaymentMethod('Thanh toán online');
                                setVnpaySubOption((prev) => (prev === 'CHOOSE' ? 'VNPAY_QR' : prev));
                                setCheckoutMissingField('');
                              }}
                              style={{ accentColor: '#005BAA' }}
                            />
                            <span>Thanh toán online (VNPAY)</span>
                          </label>

                          {paymentMethod === 'Thanh toán online' && (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginTop: '2px' }}>
                              {[
                                { id: 'VNPAY_QR', label: 'VNPAY-QR', logo: 'VIETQR Global' },
                                { id: 'DOMESTIC_BANK', label: 'Thẻ ATM / Nội địa', logo: 'Vietcombank' },
                                { id: 'INTL_CARD', label: 'Thẻ Quốc tế', logo: 'VISA' },
                                { id: 'APP_VNPAY', label: 'Ví VNPAY', logo: 'Ví VNPAY' },
                              ].map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setVnpaySubOption(opt.id)}
                                  style={{
                                    padding: '7px 8px',
                                    borderRadius: '6px',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    border: vnpaySubOption === opt.id ? '1.5px solid #D32F2F' : '1px solid #D1D5DB',
                                    background: vnpaySubOption === opt.id ? '#FFF5F5' : '#FFFFFF',
                                    color: vnpaySubOption === opt.id ? '#B71C1C' : '#1F2937',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '6px',
                                  }}
                                >
                                  <BrandVectorMark name={opt.logo} size={18} />
                                  <span>{opt.label}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {renderWinxCompactBox()}

                        <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #E5E7EB', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tạm tính</span><b>{totalCartAmount.toLocaleString('vi-VN')} ₫</b></div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                            <span>Phí giao hàng ({activeDistanceKm}km{shipCalc.isInterDistrict ? ' · Liên huyện' : ''})</span>
                            <b>{shippingFee.toLocaleString('vi-VN')} ₫</b>
                          </div>
                          {voucherDiscount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', color: '#166534' }}><span>Voucher ({appliedVoucher.code})</span><b>-{voucherDiscount.toLocaleString('vi-VN')} ₫</b></div>}
                          {winxCalc.memberDiscount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', color: '#166534' }}><span>Ưu đãi WinX</span><b>-{winxCalc.memberDiscount.toLocaleString('vi-VN')} ₫</b></div>}
                          {winxCalc.redeemDiscount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', color: '#166534' }}><span>Đổi điểm WinX</span><b>-{winxCalc.redeemDiscount.toLocaleString('vi-VN')} ₫</b></div>}
                          <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', fontSize: '15px' }}>
                            <b>Tổng thanh toán</b>
                            <b style={{ color: '#D42323' }}>{finalTotal.toLocaleString('vi-VN')} ₫</b>
                          </div>
                          {checkoutMissingField && <div style={{ fontSize: '12px', color: '#B91C1C', fontWeight: 700, background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '6px', padding: '7px 10px' }}>{checkoutMissingField}</div>}
                          {checkoutSubmitError && <div style={{ fontSize: '12px', color: '#B91C1C', fontWeight: 700, background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '6px', padding: '7px 10px' }}>{checkoutSubmitError}</div>}
                          <button type="submit" disabled={submittingOrder} style={{ width: '100%', background: '#D42323', color: '#FFFFFF', border: 'none', borderRadius: '6px', padding: '12px', fontSize: '14px', fontWeight: 800, cursor: submittingOrder ? 'wait' : 'pointer', opacity: submittingOrder ? 0.7 : 1 }}>
                            {submittingOrder ? 'Đang xử lý...' : paymentMethod === 'Thanh toán online' ? `THANH TOÁN VNPAY ${finalTotal.toLocaleString('vi-VN')} ₫` : `ĐẶT HÀNG ${finalTotal.toLocaleString('vi-VN')} ₫`}
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>

            {showVoucherModal && (
              <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: '16px' }} onClick={() => setShowVoucherModal(false)}>
                <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '460px', background: '#FFFFFF', borderRadius: '10px', overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,0.3)' }}>
                  <div style={{ padding: '12px 16px', background: '#D42323', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b>Chọn mã giảm giá WinMart</b>
                    <button type="button" onClick={() => setShowVoucherModal(false)} style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '18px', cursor: 'pointer' }}>×</button>
                  </div>
                  <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input value={voucherCodeInput} onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())} placeholder="Nhập mã giảm giá (VD: WIN15K)" style={{ flex: 1, border: '1px solid #D1D5DB', borderRadius: '6px', padding: '8px 10px', fontSize: '13px' }} />
                      <button
                        type="button"
                        onClick={() => {
                          const allVouchers = [...(claimedVouchers || []), ...WINMART_VOUCHERS];
                          const found = allVouchers.find((v) => v.code === voucherCodeInput.trim().toUpperCase());
                          if (!found) {
                            setVoucherError('Mã giảm giá không hợp lệ hoặc đã hết hạn.');
                            return;
                          }
                          handleApplyVoucher(found);
                        }}
                        style={{ background: '#D42323', color: '#fff', border: 'none', borderRadius: '6px', padding: '8px 14px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Áp dụng
                      </button>
                    </div>
                    {voucherError && <div style={{ fontSize: '12px', color: '#B91C1C', fontWeight: 700 }}>{voucherError}</div>}
                    {[...(claimedVouchers || []), ...WINMART_VOUCHERS.filter((w) => !(claimedVouchers || []).some((c) => c.code === w.code))].map((v) => (
                      <div key={v.code} style={{ border: '1px solid #FECACA', background: '#FFF5F5', borderRadius: '8px', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '13px', color: '#B71C1C' }}>
                            {v.code} {v.source ? <span style={{ fontSize: '10.5px', fontWeight: 600, color: '#6B7280' }}>({v.source})</span> : null}
                          </div>
                          <div style={{ fontSize: '12px', color: '#4B5563' }}>{v.title}</div>
                        </div>
                        <button type="button" onClick={() => handleApplyVoucher(v)} style={{ background: '#D42323', color: '#fff', border: 'none', borderRadius: '6px', padding: '6px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>Dùng</button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {showAddAddressModal && (
              <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: '16px' }} onClick={() => setShowAddAddressModal(false)}>
                <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '480px', background: '#FFFFFF', borderRadius: '10px', overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,0.3)' }}>
                  <div style={{ padding: '12px 16px', background: '#D42323', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b>Thêm địa chỉ giao hàng chi tiết</b>
                    <button type="button" onClick={() => setShowAddAddressModal(false)} style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '18px', cursor: 'pointer' }}>×</button>
                  </div>
                  <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <select value={addrProvince} onChange={(e) => { setAddrProvince(e.target.value); setAddrDistrict(''); setAddrWard(''); }} style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '8px 10px', fontSize: '13px' }}>
                      <option value="">Chọn Tỉnh/Thành phố</option>
                      {vnAddressTree.map((p) => <option key={p.n} value={p.n}>{p.n}</option>)}
                    </select>
                    <select value={addrDistrict} disabled={!addrProvince} onChange={(e) => { setAddrDistrict(e.target.value); setAddrWard(''); }} style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '8px 10px', fontSize: '13px' }}>
                      <option value="">Chọn Quận/Huyện</option>
                      {distList.map((d) => <option key={d.n} value={d.n}>{d.n}</option>)}
                    </select>
                    <select value={addrWard} disabled={!addrDistrict} onChange={(e) => setAddrWard(e.target.value)} style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '8px 10px', fontSize: '13px' }}>
                      <option value="">Chọn Phường/Xã</option>
                      {wardList.map((w) => <option key={w} value={w}>{w}</option>)}
                    </select>
                    <input value={addrDetail} onChange={(e) => setAddrDetail(e.target.value)} placeholder="Số nhà, tên đường, tòa nhà..." style={{ border: '1px solid #D1D5DB', borderRadius: '6px', padding: '8px 10px', fontSize: '13px' }} />
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px' }}>
                      <input type="checkbox" checked={addrDefault} onChange={(e) => setAddrDefault(e.target.checked)} /> Đặt làm địa chỉ mặc định
                    </label>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                      <button type="button" className="btn-outline" onClick={() => setShowAddAddressModal(false)}>Hủy</button>
                      <button
                        type="button"
                        className="btn-red"
                        onClick={() => {
                          if (!addrProvince || !addrDistrict || !addrWard || !addrDetail.trim()) return;
                          const info = resolveStoreByArea(addrProvince, addrDistrict, addrWard);
                          setConfirmedAddress({
                            province: addrProvince,
                            district: addrDistrict,
                            ward: addrWard,
                            detail: addrDetail.trim(),
                            full: `${addrDetail.trim()}, ${addrWard}, ${addrDistrict}, ${addrProvince}`,
                            distanceKm: info.distanceKm,
                            destLat: info.destLat,
                            destLng: info.destLng,
                            isDefault: addrDefault,
                          });
                          setSelectedArea({
                            province: addrProvince,
                            district: addrDistrict,
                            ward: addrWard,
                            ...info,
                          });
                          setCheckoutGpsLocation(null);
                          setSelectedNearestStoreName('');
                          setGpsLocationNote('');
                          setShowAddAddressModal(false);
                        }}
                      >
                        Lưu địa chỉ
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {showVatPersonalNotice && (
              <DetailModal title="Lưu ý xuất hóa đơn cá nhân" onClose={() => setShowVatPersonalNotice(false)}>
                <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.6 }}>
                  Hóa đơn điện tử cá nhân sẽ được gửi về thông tin người nhận đơn hàng sau khi đơn hoàn tất giao hàng.
                </p>
              </DetailModal>
            )}

            {showVatBusinessConfirm && (
              <DetailModal title="Lưu ý xuất hóa đơn doanh nghiệp" onClose={() => setShowVatBusinessConfirm(false)}>
                <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.6 }}>
                  Vui lòng kiểm tra kỹ Tên công ty, Mã số thuế, Email và Địa chỉ công ty. Hóa đơn VAT sẽ không thể chỉnh sửa sau khi phát hành.
                </p>
              </DetailModal>
            )}
          </>
        );
      })()}

      {pendingVnpaySession && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, zIndex: 2147483000, background: 'rgba(15, 23, 42, 0.65)' }}
        >
          <VnpayGatewayModal
            orderCode={pendingVnpaySession.orderCode}
            amount={pendingVnpaySession.amount}
            subOption={pendingVnpaySession.subOption}
            customerName={pendingVnpaySession.customerName}
            onCancel={() => setPendingVnpaySession(null)}
            onSuccess={(label) =>
              finalizeCustomerOrder(
                { methodLabel: label || 'Thanh toán online (VNPAY)', orderCode: pendingVnpaySession.orderCode },
                pendingVnpaySession.snapshot
              )
            }
          />
        </div>
      )}

      {activeEInvoice && (
        <EInvoiceModal
          invoice={activeEInvoice}
          onClose={() => setActiveEInvoice(null)}
        />
      )}

      {activeGrabOrder && (
        <GrabTrackingModal
          order={activeGrabOrder}
          isStaffMode={false}
          onClose={() => setActiveGrabOrder(null)}
        />
      )}

      {orderNotice && (
        <div style={{ position: 'fixed', left: '18px', bottom: '18px', zIndex: 1050, background: '#166534', color: '#FFFFFF', borderRadius: '8px', padding: '10px 14px', fontSize: '13px', fontWeight: 700, boxShadow: '0 8px 20px rgba(0,0,0,0.2)', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span>{orderNotice}</span>
          {lastPlacedOrder && (
            <>
              <button
                type="button"
                onClick={() => setActiveGrabOrder(lastPlacedOrder)}
                style={{ background: '#00B14F', color: '#FFFFFF', border: '1px solid #86EFAC', borderRadius: '999px', padding: '4px 10px', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
              >
                Theo dõi GrabLive
              </button>
              <button
                type="button"
                onClick={() => setExternalEngModalTab('SCRATCH')}
                style={{ background: '#FBBF24', color: '#78350F', border: '1px solid #FDE68A', borderRadius: '999px', padding: '4px 10px', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
              >
                Cào thẻ may mắn
              </button>
            </>
          )}
          <button type="button" onClick={() => setOrderNotice('')} style={{ background: 'transparent', border: 'none', color: '#FFFFFF', fontWeight: 800, cursor: 'pointer' }}>×</button>
        </div>
      )}
    </div>
  );
}