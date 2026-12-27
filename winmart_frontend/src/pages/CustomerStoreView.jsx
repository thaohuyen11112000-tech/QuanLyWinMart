import { useEffect, useMemo, useRef, useState } from 'react';
import { FULL_CATALOG_PRODUCTS, syncUnifiedCatalog } from '../data/fullCatalog.js';
import { loadSharedCatalog, saveSharedCatalog, subscribeSharedCatalog } from '../utils/catalogSync.js';
import {
  getWarehouseProductsApi,
  getPromotionsApi,
  checkoutApi,
  cacheEInvoiceMeta,
} from '../api';
import EInvoiceModal from '../components/EInvoiceModal.jsx';
import VnpayGatewayModal from '../components/VnpayGatewayModal.jsx';
import { getProductImageSrc, handleProductImageError } from '../data/catalogImages.js';
import {
  FOOTER_INFO_CONTENT,
  PAYMENT_INFO_CONTENT,
  SOCIAL_CHANNELS,
} from '../data/footerInfoContent.js';
import {
  applyStoredPricingFallback,
  normalizeCategoryName,
  normalizeMaSP,
  PRICING_STORAGE_KEY,
  PRICING_UPDATED_EVENT,
  writeSavedPricingMap,
  readSavedPricingMap,
  getCatalogItemKey,
} from '../data/catalogPricingStore.js';
import {
  WINX_ACTIVE_PHONE_KEY,
  WINX_POINT_VALUE_VND,
  WINX_UPDATED_EVENT,
  normalizePhone,
  loadWinxMembers,
  findOrCreateWinxMember,
  calculateWinxCheckout,
  commitWinxOrderTransaction,
} from '../data/winxMemberStore.js';
import { DetailModal } from '../components/HierarchyUi.jsx';
import ProductDetailView from '../components/ProductDetailView.jsx';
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
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm} : ${ss}`;
};

const WINMART_VOUCHERS = [
  { code: 'WIN15K', title: 'Giảm 15.000đ cho đơn từ 150.000đ', type: 'amount', value: 15000, minOrder: 150000 },
  { code: 'WIN30K', title: 'Giảm 30.000đ cho đơn từ 300.000đ', type: 'amount', value: 30000, minOrder: 300000 },
  { code: 'WIN5PCT', title: 'Giảm 5% giá trị đơn hàng', type: 'percent', value: 5, minOrder: 0 },
];

const AREA_DIRECTORY = {
  'Thành phố Hà Nội': {
    'Quận Hoàn Kiếm': {
      'Phường Tràng Tiền': {
        storeName: 'WM VCC HNI Bà Triệu',
        storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà, Triệu, P. Lê Đại Hành, Quận Hai Bà Trưng, TP. Hà Nội Việt Nam',
        storePhone: '0247 1066866',
        distanceKm: 2,
      },
      'Phường Hàng Bài': {
        storeName: 'WM VCC HNI Bà Triệu',
        storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, Q. Hai Bà Trưng, TP. Hà Nội',
        storePhone: '0247 1066866',
        distanceKm: 2,
      },
    },
    'Quận Hai Bà Trưng': {
      'Phường Lê Đại Hành': {
        storeName: 'WM VCC HNI Bà Triệu',
        storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, Q. Hai Bà Trưng, TP. Hà Nội',
        storePhone: '0247 1066866',
        distanceKm: 1,
      },
      'Phường Vĩnh Tuy': {
        storeName: 'WinMart Times City',
        storeAddress: '458 Minh Khai, P. Vĩnh Tuy, Q. Hai Bà Trưng, TP. Hà Nội',
        storePhone: '0247 1066866',
        distanceKm: 4,
      },
    },
  },
  'Thành phố Huế': {
    'Quận Thuận Hóa': {
      'Phường Vĩnh Ninh': {
        storeName: 'WinMart+ Huế · Hùng Vương',
        storeAddress: '24 Hùng Vương, P. Vĩnh Ninh, Q. Thuận Hóa, TP. Huế',
        storePhone: '0247 1066866',
        distanceKm: 3,
      },
      'Phường Phú Hội': {
        storeName: 'WinMart Vincom Huế',
        storeAddress: '50A Hùng Vương, P. Phú Hội, Q. Thuận Hóa, TP. Huế',
        storePhone: '0247 1066866',
        distanceKm: 4,
      },
    },
    'Quận Phú Xuân': {
      'Phường Kim Long': {
        storeName: 'WinMart+ Huế · Kim Long',
        storeAddress: '38 Phạm Thị Liên, P. Kim Long, Q. Phú Xuân, TP. Huế',
        storePhone: '0247 1066866',
        distanceKm: 2,
      },
    },
  },
  'Thành phố Hồ Chí Minh': {
    'Quận 1': {
      'Phường Bến Nghé': {
        storeName: 'WinMart Đồng Khởi',
        storeAddress: '72 Lê Thánh Tôn, P. Bến Nghé, Quận 1, TP. HCM',
        storePhone: '0247 1066866',
        distanceKm: 2,
      },
      'Phường Đa Kao': {
        storeName: 'WinMart+ Nguyễn Đình Chiểu',
        storeAddress: '112 Nguyễn Đình Chiểu, P. Đa Kao, Quận 1, TP. HCM',
        storePhone: '0247 1066866',
        distanceKm: 3,
      },
    },
  },
  'Thành phố Đà Nẵng': {
    'Quận Hải Châu': {
      'Phường Thạch Thang': {
        storeName: 'WinMart Đà Nẵng',
        storeAddress: 'Tầng B1 TTTM Vincom, Ngô Quyền, TP. Đà Nẵng',
        storePhone: '0247 1066866',
        distanceKm: 4,
      },
    },
  },
};

const FALLBACK_VN_ADDRESS_TREE = Object.entries(AREA_DIRECTORY).map(([pName, districtsObj]) => ({
  n: pName,
  d: Object.entries(districtsObj).map(([dName, wardsObj]) => ({
    n: dName,
    w: Object.keys(wardsObj),
  })),
}));

const resolveStoreByArea = (province, district, ward) => {
  const exact = AREA_DIRECTORY[province]?.[district]?.[ward];
  if (exact) return exact;
  const provShort = String(province || '').replace(/^(Thành phố|Tỉnh)\s+/i, '');
  const distShort = String(district || '').trim();
  const wardShort = String(ward || '').trim();
  if (!provShort) {
    return {
      storeName: 'WM VCC HNI Bà Triệu',
      storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà, Triệu, P. Lê Đại Hành, Quận Hai Bà Trưng, TP. Hà Nội Việt Nam',
      storePhone: '0247 1066866',
      distanceKm: 2,
    };
  }
  const seed = (provShort.length * 7 + distShort.length * 3 + wardShort.length) % 4;
  return {
    storeName: `WinMart ${distShort || provShort}`,
    storeAddress: [wardShort, distShort, province].filter(Boolean).join(', '),
    storePhone: '0247 1066866',
    distanceKm: 2 + seed,
  };
};

const CATEGORY_ALIAS_MAP = [
  { canonical: 'Bánh Kẹo', keys: ['banh keo', 'an vat', 'snack'] },
  { canonical: 'Chăm Sóc Bé', keys: ['cham soc be', 'me va be', 'ta bim', 'sua bot'] },
  { canonical: 'Giá Siêu Rẻ', keys: ['gia sieu re', 'sieu re', 'xa kho', 'gia soc'] },
  { canonical: 'Đồ Uống - Giải Khát', keys: ['do uong', 'giai khat', 'nuoc ngot', 'tra', 'ca phe'] },
  { canonical: 'Đồ Uống Có Cồn', keys: ['bia', 'ruou', 'co con'] },
  { canonical: 'Sữa & Chế Phẩm Sữa', keys: ['sua', 'sua chua', 'phomai', 'bo'] },
  { canonical: 'Thịt - Cá - Hải Sản', keys: ['thit', 'ca', 'hai san', 'meatdeli', 'trung'] },
  { canonical: 'Rau - Củ - Trái Cây', keys: ['rau', 'cu', 'trai cay', 'wineco'] },
  { canonical: 'Mì - Thực Phẩm Ăn Liền', keys: ['mi an lien', 'mi thuc pham an lien', 'pho', 'chao', 'bun'] },
  { canonical: 'Thực Phẩm Khô', keys: ['thuc pham kho', 'do kho', 'gao', 'yen mach'] },
  { canonical: 'Thực Phẩm Chế Biến', keys: ['thuc pham che bien', 'lap xuong', 'xuc xich'] },
  { canonical: 'Thực Phẩm Đông Lạnh', keys: ['thuc pham dong lanh', 'dong lanh'] },
  { canonical: 'Gia Vị & Dầu Ăn', keys: ['gia vi', 'dau an', 'nuoc mam'] },
  { canonical: 'Hóa Phẩm - Tẩy Rửa', keys: ['cham soc nha cua', 'giat', 'tay rua', 'xa phong', 'nuoc lau'] },
  { canonical: 'Chăm Sóc Cá Nhân', keys: ['cham soc ca nhan', 'hoa my pham', 'dau goi', 'sua tam', 'kem danh rang'] },
  { canonical: 'Đồ Dùng Gia Đình', keys: ['do dung gia dinh', 'gia dung', 'nha bep'] },
];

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

const canonicalStoreCategory = (rawCategory) => {
  const normalized = normalizeCategoryName(rawCategory || 'Khác');
  const folded = toFoldedKey(normalized);
  if (!folded) return 'Khác';

  for (const group of CATEGORY_ALIAS_MAP) {
    if (group.keys.some((k) => folded.includes(k))) {
      return group.canonical;
    }
  }
  return normalized;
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

const mergeProductsWithCatalog = (apiProducts) => syncUnifiedCatalog(apiProducts, {}, 'storefront-sync');

const formatPromoBadge = (hinhThuc, mucGiam) => {
  const form = String(hinhThuc ?? '').trim();
  const formLower = form.toLowerCase();
  const rawVal = mucGiam !== undefined && mucGiam !== null ? String(mucGiam).trim() : '';
  const num = Number(rawVal);

  if (!Number.isNaN(num) && num > 0) {
    if (formLower.includes('%') || formLower.includes('phần trăm')) {
      return `Giảm ${Math.round(num)}%`;
    }
    if (formLower.includes('tiền') || formLower.includes('đồng giá')) {
      return `Giảm ${num.toLocaleString()}đ`;
    }
    return `Ưu đãi ${num.toLocaleString()}`;
  }
  if (form) return form;
  return 'Ưu đãi đặc biệt';
};

const formatPromoValue = (km) => {
  const hinhThuc = pick(km, 'LoaiKM', 'loaikm', 'HinhThucKM', 'hinhthuckm');
  const mucGiam = pick(km, 'MucGiam', 'mucgiam', 'MucGiamGia', 'mucgiamgia');
  const formLower = String(hinhThuc || '').toLowerCase();
  const num = Number(mucGiam);
  if (!Number.isNaN(num) && num > 0) {
    if (formLower.includes('%') || formLower.includes('phần trăm')) {
      return `${Math.round(num)}%`;
    }
    return `${num.toLocaleString()}đ`;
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
  'Tra cứu đơn hàng',
  'Ưu đãi HOT',
  'Chỉ có tại WinMart',
  'Thịt gà, thịt bò, thịt lợn',
];

const createWelcomeMessage = () => ({
  id: `welcome-${Date.now()}`,
  role: 'bot',
  text: 'Xin chào anh chị, em là trợ lý mua sắm của WinMart. Em có thể giúp gì cho anh chị ạ?',
  suggestions: [],
});

const SHELF_PREVIEW_LIMIT = 10;

const readStoredPricingMap = () => {
  try {
    const raw = window.localStorage.getItem(PRICING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeStoredPricingEntry = (maSP, patch) => {
  const code = normalizeMaSP(maSP);
  if (!code) return;
  const map = readStoredPricingMap();
  map[code] = { ...(map[code] || {}), ...patch, updatedAt: Date.now() };
  try {
    window.localStorage.setItem(PRICING_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event(PRICING_UPDATED_EVENT));
  } catch {
    // ignore storage quota errors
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
    <svg width="96" height="96" viewBox="0 0 64 64" fill="none" aria-hidden="true">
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
  onOpenStaffLogin,
  onExitStaffMode,
  onOpenModule,
  onQuickUpdatePricing,
}) {
  const isManager = role === 'manager';
  const isStaff = role === 'staff' || isManager;
  const roleLabel = isManager ? 'Cửa hàng trưởng' : isStaff ? 'Nhân viên' : 'Khách hàng';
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
  const [areaAllowLocation, setAreaAllowLocation] = useState(false);
  const [draftAreaProvince, setDraftAreaProvince] = useState('Thành phố Hà Nội');
  const [draftAreaDistrict, setDraftAreaDistrict] = useState('Quận Hoàn Kiếm');
  const [draftAreaWard, setDraftAreaWard] = useState('Phường Tràng Tiền');

  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedBrand, setSelectedBrand] = useState('ALL');
  const [sortBy, setSortBy] = useState('featured');
  const [expandedCategories, setExpandedCategories] = useState({});
  const [onlyPromo, setOnlyPromo] = useState(false);
  const [onlyExclusive, setOnlyExclusive] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [showSuggestDropdown, setShowSuggestDropdown] = useState(false);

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

  const [showAssistantBubble, setShowAssistantBubble] = useState(true);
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
  const [cartStep, setCartStep] = useState('CART'); // 'CART' | 'CHECKOUT'
  const [orderNotice, setOrderNotice] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt (COD)');
  const [vnpaySubOption, setVnpaySubOption] = useState('CHOOSE'); // 'CHOOSE' | 'VNPAY_QR' | 'DOMESTIC_BANK' | 'INTL_CARD' | 'APP_VNPAY'
  const [pendingVnpaySession, setPendingVnpaySession] = useState(null);

  // State bám sát 100% quy trình winmart.vn/cart & winmart.vn/checkout
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [voucherError, setVoucherError] = useState('');
  const [showShipTooltip, setShowShipTooltip] = useState(false);

  const [receiverName, setReceiverName] = useState(() => accountLabel || 'Khách hàng WinMart');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [confirmedAddress, setConfirmedAddress] = useState(null); // { province, district, ward, detail, full, distanceKm, isDefault }
  const [showAddAddressModal, setShowAddAddressModal] = useState(false);
  const [addrProvince, setAddrProvince] = useState('');
  const [addrDistrict, setAddrDistrict] = useState('');
  const [addrWard, setAddrWard] = useState('');
  const [addrDetail, setAddrDetail] = useState('');
  const [addrDefault, setAddrDefault] = useState(true);

  const [referrerStaffCode, setReferrerStaffCode] = useState(() => staffUser?.MaNV || '');
  const [deliveryDateOption, setDeliveryDateOption] = useState('Hôm nay');
  const [deliveryWindow, setDeliveryWindow] = useState('08:00 - 10:00');
  const [orderNote, setOrderNote] = useState('');
  const [requireVatInvoice, setRequireVatInvoice] = useState(false);
  const [vatType, setVatType] = useState('personal'); // 'personal' | 'business'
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
  const [winxPhoneInput, setWinxPhoneInput] = useState(() => {
    try { return localStorage.getItem(WINX_ACTIVE_PHONE_KEY) || ''; } catch { return ''; }
  });
  const [winxNameInput, setWinxNameInput] = useState('');
  const [winxMember, setWinxMember] = useState(() => {
    const saved = (() => { try { return localStorage.getItem(WINX_ACTIVE_PHONE_KEY) || ''; } catch { return ''; } })();
    return loadWinxMembers().find((m) => normalizePhone(m.phone) === normalizePhone(saved)) || null;
  });
  const [useWinxPricing, setUseWinxPricing] = useState(true);
  const [winxRedeemInput, setWinxRedeemInput] = useState('0');
  const [winxNotice, setWinxNotice] = useState('');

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
      .catch(() => {
        // giữ fallback nếu ngoại tuyến
      });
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
      const activePhone = (() => { try { return localStorage.getItem(WINX_ACTIVE_PHONE_KEY) || ''; } catch { return ''; } })();
      const found = loadWinxMembers().find((m) => normalizePhone(m.phone) === normalizePhone(activePhone)) || null;
      setWinxMember(found);
    };
    window.addEventListener(WINX_UPDATED_EVENT, syncWinx);
    return () => window.removeEventListener(WINX_UPDATED_EVENT, syncWinx);
  }, []);

  const handleApplyWinxMember = () => {
    const found = findOrCreateWinxMember(winxPhoneInput, winxNameInput);
    if (!found) {
      setWinxNotice('Vui lòng nhập SĐT hợp lệ (tối thiểu 9 chữ số).');
      return;
    }
    try { localStorage.setItem(WINX_ACTIVE_PHONE_KEY, found.phone); } catch {}
    setWinxMember(found);
    setWinxRedeemInput('0');
    setWinxNotice(`Đã áp dụng ${found.memberCode} · ${found.fullName} (${found.points.toLocaleString()} điểm).`);
    if (!receiverPhone) setReceiverPhone(found.phone);
  };

  const loadStoreData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [prods, promos] = await Promise.all([
        getWarehouseProductsApi().catch(() => []),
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
    return subscribeSharedCatalog((nextList) => setProducts(nextList));
  }, []);

  useEffect(() => {
    const syncStoredPricing = () => {
      setProducts((prev) =>
        (prev.length > 0 ? prev : FULL_CATALOG_PRODUCTS).map(
          applyStoredPricingFallback
        )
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

  const { activePromos, promoPriceByProduct } = useMemo(() => {
    const promoMap = {};
    const productPromoMap = {};

    promotions.forEach((row) => {
      if (!isPromoCurrentlyActive(row, todayStr)) return;
      const maKM = normalizeMaSP(pick(row, 'MaKM', 'makm'));
      if (!maKM) return;

      const chiHoiVien = Number(pick(row, 'ChiHoiVien', 'chihoivien') ?? 0) === 1;
      const hinhThuc = pick(row, 'LoaiKM', 'loaikm', 'HinhThucKM', 'hinhthuckm');
      const mucGiam = pick(row, 'MucGiam', 'mucgiam', 'MucGiamGia', 'mucgiamgia');
      const badgeLabel = formatPromoBadge(hinhThuc, mucGiam);

      if (!promoMap[maKM]) {
        promoMap[maKM] = {
          MaKM: maKM,
          TenCTKM: String(pick(row, 'TenCTKM', 'tenctkm') ?? 'Chương trình ưu đãi'),
          HinhThucKM: String(hinhThuc || '-'),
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
      }

      const maSP = normalizeMaSP(pick(row, 'MaSP', 'masp'));
      const tenSP = formatVietnameseDisplayName(String(pick(row, 'TenSP', 'tensp') ?? ''));
      const giaKM = Number(pick(row, 'GiaKM', 'giakm') ?? 0);

      if (maSP) {
        promoMap[maKM].Products.push({ MaSP: maSP, TenSP: tenSP || maSP, GiaKM: giaKM });

        if (giaKM > 0) {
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
        }
      }
    });

    return { activePromos: Object.values(promoMap), promoPriceByProduct: productPromoMap };
  }, [promotions, todayStr]);

  const effectiveProducts = useMemo(
    () =>
      (products.length > 0 ? products : mergeProductsWithCatalog(GRABBY_LIST)).map(
        applyStoredPricingFallback
      ),
    [products]
  );

  const publicProducts = useMemo(() => {
    return effectiveProducts
      .filter((p) => Number(pick(p, 'SoNgayConLai', 'songayconlai') ?? 1) >= 0)
      .map((p) => {
        const maSP = normalizeMaSP(pick(p, 'MaSP', 'masp'));
        const tenSP = formatVietnameseDisplayName(String(pick(p, 'TenSP', 'tensp') ?? ''));
        const rawTenLoai = String(pick(p, 'TenLoai', 'tenloai') ?? 'Khác');
        const tenLoai = canonicalStoreCategory(rawTenLoai);
        const giaNiemYet = Number(pick(p, 'GiaBan', 'giaban') ?? 0);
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
          Math.floor(Number(pick(p, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon', 'MaxQty') ?? 0))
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
        };
      });
  }, [effectiveProducts, promoPriceByProduct]);

  const openProductDetail = (sp) => {
    setSelectedProduct(sp);
    const nextUrl = buildProductPath(sp);
    if (window.location.pathname + window.location.search !== nextUrl) {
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

  const filteredProducts = useMemo(() => {
    const list = publicProducts.filter((p) => {
      if (selectedCategory !== 'ALL' && p.TenLoai !== selectedCategory) return false;
      if (selectedBrand !== 'ALL' && p.ThuongHieu !== selectedBrand) return false;
      if (onlyPromo && p.DiscountPercent <= 0 && !p.HasMemberPromo) return false;
      if (onlyExclusive && !p.IsWinExclusive) return false;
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
  }, [publicProducts, selectedCategory, selectedBrand, onlyPromo, onlyExclusive, searchText, sortBy]);

  const hasActiveFilter =
    selectedCategory !== 'ALL' ||
    selectedBrand !== 'ALL' ||
    onlyPromo ||
    onlyExclusive ||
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

  const finalizeCustomerOrder = async ({ methodLabel = paymentMethod, orderCode = '' } = {}, explicitSnapshot = null) => {
    const snap = explicitSnapshot;
    if (!snap || !snap.cart || snap.cart.length === 0) return;

    setSubmittingOrder(true);
    const tomorrowInfo = getTomorrowDateInfo();
    const dateChosenLabel =
      deliveryDateOption === 'Hôm nay'
        ? `Hôm nay ${formatDateVN(todayStr)}`
        : `${tomorrowInfo.dayLabel} ${formatDateVN(tomorrowInfo.iso)}`;
    const deliveryWindowFull = `${dateChosenLabel} (${deliveryWindow})`;
    const isOnlinePay = /online|vnpay|qr|thẻ nội địa|thẻ quốc tế/i.test(methodLabel);
    const apiPaymentMethod = isOnlinePay ? 'Mã QR' : 'Tiền mặt';

    const cartSnapshot = snap.cart.map((item) => ({
      MaSP: item.MaSP,
      TenSP: item.TenSP,
      DonVi: item.DonVi || 'SP',
      SoLuong: item.qty,
      DonGia: item.GiaBan,
      ThanhTien: item.GiaBan * item.qty,
    }));

    let createdInv = null;
    if (isStaff && staffUser?.MaNV) {
      try {
        const res = await checkoutApi({
          MaNV: staffUser.MaNV,
          MaKH: snap.winxMember?.memberCode || null,
          HinhThucThanhToan: apiPaymentMethod,
          TongTien: snap.finalTotal,
          SoTienGiamGia: (snap.voucherDiscount || 0) + (snap.winxCalc?.memberDiscount || 0),
          DiemSuDung: snap.winxCalc?.validRedeemPoints || 0,
          TienGiamTuDiem: snap.winxCalc?.redeemDiscount || 0,
          KenhBanHang: 'Online',
          DiaChiGiaoHang: snap.confirmedAddressFull,
          DonViVanChuyen: selectedArea.storeName,
          ThoiGianGiaoHang: deliveryWindowFull,
          items: cartSnapshot.map((it) => ({
            MaSP: it.MaSP,
            SoLuong: it.SoLuong,
            DonGia: it.DonGia,
          })),
        });
        createdInv = {
          ...res,
          MaHD: orderCode || res?.MaHD,
          NguoiNhan: receiverName.trim(),
          SDTNhanHang: receiverPhone.trim(),
          GhiChu: orderNote.trim(),
          PhiVanChuyen: snap.shippingFee,
          GiamVoucher: snap.voucherDiscount,
          TamTinh: snap.totalCartAmount,
          SoTienGiamGia: snap.voucherDiscount,
          HinhThucThanhToan: methodLabel,
          TrangThaiThanhToan: isOnlinePay ? 'Đã thanh toán qua VNPAY' : 'Tiền mặt khi nhận hàng (COD)',
          KenhBanHang: 'Online',
          DiaChiGiaoHang: snap.confirmedAddressFull,
          DonViVanChuyen: selectedArea.storeName,
          ThoiGianGiaoHang: deliveryWindowFull,
          ThongTinHoaDonDo: requireVatInvoice
            ? {
                type: vatType,
                companyName: vatCompanyName.trim(),
                email: vatEmail.trim(),
                taxCode: vatTaxCode.trim(),
                companyAddress: vatCompanyAddress.trim(),
              }
            : null,
          items: res?.items || cartSnapshot,
        };
      } catch (err) {
        const msg = String(err?.message || '');
        const isCatalogOnlyMissing = /không tồn tại|not found|404|kết nối/i.test(msg);
        if (!isCatalogOnlyMissing) {
          setCheckoutSubmitError('Không lưu được lên máy chủ: ' + msg);
          setSubmittingOrder(false);
          return;
        }
      }
    }

    if (!createdInv) {
      const tmpMaHD = orderCode || `${isStaff ? 'HD' : 'WM'}${String(Date.now()).slice(-6)}`;
      createdInv = {
        MaHD: tmpMaHD,
        NgayTao: new Date().toISOString(),
        MaNV: referrerStaffCode.trim() || staffUser?.MaNV || 'ONLINE',
        TenNhanVien: staffUser?.HoTen || staffUser?.TenNhanVien || `Đơn Online · ${selectedArea.storeName}`,
        MaKH: snap.winxMember?.memberCode || null,
        TenKH: snap.winxMember?.fullName || receiverName.trim(),
        NguoiNhan: receiverName.trim(),
        SDTNhanHang: receiverPhone.trim(),
        GhiChu: orderNote.trim(),
        HinhThucThanhToan: methodLabel,
        KenhBanHang: 'Online',
        DiaChiGiaoHang: snap.confirmedAddressFull,
        DonViVanChuyen: `${selectedArea.storeName} (${snap.activeDistanceKm}km)`,
        ThoiGianGiaoHang: deliveryWindowFull,
        TrangThaiThanhToan: isOnlinePay ? 'Đã thanh toán qua VNPAY' : 'Tiền mặt khi nhận hàng (COD)',
        TamTinh: snap.totalCartAmount,
        PhiVanChuyen: snap.shippingFee,
        GiamVoucher: snap.voucherDiscount,
        TongTien: snap.finalTotal,
        SoTienGiamGia: (snap.voucherDiscount || 0) + (snap.winxCalc?.memberDiscount || 0),
        DiemSuDung: snap.winxCalc?.validRedeemPoints || 0,
        TienGiamTuDiem: snap.winxCalc?.redeemDiscount || 0,
        DiemCong: snap.winxCalc?.earnedPoints || 0,
        DiemConLai: 0,
        WinxEarnBreakdown: snap.winxCalc?.itemEarnBreakdown || [],
        ThongTinHoaDonDo: requireVatInvoice
          ? {
              type: vatType,
              companyName: vatCompanyName.trim(),
              email: vatEmail.trim(),
              taxCode: vatTaxCode.trim(),
              companyAddress: vatCompanyAddress.trim(),
            }
          : null,
        items: cartSnapshot,
      };
    }

    const soldByCode = new Map(cartSnapshot.map((it) => [normalizeMaSP(it.MaSP), it.SoLuong]));
    const nextShared = (effectiveProducts.length > 0 ? effectiveProducts : FULL_CATALOG_PRODUCTS).map((p) => {
      const code = normalizeMaSP(pick(p, 'MaSP', 'masp'));
      const soldQty = soldByCode.get(code) || 0;
      if (!soldQty) return p;
      const nextStock = Math.max(0, Number(pick(p, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0) - soldQty);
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

    if (snap.winxMember) {
      const updatedMember = commitWinxOrderTransaction({
        phone: snap.winxMember.phone,
        usedPoints: snap.winxCalc?.validRedeemPoints || 0,
        earnedPoints: snap.winxCalc?.earnedPoints || 0,
        finalPayable: snap.finalTotal,
        itemCount: cartSnapshot.reduce((s, x) => s + x.SoLuong, 0),
        orderCode: createdInv.MaHD,
      });
      if (updatedMember) {
        createdInv = { ...createdInv, DiemConLai: updatedMember.points };
        setWinxMember(updatedMember);
      }
    }
    setWinxRedeemInput('0');
    cacheEInvoiceMeta(createdInv);
    setPendingVnpaySession(null);
    setShowCartModal(false);
    setActiveEInvoice(createdInv);
    setOrderNotice(`Đã đặt hàng thành công #${createdInv.MaHD} · ${snap.finalTotal.toLocaleString()} ₫.`);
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
    setSearchText('');
  };

  const openQuickEditModal = (sp, mode) => {
    if (!isStaff) return;
    if (mode === 'price' && !isManager) return;
    setEditingProduct(sp);
    setEditMode(mode);
    setDraftStock(String(sp.MaxQty ?? 0));
    setDraftPrice(String(sp.GiaGoc > 0 ? sp.GiaGoc : sp.GiaBan || 0));
  };

  const handleSaveQuickEdit = async (e) => {
    e.preventDefault();
    if (!editingProduct) return;
    const code = normalizeMaSP(editingProduct.MaSP);
    const nextStock = Math.max(0, Math.floor(Number(draftStock) || 0));
    const nextPrice = Math.max(0, Math.round(Number(draftPrice) || 0));

    const patch =
      editMode === 'price' && isManager
        ? { GiaBan: nextPrice, giaban: nextPrice }
        : { SoLuongTonKho: nextStock, soluongtonkho: nextStock, MaxQty: nextStock };

    writeStoredPricingEntry(code, patch);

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
        ? `Đã cập nhật giá ${code} -> ${nextPrice.toLocaleString()}đ`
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

    if (qLower.includes('ưu đãi') || qLower.includes('khuyến mãi') || qLower.includes('hot')) {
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
                  {sp.GiaBan.toLocaleString()} <span style={{ textDecoration: 'underline' }}>đ</span>{' '}
                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#6B7280' }}>/ {sp.DonVi}</span>
                </>
              ) : (
                <span style={{ fontSize: '14px', color: '#6B7280' }}>Chưa có giá</span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minHeight: '20px', marginTop: '2px' }}>
              {sp.DiscountPercent > 0 && sp.GiaGoc > sp.GiaBan && (
                <>
                  <span style={{ fontSize: '12px', color: '#9CA3AF', textDecoration: 'line-through' }}>{sp.GiaGoc.toLocaleString()} đ</span>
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
                  {sp.GiaHoiVien.toLocaleString()} <span style={{ textDecoration: 'underline' }}>đ</span>{' '}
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

          {isStaff && (
            <div className="wm-mm-staff-actions">
              <button type="button" className="wm-mm-staff-mini-btn" onClick={() => openQuickEditModal(sp, 'stock')}>
                Sửa tồn
              </button>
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
        .wm-mm-subnav { background: #FFFFFF; border-bottom: 1px solid #E5E7EB; padding: 8px 0; position: relative; }
        .wm-mm-subrow { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
        .wm-mm-subleft { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
        .wm-mm-cat-btn { background: #FEF2F2; border: 1px solid #FECACA; color: #B91C1C; border-radius: 8px; padding: 6px 12px; font-size: 13.5px; font-weight: 700; cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; gap: 7px; }
        .wm-mm-cat-btn.open { background: #D32F2F; border-color: #D32F2F; color: #FFFFFF; }
        .wm-mm-sublink { background: transparent; border: none; font-size: 13px; font-weight: 600; color: #374151; cursor: pointer; white-space: nowrap; }
        .wm-mm-sublink.active { color: #D32F2F; font-weight: 700; }
        .wm-mm-staff-cta { background: #D32F2F; color: #FFFFFF; border: none; border-radius: 8px; padding: 7px 14px; font-size: 12.5px; font-weight: 700; cursor: pointer; white-space: nowrap; }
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
        .wm-mm-float-stack { position: fixed; right: 18px; bottom: 18px; z-index: 950; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; max-height: calc(100vh - 24px); }
        .wm-mm-ai-drawer { width: min(440px, calc(100vw - 32px)); height: min(480px, calc(100vh - 180px)); background: #FFFFFF; border: 2px solid #FCA5A5; border-radius: 20px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 14px 36px rgba(15, 23, 42, 0.22); }
        .wm-mm-ai-drawer.expanded { width: min(640px, calc(100vw - 32px)); height: min(640px, calc(100vh - 180px)); }
        .wm-mm-ai-head { background: linear-gradient(90deg, #FFF5F5 0%, #FEE2E2 100%); border-bottom: 1px solid #FECACA; padding: 12px 14px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-shrink: 0; }
        .wm-mm-ai-toolbtn { background: #FFFFFF; border: 1px solid #FECACA; color: #374151; border-radius: 7px; padding: 4px 8px; font-size: 11.5px; font-weight: 700; cursor: pointer; }
        .wm-mm-ai-body { flex: 1; min-height: 0; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: #FCFDFE; }
        .wm-mm-ai-bot { background: #F1F5F9; color: #0F172A; padding: 10px 13px; border-radius: 14px; font-size: 13.5px; white-space: pre-line; }
        .wm-mm-ai-user { align-self: flex-end; background: #D32F2F; color: #FFFFFF; padding: 9px 13px; border-radius: 14px; font-size: 13.5px; max-width: 82%; }
        .wm-mm-ai-chip { background: #FFFFFF; border: 1px solid #FCA5A5; color: #1F2937; border-radius: 999px; padding: 5px 11px; font-size: 12px; font-weight: 600; cursor: pointer; }
        .wm-mm-ai-footer { padding: 10px 12px; background: #FFFFFF; border-top: 1px solid #E5E7EB; flex-shrink: 0; }
        .wm-mm-ai-inputbox { display: flex; align-items: center; gap: 6px; border: 1.5px solid #93C5FD; border-radius: 999px; padding: 4px 6px 4px 12px; }
        .wm-mm-ai-inputbox input { flex: 1; min-width: 0; border: none !important; outline: none !important; background: transparent !important; font-size: 13px; }
        .wm-mm-assistant-row { display: flex; align-items: flex-end; gap: 12px; }
        .wm-mm-bubble { position: relative; background: #FFF5F5; border: 1px solid #FCA5A5; border-radius: 12px; padding: 12px 26px 12px 14px; max-width: 260px; font-size: 13px; box-shadow: 0 6px 18px rgba(185, 28, 28, 0.12); margin-bottom: 10px; }
        .wm-mm-bubble-close { position: absolute; top: 5px; right: 7px; background: transparent; border: none; color: #6B7280; cursor: pointer; }
        .wm-mm-mascot-btn { display: inline-flex; align-items: center; justify-content: center; padding: 0; border: none; background: transparent; color: #B91C1C; cursor: pointer; transition: transform 0.18s ease; flex-shrink: 0; }
        .wm-mm-mascot-btn:hover { transform: translateY(-4px) scale(1.05); }
        .wm-mm-mascot-img { width: 112px; height: 112px; object-fit: contain; background: transparent; display: block; flex-shrink: 0; filter: drop-shadow(0 8px 16px rgba(185, 28, 28, 0.28)); }
        .wm-mm-support-fab { background: #D32F2F; color: #FFFFFF; border: 2px solid #FFFFFF; border-radius: 10px; padding: 8px 14px; min-width: 72px; cursor: pointer; font-size: 12px; font-weight: 700; box-shadow: 0 6px 16px rgba(185, 28, 28, 0.2); }
        @media (max-width: 1100px) { .wm-mm-banner-grid { grid-template-columns: 1fr 1fr; } .wm-mm-banner-left { grid-column: 1 / -1; min-height: 220px; } .wm-mm-grid-5, .wm-mm-grid-4 { grid-template-columns: repeat(3, minmax(0, 1fr)); } .wm-mm-footer-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .wm-mm-megamenu-inner { grid-template-columns: 220px 1fr; } .wm-mm-mega-right { display: none; } }
        @media (max-width: 960px) { .wm-mm-body-shell { grid-template-columns: minmax(0, 1fr); } .wm-mm-sidebar { position: static; max-height: 300px; } }
        @media (max-width: 900px) { .wm-mm-toprow { flex-wrap: wrap; gap: 12px; } .wm-mm-search-wrap { order: 3; flex: 1 1 100%; max-width: 100%; } .wm-mm-right-group { gap: 12px; } .wm-mm-delivery-pill { padding: 0 14px; font-size: 13px; } }
        @media (max-width: 760px) { .wm-mm-banner-grid, .wm-mm-col-3, .wm-mm-commit-grid, .wm-mm-footer-grid { grid-template-columns: 1fr; } .wm-mm-grid-5, .wm-mm-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } .wm-mm-bubble { display: none; } .wm-mm-mascot-img { width: 88px; height: 88px; } .wm-mm-megamenu-inner { grid-template-columns: 1fr; } .wm-mm-mega-mid { display: none; } }
        @media (max-width: 440px) { .wm-mm-grid-5, .wm-mm-grid-4 { grid-template-columns: 1fr; } }
      `}</style>

      <div className="wm-mm-sticky">
        <div className="wm-mm-topbar">
          <div className="wm-mm-container wm-mm-toprow">
            <button
              type="button"
              className="wm-mm-brand"
              aria-label="Trang chủ WinMart"
              onClick={() => {
                closeProductDetail();
                resetFilters();
                setShowCategoryMenu(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <svg width="138" height="36" viewBox="0 0 156 40" fill="none" aria-hidden="true">
                <text x="0" y="30" fill="#FFFFFF" fontSize="30" fontWeight="900" fontFamily="Arial, Helvetica, sans-serif" letterSpacing="-0.5">
                  WinMart
                </text>
              </svg>
            </button>

            <div className="wm-mm-search-wrap" ref={searchWrapRef}>
              <form
                className="wm-mm-search-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  closeProductDetail();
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
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Tích điểm 20% Rau WinEco & Thịt MeatDeli"
                />
                {searchText && (
                  <button type="button" onClick={() => setSearchText('')} style={{ background: 'transparent', border: 'none', color: '#6B7280', cursor: 'pointer', fontSize: '12px', fontWeight: 700 }}>
                    Xóa
                  </button>
                )}
              </form>

              {showSuggestDropdown && (
                <div className="wm-mm-suggest-pop">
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
                  onClick={() => typeof onOpenModule === 'function' && onOpenModule('pos')}
                  title={accountLabel ? `${roleLabel} · ${accountLabel}` : roleLabel}
                >
                  <span className="wm-mm-user-avatar">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                      <circle cx="12" cy="8.5" r="4" />
                      <path d="M4.5 20c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6" />
                    </svg>
                  </span>
                  <span>{accountLabel || roleLabel}</span>
                </button>
              ) : (
                typeof onOpenStaffLogin === 'function' && (
                  <button type="button" className="wm-mm-inline-btn" onClick={onOpenStaffLogin}>
                    <span className="wm-mm-user-avatar">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                        <circle cx="12" cy="8.5" r="4" />
                        <path d="M4.5 20c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6" />
                      </svg>
                    </span>
                    <span>{accountLabel || 'Tài khoản'}</span>
                  </button>
                )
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

              {isStaff && typeof onOpenModule === 'function' && (
                <>
                  <button type="button" className="wm-mm-sublink" onClick={() => onOpenModule('warehouse')}>Kho &amp; Hạn SD</button>
                  <button type="button" className="wm-mm-sublink" onClick={() => onOpenModule('pos')}>Hóa đơn &amp; Chốt ca</button>
                  {isManager && (
                    <>
                      <button type="button" className="wm-mm-sublink" onClick={() => onOpenModule('staff')}>Nhân sự &amp; Phân ca</button>
                      <button type="button" className="wm-mm-sublink" onClick={() => onOpenModule('promo_report')}>Khuyến mãi &amp; Báo cáo</button>
                    </>
                  )}
                </>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#4B5563' }}>VN</span>
              {isStaff && typeof onExitStaffMode === 'function' ? (
                <button
                  type="button"
                  className="wm-mm-staff-cta"
                  onClick={onExitStaffMode}
                  title={accountLabel ? `${roleLabel} · ${accountLabel}` : roleLabel}
                >
                  Thoát chế độ {roleLabel}
                </button>
              ) : typeof onOpenStaffLogin === 'function' ? (
                <button type="button" className="wm-mm-staff-cta" onClick={onOpenStaffLogin}>Đăng nhập nhân viên</button>
              ) : null}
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
              <div className="wm-mm-sort-bar">
                <div className="wm-mm-sort-tabs">
                  <button type="button" className={`wm-mm-sort-btn ${sortBy === 'featured' ? 'active' : ''}`} onClick={() => setSortBy('featured')}>Nổi bật</button>
                  <button type="button" className={`wm-mm-sort-btn ${sortBy === 'discount_desc' ? 'active' : ''}`} onClick={() => setSortBy('discount_desc')}>Khuyến mãi tốt nhất</button>
                  <button type="button" className={`wm-mm-sort-btn ${sortBy === 'price_asc' ? 'active' : ''}`} onClick={() => setSortBy('price_asc')}>Giá tăng dần</button>
                  <button type="button" className={`wm-mm-sort-btn ${sortBy === 'price_desc' ? 'active' : ''}`} onClick={() => setSortBy('price_desc')}>Giá giảm dần</button>
                </div>
                <div style={{ fontSize: '12.5px', color: '#6B7280', fontWeight: 600 }}>
                  <button type="button" onClick={resetFilters} style={{ background: 'transparent', border: 'none', color: '#374151', fontWeight: 600, cursor: 'pointer', padding: 0 }}>Trang chủ</button>
                  {' / '}
                  <span style={{ color: '#D32F2F' }}>{selectedCategory}</span>
                  {selectedBrand !== 'ALL' ? ` / ${selectedBrand}` : ''}
                </div>
              </div>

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
                  <button type="button" className="wm-mm-buy-now-btn" onClick={() => { resetFilters(); setSearchText('Hóa mỹ phẩm'); scrollToShelf(); }}>MUA NGAY</button>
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

      <div className="wm-mm-float-stack">
        {showAiPanel && (
          <div className={`wm-mm-ai-drawer ${aiExpanded ? 'expanded' : ''}`} role="dialog" aria-label="WinMart AI">
            <div className="wm-mm-ai-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '32px', height: '32px', borderRadius: '999px', background: '#D32F2F', color: '#FFFFFF', fontSize: '12px', fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>AI</span>
                <span style={{ fontSize: '16px', fontWeight: 800, color: '#D32F2F' }}>WinMart AI</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button type="button" className="wm-mm-ai-toolbtn" onClick={() => setAiLang((l) => (l === 'VI' ? 'EN' : 'VI'))}>{aiLang}</button>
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
                          <div key={sp.MaSP} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: '10px', padding: '8px 10px', fontSize: '12.5px' }}>
                            <div style={{ minWidth: 0 }}>
                              <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sp.TenSP}</b>
                              <span style={{ color: '#D32F2F', fontWeight: 700 }}>{sp.GiaBan.toLocaleString()}đ / {sp.DonVi}</span>
                            </div>
                            {!isStaff && (
                              <button type="button" className="btn-red" disabled={!sp.InStock || sp.GiaBan <= 0} style={{ padding: '4px 10px', fontSize: '11.5px', minHeight: 'auto' }} onClick={() => addToCart(sp, 1)}>+ Giỏ</button>
                            )}
                          </div>
                        ))}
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
                <button type="button" onClick={() => aiFileInputRef.current?.click()} style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700 }}>Tệp</button>
                <input value={aiInput} onChange={(e) => setAiInput(e.target.value)} placeholder="Nhập nội dung cần tìm..." />
                <button type="button" onClick={handleAiVoice} style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700 }}>Voice</button>
                <button type="submit" style={{ background: aiInput.trim() || aiAttachment ? '#D32F2F' : '#CBD5E1', color: '#FFFFFF', border: 'none', borderRadius: '999px', padding: '0 12px', height: '30px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>Gửi</button>
              </div>
            </form>
          </div>
        )}

        <div className="wm-mm-assistant-row">
          {showAssistantBubble && !showAiPanel && (
            <div className="wm-mm-bubble" role="status">
              <button type="button" className="wm-mm-bubble-close" onClick={() => setShowAssistantBubble(false)}>x</button>
              <div><b>Xin chào, tôi là WinMart AI.</b></div>
              <div style={{ marginTop: '4px', color: '#4B5563' }}>Bạn có câu hỏi nào không?</div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                <button type="button" onClick={() => { resetFilters(); setOnlyPromo(true); scrollToShelf(); }} style={{ background: '#FFFFFF', border: '1px solid #FCA5A5', color: '#D32F2F', borderRadius: '999px', padding: '3px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}>Xem khuyến mãi</button>
                <button type="button" onClick={() => { setShowAiPanel(true); setShowAssistantBubble(false); }} style={{ background: '#D32F2F', border: 'none', color: '#FFFFFF', borderRadius: '999px', padding: '3px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}>Chat với AI</button>
              </div>
            </div>
          )}
          <button
            type="button"
            className="wm-mm-mascot-btn"
            aria-label="Mở WinMart AI"
            title="WinMart AI - Trợ lý mua sắm"
            onClick={() => {
              setShowAiPanel((v) => !v);
              setShowAssistantBubble(false);
            }}
          >
            <WinMartAiMascotIcon />
          </button>
        </div>
        <button type="button" className="wm-mm-support-fab" onClick={() => { setShowAiPanel(true); setShowAssistantBubble(false); }}>Hỗ trợ</button>
      </div>

      {editingProduct && isStaff && (
        <DetailModal
          title={editMode === 'price' && isManager ? `Sửa giá bán · ${editingProduct.MaSP}` : `Sửa tồn kho · ${editingProduct.MaSP}`}
          subtitle={editingProduct.TenSP}
          width="420px"
          onClose={() => setEditingProduct(null)}
        >
          <form onSubmit={handleSaveQuickEdit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {editMode === 'price' && isManager ? (
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', fontWeight: 700 }}>
                <span>Giá niêm yết mới (VNĐ)</span>
                <input type="number" min="0" step="100" value={draftPrice} onChange={(e) => setDraftPrice(e.target.value)} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '14px' }} />
              </label>
            ) : (
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', fontWeight: 700 }}>
                <span>Số lượng tồn kho ({editingProduct.DonVi})</span>
                <input type="number" min="0" step="1" value={draftStock} onChange={(e) => setDraftStock(e.target.value)} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '14px' }} />
              </label>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn-outline" onClick={() => setEditingProduct(null)}>Hủy</button>
              <button type="submit" className="btn-red">Lưu thay đổi</button>
            </div>
          </form>
        </DetailModal>
      )}

      {infoModal && (
        <DetailModal
          title={infoModal.title}
          subtitle={infoModal.subtitle}
          width="540px"
          onClose={() => setInfoModal(null)}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13.5px', lineHeight: 1.65, color: '#374151' }}>
            {infoModal.summary && <p style={{ margin: 0 }}>{infoModal.summary}</p>}
            {infoModal.highlights?.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {infoModal.highlights.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
            {infoModal.note && (
              <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '9px 12px', fontSize: '12.5px', color: '#991B1B' }}>
                {infoModal.note}
              </div>
            )}
            {!infoModal.summary && infoModal.content && <div>{infoModal.content}</div>}
          </div>
        </DetailModal>
      )}

      {selectedPromoDetail && (
        <DetailModal title={selectedPromoDetail.TenCTKM} subtitle={`${selectedPromoDetail.MaKM} · ${selectedPromoDetail.DoiTuongApDung}`} width="520px" onClose={() => setSelectedPromoDetail(null)}>
          <div style={{ fontSize: '14px', lineHeight: 1.8, marginBottom: '10px' }}>
            <div>Hình thức: <b>{selectedPromoDetail.HinhThucKM}</b></div>
            <div>Mức ưu đãi: <b style={{ color: '#D32F2F' }}>{selectedPromoDetail.MucGiamDisplay}</b></div>
            <div>Thời gian: <b>{formatDateVN(selectedPromoDetail.NgayBD)}</b> đến <b>{formatDateVN(selectedPromoDetail.NgayKT)}</b></div>
          </div>
          {selectedPromoDetail.Products?.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Sản phẩm áp dụng</th><th>Giá ưu đãi</th></tr></thead>
                <tbody>
                  {selectedPromoDetail.Products.map((item) => (
                    <tr key={`${selectedPromoDetail.MaKM}-${item.MaSP}`}>
                      <td>{item.TenSP}</td>
                      <td><b style={{ color: '#D32F2F' }}>{item.GiaKM > 0 ? `${item.GiaKM.toLocaleString()}đ` : 'Theo CTKM'}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DetailModal>
      )}

      {showAreaModal && (
        <DetailModal
          title="Khu vực giao hàng dự kiến"
          subtitle={`Đầy đủ ${vnAddressTree.length} Tỉnh/Thành phố, Quận/Huyện và Phường/Xã để đề xuất cửa hàng gần nhất`}
          width="520px"
          onClose={() => setShowAreaModal(false)}
        >
          {(() => {
            const provObj = vnAddressTree.find((p) => p.n === draftAreaProvince) || vnAddressTree[0];
            const activeProvince = provObj?.n || '';
            const districtsList = provObj?.d || [];
            const distObj = districtsList.find((d) => d.n === draftAreaDistrict) || districtsList[0];
            const activeDistrict = distObj?.n || '';
            const wardsList = distObj?.w || [];
            const activeWard = wardsList.includes(draftAreaWard) ? draftAreaWard : wardsList[0] || '';
            const previewStore = resolveStoreByArea(activeProvince, activeDistrict, activeWard);

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '10px 12px', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px', cursor: 'pointer' }}>
                  <span style={{ fontWeight: 600, color: '#374151', lineHeight: 1.4 }}>
                    Cho phép hệ thống truy cập địa chỉ từ thiết bị và đề xuất cửa hàng gần nhất
                  </span>
                  <input
                    type="checkbox"
                    checked={areaAllowLocation}
                    onChange={(e) => setAreaAllowLocation(e.target.checked)}
                  />
                </label>

                <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#374151' }}>
                  Chọn tỉnh, thành phố ({vnAddressTree.length})
                  <select
                    value={activeProvince}
                    onChange={(e) => {
                      const nextP = e.target.value;
                      const nextPObj = vnAddressTree.find((p) => p.n === nextP);
                      const nextD = nextPObj?.d?.[0]?.n || '';
                      const nextW = nextPObj?.d?.[0]?.w?.[0] || '';
                      setDraftAreaProvince(nextP);
                      setDraftAreaDistrict(nextD);
                      setDraftAreaWard(nextW);
                    }}
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', background: '#FFFFFF' }}
                  >
                    {vnAddressTree.map((p) => (
                      <option key={p.n} value={p.n}>{p.n}</option>
                    ))}
                  </select>
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#374151' }}>
                    Chọn quận, huyện ({districtsList.length})
                    <select
                      value={activeDistrict}
                      onChange={(e) => {
                        const nextD = e.target.value;
                        const nextDObj = districtsList.find((d) => d.n === nextD);
                        setDraftAreaDistrict(nextD);
                        setDraftAreaWard(nextDObj?.w?.[0] || '');
                      }}
                      style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', background: '#FFFFFF' }}
                    >
                      {districtsList.map((d) => (
                        <option key={d.n} value={d.n}>{d.n}</option>
                      ))}
                    </select>
                  </label>

                  <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#374151' }}>
                    Chọn phường, xã ({wardsList.length})
                    <select
                      value={activeWard}
                      onChange={(e) => setDraftAreaWard(e.target.value)}
                      style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', background: '#FFFFFF' }}
                    >
                      {wardsList.map((w) => (
                        <option key={w} value={w}>{w}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div style={{ border: '1px solid #FECACA', background: '#FFF5F5', borderRadius: '8px', padding: '10px 12px', lineHeight: 1.55 }}>
                  <div style={{ fontWeight: 800, color: '#B71C1C' }}>{previewStore.storeName}</div>
                  <div style={{ fontSize: '12px', color: '#4B5563' }}>Địa chỉ: {previewStore.storeAddress}</div>
                  <div style={{ fontSize: '12px', color: '#4B5563' }}>
                    Số điện thoại: <b>{previewStore.storePhone}</b> · Khoảng cách: <b>{previewStore.distanceKm} km</b>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button type="button" className="btn-outline" onClick={() => setShowAreaModal(false)}>Đóng</button>
                  <button
                    type="button"
                    className="btn-red"
                    onClick={() => {
                      setSelectedArea({
                        province: activeProvince,
                        district: activeDistrict,
                        ward: activeWard,
                        ...previewStore,
                      });
                      setShowAreaModal(false);
                    }}
                  >
                    Xác nhận
                  </button>
                </div>
              </div>
            );
          })()}
        </DetailModal>
      )}

      {showCartModal && (() => {
        const tomorrowInfo = getTomorrowDateInfo();
        const totalCartSavings = cart.reduce((sum, item) => {
          const orig = Number(item.GiaGoc || 0);
          return sum + (orig > item.GiaBan ? (orig - item.GiaBan) * item.qty : 0);
        }, 0);
        const promoItemsSubtotal = cart.reduce((sum, item) => {
          const isPromoItem = Number(item.GiaGoc || 0) > Number(item.GiaBan || 0) || item.DiscountPercent > 0;
          return sum + (isPromoItem ? Number(item.GiaBan || 0) * item.qty : 0);
        }, 0);

        const voucherDiscount = appliedVoucher
          ? totalCartAmount >= (appliedVoucher.minOrder || 0)
            ? appliedVoucher.type === 'percent'
              ? Math.round((totalCartAmount * appliedVoucher.value) / 100)
              : appliedVoucher.value
            : 0
          : 0;

        const remainingForFreeship = Math.max(0, 300000 - totalCartAmount);
        const hasSavedAddress = Boolean(confirmedAddress?.full);
        const activeDistanceKm = hasSavedAddress ? Math.max(1, Number(confirmedAddress.distanceKm) || 1) : selectedArea.distanceKm;

        // Công thức phí vận chuyển chuẩn winmart.vn (verified step 131):
        // - Khi chưa chọn địa chỉ nhận hàng: hiển thị N/A (0đ trong phép cộng chờ địa chỉ).
        // 1. >= 300.000đ & <= 5km: Miễn phí (0đ)
        // 2. < 300.000đ: 5.000đ/km
        // 3. >= 300.000đ & > 5km: 5.000đ/km vượt (km - 5)
        const shippingFee = !hasSavedAddress
          ? 0
          : totalCartAmount >= 300000
          ? activeDistanceKm <= 5
            ? 0
            : Math.round((activeDistanceKm - 5) * 5000)
          : Math.round(activeDistanceKm * 5000);

        const winxCalc = calculateWinxCheckout({
          cart,
          member: winxMember,
          useMemberPricing: useWinxPricing,
          pointsToRedeem: winxRedeemInput,
          voucherDiscount,
        });
        const baseSubtotalAfterMember = winxMember && useWinxPricing ? winxCalc.memberSubtotal : totalCartAmount;
        const pointDiscount = winxCalc.redeemDiscount;
        const cartSubtotalAfterVoucher = Math.max(0, baseSubtotalAfterMember - voucherDiscount - pointDiscount);
        const finalTotal = Math.max(0, cartSubtotalAfterVoucher + shippingFee);

        const missingCheckoutFields = [];
        if (!receiverName.trim()) missingCheckoutFields.push('Họ tên người nhận *');
        if (!receiverPhone.trim()) missingCheckoutFields.push('Số điện thoại *');
        if (!hasSavedAddress) missingCheckoutFields.push('Địa chỉ nhận hàng *');
        if (
          requireVatInvoice &&
          vatType === 'business' &&
          (!vatCompanyName.trim() || !vatEmail.trim() || !vatCompanyAddress.trim())
        ) {
          missingCheckoutFields.push('Thông tin xuất hóa đơn doanh nghiệp');
        }

        const handleConfirmCustomerOrder = async () => {
          if (cart.length === 0 || submittingOrder) return;
          setCheckoutMissingField('');
          setCheckoutSubmitError('');

          if (!receiverName.trim()) {
            setCheckoutMissingField('receiverName');
            setCheckoutSubmitError('Vui lòng nhập Họ tên người nhận * ở mục Thông tin đặt hàng.');
            receiverNameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            receiverNameInputRef.current?.focus();
            return;
          }
          if (!receiverPhone.trim()) {
            setCheckoutMissingField('receiverPhone');
            setCheckoutSubmitError('Vui lòng nhập Số điện thoại * ở mục Thông tin đặt hàng.');
            receiverPhoneInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            receiverPhoneInputRef.current?.focus();
            return;
          }
          if (!hasSavedAddress) {
            setCheckoutMissingField('address');
            setCheckoutSubmitError('Vui lòng bấm "Chọn địa chỉ nhận hàng" để lưu địa chỉ giao.');
            return;
          }
          if (
            requireVatInvoice &&
            vatType === 'business' &&
            (!vatCompanyName.trim() || !vatEmail.trim() || !vatCompanyAddress.trim())
          ) {
            setCheckoutMissingField('vatBusiness');
            setCheckoutSubmitError('Vui lòng điền Tên công ty *, Email * và Địa chỉ công ty *.');
            return;
          }

          const orderSnap = {
            cart: [...cart],
            finalTotal,
            shippingFee,
            voucherDiscount,
            totalCartAmount,
            confirmedAddressFull: confirmedAddress.full,
            activeDistanceKm,
            winxMember,
            winxCalc,
          };

          if (/online|vnpay/i.test(paymentMethod)) {
            setPendingVnpaySession({
              amount: finalTotal,
              orderCode: `1798${String(Date.now()).slice(-9)}`,
              initialOption: vnpaySubOption,
              snapshot: orderSnap,
            });
            return;
          }

          await finalizeCustomerOrder({ methodLabel: 'Tiền mặt (COD)' }, orderSnap);
        };

        const ShippingFormulaBox = () => (
          <div style={{ background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: '8px', padding: '10px 12px', fontSize: '12px', color: '#374151', lineHeight: 1.55, marginTop: '4px' }}>
            <b style={{ color: '#B71C1C' }}>Cách tính chi phí vận chuyển:</b>
            <div>1. WinMart MIỄN PHÍ VẬN CHUYỂN đối với các đơn hàng có giá trị từ 300.000đ trở lên và khoảng cách giao hàng trong bán kính 5km</div>
            <div>2. Phí giao hàng được áp dụng 5.000đ/km đối với các đơn hàng có giá trị dưới 300.000đ.</div>
            <div>3. Phí giao hàng được áp dụng 5.000đ/km vượt đối với các đơn hàng có giá trị từ 300.000đ trở lên và khoảng cách giao hàng ngoài bán kính 5km.</div>
            <div style={{ marginTop: '4px', color: '#6B7280' }}>Hotline hỗ trợ: 024.710.66866</div>
          </div>
        );

        return (
          <DetailModal
            title={cartStep === 'CART' ? `Giỏ hàng (${totalCartItems})` : 'Thanh toán'}
            subtitle={
              cartStep === 'CART'
                ? `Giao hàng: ${selectedArea.ward}, ${selectedArea.district}, ${selectedArea.province}`
                : `${selectedArea.storeName}`
            }
            width={cartStep === 'CART' ? '880px' : '700px'}
            onClose={() => {
              setShowCartModal(false);
              setCartStep('CART');
              setShowShipTooltip(false);
            }}
          >
            <style>{`
              .wm-cart-layout { display: grid; grid-template-columns: 1.45fr 1fr; gap: 16px; align-items: start; }
              .wm-checkout-days { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; max-width: 320px; }
              .wm-checkout-pay-grid { display: flex; flex-direction: column; gap: 8px; }
              .wm-vat-biz-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
              @media (max-width: 760px) {
                .wm-cart-layout { grid-template-columns: 1fr; }
                .wm-vat-biz-grid { grid-template-columns: 1fr; }
              }
            `}</style>

            {orderNotice && (
              <div style={{ background: '#F0FDF4', border: '1px solid #86EFAC', color: '#166534', borderRadius: '8px', padding: '10px 12px', fontSize: '13px', marginBottom: '12px', fontWeight: 600 }}>
                {orderNotice}
              </div>
            )}

            {cart.length === 0 ? (
              <div style={{ padding: '24px 16px', textAlign: 'center', color: '#6B7280' }}>
                <div style={{ marginBottom: '10px' }}>Giỏ hàng của bạn đang trống.</div>
                <button type="button" className="btn-red" onClick={() => setShowCartModal(false)}>
                  Mua sắm ngay
                </button>
              </div>
            ) : cartStep === 'CART' ? (
              <div className="wm-cart-layout">
                {/* Cột trái: Danh sách sản phẩm trong giỏ (không có checkbox, đúng winmart.vn/cart) */}
                <div>
                  <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', overflow: 'hidden', background: '#FFFFFF' }}>
                    {cart.map((item) => (
                      <div key={item.MaSP} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', borderBottom: '1px solid #F3F4F6', fontSize: '13px' }}>
                        <img
                          src={getProductImageSrc(item.raw || item)}
                          alt={item.TenSP}
                          width="52"
                          height="52"
                          style={{ width: '52px', height: '52px', objectFit: 'contain', borderRadius: '6px', background: '#F9FAFB', border: '1px solid #F3F4F6', flexShrink: 0 }}
                          onError={(e) => handleProductImageError(e, item.raw || item)}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, color: '#111827', lineHeight: 1.35 }}>{item.TenSP}</div>
                          <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '2px' }}>ĐVT: {item.DonVi}</div>
                          {item.DiscountPercent > 0 && (
                            <div style={{ fontSize: '11.5px', color: '#D32F2F', marginTop: '2px', fontWeight: 600 }}>
                              Ưu đãi giá giảm {item.DiscountPercent}%
                            </div>
                          )}
                        </div>
                        <div style={{ textAlign: 'right', minWidth: '78px' }}>
                          <b style={{ color: '#111827' }}>{item.GiaBan.toLocaleString()} ₫</b>
                          {item.GiaGoc > item.GiaBan && (
                            <div style={{ fontSize: '11.5px', color: '#9CA3AF', textDecoration: 'line-through' }}>{item.GiaGoc.toLocaleString()} ₫</div>
                          )}
                        </div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid #FECACA', borderRadius: '6px', overflow: 'hidden' }}>
                          <button type="button" aria-label={`Giảm số lượng ${item.TenSP}`} onClick={() => addToCart(item, -1)} style={{ border: 'none', background: '#FFFFFF', color: '#D32F2F', padding: '5px 10px', cursor: 'pointer', fontWeight: 800 }}>-</button>
                          <span style={{ padding: '5px 10px', fontWeight: 700, minWidth: '28px', textAlign: 'center', color: '#111827' }}>{item.qty}</span>
                          <button type="button" aria-label={`Tăng số lượng ${item.TenSP}`} onClick={() => addToCart(item, 1)} style={{ border: 'none', background: '#FFFFFF', color: '#D32F2F', padding: '5px 10px', cursor: 'pointer', fontWeight: 800 }}>+</button>
                        </div>
                        <button type="button" aria-label={`Xóa ${item.TenSP}`} onClick={() => removeFromCart(item.MaSP)} style={{ border: 'none', background: 'transparent', color: '#D32F2F', fontWeight: 800, fontSize: '16px', cursor: 'pointer', padding: '2px 6px' }}>×</button>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: '10px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setCart([]);
                        setAppliedVoucher(null);
                      }}
                      style={{ background: 'transparent', border: 'none', color: '#374151', fontSize: '13px', textDecoration: 'underline', cursor: 'pointer', padding: 0 }}
                    >
                      Xóa giỏ hàng
                    </button>
                  </div>
                </div>

                {/* Cột phải: Tóm tắt giỏ hàng đúng nguyên văn winmart.vn/cart */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '14px', background: '#FFFFFF', fontSize: '13px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#374151' }}>
                    <span>Tạm tính giỏ hàng:</span>
                    <b>{totalCartAmount.toLocaleString()} ₫</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#374151' }}>
                    <span>Tạm tính sản phẩm KM:</span>
                    <b>{promoItemsSubtotal.toLocaleString()} ₫</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#374151' }}>
                    <span>Tiết kiệm được:</span>
                    <b>{totalCartSavings > 0 ? `-${totalCartSavings.toLocaleString()} ₫` : '0 ₫'}</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#374151' }}>
                    <span>
                      Phí vận chuyển (tạm tính){' '}
                      <button
                        type="button"
                        aria-label="Cách tính phí vận chuyển"
                        onClick={() => setShowShipTooltip((v) => !v)}
                        style={{ border: '1px solid #D1D5DB', borderRadius: '999px', width: '17px', height: '17px', fontSize: '11px', background: '#F9FAFB', cursor: 'pointer', lineHeight: 1 }}
                      >
                        ?
                      </button>
                    </span>
                    <b>N/A</b>
                  </div>
                  {showShipTooltip && <ShippingFormulaBox />}
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#374151' }}>
                    <span>Khuyến mại</span>
                    <b>{voucherDiscount > 0 ? `-${voucherDiscount.toLocaleString()} ₫` : '0 ₫'}</b>
                  </div>
                  <div style={{ border: '1px solid #FECACA', background: '#FFF5F5', borderRadius: '8px', padding: '9px 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontWeight: 800, color: '#B71C1C', fontSize: '12px' }}>Hội viên WinX &amp; Tích điểm</div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input value={winxPhoneInput} onChange={(e) => setWinxPhoneInput(e.target.value)} placeholder="SĐT hội viên (VD: 0901234567)" style={{ flex: 1, padding: '5px 8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }} />
                      <button type="button" className="btn-red" style={{ padding: '5px 10px', fontSize: '11.5px', background: '#E3181F' }} onClick={handleApplyWinxMember}>Áp dụng</button>
                    </div>
                    {!winxMember && winxPhoneInput.replace(/\D/g, '').length >= 9 && (
                      <input value={winxNameInput} onChange={(e) => setWinxNameInput(e.target.value)} placeholder="Tên hội viên mới (tùy chọn, tặng 200đ)" style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }} />
                    )}
                    {winxNotice && <div style={{ fontSize: '11px', color: '#374151' }}>{winxNotice}</div>}
                    {winxMember && (
                      <div style={{ fontSize: '11.5px', color: '#374151', lineHeight: 1.45 }}>
                        <div><b>{winxMember.fullName}</b> · {winxMember.tier} · Số dư: <b style={{ color: '#D32F2F' }}>{winxMember.points.toLocaleString()} điểm</b></div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                          <input type="checkbox" checked={useWinxPricing} onChange={(e) => setUseWinxPricing(e.target.checked)} />
                          <span>Giá hội viên (-{winxCalc.memberDiscount.toLocaleString()} ₫)</span>
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                          <span>Đổi điểm (tối đa {winxCalc.maxRedeemablePoints}):</span>
                          <input type="number" min="0" max={winxCalc.maxRedeemablePoints} value={winxRedeemInput} onChange={(e) => setWinxRedeemInput(e.target.value)} style={{ width: '68px', padding: '3px 6px', borderRadius: '6px', border: '1px solid #D1D5DB' }} />
                          <span>(-{pointDiscount.toLocaleString()} ₫)</span>
                        </div>
                        <div style={{ color: '#166534', fontWeight: 700, marginTop: '4px' }}>Tích điểm dự kiến: +{winxCalc.earnedPoints.toLocaleString()} điểm (1đ = {WINX_POINT_VALUE_VND}₫)</div>
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px', borderTop: '1px solid #F3F4F6', fontSize: '15px' }}>
                    <span>Thành tiền:</span>
                    <b style={{ color: '#D32F2F' }}>{cartSubtotalAfterVoucher.toLocaleString()} ₫</b>
                  </div>
                  <div style={{ fontSize: '12px', color: '#6B7280', fontStyle: 'italic' }}>(Giá đã bao gồm VAT)</div>

                  <div style={{ fontSize: '12px', fontStyle: 'italic', color: remainingForFreeship > 0 ? '#D32F2F' : '#166534' }}>
                    {remainingForFreeship > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowCartModal(false)}
                          style={{ background: 'transparent', border: 'none', color: '#D32F2F', fontWeight: 700, fontStyle: 'italic', textDecoration: 'underline', cursor: 'pointer', padding: 0 }}
                        >
                          Mua thêm
                        </button>{' '}
                        <span style={{ color: '#374151' }}>để miễn phí giao hàng từ</span> <b>300.000 ₫</b>
                      </>
                    ) : (
                      'Đơn hàng đã đạt mức miễn phí giao hàng từ 300.000 ₫ (trong bán kính 5km).'
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn-red"
                    style={{ width: '100%', padding: '10px', fontWeight: 700, background: '#E3181F' }}
                    onClick={() => {
                      setVoucherError('');
                      setShowVoucherModal(true);
                    }}
                  >
                    {appliedVoucher ? `Mã Giảm Giá (${appliedVoucher.code})` : 'Mã Giảm Giá'}
                  </button>

                  <button
                    type="button"
                    className="btn-red"
                    style={{ width: '100%', padding: '10px', fontWeight: 800, background: '#E3181F', display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.25 }}
                    onClick={() => {
                      setShowShipTooltip(false);
                      setCartStep('CHECKOUT');
                    }}
                  >
                    <span>THANH TOÁN</span>
                    <span>{cartSubtotalAfterVoucher.toLocaleString()} ₫</span>
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ padding: '5px 10px', fontSize: '12.5px' }}
                    onClick={() => setCartStep('CART')}
                  >
                    &larr; Quay lại Giỏ hàng
                  </button>
                  <span style={{ fontSize: '12px', color: '#6B7280' }}>{totalCartItems} sản phẩm</span>
                </div>

                {/* Khối 1: Thông tin đặt hàng */}
                <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '14px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontWeight: 800, fontSize: '14px', color: '#111827' }}>Thông tin đặt hàng</div>

                  <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#374151' }}>
                    Họ tên người nhận <span style={{ color: '#D32F2F' }}>*</span>
                    <input
                      ref={receiverNameInputRef}
                      value={receiverName}
                      onChange={(e) => {
                        setReceiverName(e.target.value);
                        if (checkoutMissingField === 'receiverName') {
                          setCheckoutMissingField('');
                          setCheckoutSubmitError('');
                        }
                      }}
                      placeholder="Nhập họ tên đầy đủ"
                      style={{
                        width: '100%',
                        marginTop: '4px',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: checkoutMissingField === 'receiverName' ? '1.5px solid #E3181F' : '1px solid #D1D5DB',
                        background: checkoutMissingField === 'receiverName' ? '#FEF2F2' : '#FFFFFF',
                        fontSize: '13px',
                      }}
                    />
                  </label>

                  <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#374151' }}>
                    Số điện thoại <span style={{ color: '#D32F2F' }}>*</span>
                    <input
                      ref={receiverPhoneInputRef}
                      type="tel"
                      value={receiverPhone}
                      onChange={(e) => {
                        setReceiverPhone(e.target.value);
                        if (checkoutMissingField === 'receiverPhone') {
                          setCheckoutMissingField('');
                          setCheckoutSubmitError('');
                        }
                      }}
                      placeholder="Nhập số điện thoại"
                      style={{
                        width: '100%',
                        marginTop: '4px',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: checkoutMissingField === 'receiverPhone' ? '1.5px solid #E3181F' : '1px solid #D1D5DB',
                        background: checkoutMissingField === 'receiverPhone' ? '#FEF2F2' : '#FFFFFF',
                        fontSize: '13px',
                      }}
                    />
                  </label>

                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#374151' }}>
                    <div>Địa chỉ nhận hàng <span style={{ color: '#D32F2F' }}>*</span></div>
                    <div style={{ display: 'flex', gap: '8px', marginTop: '4px', alignItems: 'stretch' }}>
                      <input
                        disabled
                        readOnly
                        value={hasSavedAddress ? confirmedAddress.full : ''}
                        placeholder={'Chưa có địa chỉ, bấm “Chọn địa chỉ nhận hàng”'}
                        style={{ flex: 1, padding: '8px 10px', borderRadius: '6px', border: '1px solid #D1D5DB', background: '#F9FAFB', color: '#111827', fontSize: '13px' }}
                      />
                      <button
                        type="button"
                        className="btn-red"
                        style={{ background: '#E3181F', padding: '8px 12px', fontSize: '12px', fontWeight: 700, whiteSpace: 'nowrap' }}
                        onClick={() => {
                          setAddrProvince(confirmedAddress?.province || selectedArea.province);
                          setAddrDistrict(confirmedAddress?.district || selectedArea.district);
                          setAddrWard(confirmedAddress?.ward || selectedArea.ward);
                          setAddrDetail(confirmedAddress?.detail || '');
                          setAddrDefault(confirmedAddress?.isDefault ?? true);
                          setShowAddAddressModal(true);
                        }}
                      >
                        Chọn địa chỉ nhận hàng
                      </button>
                    </div>
                  </div>

                  <div style={{ fontSize: '13px', color: '#111827', lineHeight: 1.55 }}>
                    <div style={{ fontWeight: 700 }}>Cửa hàng</div>
                    <div style={{ color: '#374151' }}>{selectedArea.storeName}</div>
                  </div>

                  <div style={{ fontSize: '13px', color: '#111827', lineHeight: 1.55 }}>
                    <div style={{ fontWeight: 700 }}>Địa chỉ cửa hàng</div>
                    <div style={{ color: '#374151' }}>{selectedArea.storeAddress}</div>
                  </div>

                  <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#374151' }}>
                    Mã nhân viên
                    <input
                      value={referrerStaffCode}
                      onChange={(e) => setReferrerStaffCode(e.target.value)}
                      placeholder="Mã nhân viên giới thiệu"
                      style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '13px' }}
                    />
                  </label>
                </div>

                {/* Khối 2: Chọn thời gian giao hàng */}
                <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '14px', background: '#FFFFFF' }}>
                  <div style={{ fontWeight: 800, fontSize: '14px', color: '#111827', marginBottom: '6px' }}>
                    Chọn thời gian giao hàng
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#374151', marginBottom: '8px' }}>Chọn ngày giao hàng</div>
                  <div className="wm-checkout-days">
                    {[
                      { id: 'Hôm nay', top: 'Hôm nay', bottom: formatDateVN(todayStr) },
                      { id: 'Ngày mai', top: tomorrowInfo.dayLabel, bottom: formatDateVN(tomorrowInfo.iso) },
                    ].map((day) => {
                      const active = deliveryDateOption === day.id;
                      return (
                        <button
                          key={day.id}
                          type="button"
                          onClick={() => setDeliveryDateOption(day.id)}
                          style={{
                            border: active ? '1.5px solid #E3181F' : '1px solid #D1D5DB',
                            background: active ? '#E3181F' : '#FFFFFF',
                            color: active ? '#FFFFFF' : '#111827',
                            borderRadius: '6px',
                            padding: '8px 10px',
                            fontSize: '12.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            textAlign: 'center',
                            lineHeight: 1.35,
                          }}
                        >
                          <div>{day.top}</div>
                          <div>{day.bottom}</div>
                        </button>
                      );
                    })}
                  </div>

                  {hasSavedAddress && (
                    <div style={{ marginTop: '10px' }}>
                      <div style={{ fontSize: '12px', color: '#4B5563', marginBottom: '6px', fontWeight: 600 }}>
                        Chọn khung giờ giao dự kiến:
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {['08:00 - 10:00', '10:00 - 12:00', '14:00 - 16:00', '16:00 - 18:00', '18:00 - 20:00'].map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setDeliveryWindow(slot)}
                            style={{
                              border: deliveryWindow === slot ? '1.5px solid #D32F2F' : '1px solid #D1D5DB',
                              background: deliveryWindow === slot ? '#FFF5F5' : '#FFFFFF',
                              color: deliveryWindow === slot ? '#B71C1C' : '#374151',
                              borderRadius: '6px',
                              padding: '5px 10px',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Khối 3: Phương thức thanh toán (chính xác 2 radio như winmart.vn/checkout) */}
                <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '14px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontWeight: 800, fontSize: '14px', color: '#111827' }}>Phương thức thanh toán</div>
                  <div role="radiogroup" aria-label="Phương thức thanh toán" className="wm-checkout-pay-grid">
                    {[
                      { id: 'Tiền mặt (COD)', title: 'Tiền mặt (COD)', badge: '' },
                      { id: 'Thanh toán trực tuyến (Online)', title: 'Thanh toán trực tuyến (Online)', badge: 'VNPAY' },
                    ].map((opt) => (
                      <label
                        key={opt.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '10px 12px',
                          borderRadius: '6px',
                          border: paymentMethod === opt.id ? '1.5px solid #E3181F' : '1px solid #D1D5DB',
                          background: '#FFFFFF',
                          fontSize: '13.5px',
                          fontWeight: 700,
                          color: '#111827',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="radio"
                          name="wm_checkout_payment"
                          checked={paymentMethod === opt.id}
                          onChange={() => setPaymentMethod(opt.id)}
                        />
                        {opt.badge && (
                          <span style={{ fontSize: '10.5px', fontWeight: 900, padding: '2px 5px', borderRadius: '4px', background: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1D4ED8' }}>
                            {opt.badge}
                          </span>
                        )}
                        <span>{opt.title}</span>
                      </label>
                    ))}
                  </div>

                  {paymentMethod === 'Thanh toán trực tuyến (Online)' && (
                    <div style={{ marginTop: '4px', border: '1px solid #E2E8F0', background: '#F8FAFC', borderRadius: '8px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F172A' }}>
                        Chọn phương thức tại Cổng thanh toán VNPAY QR:
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {[
                          { id: 'CHOOSE', title: 'Chọn trên Cổng thanh toán VNPAY (hiển thị tất cả 4 phương thức)', tag: 'Mặc định' },
                          { id: 'VNPAY_QR', title: 'App Ngân hàng và Ví điện tử (VNPAY QR)', tag: 'VNPAY QR' },
                          { id: 'DOMESTIC_BANK', title: 'Thẻ nội địa và tài khoản ngân hàng', tag: '40 ngân hàng' },
                          { id: 'INTL_CARD', title: 'Thẻ thanh toán quốc tế', tag: 'VISA / MC / JCB / AMEX' },
                          { id: 'APP_VNPAY', title: 'App VNPAY', tag: 'VNPAY APP' },
                        ].map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setVnpaySubOption(sub.id)}
                            style={{
                              border: vnpaySubOption === sub.id ? '1.5px solid #0284C7' : '1px solid #CBD5E1',
                              background: vnpaySubOption === sub.id ? '#EFF6FF' : '#FFFFFF',
                              borderRadius: '6px',
                              padding: '8px 10px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '8px',
                              cursor: 'pointer',
                              textAlign: 'left',
                              fontSize: '12.5px',
                              fontWeight: vnpaySubOption === sub.id ? 700 : 600,
                              color: '#0F172A',
                            }}
                          >
                            <span>{sub.title}</span>
                            <span style={{ fontSize: '11px', fontWeight: 800, color: '#0369A1', background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '4px', padding: '2px 6px', whiteSpace: 'nowrap' }}>
                              {sub.tag}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Khối 4: Ghi chú & Yêu cầu xuất hóa đơn */}
                <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '14px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <label style={{ fontSize: '13px', fontWeight: 700, color: '#111827' }}>
                    Ghi chú (Nếu có)
                    <textarea
                      rows={3}
                      value={orderNote}
                      onChange={(e) => setOrderNote(e.target.value)}
                      style={{ width: '100%', marginTop: '6px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D1D5DB', fontFamily: 'inherit', fontSize: '13px' }}
                    />
                  </label>

                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', fontWeight: 600, color: '#111827', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={requireVatInvoice}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRequireVatInvoice(checked);
                        if (checked) {
                          setVatType('personal');
                          setShowVatPersonalNotice(true);
                        }
                      }}
                    />
                    <span>Yêu cầu xuất hóa đơn</span>
                  </label>

                  {requireVatInvoice && (
                    <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12.5px' }}>
                      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                          <input
                            type="radio"
                            name="wm_vat_type"
                            checked={vatType === 'personal'}
                            onChange={() => setVatType('personal')}
                          />
                          <span>Xuất hóa đơn cá nhân</span>
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                          <input
                            type="radio"
                            name="wm_vat_type"
                            checked={vatType === 'business'}
                            onChange={() => {
                              if (vatType !== 'business') setShowVatBusinessConfirm(true);
                            }}
                          />
                          <span>Xuất hóa đơn doanh nghiệp/HKD/Cá nhân kinh doanh</span>
                        </label>
                      </div>

                      {vatType === 'business' && (
                        <div className="wm-vat-biz-grid">
                          <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151' }}>
                            Tên công ty <span style={{ color: '#D32F2F' }}>*</span>
                            <input
                              value={vatCompanyName}
                              onChange={(e) => setVatCompanyName(e.target.value)}
                              placeholder="Nhập tên công ty"
                              style={{ width: '100%', marginTop: '4px', padding: '7px 9px', borderRadius: '6px', border: '1px solid #D1D5DB', background: '#FFFFFF' }}
                            />
                          </label>
                          <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151' }}>
                            Email <span style={{ color: '#D32F2F' }}>*</span>
                            <input
                              value={vatEmail}
                              onChange={(e) => setVatEmail(e.target.value)}
                              placeholder="Nhập địa chỉ email"
                              style={{ width: '100%', marginTop: '4px', padding: '7px 9px', borderRadius: '6px', border: '1px solid #D1D5DB', background: '#FFFFFF' }}
                            />
                          </label>
                          <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151' }}>
                            Mã số thuế <span style={{ fontSize: '11px', fontWeight: 500, color: '#6B7280' }}>Lưu ý: Doanh nghiệp cần nhập MST</span>
                            <input
                              value={vatTaxCode}
                              onChange={(e) => setVatTaxCode(e.target.value)}
                              placeholder="Nhập mã số thuế"
                              style={{ width: '100%', marginTop: '4px', padding: '7px 9px', borderRadius: '6px', border: '1px solid #D1D5DB', background: '#FFFFFF' }}
                            />
                          </label>
                          <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151' }}>
                            Địa chỉ công ty <span style={{ color: '#D32F2F' }}>*</span>
                            <input
                              value={vatCompanyAddress}
                              onChange={(e) => setVatCompanyAddress(e.target.value)}
                              placeholder="Nhập địa chỉ công ty"
                              style={{ width: '100%', marginTop: '4px', padding: '7px 9px', borderRadius: '6px', border: '1px solid #D1D5DB', background: '#FFFFFF' }}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Khối 5: Tổng kết thanh toán & Nút ĐẶT HÀNG MM : SS */}
                <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '14px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '13.5px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#374151' }}>
                    <span>Tổng tiền hàng</span>
                    <b>{totalCartAmount.toLocaleString()} ₫</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#374151' }}>
                    <span>
                      Phí vận chuyển{' '}
                      <button
                        type="button"
                        aria-label="Cách tính phí vận chuyển"
                        onClick={() => setShowShipTooltip((v) => !v)}
                        style={{ border: '1px solid #D1D5DB', borderRadius: '999px', width: '17px', height: '17px', fontSize: '11px', background: '#F9FAFB', cursor: 'pointer', lineHeight: 1 }}
                      >
                        ?
                      </button>
                    </span>
                    <b>
                      {!hasSavedAddress
                        ? 'N/A'
                        : shippingFee === 0
                        ? '0 ₫'
                        : `${shippingFee.toLocaleString()} ₫`}
                    </b>
                  </div>
                  {showShipTooltip && <ShippingFormulaBox />}
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#374151' }}>
                    <span>Khuyến mại</span>
                    <b>{voucherDiscount > 0 ? `-${voucherDiscount.toLocaleString()} ₫` : '0 ₫'}</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '6px', borderTop: '1px solid #F3F4F6', fontSize: '16px', alignItems: 'baseline' }}>
                    <span>Tổng thanh toán</span>
                    <b style={{ color: '#E3181F', fontSize: '20px' }}>{finalTotal.toLocaleString()} ₫</b>
                  </div>

                  <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
                    {(checkoutSubmitError || missingCheckoutFields.length > 0) && (
                      <div
                        role="alert"
                        style={{
                          width: '100%',
                          background: '#FEF2F2',
                          border: '1px solid #FECACA',
                          color: '#B91C1C',
                          borderRadius: '6px',
                          padding: '8px 10px',
                          fontSize: '12.5px',
                          fontWeight: 600,
                        }}
                      >
                        {checkoutSubmitError ||
                          `Vui lòng hoàn tất: ${missingCheckoutFields.join(', ')} để đặt hàng.`}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={submittingOrder || !hasSavedAddress}
                      onClick={handleConfirmCustomerOrder}
                      style={{
                        minWidth: '240px',
                        padding: '11px 22px',
                        borderRadius: '6px',
                        border: 'none',
                        fontWeight: 800,
                        fontSize: '14px',
                        color: '#FFFFFF',
                        background: submittingOrder || !hasSavedAddress ? '#9CA3AF' : '#E3181F',
                        cursor: submittingOrder || !hasSavedAddress ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {submittingOrder ? 'Đang xử lý...' : `ĐẶT HÀNG ${formatMMSS(checkoutCountdownSec)}`}
                    </button>
                    <div style={{ fontSize: '12px', color: '#E3181F', fontWeight: 700 }}>
                      Sau 10 phút, đơn hàng có thể thay đổi
                    </div>
                  </div>
                </div>
              </div>
            )}
          </DetailModal>
        );
      })()}

      {showVoucherModal && (
        <DetailModal
          title="Chọn Mã Giảm Giá"
          width="460px"
          onClose={() => setShowVoucherModal(false)}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
            <div>
              <div style={{ fontWeight: 700, color: '#374151', marginBottom: '6px' }}>Mã voucher</div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  value={voucherCodeInput}
                  onChange={(e) => {
                    setVoucherCodeInput(e.target.value);
                    setVoucherError('');
                  }}
                  placeholder="Mã Voucher"
                  style={{ flex: 1, padding: '8px 10px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '13px' }}
                />
                <button
                  type="button"
                  disabled={!voucherCodeInput.trim()}
                  className="btn-red"
                  style={{
                    padding: '8px 14px',
                    fontWeight: 700,
                    background: voucherCodeInput.trim() ? '#E3181F' : '#CBD5E1',
                    cursor: voucherCodeInput.trim() ? 'pointer' : 'not-allowed',
                  }}
                  onClick={() => {
                    const clean = voucherCodeInput.trim().toUpperCase();
                    setVoucherError('');
                    const found = WINMART_VOUCHERS.find((v) => v.code === clean);
                    if (!found) {
                      setVoucherError(`Mã "${clean}" chưa áp dụng (thử WIN15K, WIN30K, WIN5PCT).`);
                      return;
                    }
                    if (totalCartAmount < found.minOrder) {
                      setVoucherError(`Mã ${found.code} áp dụng cho đơn từ ${found.minOrder.toLocaleString()} ₫.`);
                      return;
                    }
                    setAppliedVoucher(found);
                    setVoucherCodeInput(found.code);
                  }}
                >
                  Áp dụng
                </button>
              </div>
              {voucherError && <div style={{ marginTop: '6px', fontSize: '12px', color: '#B91C1C' }}>{voucherError}</div>}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {WINMART_VOUCHERS.map((v) => {
                const eligible = totalCartAmount >= v.minOrder;
                const selected = appliedVoucher?.code === v.code;
                return (
                  <div
                    key={v.code}
                    role="listitem"
                    onClick={() => {
                      if (!eligible) {
                        setVoucherError(`Đơn cần tối thiểu ${v.minOrder.toLocaleString()} ₫ để dùng ${v.code}.`);
                        return;
                      }
                      setAppliedVoucher(selected ? null : v);
                      setVoucherCodeInput(selected ? '' : v.code);
                      setVoucherError('');
                    }}
                    style={{
                      border: selected ? '1.5px solid #E3181F' : '1px solid #E5E7EB',
                      background: selected ? '#FFF5F5' : '#FFFFFF',
                      borderRadius: '8px',
                      padding: '9px 11px',
                      cursor: eligible ? 'pointer' : 'not-allowed',
                      opacity: eligible ? 1 : 0.65,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 800, color: '#B71C1C' }}>{v.code}</div>
                      <div style={{ fontSize: '12px', color: '#4B5563' }}>{v.title}</div>
                    </div>
                    <span style={{ fontSize: '11.5px', fontWeight: 700, color: selected ? '#D32F2F' : '#6B7280' }}>
                      {selected ? 'Đang chọn' : eligible ? 'Chọn' : 'Chưa đủ điều kiện'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowVoucherModal(false)}>
                Trở lại
              </button>
              <button type="button" className="btn-red" style={{ background: '#E3181F' }} onClick={() => setShowVoucherModal(false)}>
                OK
              </button>
            </div>
          </div>
        </DetailModal>
      )}

      {showAddAddressModal && (
        <DetailModal
          title="Thêm địa chỉ mới"
          subtitle={`Đầy đủ ${vnAddressTree.length} Tỉnh/Thành phố, Quận/Huyện và Phường/Xã toàn quốc`}
          width="480px"
          onClose={() => setShowAddAddressModal(false)}
        >
          {(() => {
            const provObj = vnAddressTree.find((p) => p.n === addrProvince) || null;
            const districtsList = provObj?.d || [];
            const distObj = districtsList.find((d) => d.n === addrDistrict) || null;
            const wardsList = distObj?.w || [];
            const validAddrForm = Boolean(addrProvince && addrDistrict && addrWard && addrDetail.trim());

            return (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!validAddrForm) return;
                  const store = resolveStoreByArea(addrProvince, addrDistrict, addrWard);
                  const full = `${addrDetail.trim()}, ${addrWard}, ${addrDistrict}, ${addrProvince}`;
                  setConfirmedAddress({
                    province: addrProvince,
                    district: addrDistrict,
                    ward: addrWard,
                    detail: addrDetail.trim(),
                    full,
                    distanceKm: store.distanceKm,
                    isDefault: addrDefault,
                  });
                  setSelectedArea({
                    province: addrProvince,
                    district: addrDistrict,
                    ward: addrWard,
                    ...store,
                  });
                  setCheckoutMissingField('');
                  setCheckoutSubmitError('');
                  setShowAddAddressModal(false);
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: '11px', fontSize: '13px' }}
              >
                <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#374151' }}>
                  Tỉnh/Thành phố <span style={{ color: '#D32F2F' }}>*</span>{' '}
                  <span style={{ fontWeight: 500, color: '#6B7280' }}>({vnAddressTree.length})</span>
                  <select
                    value={addrProvince}
                    onChange={(e) => {
                      const nextP = e.target.value;
                      setAddrProvince(nextP);
                      setAddrDistrict('');
                      setAddrWard('');
                    }}
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D1D5DB', background: '#FFFFFF' }}
                  >
                    <option value="">Chọn tỉnh/thành</option>
                    {vnAddressTree.map((p) => (
                      <option key={p.n} value={p.n}>{p.n}</option>
                    ))}
                  </select>
                </label>

                <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#374151' }}>
                  Quận/Huyện <span style={{ color: '#D32F2F' }}>*</span>
                  {districtsList.length > 0 && (
                    <span style={{ fontWeight: 500, color: '#6B7280' }}> ({districtsList.length})</span>
                  )}
                  <select
                    disabled={!addrProvince}
                    value={addrDistrict}
                    onChange={(e) => {
                      setAddrDistrict(e.target.value);
                      setAddrWard('');
                    }}
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D1D5DB', background: addrProvince ? '#FFFFFF' : '#F3F4F6' }}
                  >
                    <option value="">Chọn quận/huyện</option>
                    {districtsList.map((d) => (
                      <option key={d.n} value={d.n}>{d.n}</option>
                    ))}
                  </select>
                </label>

                <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#374151' }}>
                  Phường/Xã <span style={{ color: '#D32F2F' }}>*</span>
                  {wardsList.length > 0 && (
                    <span style={{ fontWeight: 500, color: '#6B7280' }}> ({wardsList.length})</span>
                  )}
                  <select
                    disabled={!addrDistrict}
                    value={addrWard}
                    onChange={(e) => setAddrWard(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D1D5DB', background: addrDistrict ? '#FFFFFF' : '#F3F4F6' }}
                  >
                    <option value="">Chọn phường/xã</option>
                    {wardsList.map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </label>

                <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#374151' }}>
                  Địa chỉ chi tiết <span style={{ color: '#D32F2F' }}>*</span>
                  <input
                    disabled={!addrWard}
                    value={addrDetail}
                    onChange={(e) => setAddrDetail(e.target.value)}
                    placeholder="Số nhà, tên tòa nhà, tên đường"
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D1D5DB', background: addrWard ? '#FFFFFF' : '#F3F4F6' }}
                  />
                  <div style={{ fontSize: '11.5px', fontWeight: 500, color: '#6B7280', marginTop: '4px' }}>
                    Nhập địa chỉ rồi chọn 1 gợi ý để xác định điểm giao hàng.
                  </div>
                </label>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={addrDefault}
                    onChange={(e) => setAddrDefault(e.target.checked)}
                  />
                  <span>Đặt làm địa chỉ mặc định</span>
                </label>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                  <button type="button" className="btn-outline" onClick={() => setShowAddAddressModal(false)}>
                    HỦY
                  </button>
                  <button
                    type="submit"
                    disabled={!validAddrForm}
                    className="btn-red"
                    style={{
                      background: validAddrForm ? '#E3181F' : '#CBD5E1',
                      cursor: validAddrForm ? 'pointer' : 'not-allowed',
                    }}
                  >
                    LƯU ĐỊA CHỈ
                  </button>
                </div>
              </form>
            );
          })()}
        </DetailModal>
      )}

      {showVatPersonalNotice && (
        <DetailModal
          title="Thông báo"
          width="420px"
          onClose={() => setShowVatPersonalNotice(false)}
        >
          <div style={{ fontSize: '13.5px', lineHeight: 1.6, color: '#374151', marginBottom: '14px' }}>
            Đơn hàng có thông tin Hội viên, chúng tôi sẽ xuất hóa đơn với thông tin Bên mua là thông tin Hội viên (cá nhân)
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn-red" style={{ background: '#E3181F' }} onClick={() => setShowVatPersonalNotice(false)}>
              Đã hiểu
            </button>
          </div>
        </DetailModal>
      )}

      {showVatBusinessConfirm && (
        <DetailModal
          title="Thông báo"
          width="420px"
          onClose={() => setShowVatBusinessConfirm(false)}
        >
          <div style={{ fontSize: '13.5px', lineHeight: 1.6, color: '#374151', marginBottom: '14px' }}>
            Bạn muốn chuyển sang xuất hóa đơn doanh nghiệp/HKD/Cá nhân kinh doanh? Vui lòng nhập đầy đủ Tên công ty, Email và Địa chỉ công ty.
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="btn-outline" onClick={() => setShowVatBusinessConfirm(false)}>
              Hủy
            </button>
            <button
              type="button"
              className="btn-red"
              style={{ background: '#E3181F' }}
              onClick={() => {
                setVatType('business');
                setShowVatBusinessConfirm(false);
              }}
            >
              Tiếp tục
            </button>
          </div>
        </DetailModal>
      )}

      {pendingVnpaySession && (
        <VnpayGatewayModal
          amount={pendingVnpaySession.amount}
          orderCode={pendingVnpaySession.orderCode}
          initialOption={pendingVnpaySession.initialOption}
          onCancel={() => setPendingVnpaySession(null)}
          onSuccessPayment={(payRes) => {
            if (!pendingVnpaySession) return;
            const sess = pendingVnpaySession;
            setPendingVnpaySession(null);
            finalizeCustomerOrder(payRes, sess.snapshot);
          }}
        />
      )}

      {activeEInvoice && (
        <EInvoiceModal invoice={activeEInvoice} onClose={() => setActiveEInvoice(null)} />
      )}
    </div>
  );
}