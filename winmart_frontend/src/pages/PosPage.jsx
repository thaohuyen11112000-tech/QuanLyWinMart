import { useEffect, useMemo, useState } from 'react';
import {
  getPosProductsApi,
  getWarehouseProductsApi,
  getPromotionsApi,
  getCategoriesApi,
  getSuppliersApi,
  updateProductApi,
  importWarehouseApi,
  getCustomerByPhoneApi,
  registerCustomerApi,
  getRecentInvoicesApi,
  searchInvoicesApi,
  getInvoiceDetailApi,
  checkoutApi,
  getShiftExpectedCashApi,
  closeShiftApi,
  cacheEInvoiceMeta,
  getCachedEInvoiceMeta,
  getLoyaltyLedgerApi,
  cancelRetailInvoiceApi,
  confirmInvoicePaymentApi,
  recordLocalLoyaltyTx,
} from '../api';
import EInvoiceModal from '../components/EInvoiceModal.jsx';
import GrabTrackingModal from '../components/GrabTrackingModal.jsx';
import VnpayGatewayModal from '../components/VnpayGatewayModal.jsx';
import { BankLogoBadge, BrandVectorMark } from '../utils/paymentBankLogos.jsx';
import {
  WINMART_CATEGORIES,
  getProductImageSrc,
  handleProductImageError,
} from '../data/catalogImages.js';
import { FULL_CATALOG_PRODUCTS, syncUnifiedCatalog } from '../data/fullCatalog.js';
import {
  getLowStockThresholdForProduct,
  loadLowStockConfig,
  subscribeLowStockConfig,
} from '../utils/lowStockConfig.js';
import {
  getCatalogItemKey,
  readSavedPricingMap,
  writeSavedPricingMap,
} from '../data/catalogPricingStore.js';
import {
  WINX_UPDATED_EVENT,
  findOrCreateWinxMember,
  loadWinxMembers,
  normalizePhone,
  saveWinxMembers,
} from '../data/winxMemberStore.js';
import { BreadcrumbBar, DetailModal, SectionHeader } from '../components/HierarchyUi.jsx';
import {
  loadSharedCatalog,
  saveSharedCatalog,
  subscribeSharedCatalog,
} from '../utils/catalogSync.js';
import {
  POS_TREE,
  findPosPathForCategory,
  formatDateVN,
  matchesAccentInsensitive,
} from '../utils/winmartHelpers.js';
import {
  DEFAULT_BANNER_IMAGE,
  DEFAULT_BRAND_IMAGE,
  resolveProductBrandAndBanner,
} from '../utils/brandBannerMapping.js';
import {
  STAFF_OPS_EVENT,
  WINMART_ORDER_STATUSES,
  addCashLedgerEntry,
  computeShiftCashReconciliation,
  getNextOnlineOrderStatus,
  loadCashLedgerEntries,
  loadStaffOnlineOrders,
  updateOnlineOrderWorkflow,
} from '../utils/staffOperationsStore.js';
import {
  applyStockMovementToLedger,
  recordDirectStockDelta,
  recordSaleOrReturnBatch,
} from '../utils/inventoryLedger.js';
import {
  buildInvoiceLookupUrl,
  evaluateSmartPromotionsForCart,
  loadSmartPromotions,
  recordPromoUsage,
  resolveInvoiceLookupQuery,
} from '../utils/winmartIntelligenceEngine.js';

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

const SHIFT_HISTORY_STORAGE_KEY = 'winmart_pos_shift_history_v1';

const loadShiftHistory = () => {
  try {
    const raw = window.localStorage.getItem(SHIFT_HISTORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveShiftHistory = (list) => {
  try {
    window.localStorage.setItem(SHIFT_HISTORY_STORAGE_KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    // bỏ qua lỗi storage
  }
};

const PARKED_ORDERS_STORAGE_KEY = 'winmart_pos_parked_orders_v1';

const loadParkedOrders = () => {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(PARKED_ORDERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveParkedOrders = (list) => {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(PARKED_ORDERS_STORAGE_KEY, JSON.stringify((list || []).slice(0, 15)));
  } catch {
    // ignore storage quota errors
  }
};

const BRAND_SVG_FALLBACK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="60" viewBox="0 0 160 60"><rect width="160" height="60" fill="#FFF5F5"/><text x="80" y="36" text-anchor="middle" fill="#B71C1C" font-family="Arial,sans-serif" font-size="13" font-weight="700">Brand</text></svg>'
  );

const BANNER_SVG_FALLBACK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="80" viewBox="0 0 480 80"><rect width="480" height="80" fill="#FEF2F2"/><text x="240" y="46" text-anchor="middle" fill="#991B1B" font-family="Arial,sans-serif" font-size="14" font-weight="700">WinMart Partner</text></svg>'
  );

const resolveMediaSrc = (raw, kind = 'product') => {
  const isBrand = kind === 'brand';
  const isBanner = kind === 'banner';
  const fallback = isBrand
    ? DEFAULT_BRAND_IMAGE || BRAND_SVG_FALLBACK
    : isBanner
    ? DEFAULT_BANNER_IMAGE || BANNER_SVG_FALLBACK
    : '';

  if (!raw) return fallback;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed.startsWith('blob:')) return fallback;
  if (/^(https?:\/\/|data:image\/)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/public/')) return trimmed.replace(/^\/public/, '');
  if (trimmed.startsWith('/')) return trimmed;
  if (isBrand) return `/images/brands/${trimmed}`;
  if (isBanner) return `/images/banners/${trimmed}`;
  return `/images/products/${trimmed}`;
};

const createTwoStageImgErrorHandler = (kind = 'brand') => {
  const isBrand = kind === 'brand';
  const fileFallback = isBrand ? DEFAULT_BRAND_IMAGE : DEFAULT_BANNER_IMAGE;
  const svgFallback = isBrand ? BRAND_SVG_FALLBACK : BANNER_SVG_FALLBACK;

  return (e) => {
    const img = e.currentTarget;
    const stage = img.dataset.imgStage || '0';

    if (stage === '0' && fileFallback && !img.src.endsWith(fileFallback)) {
      img.dataset.imgStage = '1';
      img.src = fileFallback;
      return;
    }

    if (stage !== '2') {
      img.dataset.imgStage = '2';
      img.src = svgFallback;
      return;
    }

    img.onerror = null;
  };
};

const handleBrandImgError = createTwoStageImgErrorHandler('brand');
const handleBannerImgError = createTwoStageImgErrorHandler('banner');

const POS_INVOICES_SYNC_KEY = 'winmart_pos_invoices_sync_v1';

const loadLocalSyncedInvoices = () => {
  try {
    const raw = window.localStorage.getItem(POS_INVOICES_SYNC_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveLocalSyncedInvoice = (inv) => {
  if (!inv || !inv.MaHD) return;
  try {
    const prev = loadLocalSyncedInvoices().filter((item) => item.MaHD !== inv.MaHD);
    window.localStorage.setItem(POS_INVOICES_SYNC_KEY, JSON.stringify([inv, ...prev].slice(0, 60)));
  } catch {
    // ignore
  }
};

const mergeSyncedInvoices = (apiInvoices = [], localInvoices = []) => {
  const byCode = new Map();
  (Array.isArray(apiInvoices) ? apiInvoices : []).forEach((hd) => {
    const code = String(pick(hd, 'MaHD', 'mahd') ?? '').trim();
    if (code) byCode.set(code, hd);
  });
  (Array.isArray(localInvoices) ? localInvoices : []).forEach((hd) => {
    const code = String(pick(hd, 'MaHD', 'mahd') ?? '').trim();
    if (!code) return;
    const prev = byCode.get(code) || {};
    byCode.set(code, { ...prev, ...hd });
  });
  return Array.from(byCode.values()).sort((a, b) => {
    const ta = new Date(pick(a, 'NgayTao', 'ngaytao') || 0).getTime();
    const tb = new Date(pick(b, 'NgayTao', 'ngaytao') || 0).getTime();
    return tb - ta;
  });
};

const formatDateInput = (raw) => {
  if (!raw) return '2027-01-01';
  const s = String(raw);
  return s.length >= 10 ? s.slice(0, 10) : '2027-01-01';
};

const MEMBER_TIERS = [
  { id: 'GOLD', name: 'Hạng Vàng', minSpend: 30000000, minPoints: 1000, discountPct: 10 },
  { id: 'SILVER', name: 'Hạng Bạc', minSpend: 15000000, minPoints: 500, discountPct: 8 },
  { id: 'BRONZE', name: 'Hạng Đồng (WiN)', minSpend: 0, minPoints: 0, discountPct: 5 },
];

const resolveMemberTier = (points = 0, totalSpend = 0) => {
  const pts = Number(points || 0);
  const spend = Number(totalSpend || 0);
  return (
    MEMBER_TIERS.find((t) => spend >= t.minSpend || pts >= t.minPoints) ||
    MEMBER_TIERS[MEMBER_TIERS.length - 1]
  );
};

const isPromotionActive = (km) => {
  const todayIso = toLocalIsoDate();
  const start = String(pick(km, 'NgayBD', 'ngaybd') ?? '').slice(0, 10);
  const end = String(pick(km, 'NgayKT', 'ngaykt') ?? '').slice(0, 10);
  if (start && start > todayIso) return false;
  if (end && end < todayIso) return false;
  return true;
};

const computeRemainingDays = (hsdRaw, rawDays) => {
  if (
    rawDays !== undefined &&
    rawDays !== null &&
    String(rawDays).trim() !== '' &&
    !Number.isNaN(Number(rawDays))
  ) {
    return Number(rawDays);
  }
  if (!hsdRaw) return 999;
  const parsed = new Date(hsdRaw);
  if (Number.isNaN(parsed.getTime())) return 999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  parsed.setHours(0, 0, 0, 0);
  return Math.round((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
};

const formatExpiryHint = (hsd, soNgay) => {
  if (!hsd) return 'Chưa có HSD';
  if (soNgay < 0) return `Quá ${Math.abs(soNgay)} ngày`;
  if (soNgay === 0) return 'Hết hạn hôm nay';
  if (soNgay === 999) return 'Dài hạn';
  return `Còn ${soNgay} ngày`;
};

const matchesChildFilter = (child, sp) => {
  if (!child) return true;
  if (child.mode === 'CAT') {
    const target = child.category || child.id;
    return sp.TenLoai === target || matchesAccentInsensitive(sp.TenLoai, target);
  }
  if (child.mode === 'PROMO') return sp.HasPublicPromo || sp.HasMemberOnlyPromo;
  if (child.mode === 'MEMBER') return sp.HasMemberOnlyPromo || sp.HasPublicPromo;
  if (child.mode === 'NEAR_DATE') return sp.IsNearDate || sp.IsExpired;
  return true;
};

const getCartItemQty = (item) => Math.max(0, Number(item?.SoLuong ?? item?.qty ?? 0) || 0);
const getCartItemPrice = (item) => Math.max(0, Number(item?.DonGia ?? item?.GiaBan ?? 0) || 0);

export default function PosPage({
  user,
  cart,
  setCart,
  search = '',
  setSearch = () => {},
  level1Id = '',
  setLevel1Id = () => {},
  level2Id = '',
  setLevel2Id = () => {},
  invoiceJump = null,
}) {
  const roleText = String(user?.ChucVu || user?.role || '').toLowerCase();
  const isManager =
    roleText.includes('cửa hàng trưởng') ||
    roleText.includes('cua hang truong') ||
    roleText.includes('quản lý') ||
    roleText === 'manager';
  const isWarehouse = !isManager && (roleText.includes('kho') || roleText === 'warehouse');
  const isCashier = !isManager && !isWarehouse;
  const canEditProduct = isManager;
  const actorRole = isManager ? 'manager' : isWarehouse ? 'warehouse' : 'cashier';

  const [products, setProducts] = useState(() => loadSharedCatalog(FULL_CATALOG_PRODUCTS));
  const [lowStockConfig, setLowStockConfig] = useState(() => loadLowStockConfig());
  const [warehouseMap, setWarehouseMap] = useState({});
  const [promotions, setPromotions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState('');

  const [selectedWinmartCat, setSelectedWinmartCat] = useState('ALL');
  const [quickChip, setQuickChip] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('DEFAULT');
  const [displayLimit, setDisplayLimit] = useState(60);
  const [quickAddCode, setQuickAddCode] = useState('');
  const [posToast, setPosToast] = useState({ type: '', text: '' });

  const [stageProductCode, setStageProductCode] = useState('');

  const [staffModalProduct, setStaffModalProduct] = useState(null);
  const [staffModalMode, setStaffModalMode] = useState('DETAIL');
  const [editTenSP, setEditTenSP] = useState('');
  const [editMaLoai, setEditMaLoai] = useState('');
  const [editMaNCC, setEditMaNCC] = useState('');
  const [editGiaNhap, setEditGiaNhap] = useState('');
  const [editGiaBan, setEditGiaBan] = useState('');
  const [editDonVi, setEditDonVi] = useState('');
  const [editTonKho, setEditTonKho] = useState('');
  const [editHSD, setEditHSD] = useState('2027-01-01');
  const [savingProduct, setSavingProduct] = useState(false);

  const [impMaNCC, setImpMaNCC] = useState('');
  const [impSoLuong, setImpSoLuong] = useState('10');
  const [impDonGia, setImpDonGia] = useState('0');
  const [impHSD, setImpHSD] = useState('');
  const [impTrangThai, setImpTrangThai] = useState('Đã đạt');
  const [importing, setImporting] = useState(false);
  const [stoppingCode, setStoppingCode] = useState('');

  const [sdt, setSdt] = useState('');
  const [customer, setCustomer] = useState(null);
  const [customerMsg, setCustomerMsg] = useState('');
  const [lookingUpCustomer, setLookingUpCustomer] = useState(false);

  const [showMemberModal, setShowMemberModal] = useState(false);
  const [memberTab, setMemberTab] = useState('TIER');
  const [appliedDiscountPct, setAppliedDiscountPct] = useState(5);
  const [earnSpendPerPoint, setEarnSpendPerPoint] = useState(10000);
  const [pointValueVnd, setPointValueVnd] = useState(100);
  const [redeemInputPoints, setRedeemInputPoints] = useState('0');
  const [redeemPointsUsed, setRedeemPointsUsed] = useState(0);
  const [loyaltyLedger, setLoyaltyLedger] = useState([]);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [memberGroupFilter] = useState('ALL');
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [appliedVoucherCode, setAppliedVoucherCode] = useState('');
  const [showQrLookupModal, setShowQrLookupModal] = useState(false);
  const [qrLookupInput, setQrLookupInput] = useState('');
  const [qrLookupError, setQrLookupError] = useState('');

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regSdt, setRegSdt] = useState('');
  const [regTenKH, setRegTenKH] = useState('');
  const [regDiem, setRegDiem] = useState('0');
  const [registering, setRegistering] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt');
  const [vnpaySubOption, setVnpaySubOption] = useState('VNPAY_QR');
  const [pendingVnpaySession, setPendingVnpaySession] = useState(null);
  const [salesChannel, setSalesChannel] = useState('Tại quầy');
  const [deliveryAddress, setDeliveryAddress] = useState('TP. Huế (Giao tận nơi)');
  const [shippingCarrier, setShippingCarrier] = useState('WinMart Express');
  const [deliveryTime, setDeliveryTime] = useState('Giao nhanh 2–4 giờ');
  const [shippingFeeOverride, setShippingFeeOverride] = useState('');
  const [cashReceivedInput, setCashReceivedInput] = useState('');
  const [draftInvoiceSeed, setDraftInvoiceSeed] = useState(() => String(Date.now()).slice(-6));
  const [activeEInvoice, setActiveEInvoice] = useState(null);
  const [activeGrabOrder, setActiveGrabOrder] = useState(null);
  const [checkingOut, setCheckingOut] = useState(false);

  const [showCloseShiftModal, setShowCloseShiftModal] = useState(false);
  const [shiftName, setShiftName] = useState('Ca 1 (06:00 - 14:00)');
  const [openingCash, setOpeningCash] = useState('500000');
  const [actualCash, setActualCash] = useState('');
  const [expectedCashInfo, setExpectedCashInfo] = useState(null);
  const [closingShift, setClosingShift] = useState(false);
  const [shiftHistory, setShiftHistory] = useState(() => loadShiftHistory());
  const [parkedOrders, setParkedOrders] = useState(() => loadParkedOrders());

  const [invoices, setInvoices] = useState([]);
  const [invoiceSectionTab, setInvoiceSectionTab] = useState('INVOICES'); // 'INVOICES' | 'ONLINE_ORDERS' | 'SHIFTS'
  const [invoiceChannelFilter, setInvoiceChannelFilter] = useState('ALL');
  const [invoiceGroupMode, setInvoiceGroupMode] = useState('PAYMENT');
  const [selectedInvoiceGroup, setSelectedInvoiceGroup] = useState('');
  const [invoiceSearch, setInvoiceSearch] = useState('');

  const [opsTick, setOpsTick] = useState(0);
  const [onlineStatusFilter, setOnlineStatusFilter] = useState('ALL');
  const [selectedOnlineCode, setSelectedOnlineCode] = useState('');
  const [onlineActionNote, setOnlineActionNote] = useState('');
  const [onlineSubProposal, setOnlineSubProposal] = useState('');
  const [onlineCarrierInput, setOnlineCarrierInput] = useState('');

  const [cashLedgerEntries, setCashLedgerEntries] = useState(() => loadCashLedgerEntries());
  const [cashEntryType, setCashEntryType] = useState('OUT');
  const [cashEntryAmount, setCashEntryAmount] = useState('');
  const [cashEntryReason, setCashEntryReason] = useState('');

  const showPosToast = (type, text) => {
    setPosToast({ type, text });
  };

  useEffect(() => {
    if (!posToast.text) return undefined;
    const timer = setTimeout(() => setPosToast({ type: '', text: '' }), 3200);
    return () => clearTimeout(timer);
  }, [posToast]);

  const syncProductsState = (nextList, role = actorRole) => {
    const saved = saveSharedCatalog(nextList, role);
    setProducts(saved);
    return saved;
  };

  const loadProducts = async () => {
    setLoadingProducts(true);
    setProductsError('');
    try {
      const [posData, whData, promoData, catData, suppData] = await Promise.all([
        getPosProductsApi().catch(() => []),
        getWarehouseProductsApi().catch(() => []),
        getPromotionsApi().catch(() => []),
        getCategoriesApi().catch(() => []),
        getSuppliersApi().catch(() => []),
      ]);
      const whByCode = {};
      if (Array.isArray(whData)) {
        whData.forEach((item) => {
          const code = String(pick(item, 'MaSP', 'masp') ?? '').trim().toUpperCase();
          if (code) whByCode[code] = item;
        });
      }
      const apiPrimary = Array.isArray(posData) && posData.length > 0 ? posData : whData;
      const merged = syncUnifiedCatalog(apiPrimary, whByCode, 'pos-sync');
      setProducts(merged);
      setWarehouseMap(whByCode);
      setPromotions(Array.isArray(promoData) ? promoData : []);
      setCategories(Array.isArray(catData) ? catData : []);
      setSuppliers(Array.isArray(suppData) ? suppData : []);
    } catch (err) {
      const fallback = loadSharedCatalog(FULL_CATALOG_PRODUCTS);
      setProducts(fallback);
      setProductsError(
        err?.message ||
          'Không thể tải danh sách sản phẩm bán hàng; đang hiển thị catalog đồng bộ nội bộ.'
      );
    } finally {
      setLoadingProducts(false);
    }
  };

  const loadInvoices = async (query = '') => {
    try {
      const data = query.trim()
        ? await searchInvoicesApi(query.trim())
        : await getRecentInvoicesApi();
      const apiList = Array.isArray(data) ? data : [];
      const localList = loadLocalSyncedInvoices().filter((hd) => {
        if (!query.trim()) return true;
        return matchesAccentInsensitive(
          `${hd.MaHD || ''} ${hd.MaKH || ''} ${hd.TenKH || ''}`,
          query.trim()
        );
      });
      setInvoices(mergeSyncedInvoices(apiList, localList));
    } catch {
      setInvoices(loadLocalSyncedInvoices());
    }
  };

  const refreshExpectedCash = async (openModal = false) => {
    if (openModal) {
      setShowCloseShiftModal(true);
      setExpectedCashInfo(null);
    }
    try {
      const info = await getShiftExpectedCashApi(user?.MaNV);
      const localNonCancelled = loadLocalSyncedInvoices().filter((hd) => {
        if (String(hd?.status || '').toLowerCase() === 'cancelled') return false;
        if (/đã hủy|hủy giao dịch/i.test(String(hd?.TrangThaiThanhToan || ''))) return false;
        return Boolean(hd?._localOnly);
      });
      const localCashOrders = localNonCancelled.filter((hd) =>
        String(hd?.HinhThucThanhToan || '').toLowerCase().includes('tiền mặt')
      );
      const localQrOrders = localNonCancelled.filter(
        (hd) => !String(hd?.HinhThucThanhToan || '').toLowerCase().includes('tiền mặt')
      );
      const localExtraCash = localCashOrders.reduce((s, hd) => s + Number(hd.TongTien || 0), 0);
      const localExtraQr = localQrOrders.reduce((s, hd) => s + Number(hd.TongTien || 0), 0);
      const baseCash = Number(info?.TienMatHeThong || 0) + localExtraCash;
      const baseQr = Number(info?.TienChuyenKhoanQR || 0) + localExtraQr;
      const adjusted = info
        ? {
            ...info,
            TienMatHeThong: baseCash,
            SoDonTienMat: Number(info.SoDonTienMat || 0) + localCashOrders.length,
            TienChuyenKhoanQR: baseQr,
            SoDonChuyenKhoanQR: Number(info.SoDonChuyenKhoanQR || 0) + localQrOrders.length,
            TongDoanhThuHeThong: baseCash + baseQr,
          }
        : null;
      setExpectedCashInfo(adjusted);
      if (actualCash === '' && adjusted && adjusted.TienMatHeThong !== undefined) {
        setActualCash(String(Number(adjusted.TienMatHeThong || 0)));
      }
    } catch {
      // bỏ qua
    }
  };

  useEffect(() => {
    loadProducts();
    loadInvoices();
    refreshExpectedCash(false);
    const unsubCatalog = subscribeSharedCatalog((nextList) => setProducts(nextList));
    const unsubLowStock = subscribeLowStockConfig((cfg) => setLowStockConfig(cfg));
    const onOps = () => {
      setOpsTick((t) => t + 1);
      setCashLedgerEntries(loadCashLedgerEntries());
      loadInvoices();
    };
    window.addEventListener(STAFF_OPS_EVENT, onOps);
    window.addEventListener('storage', onOps);
    return () => {
      unsubCatalog();
      unsubLowStock();
      window.removeEventListener(STAFF_OPS_EVENT, onOps);
      window.removeEventListener('storage', onOps);
    };
  }, []);

  useEffect(() => {
    if (!invoiceJump) return;
    if (invoiceJump.tab === 'SHIFTS' || invoiceJump.openCloseShift) {
      setInvoiceSectionTab('SHIFTS');
    } else {
      setInvoiceSectionTab('INVOICES');
    }
    if (invoiceJump.groupMode) setInvoiceGroupMode(invoiceJump.groupMode);
    setSelectedInvoiceGroup(invoiceJump.groupKey || '');
    if (invoiceJump.query !== undefined) {
      setInvoiceSearch(invoiceJump.query);
      loadInvoices(invoiceJump.query);
    }
    if (invoiceJump.openCloseShift) {
      refreshExpectedCash(true);
    }
    document
      .getElementById('pos-invoice-section')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [invoiceJump]);

  const effectiveProducts = useMemo(
    () => (products.length > 0 ? products : FULL_CATALOG_PRODUCTS),
    [products]
  );

  const normalizedProducts = useMemo(() => {
    return effectiveProducts.map((sp) => {
      const maSP = String(pick(sp, 'MaSP', 'masp') ?? '').trim().toUpperCase();
      const tenSP = String(pick(sp, 'TenSP', 'tensp') ?? '');
      const giaBan = Number(pick(sp, 'GiaBan', 'giaban') ?? 0);
      const donVi = String(pick(sp, 'DonVi', 'donvi') ?? 'SP');
      const quyCach = String(pick(sp, 'QuyCach', 'quycach') ?? 'Tiêu chuẩn');
      const packCount = Number(pick(sp, 'PackCount', 'packCount') ?? 1);
      const liquidColor = pick(sp, 'LiquidColor', 'liquidColor') ?? null;
      const moTa = String(pick(sp, 'MoTa', 'mota') ?? '');
      const packageType = String(pick(sp, 'PackageType', 'packageType') ?? 'box');
      const tonKho = Number(pick(sp, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0);
      const hsd = String(pick(sp, 'HSD', 'hsd', 'HanSuDung') ?? '');
      const soNgay = computeRemainingDays(hsd, pick(sp, 'SoNgayConLai', 'songayconlai'));
      const tenLoai = String(pick(sp, 'TenLoai', 'tenloai') ?? '');
      const nhomBaoQuan = String(pick(sp, 'NhomBaoQuan', 'nhombaoquan') ?? '');
      const lowStockThreshold = getLowStockThresholdForProduct(
        { TenLoai: tenLoai, NhomBaoQuan: nhomBaoQuan },
        lowStockConfig
      );

      const rawKmPublic = Number(pick(sp, 'GiaKMCongKhai', 'giakmcongkhai') ?? 0);
      const rawKmMember = Number(pick(sp, 'GiaKMHoiVien', 'giakmhoivien') ?? 0);
      const rawKmBase = Number(pick(sp, 'GiaKM', 'giakm') ?? 0);

      const validKmPublic = rawKmPublic > 0 && rawKmPublic < giaBan ? rawKmPublic : null;
      const validKmMember =
        rawKmMember > 0 && rawKmMember < giaBan
          ? rawKmMember
          : rawKmBase > 0 && rawKmBase < giaBan
          ? rawKmBase
          : null;

      const giaApDung = customer
        ? validKmMember ?? validKmPublic ?? giaBan
        : validKmPublic ?? giaBan;

      const wh = warehouseMap[maSP] || {};
      const giaNhap = Number(pick(sp, 'GiaNhap', 'gianhap') ?? pick(wh, 'GiaNhap', 'gianhap') ?? 0);
      const maLoai = String(pick(sp, 'MaLoai', 'maloai') ?? pick(wh, 'MaLoai', 'maloai') ?? '');
      const maNCC = String(pick(sp, 'MaNCC', 'mancc') ?? pick(wh, 'MaNCC', 'mancc') ?? '');
      const tenNCC = String(pick(sp, 'TenNCC', 'tenncc') ?? pick(wh, 'TenNCC', 'tenncc') ?? 'Đang cập nhật');

      const rawLocalImage =
        pick(sp, 'localImage', 'HinhAnh', 'hinhanh', 'HinhAnhSP', 'imageUrl', 'image') ??
        pick(wh, 'HinhAnh', 'hinhanh', 'HinhAnhSP', 'imageUrl');
      const localImage = resolveMediaSrc(rawLocalImage, 'product');
      const sourceImageUrl = String(pick(sp, 'sourceImageUrl', 'source_image_url') ?? '').trim();
      const sourceUrl = String(pick(sp, 'sourceUrl', 'source_url') ?? '').trim();

      const brandMeta = resolveProductBrandAndBanner({
        ...sp,
        MaNCC: maNCC,
        TenNCC: tenNCC,
        TenLoai: tenLoai,
        TenSP: tenSP,
      });

      const isExpired = Boolean(hsd) && soNgay < 0;
      const isNearDate = !isExpired && Boolean(hsd) && soNgay <= 3;
      const isOutOfStock = tonKho <= 0;
      const isLowStock = !isOutOfStock && tonKho <= lowStockThreshold;
      const canSell = !isExpired && !isOutOfStock && giaBan > 0;
      const pathInfo = findPosPathForCategory(tenLoai);

      const rawRecord = {
        ...sp,
        MaSP: maSP,
        MaVach: String(pick(sp, 'MaVach', 'mavach', 'Barcode', 'barcode') ?? ''),
        TenSP: tenSP,
        TenLoai: tenLoai,
        DonVi: donVi,
        QuyCach: quyCach,
        PackCount: packCount,
        LiquidColor: liquidColor,
        MoTa: moTa,
        PackageType: packageType,
        NhomBaoQuan: nhomBaoQuan,
        GiaBan: giaBan,
        GiaNhap: giaNhap,
        SoLuongTonKho: tonKho,
        HSD: hsd,
        HinhAnh: localImage,
        localImage,
        sourceImageUrl,
        sourceUrl,
      };

      const resolvedImgSrc = getProductImageSrc(rawRecord);

      return {
        raw: rawRecord,
        MaSP: maSP,
        MaVach: String(pick(sp, 'MaVach', 'mavach', 'Barcode', 'barcode') ?? ''),
        TenSP: tenSP,
        HinhAnh: resolvedImgSrc,
        localImage,
        sourceImageUrl,
        sourceUrl,
        BrandId: brandMeta.brandId,
        BrandName: brandMeta.brandName,
        BrandLogo: resolveMediaSrc(brandMeta.brandLogo, 'brand'),
        BannerUrl: resolveMediaSrc(brandMeta.bannerUrl, 'banner'),
        GiaNhap: giaNhap,
        GiaBan: giaBan,
        GiaApDung: giaApDung,
        HasPublicPromo: Boolean(validKmPublic),
        HasMemberOnlyPromo: Boolean(!validKmPublic && validKmMember),
        DonVi: donVi,
        QuyCach: quyCach,
        PackCount: packCount,
        LiquidColor: liquidColor,
        MoTa: moTa,
        PackageType: packageType,
        SoLuongTonKho: tonKho,
        HSD: hsd,
        SoNgayConLai: soNgay,
        MaLoai: maLoai,
        MaNCC: maNCC,
        TenNCC: tenNCC,
        TenLoai: tenLoai,
        NhomBaoQuan: nhomBaoQuan,
        IsExpired: isExpired,
        IsNearDate: isNearDate,
        IsLowStock: isLowStock,
        LowStockThreshold: lowStockThreshold,
        IsOutOfStock: isOutOfStock,
        CanSell: canSell,
        Path: pathInfo,
      };
    });
  }, [effectiveProducts, warehouseMap, customer, lowStockConfig]);

  const activeLevel1 = POS_TREE.find((g) => g.id === level1Id) || null;
  const activeLevel2 = activeLevel1?.children?.find((c) => c.id === level2Id) || null;
  const isSearchActive = Boolean(search.trim());

  const catalogProducts = useMemo(() => {
    const list = normalizedProducts.filter((sp) => {
      if (isSearchActive) {
        const hit = matchesAccentInsensitive(
          `${sp.MaSP} ${sp.MaVach || ''} ${sp.raw?.Barcode || ''} ${sp.TenSP} ${sp.TenLoai} ${sp.NhomBaoQuan} ${sp.BrandId} ${sp.BrandName}`,
          search
        );
        if (!hit) return false;
      } else {
        if (selectedWinmartCat && selectedWinmartCat !== 'ALL') {
          const catObj = WINMART_CATEGORIES.find((c) => c.id === selectedWinmartCat);
          if (catObj?.kind === 'promo') {
            if (!(sp.HasPublicPromo || sp.HasMemberOnlyPromo)) return false;
          } else if (catObj?.kind === 'member') {
            if (!(sp.HasMemberOnlyPromo || sp.HasPublicPromo)) return false;
          } else if (catObj?.name) {
            if (
              sp.TenLoai !== catObj.name &&
              !matchesAccentInsensitive(sp.TenLoai, catObj.name)
            ) {
              return false;
            }
          }
        } else if (activeLevel2) {
          if (!matchesChildFilter(activeLevel2, sp)) return false;
        } else if (activeLevel1) {
          const children = Array.isArray(activeLevel1.children) ? activeLevel1.children : [];
          if (children.length > 0 && !children.some((c) => matchesChildFilter(c, sp))) {
            return false;
          }
        }
      }
      if (quickChip === 'PROMO' && !(sp.HasPublicPromo || sp.HasMemberOnlyPromo)) return false;
      if (quickChip === 'NEAR_DATE' && !sp.IsNearDate && !sp.IsExpired) return false;
      if (quickChip === 'LOW_STOCK' && sp.SoLuongTonKho > sp.LowStockThreshold) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'PRICE_ASC') return a.GiaApDung - b.GiaApDung;
      if (sortOrder === 'PRICE_DESC') return b.GiaApDung - a.GiaApDung;
      if (sortOrder === 'NAME_ASC') return a.TenSP.localeCompare(b.TenSP, 'vi');
      if (a.CanSell !== b.CanSell) return a.CanSell ? -1 : 1;
      return a.MaSP.localeCompare(b.MaSP, 'vi', { numeric: true });
    });
  }, [
    normalizedProducts,
    isSearchActive,
    search,
    selectedWinmartCat,
    activeLevel2,
    activeLevel1,
    quickChip,
    sortOrder,
  ]);

  const activeStageProduct = useMemo(() => {
    if (stageProductCode) {
      const found =
        catalogProducts.find((p) => p.MaSP === stageProductCode) ||
        normalizedProducts.find((p) => p.MaSP === stageProductCode);
      if (found) return found;
    }
    return catalogProducts[0] || normalizedProducts[0] || null;
  }, [stageProductCode, catalogProducts, normalizedProducts]);

  const staffMetrics = useMemo(() => {
    const totalProducts = normalizedProducts.length;
    const lowStockCount = normalizedProducts.filter((sp) => sp.SoLuongTonKho <= sp.LowStockThreshold).length;
    const nearExpiryCount = normalizedProducts.filter((sp) => sp.IsNearDate || sp.IsExpired).length;
    const promoProductCount = normalizedProducts.filter(
      (sp) => sp.HasPublicPromo || sp.HasMemberOnlyPromo
    ).length;
    const activePromoCount = promotions.filter(isPromotionActive).length;
    return { totalProducts, lowStockCount, nearExpiryCount, promoProductCount, activePromoCount };
  }, [normalizedProducts, promotions]);

  const openStaffModal = (sp, mode = 'DETAIL') => {
    setStaffModalProduct(sp);
    setStaffModalMode(mode);
    setEditTenSP(sp.TenSP || '');
    setEditMaLoai(sp.MaLoai || String(pick(categories[0], 'MaLoai', 'maloai') ?? ''));
    setEditMaNCC(sp.MaNCC || String(pick(suppliers[0], 'MaNCC', 'mancc') ?? ''));
    setEditGiaNhap(String(sp.GiaNhap || 0));
    setEditGiaBan(String(sp.GiaBan || 0));
    setEditDonVi(sp.DonVi || 'SP');
    setEditTonKho(String(sp.SoLuongTonKho ?? 0));
    setEditHSD(formatDateInput(sp.HSD));

    setImpMaNCC(sp.MaNCC || String(pick(suppliers[0], 'MaNCC', 'mancc') ?? ''));
    setImpSoLuong('10');
    setImpDonGia(String(sp.GiaNhap || 0));
    setImpHSD(formatDateInput(sp.HSD));
    setImpTrangThai('Đã đạt');
  };

  const resolveProductMeta = (sp) => {
    const fallbackLoai =
      sp.MaLoai ||
      String(
        pick(
          categories.find((c) => pick(c, 'TenLoai', 'tenloai') === sp.TenLoai) || categories[0],
          'MaLoai',
          'maloai'
        ) ?? ''
      );
    const fallbackNCC = sp.MaNCC || String(pick(suppliers[0], 'MaNCC', 'mancc') ?? '');
    return { fallbackLoai, fallbackNCC };
  };

  const handleSaveQuickEdit = async (e) => {
    e.preventDefault();
    if (!staffModalProduct || savingProduct) return;
    if (!canEditProduct) {
      alert('Chỉ Cửa hàng trưởng mới có quyền chỉnh sửa giá bán và thông tin sản phẩm.');
      return;
    }
    const gNhap = Number(editGiaNhap);
    const gBan = Number(editGiaBan);
    const ton = Number(editTonKho);
    if (!Number.isFinite(gBan) || gBan <= 0) {
      alert('Giá bán phải lớn hơn 0đ.');
      return;
    }
    if (!Number.isFinite(gNhap) || gNhap < 0 || gBan < gNhap) {
      alert('Giá bán không được nhỏ hơn giá nhập.');
      return;
    }
    if (!Number.isFinite(ton) || ton < 0) {
      alert('Số lượng tồn kho không hợp lệ.');
      return;
    }
    const { fallbackLoai, fallbackNCC } = resolveProductMeta(staffModalProduct);
    setSavingProduct(true);
    try {
      const payload = {
        TenSP: editTenSP.trim(),
        MaLoai: editMaLoai || fallbackLoai,
        MaNCC: editMaNCC || fallbackNCC,
        HSD: editHSD,
        GiaNhap: gNhap,
        GiaBan: gBan,
        DonVi: editDonVi.trim() || staffModalProduct.DonVi || 'SP',
        SoLuongTonKho: ton,
      };
      const nextList = effectiveProducts.map((p) =>
        String(pick(p, 'MaSP', 'masp') ?? '') === staffModalProduct.MaSP
          ? {
              ...p,
              ...payload,
              SoLuongTon: ton,
              LocalOverride: true,
              UpdatedAt: Date.now(),
            }
          : p
      );
      syncProductsState(nextList, actorRole);
      if (ton !== staffModalProduct.SoLuongTonKho) {
        recordDirectStockDelta({
          product: staffModalProduct,
          qtyBefore: staffModalProduct.SoLuongTonKho,
          qtyAfter: ton,
          movementType: 'ADJUSTMENT',
          reason: 'Điều chỉnh tồn kho nhanh từ POS',
          actor: user,
        });
      }
      try {
        await updateProductApi(staffModalProduct.MaSP, payload);
      } catch (apiErr) {
        if (!/(404|không tìm thấy)/i.test(String(apiErr?.message || '')) && /^SP\d+$/i.test(staffModalProduct.MaSP)) {
          throw apiErr;
        }
      }
      showPosToast('success', `Đã cập nhật sản phẩm ${staffModalProduct.MaSP} và đồng bộ toàn hệ thống.`);
      setStaffModalProduct(null);
    } catch (err) {
      alert('Lỗi cập nhật sản phẩm: ' + err.message);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickImport = async (e) => {
    e.preventDefault();
    if (!staffModalProduct || importing) return;
    if (!isManager) {
      alert('Chỉ Cửa hàng trưởng mới có quyền lập phiếu nhập kho.');
      return;
    }
    const qty = Number(impSoLuong);
    const price = Number(impDonGia);
    if (!impMaNCC || !Number.isFinite(qty) || qty <= 0) {
      alert('Vui lòng chọn nhà cung cấp và số lượng nhập lớn hơn 0.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      alert('Đơn giá nhập không hợp lệ.');
      return;
    }
    if (impTrangThai !== 'Lỗi đổi trả' && price > staffModalProduct.GiaBan) {
      alert(
        `Đơn giá nhập (${price.toLocaleString()}đ) không được lớn hơn giá bán (${staffModalProduct.GiaBan.toLocaleString()}đ).`
      );
      return;
    }
    setImporting(true);
    try {
      const res = await importWarehouseApi({
        MaNCC: impMaNCC,
        MaSP: staffModalProduct.MaSP,
        SoLuongNhap: qty,
        DonGiaNhap: price,
        TrangThaiKiemTra: impTrangThai,
        HSD: impHSD || null,
      });
      const nextList = effectiveProducts.map((p) =>
        String(pick(p, 'MaSP', 'masp') ?? '') === staffModalProduct.MaSP
          ? {
              ...p,
              SoLuongTonKho: Number(p.SoLuongTonKho || 0) + qty,
              GiaNhap: price,
              HSD: impHSD || p.HSD,
              UpdatedAt: Date.now(),
            }
          : p
      );
      if (impTrangThai !== 'Lỗi đổi trả') {
        applyStockMovementToLedger({
          product: staffModalProduct,
          movementType: 'IMPORT',
          rawQty: qty,
          expiresAt: impHSD || staffModalProduct.HSD,
          locationFrom: impMaNCC,
          locationTo: 'Kho lưu trữ (Kho sau)',
          reason: `Nhập kho nhanh từ POS (${impTrangThai})`,
          refCode: res?.MaPhieu || '',
          actor: user,
        });
      }
      syncProductsState(nextList, 'manager');
      alert(res.message || `Đã nhập thêm ${qty} ${staffModalProduct.DonVi} cho ${staffModalProduct.MaSP}.`);
      setStaffModalProduct(null);
      await loadProducts();
    } catch (err) {
      alert('Lỗi nhập kho: ' + err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleQuickStopSelling = async (sp) => {
    if (!isManager) {
      alert('Chỉ Cửa hàng trưởng mới có quyền ngừng bán sản phẩm.');
      return;
    }
    if (sp.SoLuongTonKho <= 0) {
      alert(`Sản phẩm ${sp.MaSP} hiện đang có tồn kho 0 (đã ngừng bán).`);
      return;
    }
    if (
      !window.confirm(
        `Xác nhận ngừng bán sản phẩm ${sp.MaSP} - ${sp.TenSP}? Hệ thống sẽ đặt tồn kho bán hàng về 0.`
      )
    ) {
      return;
    }
    const { fallbackLoai, fallbackNCC } = resolveProductMeta(sp);
    setStoppingCode(sp.MaSP);
    try {
      const payload = {
        TenSP: sp.TenSP,
        MaLoai: fallbackLoai,
        MaNCC: fallbackNCC,
        HSD: formatDateInput(sp.HSD),
        GiaNhap: sp.GiaNhap,
        GiaBan: sp.GiaBan,
        DonVi: sp.DonVi || 'SP',
        SoLuongTonKho: 0,
      };
      await updateProductApi(sp.MaSP, payload);
      recordDirectStockDelta({
        product: sp,
        qtyBefore: sp.SoLuongTonKho,
        qtyAfter: 0,
        movementType: 'DISPOSE',
        reason: 'Ngừng bán sản phẩm tại quầy POS (tồn về 0)',
        actor: user,
      });
      const nextList = effectiveProducts.map((p) =>
        String(pick(p, 'MaSP', 'masp') ?? '') === sp.MaSP
          ? { ...p, ...payload, UpdatedAt: Date.now() }
          : p
      );
      syncProductsState(nextList, 'manager');
      alert(`Đã ngừng bán ${sp.MaSP} - ${sp.TenSP} (tồn kho = 0).`);
      if (staffModalProduct?.MaSP === sp.MaSP) setStaffModalProduct(null);
      await loadProducts();
    } catch (err) {
      alert('Lỗi ngừng bán sản phẩm: ' + err.message);
    } finally {
      setStoppingCode('');
    }
  };

  const handleAddToCart = (sp, qtyOverride = 1) => {
    if (!sp) return;
    if (!sp.CanSell) {
      const msg =
        sp.GiaBan <= 0
          ? `Sản phẩm ${sp.TenSP} chưa có giá bán, vui lòng cập nhật giá trước khi bán.`
          : sp.IsExpired
          ? `Sản phẩm ${sp.TenSP} đã hết hạn sử dụng, không thể bán.`
          : `Sản phẩm ${sp.TenSP} (${sp.MaSP}) đã hết tồn kho.`;
      showPosToast('error', msg);
      return;
    }
    const addQty = Math.max(1, Math.floor(Number(qtyOverride) || 1));
    const existing = cart.find((item) => item.MaSP === sp.MaSP);
    const currentInCart = getCartItemQty(existing);

    if (currentInCart + addQty > sp.SoLuongTonKho) {
      showPosToast(
        'error',
        `Số lượng vượt tồn kho (${sp.SoLuongTonKho} ${sp.DonVi}). Hiện hóa đơn đang có ${currentInCart}.`
      );
      return;
    }

    if (existing) {
      setCart(
        cart.map((item) =>
          item.MaSP === sp.MaSP
            ? {
                ...item,
                SoLuong: currentInCart + addQty,
                qty: currentInCart + addQty,
                DonGia: sp.GiaApDung,
                GiaBan: sp.GiaBan,
                MaxTonKho: sp.SoLuongTonKho,
                HinhAnh: sp.HinhAnh || item.HinhAnh,
                localImage: sp.localImage || item.localImage,
                sourceImageUrl: sp.sourceImageUrl || item.sourceImageUrl,
              }
            : item
        )
      );
      showPosToast(
        'success',
        sp.IsNearDate
          ? `Đã tăng SL ${sp.TenSP} lên ${currentInCart + addQty} (Lưu ý: hàng cận date còn ${sp.SoNgayConLai} ngày).`
          : `Đã tăng SL ${sp.TenSP} lên ${currentInCart + addQty}.`
      );
    } else {
      setCart([
        ...cart,
        {
          MaSP: sp.MaSP,
          TenSP: sp.TenSP,
          HinhAnh: sp.HinhAnh,
          localImage: sp.localImage,
          sourceImageUrl: sp.sourceImageUrl,
          DonGia: sp.GiaApDung,
          GiaBan: sp.GiaBan,
          GiaGoc: sp.GiaBan,
          DonVi: sp.DonVi,
          SoLuong: addQty,
          qty: addQty,
          MaxTonKho: sp.SoLuongTonKho,
        },
      ]);
      showPosToast(
        'success',
        sp.IsNearDate
          ? `Đã thêm ${sp.TenSP} (${sp.MaSP}) — Lưu ý cận date (${sp.SoNgayConLai} ngày).`
          : `Đã thêm ${sp.TenSP} (${sp.MaSP}) vào hóa đơn.`
      );
    }
  };

  const handleParkCurrentOrder = () => {
    if (cart.length === 0) {
      showPosToast('error', 'Giỏ hàng đang trống, không thể lưu tạm.');
      return;
    }
    const parked = {
      id: `TAM-${String(Date.now()).slice(-5)}`,
      createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      cart,
      customer,
      sdt,
      salesChannel,
      paymentMethod,
      total: tongThanhToan,
      itemCount: totalCartItems,
    };
    const next = [parked, ...parkedOrders].slice(0, 12);
    setParkedOrders(next);
    saveParkedOrders(next);
    setCart([]);
    setCustomer(null);
    setSdt('');
    setRedeemPointsUsed(0);
    setRedeemInputPoints('0');
    setDraftInvoiceSeed(String(Date.now()).slice(-6));
    showPosToast('success', `Đã lưu tạm đơn #${parked.id} (${parked.itemCount} món).`);
  };

  const handleResumeParkedOrder = (parkedId) => {
    const target = parkedOrders.find((p) => p.id === parkedId);
    if (!target) return;
    if (cart.length > 0 && !window.confirm('Đơn hiện tại chưa thanh toán sẽ được thay bằng đơn lưu tạm này. Tiếp tục?')) {
      return;
    }
    setCart(Array.isArray(target.cart) ? target.cart : []);
    setCustomer(target.customer || null);
    setSdt(target.sdt || '');
    if (target.salesChannel) setSalesChannel(target.salesChannel);
    if (target.paymentMethod) setPaymentMethod(target.paymentMethod);
    const remaining = parkedOrders.filter((p) => p.id !== parkedId);
    setParkedOrders(remaining);
    saveParkedOrders(remaining);
    showPosToast('success', `Đã khôi phục đơn lưu tạm #${target.id}.`);
  };

  const handleDeleteParkedOrder = (parkedId) => {
    const remaining = parkedOrders.filter((p) => p.id !== parkedId);
    setParkedOrders(remaining);
    saveParkedOrders(remaining);
  };

  const handleClearCurrentCart = () => {
    if (cart.length === 0) return;
    setCart([]);
    setCustomer(null);
    setSdt('');
    setRedeemPointsUsed(0);
    setRedeemInputPoints('0');
    setCashReceivedInput('');
    showPosToast('success', 'Đã hủy giỏ hàng hiện tại.');
  };

  const handleQuickAddByCode = (e) => {
    e.preventDefault();
    const raw = quickAddCode.trim();
    if (!raw) {
      showPosToast('error', 'Vui lòng nhập mã SP hoặc tên sản phẩm để thêm nhanh.');
      return;
    }
    const upper = raw.toUpperCase();
    const foundExact = normalizedProducts.find(
      (p) =>
        p.MaSP === upper ||
        String(p.MaVach || p.raw?.MaVach || p.raw?.Barcode || '').trim().toUpperCase() === upper
    );
    const foundPrefix =
      foundExact ||
      normalizedProducts.find(
        (p) => p.MaSP.startsWith(upper) || matchesAccentInsensitive(p.TenSP, raw)
      );
    if (!foundPrefix) {
      showPosToast('error', `Không tìm thấy sản phẩm khớp mã/tên "${raw}".`);
      return;
    }
    setStageProductCode(foundPrefix.MaSP);
    handleAddToCart(foundPrefix, 1);
    if (foundPrefix.CanSell) setQuickAddCode('');
  };

  const handleUpdateCartQty = (maSP, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.MaSP !== maSP) return item;
          const next = getCartItemQty(item) + delta;
          if (next <= 0) return null;
          const latestProd = normalizedProducts.find((p) => p.MaSP === maSP);
          const maxStock = Number(latestProd?.SoLuongTonKho ?? item.MaxTonKho ?? 9999);
          if (next > maxStock) {
            showPosToast('error', `Tồn kho tối đa của ${item.TenSP} là ${maxStock}.`);
            return item;
          }
          return { ...item, SoLuong: next, qty: next, MaxTonKho: maxStock };
        })
        .filter(Boolean)
    );
  };

  const handleRemoveFromCart = (maSP) => {
    setCart((prev) => prev.filter((item) => item.MaSP !== maSP));
  };

  useEffect(() => {
    if (normalizedProducts.length === 0 || cart.length === 0) return;
    const mapByCode = {};
    normalizedProducts.forEach((p) => {
      mapByCode[p.MaSP] = p;
    });
    let changed = false;
    const synced = cart
      .map((item) => {
        const latest = mapByCode[item.MaSP];
        if (!latest) return item;
        const currentQty = getCartItemQty(item);
        const currentPrice = getCartItemPrice(item);
        if (latest.SoLuongTonKho <= 0) {
          if (item.SoLuong === undefined || item.qty === undefined) changed = true;
          return {
            ...item,
            SoLuong: currentQty,
            qty: currentQty,
            HinhAnh: latest.HinhAnh,
            localImage: latest.localImage || item.localImage,
            sourceImageUrl: latest.sourceImageUrl || item.sourceImageUrl,
          };
        }
        const clampedQty = Math.min(Math.max(1, currentQty), latest.SoLuongTonKho);
        if (
          latest.GiaApDung !== currentPrice ||
          latest.SoLuongTonKho !== item.MaxTonKho ||
          clampedQty !== currentQty ||
          item.SoLuong === undefined ||
          item.qty === undefined ||
          latest.HinhAnh !== item.HinhAnh ||
          (latest.sourceImageUrl && latest.sourceImageUrl !== item.sourceImageUrl)
        ) {
          changed = true;
          if (clampedQty <= 0) return null;
          return {
            ...item,
            SoLuong: clampedQty,
            qty: clampedQty,
            DonGia: latest.GiaApDung,
            GiaBan: latest.GiaBan,
            GiaGoc: latest.GiaBan,
            MaxTonKho: latest.SoLuongTonKho,
            HinhAnh: latest.HinhAnh,
            localImage: latest.localImage || item.localImage,
            sourceImageUrl: latest.sourceImageUrl || item.sourceImageUrl,
          };
        }
        return item;
      })
      .filter(Boolean);
    if (changed) setCart(synced);
  }, [normalizedProducts, cart, setCart]);

  const totalCartItems = cart.reduce((sum, item) => sum + getCartItemQty(item), 0);
  const tamTinh = cart.reduce((sum, item) => sum + getCartItemPrice(item) * getCartItemQty(item), 0);
  const smartPromoEval = useMemo(
    () =>
      evaluateSmartPromotionsForCart({
        cart,
        smartPromos: loadSmartPromotions(),
        customer,
        voucherCode: appliedVoucherCode,
      }),
    [cart, customer, appliedVoucherCode]
  );
  const smartPromoDiscountVnd = smartPromoEval.totalPromoSavingsVnd || 0;
  const customerPoints = Number(pick(customer, 'DiemTichLuy', 'diemtichluy') ?? 0);
  const customerTier = customer ? resolveMemberTier(customerPoints, 0) : null;
  const effectiveDiscountPct = customer ? Math.max(0, Number(appliedDiscountPct) || 0) : 0;
  const giamGiaTheoHang = customer ? Math.round((tamTinh * effectiveDiscountPct) / 100) : 0;
  const baseDiscountBeforePoints = Math.min(tamTinh, giamGiaTheoHang + smartPromoDiscountVnd);
  const maxRedeemPointsPos = customer
    ? Math.min(
        customerPoints,
        Math.floor(Math.max(0, tamTinh - baseDiscountBeforePoints) / Math.max(1, Number(pointValueVnd) || 100))
      )
    : 0;
  const safeRedeemPointsUsed = customer
    ? Math.min(maxRedeemPointsPos, Math.max(0, Number(redeemPointsUsed) || 0))
    : 0;
  const giamGiaDoiDiem = customer
    ? Math.min(
        Math.max(0, tamTinh - baseDiscountBeforePoints),
        safeRedeemPointsUsed * Math.max(1, Number(pointValueVnd) || 100)
      )
    : 0;
  const giamGiaHoiVien = Math.min(tamTinh, baseDiscountBeforePoints + giamGiaDoiDiem);
  const subtotalAfterDiscount = Math.max(0, tamTinh - giamGiaHoiVien);
  const autoShippingFee =
    salesChannel === 'Online' && shippingCarrier !== 'Khách tự nhận'
      ? subtotalAfterDiscount >= 300000 || subtotalAfterDiscount === 0
        ? 0
        : 25000
      : 0;
  const phiVanChuyen =
    salesChannel === 'Online'
      ? shippingFeeOverride !== ''
        ? Math.max(0, Number(shippingFeeOverride) || 0)
        : autoShippingFee
      : 0;
  const tongThanhToan = subtotalAfterDiscount + phiVanChuyen;
  const estimatedEarnedPoints = Math.floor(
    subtotalAfterDiscount / Math.max(1000, Number(earnSpendPerPoint) || 10000)
  );
  const memberFrequentItems = useMemo(() => {
    if (!customer) return [];
    const khCode = String(pick(customer, 'MaKH', 'makh') ?? '').trim();
    const khInvoices = invoices.filter((hd) => String(pick(hd, 'MaKH', 'makh') ?? '').trim() === khCode);
    const freqMap = new Map();
    khInvoices.forEach((hd) => {
      const items = Array.isArray(hd?.items) ? hd.items : [];
      items.forEach((it) => {
        const code = String(pick(it, 'MaSP', 'masp') ?? '').trim().toUpperCase();
        if (!code) return;
        freqMap.set(code, (freqMap.get(code) || 0) + Number(pick(it, 'SoLuong', 'soluong') || 1));
      });
    });
    const matched = [...freqMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([code]) => normalizedProducts.find((p) => p.MaSP === code))
      .filter((p) => p && p.CanSell)
      .slice(0, 3);
    if (matched.length >= 2) return matched;
    const staples = normalizedProducts
      .filter((p) => p.CanSell && (p.HasMemberOnlyPromo || p.HasPublicPromo || /meatdeli|wineco|vinamilk/i.test(p.TenSP)))
      .slice(0, 3);
    return [...matched, ...staples.filter((s) => !matched.some((m) => m.MaSP === s.MaSP))].slice(0, 3);
  }, [customer, invoices, normalizedProducts]);
  const afterOrderPoints = customer
    ? Math.max(0, customerPoints - safeRedeemPointsUsed + estimatedEarnedPoints)
    : 0;
  const cashReceivedNum = cashReceivedInput !== '' ? Math.max(0, Number(cashReceivedInput) || 0) : tongThanhToan;
  const cashChangeAmount = Math.max(0, cashReceivedNum - tongThanhToan);
  const cashShortAmount = Math.max(0, tongThanhToan - cashReceivedNum);
  const paymentStatusLabel = paymentMethod === 'Tiền mặt' ? 'Đã thanh toán' : 'Chờ đối soát QR / CK';
  const currentShiftLabel = user?.current_shift?.MaCa
    ? `${user.current_shift.MaCa}${user.current_shift.TenCa ? ` (${user.current_shift.TenCa})` : ''}`
    : 'Ca hiện tại (Mặc định)';
  const draftInvoiceCode = `HD${draftInvoiceSeed}`;

  const customerSummaries = useMemo(() => {
    const map = {};
    invoices.forEach((hd) => {
      const paySt = String(pick(hd, 'TrangThaiThanhToan', 'trangthaithanhtoan', 'status') ?? '').toLowerCase();
      if (paySt.includes('hủy') || paySt === 'cancelled') return;
      const maKH = String(pick(hd, 'MaKH', 'makh') ?? '').trim();
      const key = maKH || 'KHACH_LE';
      const ten = maKH
        ? String(pick(hd, 'TenKH', 'tenkh') ?? `Hội viên ${maKH}`)
        : 'Khách lẻ';
      if (!map[key]) {
        map[key] = {
          key,
          maKH,
          name: ten,
          phone: maKH || '-',
          orderCount: 0,
          totalSpend: 0,
          isMember: Boolean(maKH),
          points: 0,
        };
      }
      map[key].orderCount += 1;
      map[key].totalSpend += Number(pick(hd, 'TongTien', 'tongtien') ?? 0);
    });

    if (customer) {
      const cCode = String(pick(customer, 'MaKH', 'makh') ?? '').trim();
      const cName = String(pick(customer, 'TenKH', 'tenkh') ?? cCode);
      const cPhone = String(pick(customer, 'SDT', 'sdt') ?? cCode);
      const cPts = Number(pick(customer, 'DiemTichLuy', 'diemtichluy') ?? 0);
      if (cCode) {
        if (!map[cCode]) {
          map[cCode] = {
            key: cCode,
            maKH: cCode,
            name: cName,
            phone: cPhone,
            orderCount: 0,
            totalSpend: 0,
            isMember: true,
            points: cPts,
          };
        } else {
          map[cCode].name = cName;
          map[cCode].phone = cPhone;
          map[cCode].points = cPts;
        }
      }
    }

    return Object.values(map)
      .map((row) => ({
        ...row,
        tier: row.isMember ? resolveMemberTier(row.points, row.totalSpend) : null,
        group: !row.isMember
          ? 'GUEST'
          : row.points >= 500 || row.totalSpend >= 10000000
          ? 'VIP'
          : 'REGULAR',
      }))
      .sort((a, b) => b.totalSpend - a.totalSpend);
  }, [invoices, customer]);

  const filteredCustomerSummaries = useMemo(() => {
    return customerSummaries.filter((row) => {
      if (memberGroupFilter === 'VIP' && row.group !== 'VIP') return false;
      if (memberGroupFilter === 'REGULAR' && row.group !== 'REGULAR') return false;
      if (memberGroupFilter === 'GUEST' && row.group !== 'GUEST') return false;
      if (memberSearchQuery.trim()) {
        return matchesAccentInsensitive(`${row.name} ${row.phone} ${row.maKH}`, memberSearchQuery);
      }
      return true;
    });
  }, [customerSummaries, memberGroupFilter, memberSearchQuery]);

  const lookupAndSelectCustomer = async (phoneOrCode) => {
    const cleanPhone = String(phoneOrCode || '').trim();
    if (!cleanPhone) return null;
    setLookingUpCustomer(true);
    setCustomerMsg('');
    try {
      const kh = await getCustomerByPhoneApi(cleanPhone);
      setCustomer(kh);
      setSdt(cleanPhone);
      setAppliedDiscountPct(5);
      setRedeemPointsUsed(0);
      setRedeemInputPoints('0');
      setCustomerMsg('');
      return kh;
    } catch (err) {
      setCustomer(null);
      setCustomerMsg(err.message || 'Không tìm thấy hội viên.');
      return null;
    } finally {
      setLookingUpCustomer(false);
    }
  };

  const handleLookupCustomer = async (e) => {
    e.preventDefault();
    await lookupAndSelectCustomer(sdt);
  };

  const openRegisterModal = () => {
    setRegSdt(sdt.trim());
    setRegTenKH('');
    setRegDiem('0');
    setShowRegisterModal(true);
  };

  const handleRegisterCustomer = async (e) => {
    e.preventDefault();
    if (registering) return;
    const cleanPhone = regSdt.trim();
    const cleanName = regTenKH.trim();
    if (!cleanPhone || !cleanName) {
      alert('Vui lòng nhập số điện thoại và họ tên khách hàng.');
      return;
    }
    setRegistering(true);
    try {
      const created = await registerCustomerApi({
        MaKH: cleanPhone,
        SDT: cleanPhone,
        TenKH: cleanName,
        DiemTichLuy: Math.max(0, Number(regDiem) || 0),
        MaNV: user?.MaNV || null,
      });
      setCustomer(created);
      setSdt(cleanPhone);
      setCustomerMsg('');
      setShowRegisterModal(false);
      alert(`Đã đăng ký hội viên ${created.TenKH} (${created.MaKH}).`);
    } catch (err) {
      alert('Không thể đăng ký hội viên: ' + err.message);
    } finally {
      setRegistering(false);
    }
  };

  const handleOpenInvoiceDetail = async (hd) => {
    const code = String(pick(hd, 'MaHD', 'mahd') ?? '').trim();
    if (!code) return;
    const cached = getCachedEInvoiceMeta(code);
    try {
      const detail = await getInvoiceDetailApi(code);
      setActiveEInvoice({
        ...(cached || {}),
        ...hd,
        ...detail,
        items: Array.isArray(detail?.items) && detail.items.length > 0 ? detail.items : cached?.items || [],
      });
    } catch {
      setActiveEInvoice({
        ...hd,
        ...(cached || {}),
      });
    }
  };

  const executePosCheckoutCommit = async ({
    overrideOrderCode = '',
    resolvedMethodLabel = paymentMethod,
    bankName = '',
    transferContent = '',
    trangThaiThanhToan = 'Đã thanh toán',
  } = {}) => {
    const usedPoints = safeRedeemPointsUsed;
    const pointsDiscountVnd = giamGiaDoiDiem;
    const cartSnapshot = cart.map((item) => ({
      MaSP: item.MaSP,
      TenSP: item.TenSP,
      DonVi: item.DonVi || 'SP',
      SoLuong: getCartItemQty(item),
      DonGia: getCartItemPrice(item),
      ThanhTien: getCartItemPrice(item) * getCartItemQty(item),
    }));
    const finalOrderCode = overrideOrderCode || draftInvoiceCode;

    setCheckingOut(true);
    try {
      let res = null;
      let isLocalOnly = false;
      try {
        res = await checkoutApi({
          MaHD: finalOrderCode,
          MaNV: user.MaNV,
          MaCa: user?.current_shift?.MaCa || null,
          MaChongTrung: `POS-${finalOrderCode}`,
          MaKH: customer ? customer.MaKH : null,
          TenKH: customer ? pick(customer, 'TenKH', 'tenkh') : undefined,
          SDT: customer ? pick(customer, 'SDT', 'sdt') : undefined,
          HinhThucThanhToan: resolvedMethodLabel,
          TongTien: tongThanhToan,
          SoTienGiamGia: giamGiaHoiVien,
          DiemSuDung: usedPoints,
          TienGiamTuDiem: pointsDiscountVnd,
          DiemCong: customer ? estimatedEarnedPoints : 0,
          KenhBanHang: salesChannel,
          DiaChiGiaoHang: salesChannel === 'Online' ? deliveryAddress.trim() : null,
          DonViVanChuyen: salesChannel === 'Online' ? shippingCarrier : 'Nhận trực tiếp tại quầy',
          ThoiGianGiaoHang: salesChannel === 'Online' ? deliveryTime : 'Ngay tại quầy',
          TrangThaiThanhToan: trangThaiThanhToan,
          BankName: bankName || undefined,
          TransferContent: transferContent || `WINMART ${finalOrderCode}`,
          items: cartSnapshot.map((item) => ({
            MaSP: item.MaSP,
            TenSP: item.TenSP,
            DonVi: item.DonVi,
            SoLuong: item.SoLuong,
            DonGia: item.DonGia,
          })),
        });
      } catch (apiErr) {
        const errText = String(apiErr?.message || '');
        const errStatus = Number(apiErr?.status || 0);
        const isCatalogFallback =
          !errStatus ||
          errStatus >= 500 ||
          ((errStatus === 400 || errStatus === 404) && /sản phẩm .* không tồn tại/i.test(errText)) ||
          /kết nối|failed to fetch|network|phản hồi quá lâu|timeout|lỗi máy chủ|502|503|504/i.test(errText);
        if (!isCatalogFallback) throw apiErr;
        isLocalOnly = true;
        res = {
          MaHD: finalOrderCode,
          NgayTao: new Date().toISOString(),
          TenNhanVien: user?.HoTen || user?.TenNhanVien || user.MaNV,
          TrangThaiThanhToan: trangThaiThanhToan,
          DiemSuDung: usedPoints,
          TienGiamTuDiem: pointsDiscountVnd,
          DiemCong: customer ? estimatedEarnedPoints : 0,
          DiemConLai: customer ? Math.max(0, customerPoints - usedPoints + estimatedEarnedPoints) : 0,
        };
      }

      const eInvoiceObj = {
        MaHD: res?.MaHD || finalOrderCode,
        NgayTao: res?.NgayTao || new Date().toISOString(),
        MaNV: user.MaNV,
        MaCa: res?.MaCa || user?.current_shift?.MaCa || 'CA01',
        TenNhanVien: res?.TenNhanVien || user?.HoTen || user?.TenNhanVien || user.MaNV,
        MaKH: customer ? customer.MaKH : null,
        TenKH: customer ? pick(customer, 'TenKH', 'tenkh') : null,
        HinhThucThanhToan: resolvedMethodLabel,
        KenhBanHang: res?.KenhBanHang || salesChannel,
        DiaChiGiaoHang: res?.DiaChiGiaoHang || (salesChannel === 'Online' ? deliveryAddress.trim() : ''),
        DonViVanChuyen: res?.DonViVanChuyen || (salesChannel === 'Online' ? shippingCarrier : 'Nhận tại quầy'),
        ThoiGianGiaoHang: res?.ThoiGianGiaoHang || (salesChannel === 'Online' ? deliveryTime : 'Ngay tại quầy'),
        TrangThaiThanhToan: res?.TrangThaiThanhToan || trangThaiThanhToan,
        TamTinh: tamTinh,
        PhiVanChuyen: phiVanChuyen,
        TongTien: tongThanhToan,
        TienKhachDua: resolvedMethodLabel === 'Tiền mặt' ? cashReceivedNum : 0,
        TienThoiLai: resolvedMethodLabel === 'Tiền mặt' ? cashChangeAmount : 0,
        SoTienGiamGia: giamGiaHoiVien,
        DiemTruoc: customer ? customerPoints : 0,
        DiemSuDung: res?.DiemSuDung ?? usedPoints,
        TienGiamTuDiem: res?.TienGiamTuDiem ?? pointsDiscountVnd,
        DiemCong: res?.DiemCong ?? (customer ? estimatedEarnedPoints : 0),
        DiemConLai: res?.DiemConLai ?? (customer ? Math.max(0, customerPoints - usedPoints + estimatedEarnedPoints) : 0),
        items: res?.items || cartSnapshot,
        QRUrl: res?.QRUrl || null,
        BankInfo: res?.BankInfo || (bankName ? { BankName: bankName, Content: transferContent || `WINMART ${finalOrderCode}` } : null),
        _localOnly: isLocalOnly,
      };

      // Cập nhật tồn kho sau bán đồng bộ cho Kho, POS và Kệ hàng
      const soldByCode = new Map(
        cartSnapshot.map((it) => [String(it.MaSP || '').trim().toUpperCase(), it.SoLuong])
      );
      const updatedCatalog = effectiveProducts.map((p) => {
        const code = String(pick(p, 'MaSP', 'masp') ?? '').trim().toUpperCase();
        const soldQty = soldByCode.get(code) || 0;
        if (!soldQty) return p;
        const nextStock = Math.max(
          0,
          Number(pick(p, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0) - soldQty
        );
        return {
          ...p,
          SoLuongTonKho: nextStock,
          SoLuongTon: nextStock,
          LocalOverride: true,
          UpdatedAt: Date.now(),
        };
      });
      const saleMovements = recordSaleOrReturnBatch({
        items: cartSnapshot,
        productsList: effectiveProducts,
        isReturn: false,
        refCode: eInvoiceObj.MaHD,
        salesChannel,
        actor: user,
      });
      const allocatedLotsFlat = [];
      (saleMovements || []).forEach((mr) => {
        if (Array.isArray(mr?.allocatedLots)) {
          allocatedLotsFlat.push(...mr.allocatedLots);
        }
      });
      eInvoiceObj.AllocatedLots = allocatedLotsFlat;
      eInvoiceObj.AppliedPromotions = smartPromoEval.appliedRules || [];
      eInvoiceObj.GiamVoucher = smartPromoEval.voucherDiscountVnd || 0;
      eInvoiceObj.LookupToken = buildInvoiceLookupUrl(eInvoiceObj.MaHD).token;
      if (smartPromoEval.appliedRules.length > 0) {
        recordPromoUsage({
          invoiceCode: eInvoiceObj.MaHD,
          appliedRules: smartPromoEval.appliedRules,
          freeGifts: smartPromoEval.freeGifts,
        });
      }
      syncProductsState(updatedCatalog, 'pos-sale');
      try {
        const savedPricing = readSavedPricingMap();
        updatedCatalog.forEach((p) => {
          const code = String(pick(p, 'MaSP', 'masp') ?? '').trim().toUpperCase();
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

      saveLocalSyncedInvoice(eInvoiceObj);
      cacheEInvoiceMeta(eInvoiceObj);
      if (eInvoiceObj.MaKH) {
        if (eInvoiceObj.DiemSuDung > 0) {
          recordLocalLoyaltyTx({
            customer_code: eInvoiceObj.MaKH,
            invoice_code: eInvoiceObj.MaHD,
            tx_type: 'REDEEM',
            points_delta: -Number(eInvoiceObj.DiemSuDung),
            vnd_equivalent: -Number(eInvoiceObj.TienGiamTuDiem || 0),
            balance_after: Math.max(0, Number(eInvoiceObj.DiemTruoc || 0) - Number(eInvoiceObj.DiemSuDung)),
            idempotency_key: `REDEEM:${eInvoiceObj.MaHD}`,
            note: `Trừ ${eInvoiceObj.DiemSuDung} điểm vào hóa đơn ${eInvoiceObj.MaHD}`,
          });
        }
        if (eInvoiceObj.DiemCong > 0) {
          recordLocalLoyaltyTx({
            customer_code: eInvoiceObj.MaKH,
            invoice_code: eInvoiceObj.MaHD,
            tx_type: 'EARN',
            points_delta: Number(eInvoiceObj.DiemCong),
            vnd_equivalent: 0,
            balance_after: Number(eInvoiceObj.DiemConLai || 0),
            idempotency_key: `EARN:${eInvoiceObj.MaHD}`,
            note: `Cộng +${eInvoiceObj.DiemCong} điểm từ hóa đơn ${eInvoiceObj.MaHD}`,
          });
        }
        // Đồng bộ số dư điểm mới ngay lập tức sang WinX Store & tài khoản khách nếu đang đăng nhập
        const phoneToSync = normalizePhone(pick(customer, 'SDT', 'sdt') || eInvoiceObj.MaKH);
        if (phoneToSync.length >= 9) {
          const baseWinx = findOrCreateWinxMember(phoneToSync, eInvoiceObj.TenKH || '');
          if (baseWinx) {
            const list = loadWinxMembers();
            const nextPts = Math.max(0, Math.round(Number(eInvoiceObj.DiemConLai || 0)));
            const updatedList = list.map((m) =>
              normalizePhone(m.phone) === phoneToSync ? { ...m, points: nextPts } : m
            );
            saveWinxMembers(updatedList);
            window.dispatchEvent(new Event(WINX_UPDATED_EVENT));
          }
        }
        try {
          const rawSaved = localStorage.getItem('winmart_user');
          if (rawSaved) {
            const parsedSaved = JSON.parse(rawSaved);
            const savedPhone = normalizePhone(parsedSaved?.SDT || parsedSaved?.MaKH || parsedSaved?.TenTK);
            if (savedPhone && (savedPhone === phoneToSync || String(parsedSaved?.MaKH || '') === String(eInvoiceObj.MaKH))) {
              localStorage.setItem(
                'winmart_user',
                JSON.stringify({
                  ...parsedSaved,
                  DiemTichLuy: eInvoiceObj.DiemConLai,
                  SoDuDiem: eInvoiceObj.DiemConLai,
                })
              );
            }
          }
        } catch {
          // ignore
        }
      }
      setPendingVnpaySession(null);
      setActiveEInvoice(eInvoiceObj);
      setCart([]);
      setCustomer(null);
      setSdt('');
      setAppliedDiscountPct(5);
      setRedeemPointsUsed(0);
      setRedeemInputPoints('0');
      setVoucherCodeInput('');
      setAppliedVoucherCode('');
      setCashReceivedInput('');
      setShippingFeeOverride('');
      setDraftInvoiceSeed(String(Date.now()).slice(-6));
      showPosToast(
        'success',
        eInvoiceObj.MaKH
          ? `Thanh toán thành công #${eInvoiceObj.MaHD} · Số dư điểm còn lại: ${Number(eInvoiceObj.DiemConLai || 0).toLocaleString()} điểm.`
          : `Thanh toán thành công hóa đơn #${eInvoiceObj.MaHD}.`
      );
      await Promise.all([loadInvoices(invoiceSearch), refreshExpectedCash(false)]);
      if (!isLocalOnly) {
        await loadProducts();
      }
    } catch (err) {
      setPendingVnpaySession(null);
      showPosToast('error', 'Lỗi thanh toán: ' + err.message);
    } finally {
      setCheckingOut(false);
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      alert('Giỏ hàng đang trống.');
      return;
    }
    if (!user?.MaNV) {
      alert('Thiếu thông tin nhân viên thu ngân. Vui lòng đăng nhập lại.');
      return;
    }
    if (salesChannel === 'Online' && !deliveryAddress.trim()) {
      alert('Vui lòng nhập địa điểm giao hàng cho đơn Online.');
      return;
    }
    if (paymentMethod === 'Tiền mặt' && cashReceivedInput !== '' && cashShortAmount > 0) {
      alert(`Số tiền khách đưa còn thiếu ${cashShortAmount.toLocaleString()}đ.`);
      return;
    }

    if (paymentMethod !== 'Tiền mặt') {
      setPendingVnpaySession({
        orderCode: draftInvoiceCode,
        amount: tongThanhToan,
        subOption: vnpaySubOption,
        customerName: customer ? pick(customer, 'TenKH', 'tenkh') : 'Khách lẻ',
      });
      return;
    }

    await executePosCheckoutCommit({
      overrideOrderCode: draftInvoiceCode,
      resolvedMethodLabel: 'Tiền mặt',
      trangThaiThanhToan: 'Đã thanh toán',
    });
  };

  const handleOpenCloseShift = async () => {
    setInvoiceSectionTab('SHIFTS');
    await refreshExpectedCash(true);
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    if (closingShift) return;
    if (!user?.MaNV) {
      alert('Thiếu thông tin nhân viên thu ngân. Vui lòng đăng nhập lại.');
      return;
    }
    const openVal = Math.max(0, Number(openingCash) || 0);
    const actualVal = Math.max(0, Number(actualCash) || 0);
    const systemVal = Number(expectedCashInfo?.TienMatHeThong || 0);

    setClosingShift(true);
    try {
      const res = await closeShiftApi({
        MaNV: user.MaNV,
        TenCa: shiftName.trim(),
        TienKetDauCa: openVal,
        DoanhThuTienMatThucTe: actualVal,
      });
      const record = {
        MaCa: res?.MaCa || `CA-${Date.now().toString().slice(-6)}`,
        ThoiGian: new Date().toISOString(),
        TenCa: shiftName.trim(),
        ThuNgan: user?.HoTen || user?.TenNhanVien || user?.MaNV,
        TienKetDauCa: openVal,
        TienMatHeThong: systemVal,
        DoanhThuTienMatThucTe: actualVal,
        ChenhLech: actualVal - systemVal,
        SoDonTienMat: Number(expectedCashInfo?.SoDonTienMat || 0),
      };
      const nextHistory = [record, ...shiftHistory];
      setShiftHistory(nextHistory);
      saveShiftHistory(nextHistory);
      setInvoiceSectionTab('SHIFTS');
      alert(`${res.message || 'Chốt ca thành công'} · Mã ca: ${record.MaCa}`);
      setShowCloseShiftModal(false);
      setActualCash('');
      await refreshExpectedCash(false);
    } catch (err) {
      alert('Lỗi chốt ca: ' + err.message);
    } finally {
      setClosingShift(false);
    }
  };

  const invoiceGroups = useMemo(() => {
    const map = {};
    invoices.forEach((hd) => {
      const key =
        invoiceGroupMode === 'PAYMENT'
          ? String(pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') || 'Khác')
          : String(pick(hd, 'MaKH', 'makh') || 'Khách lẻ');
      if (!map[key]) {
        map[key] = { key, count: 0, total: 0, rows: [] };
      }
      map[key].count += 1;
      map[key].total += Number(pick(hd, 'TongTien', 'tongtien') ?? 0);
      map[key].rows.push(hd);
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [invoices, invoiceGroupMode]);

  const visibleInvoices = useMemo(() => {
    let base = invoices;
    if (invoiceChannelFilter === 'POS') {
      base = base.filter((hd) => !/online/i.test(String(pick(hd, 'KenhBanHang', 'kenhbanhang') || '')));
    } else if (invoiceChannelFilter === 'ONLINE') {
      base = base.filter((hd) => /online/i.test(String(pick(hd, 'KenhBanHang', 'kenhbanhang') || '')));
    }
    if (invoiceSearch.trim()) return base;
    if (selectedInvoiceGroup === '__ALL__') return base;
    if (selectedInvoiceGroup) {
      const found = invoiceGroups.find((g) => g.key === selectedInvoiceGroup);
      return found
        ? found.rows.filter((hd) =>
            invoiceChannelFilter === 'ALL'
              ? true
              : invoiceChannelFilter === 'ONLINE'
              ? /online/i.test(String(pick(hd, 'KenhBanHang', 'kenhbanhang') || ''))
              : !/online/i.test(String(pick(hd, 'KenhBanHang', 'kenhbanhang') || ''))
          )
        : base;
    }
    return base;
  }, [invoiceSearch, invoices, invoiceChannelFilter, selectedInvoiceGroup, invoiceGroups]);

  const onlineOrdersList = useMemo(() => loadStaffOnlineOrders(invoices), [invoices, opsTick]);
  const pendingOnlineOrdersCount = useMemo(
    () => onlineOrdersList.filter((o) => o.OrderStatus === 'Chờ xác nhận' || o.OrderStatus === 'Đã xác nhận').length,
    [onlineOrdersList]
  );
  const filteredOnlineOrders = useMemo(
    () =>
      onlineOrdersList.filter((o) =>
        onlineStatusFilter === 'ALL' ? true : o.OrderStatus === onlineStatusFilter
      ),
    [onlineOrdersList, onlineStatusFilter]
  );
  const activeOnlineOrder =
    filteredOnlineOrders.find((o) => o.MaHD === selectedOnlineCode) || filteredOnlineOrders[0] || null;

  const shiftCashReconciliation = useMemo(
    () =>
      computeShiftCashReconciliation({
        openingCash: Number(openingCash || 0),
        posCashSales: Number(expectedCashInfo?.TienMatHeThong || 0),
        entries: cashLedgerEntries,
      }),
    [openingCash, expectedCashInfo, cashLedgerEntries]
  );

  const totalInvoiceRevenue = useMemo(
    () =>
      invoices
        .filter((hd) => {
          const st = String(pick(hd, 'TrangThaiThanhToan', 'trangthaithanhtoan', 'status') ?? '').toLowerCase();
          return !st.includes('hủy') && st !== 'cancelled';
        })
        .reduce((sum, hd) => sum + Number(pick(hd, 'TongTien', 'tongtien') ?? 0), 0),
    [invoices]
  );

  const breadcrumbItems = [
    {
      label: 'Trang chủ',
      onClick: () => {
        setSelectedWinmartCat('ALL');
        setLevel1Id('');
        setLevel2Id('');
        setQuickChip('ALL');
        setSearch('');
      },
    },
  ];
  if (selectedWinmartCat !== 'ALL') {
    const catObj = WINMART_CATEGORIES.find((c) => c.id === selectedWinmartCat);
    if (catObj) breadcrumbItems.push({ label: catObj.name });
  } else {
    if (activeLevel1) {
      breadcrumbItems.push({ label: activeLevel1.title, onClick: () => setLevel2Id('') });
    }
    if (activeLevel2) breadcrumbItems.push({ label: activeLevel2.title });
  }
  if (isSearchActive) breadcrumbItems.push({ label: `Tìm kiếm: "${search}"` });

  const activeWinmartCatObj =
    selectedWinmartCat !== 'ALL'
      ? WINMART_CATEGORIES.find((c) => c.id === selectedWinmartCat)
      : null;

  const pageHeading = isSearchActive
    ? `Kết quả cho "${search}"`
    : activeWinmartCatObj?.name || activeLevel2?.title || activeLevel1?.title || 'Bán hàng tại quầy (POS)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <style>{`
        .sapo-pos-grid {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 365px;
          gap: 16px;
          align-items: start;
        }
        .sapo-panel {
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 12px;
          padding: 16px;
          min-width: 0;
        }
        .wm-live-stage-banner {
          border: 1px solid #FECACA;
          background: #FFF5F5;
          border-radius: 12px;
          padding: 12px 14px;
          margin-bottom: 14px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }
        .wm-live-stage-left {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
          flex: 1;
        }
        .wm-live-stage-thumb {
          width: 68px;
          height: 68px;
          border-radius: 10px;
          background: #FFFFFF;
          border: 1px solid #FECACA;
          padding: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          overflow: hidden;
        }
        .wm-live-stage-thumb img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }
        .sapo-pos-search-row {
          display: flex;
          gap: 8px;
          align-items: center;
          margin-bottom: 10px;
        }
        .sapo-pos-search-input {
          flex: 1;
          min-width: 0;
          padding: 9px 12px;
          border: 1px solid #D1D5DB;
          border-radius: 8px;
          font-size: 13.5px;
        }
        .sapo-chip-row {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          align-items: center;
          margin-bottom: 14px;
        }
        .sapo-chip {
          background: #F4F6F8;
          color: #1F2937;
          border: 1px solid #E5E7EB;
          border-radius: 999px;
          padding: 5px 12px;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }
        .sapo-chip:hover:not(.active) {
          border-color: #FECACA;
          background: #FFF5F5;
          color: #B71C1C;
        }
        .sapo-chip.active {
          background: #FFF5F5;
          border-color: #D32F2F;
          color: #B71C1C;
          font-weight: 700;
        }
        .sapo-pos-cards {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
        }
        .sapo-pos-item {
          position: relative;
          overflow: hidden;
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 10px;
          padding: 12px;
          text-align: left;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 8px;
          transition: border-color 0.15s, background-color 0.15s;
        }
        .sapo-pos-item::before,
        .sapo-pos-item::after {
          content: none !important;
        }
        .sapo-pos-item.selected,
        .sapo-pos-item:hover {
          border-color: #D32F2F;
          background: #FFF5F5;
        }
        .sapo-pos-item-thumb {
          width: 100%;
          height: 156px;
          border-radius: 10px;
          background: #F9FAFB;
          border: 1px solid #F3F4F6;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          padding: 10px;
        }
        .sapo-pos-item-thumb img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }
        .sapo-pos-item-name {
          font-size: 13.5px;
          font-weight: 700;
          color: #1F2937;
          line-height: 1.35;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
          min-height: 36px;
        }
        .sapo-pos-item-bottom {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 6px;
          flex-wrap: wrap;
        }
        .sapo-pos-item-price {
          font-size: 15px;
          font-weight: 800;
          color: #D32F2F;
        }
        .sapo-pos-item-stock {
          font-size: 12px;
          color: #6B7280;
          white-space: nowrap;
        }
        .sapo-pos-item-actions {
          display: flex;
          gap: 6px;
          margin-top: 2px;
        }
        .wm-cart-thumb {
          width: 34px;
          height: 34px;
          border-radius: 6px;
          object-fit: contain;
          background: #F9FAFB;
          border: 1px solid #E5E7EB;
          padding: 2px;
          flex-shrink: 0;
        }
        .wm-modal-brand-box {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 12px;
          margin-bottom: 14px;
          border-radius: 10px;
          border: 1px solid #E5E7EB;
          background: #FFF5F5;
        }
        .wm-modal-brand-logo {
          width: 56px;
          height: 38px;
          object-fit: contain;
          background: #FFFFFF;
          border-radius: 6px;
          padding: 4px;
          border: 1px solid #FECACA;
          flex-shrink: 0;
        }
        .wm-modal-brand-banner {
          width: 100%;
          height: 58px;
          object-fit: cover;
          border-radius: 6px;
          margin-top: 6px;
          border: 1px solid #E5E7EB;
        }
        .sapo-invoice-card {
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 12px;
          padding: 16px;
          position: sticky;
          top: 84px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .sapo-inv-table-wrap {
          max-height: 280px;
          overflow-y: auto;
          border: 1px solid #E5E7EB;
          border-radius: 8px;
        }
        .sapo-inv-table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 0;
          font-size: 12.5px;
        }
        .sapo-inv-table th {
          background: #F9FAFB;
          color: #374151;
          font-weight: 700;
          padding: 8px 10px;
          border-bottom: 1px solid #E5E7EB;
          white-space: nowrap;
        }
        .sapo-inv-table td {
          padding: 8px 10px;
          border-bottom: 1px solid #F3F4F6;
          vertical-align: middle;
        }
        .sapo-qty-box {
          display: inline-flex;
          align-items: center;
          border: 1px solid #D1D5DB;
          border-radius: 6px;
          overflow: hidden;
          background: #FFFFFF;
        }
        .sapo-qty-btn {
          width: 22px;
          height: 24px;
          border: none;
          background: #F9FAFB;
          color: #1F2937;
          font-weight: 700;
          cursor: pointer;
          padding: 0;
        }
        .sapo-total-highlight {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          padding: 10px 12px;
          background: #FFF5F5;
          border: 1px solid #FECACA;
          border-radius: 8px;
        }
        .wm-pos-table-wrap {
          overflow-x: auto;
          border: 1px solid #E5E7EB;
          border-radius: 10px;
        }
        .wm-pos-table-wrap table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
          margin-top: 0;
        }
        .wm-pos-table-wrap th {
          background: #FFF5F5;
          color: #991B1B;
          font-weight: 700;
          text-align: left;
          padding: 12px 14px;
          border-bottom: 1px solid #FECACA;
          white-space: nowrap;
        }
        .wm-pos-table-wrap td {
          padding: 13px 14px;
          border-bottom: 1px solid #F3F4F6;
          vertical-align: middle;
        }
        .wm-text-btn {
          background: #FFFFFF;
          color: #374151;
          border: 1px solid #D1D5DB;
          border-radius: 6px;
          padding: 5px 9px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }
        .wm-text-btn:hover:not(:disabled) {
          border-color: #D32F2F;
          color: #D32F2F;
          background: #FFF5F5;
        }
        .wm-text-btn.danger {
          color: #991B1B;
          border-color: #FECACA;
          background: #FFF5F5;
        }
        .wm-badge {
          display: inline-block;
          white-space: nowrap;
          font-size: 11.5px;
          font-weight: 700;
          padding: 3px 9px;
          border-radius: 999px;
        }
        .wm-badge-ok {
          background: #FFF5F5;
          color: #B71C1C;
          border: 1px solid #FECACA;
        }
        .wm-invoice-card {
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 12px;
          padding: 18px;
        }
        .wm-member-tabs {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          align-items: center;
          margin-bottom: 14px;
          padding-bottom: 10px;
          border-bottom: 1px solid #E5E7EB;
        }
        .wm-member-tab {
          background: #F4F6F8;
          color: #1F2937;
          border: 1px solid #E5E7EB;
          border-radius: 999px;
          padding: 6px 14px;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
        }
        .wm-member-tab.active {
          background: #D32F2F;
          border-color: #B71C1C;
          color: #FFFFFF;
        }
        .wm-member-box {
          background: #F9FAFB;
          border: 1px solid #E5E7EB;
          border-radius: 10px;
          padding: 12px 14px;
          font-size: 13px;
        }
        .wm-shift-kpi-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
          gap: 10px;
        }
        @media (max-width: 1024px) {
          .sapo-pos-grid { grid-template-columns: 1fr; }
          .sapo-invoice-card { position: static; }
        }
        @media (max-width: 720px) {
          .sapo-pos-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>

      {productsError && (
        <div className="alert-error" role="alert">
          <span>{productsError}</span>
          <button type="button" className="btn-outline" onClick={loadProducts}>
            Thử tải lại
          </button>
        </div>
      )}

      <section className="sapo-pos-grid" aria-label="Bán hàng tại quầy POS">
        <div className="sapo-panel">
          {(selectedWinmartCat !== 'ALL' || activeLevel1 || activeLevel2 || isSearchActive) && (
            <BreadcrumbBar
              items={breadcrumbItems}
              onBack={() => {
                if (isSearchActive) setSearch('');
                else if (selectedWinmartCat !== 'ALL') setSelectedWinmartCat('ALL');
                else if (level2Id) setLevel2Id('');
                else if (level1Id) setLevel1Id('');
              }}
            />
          )}

          <div className="sapo-chip-row" aria-label="Danh mục WinMart">
            <button
              type="button"
              className={`sapo-chip ${selectedWinmartCat === 'ALL' ? 'active' : ''}`}
              onClick={() => setSelectedWinmartCat('ALL')}
            >
              Tất cả danh mục
            </button>
            {WINMART_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`sapo-chip ${selectedWinmartCat === cat.id ? 'active' : ''}`}
                onClick={() =>
                  setSelectedWinmartCat((prev) => (prev === cat.id ? 'ALL' : cat.id))
                }
              >
                {cat.name}
              </button>
            ))}
          </div>

          {activeStageProduct && (
            <div className="wm-live-stage-banner">
              <div className="wm-live-stage-left">
                <div className="wm-live-stage-thumb">
                  <img
                    src={getProductImageSrc(activeStageProduct.raw)}
                    alt={activeStageProduct.TenSP}
                    referrerPolicy="no-referrer"
                    onError={(e) => handleProductImageError(e, activeStageProduct.raw)}
                  />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '14px', fontWeight: 800, color: '#991B1B' }}>
                    {activeStageProduct.MaSP} — {activeStageProduct.TenSP}
                  </div>
                  <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '2px' }}>
                    {activeStageProduct.TenLoai} · Quy cách: <b>{activeStageProduct.QuyCach}</b> ·{' '}
                    Giá áp dụng:{' '}
                    <b style={{ color: '#D32F2F' }}>{activeStageProduct.GiaApDung.toLocaleString()}đ</b> · Tồn:{' '}
                    <b>{activeStageProduct.SoLuongTonKho}</b> {activeStageProduct.DonVi}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-red"
                  style={{ padding: '6px 12px', fontSize: '12.5px' }}
                  disabled={!activeStageProduct.CanSell}
                  onClick={() => handleAddToCart(activeStageProduct, 1)}
                >
                  + Thêm vào hóa đơn
                </button>
                {canEditProduct && (
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ padding: '6px 12px', fontSize: '12.5px' }}
                    onClick={() => openStaffModal(activeStageProduct, 'EDIT')}
                  >
                    Sửa SP
                  </button>
                )}
                <button
                  type="button"
                  className="wm-text-btn"
                  onClick={() => openStaffModal(activeStageProduct, 'DETAIL')}
                >
                  Chi tiết / Quản lý
                </button>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#B71C1C', margin: 0 }}>
              {pageHeading}
            </h2>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12.5px', color: '#6B7280' }}>
                Hiển thị <b>{Math.min(displayLimit, catalogProducts.length).toLocaleString()}</b> / lọc <b>{catalogProducts.length.toLocaleString()}</b> SP (Tổng kho: <b>{normalizedProducts.length.toLocaleString()} SP</b>)
              </span>
              <select aria-label="Sắp xếp sản phẩm" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} style={{ fontSize: '12.5px', padding: '5px 8px' }}>
                <option value="DEFAULT">Mặc định</option>
                <option value="PRICE_ASC">Giá: Thấp đến cao</option>
                <option value="PRICE_DESC">Giá: Cao đến thấp</option>
                <option value="NAME_ASC">Tên A–Z</option>
              </select>
            </div>
          </div>

          <div className="sapo-pos-search-row">
            <input
              aria-label="Tìm nhanh sản phẩm bán hàng"
              className="sapo-pos-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm nhanh theo tên hoặc mã sản phẩm..."
            />
            {search.trim() && (
              <button type="button" className="btn-outline" style={{ padding: '7px 11px', fontSize: '12.5px' }} onClick={() => setSearch('')}>
                x
              </button>
            )}
          </div>

          <div className="sapo-chip-row">
            <button type="button" className={`sapo-chip ${quickChip === 'ALL' ? 'active' : ''}`} onClick={() => setQuickChip('ALL')}>
              Tất cả ({staffMetrics.totalProducts})
            </button>
            <button type="button" className={`sapo-chip ${quickChip === 'PROMO' ? 'active' : ''}`} onClick={() => setQuickChip(quickChip === 'PROMO' ? 'ALL' : 'PROMO')}>
              Khuyến mãi ({staffMetrics.promoProductCount})
            </button>
            <button type="button" className={`sapo-chip ${quickChip === 'NEAR_DATE' ? 'active' : ''}`} onClick={() => setQuickChip(quickChip === 'NEAR_DATE' ? 'ALL' : 'NEAR_DATE')}>
              Cận date ({staffMetrics.nearExpiryCount})
            </button>
            <button type="button" className={`sapo-chip ${quickChip === 'LOW_STOCK' ? 'active' : ''}`} onClick={() => setQuickChip(quickChip === 'LOW_STOCK' ? 'ALL' : 'LOW_STOCK')}>
              Tồn thấp ({staffMetrics.lowStockCount})
            </button>
          </div>

          {loadingProducts && normalizedProducts.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: '#6B7280' }}>Đang tải danh sách sản phẩm...</div>
          ) : catalogProducts.length === 0 ? (
            <div style={{ padding: '28px', textAlign: 'center', color: '#6B7280', border: '1px dashed #D1D5DB', borderRadius: '10px' }}>
              Không tìm thấy sản phẩm phù hợp.
            </div>
          ) : (
            <>
            <div className="sapo-pos-cards">
              {catalogProducts.slice(0, displayLimit).map((sp) => {
                const hasDiscount = sp.GiaApDung < sp.GiaBan;
                const isSelected = activeStageProduct?.MaSP === sp.MaSP;
                return (
                  <div
                    key={sp.MaSP}
                    role="button"
                    tabIndex={0}
                    title={sp.CanSell ? `Bấm để xem nhanh ${sp.TenSP} · Nhấn "+ Thêm HĐ" để bỏ vào hóa đơn` : 'Sản phẩm không khả dụng để bán'}
                    className={`sapo-pos-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      setStageProductCode(sp.MaSP);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setStageProductCode(sp.MaSP);
                      }
                    }}
                  >
                    <div className="sapo-pos-item-thumb">
                      <img
                        src={getProductImageSrc(sp.raw)}
                        alt={sp.TenSP}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => handleProductImageError(e, sp.raw)}
                      />
                    </div>
                    <div className="sapo-pos-item-name">
                      <span style={{ fontSize: '11px', color: '#6B7280', fontWeight: 600, marginRight: '5px' }}>{sp.MaSP}</span>
                      {sp.TenSP}
                    </div>
                    <div className="sapo-pos-item-bottom">
                      <div>
                        <span className="sapo-pos-item-price">
                          {sp.GiaBan > 0 ? `${sp.GiaApDung.toLocaleString()}đ` : 'Chưa có giá'}
                        </span>
                        {hasDiscount && (
                          <span style={{ fontSize: '11.5px', color: '#9CA3AF', textDecoration: 'line-through', marginLeft: '5px' }}>
                            {sp.GiaBan.toLocaleString()}đ
                          </span>
                        )}
                      </div>
                      <span
                        className="sapo-pos-item-stock"
                        style={{ color: !sp.CanSell ? '#B71C1C' : sp.IsLowStock ? '#B45309' : '#6B7280' }}
                      >
                        {sp.IsExpired ? 'Hết hạn' : sp.IsOutOfStock ? 'Hết hàng' : `Tồn: ${sp.SoLuongTonKho}${sp.IsLowStock ? ` (≤${sp.LowStockThreshold})` : ''}`}
                      </span>
                    </div>
                    <div className="sapo-pos-item-actions" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn-red"
                        aria-label={`Thêm ${sp.TenSP} vào hóa đơn`}
                        style={{ flex: 1, minWidth: '88px', padding: '6px 8px', fontSize: '12px', whiteSpace: 'nowrap' }}
                        disabled={!sp.CanSell}
                        onClick={(e) => {
                          e.stopPropagation();
                          setStageProductCode(sp.MaSP);
                          handleAddToCart(sp, 1);
                        }}
                      >
                        {sp.CanSell ? '+ Thêm HĐ' : sp.IsExpired ? 'Hết hạn' : 'Hết hàng'}
                      </button>
                      {canEditProduct && (
                        <button
                          type="button"
                          className="wm-text-btn"
                          style={{ padding: '5px 8px', fontSize: '11.5px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            openStaffModal(sp, 'EDIT');
                          }}
                        >
                          Sửa
                        </button>
                      )}
                      <button
                        type="button"
                        className="wm-text-btn"
                        style={{ padding: '5px 8px', fontSize: '11.5px' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          openStaffModal(sp, 'DETAIL');
                        }}
                      >
                        Chi tiết
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {catalogProducts.length > displayLimit && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12.5px', color: '#6B7280' }}>
                  Đang hiển thị {displayLimit.toLocaleString()} / {catalogProducts.length.toLocaleString()} sản phẩm
                </span>
                <button type="button" className="btn-outline" style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={() => setDisplayLimit((prev) => prev + 60)}>
                  Xem thêm 60 SP
                </button>
                <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={() => setDisplayLimit(catalogProducts.length)}>
                  Hiện tất cả ({catalogProducts.length.toLocaleString()} SP)
                </button>
              </div>
            )}
            </>
          )}
        </div>

        {/* CỘT PHẢI: HÓA ĐƠN */}
        <aside id="pos-cart-panel" className="sapo-invoice-card" aria-label="Hóa đơn thanh toán">
          <div style={{ borderBottom: '1px solid #F3F4F6', paddingBottom: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ fontSize: '16.5px', fontWeight: 800, color: '#111827', margin: 0 }}>Hóa đơn thanh toán</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {parkedOrders.length > 0 && (
                  <span className="wm-badge wm-badge-warn" title="Số đơn đang lưu tạm">
                    Lưu tạm: {parkedOrders.length}
                  </span>
                )}
                <span className="wm-badge wm-badge-ok">{totalCartItems} món</span>
              </div>
            </div>
            {parkedOrders.length > 0 && (
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '7px' }}>
                {parkedOrders.slice(0, 4).map((pk) => (
                  <div key={pk.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '6px', padding: '3px 7px', fontSize: '11px' }}>
                    <button
                      type="button"
                      onClick={() => handleResumeParkedOrder(pk.id)}
                      style={{ background: 'transparent', border: 'none', color: '#92400E', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                    >
                      Mở {pk.id} ({pk.itemCount} món · {Number(pk.total || 0).toLocaleString()}đ)
                    </button>
                    <button
                      type="button"
                      aria-label={`Xóa đơn lưu tạm ${pk.id}`}
                      onClick={() => handleDeleteParkedOrder(pk.id)}
                      style={{ background: 'transparent', border: 'none', color: '#B91C1C', fontWeight: 800, cursor: 'pointer', padding: '0 2px' }}
                    >
                      x
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 10px', fontSize: '11.5px', color: '#4B5563', marginTop: '8px', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '6px', padding: '7px 9px' }}>
              <div>Mã HĐ dự kiến: <b style={{ color: '#111827' }}>#{draftInvoiceCode}</b></div>
              <div>Ngày lập: <b>{new Date().toLocaleDateString('vi-VN')}</b></div>
              <div>Thu ngân: <b>{user?.HoTen || user?.TenNhanVien || user?.MaNV || '-'}</b></div>
              <div>Ca làm việc: <b>{currentShiftLabel}</b></div>
              <div>Khách hàng: <b>{customer ? `${pick(customer, 'TenKH', 'tenkh')} (${pick(customer, 'MaKH', 'makh')})` : 'Khách lẻ'}</b></div>
              <div>Trạng thái TT: <b style={{ color: paymentMethod === 'Tiền mặt' ? '#166534' : '#B71C1C' }}>{paymentStatusLabel}</b></div>
            </div>
          </div>

          <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <label htmlFor="pos-member-phone" style={{ fontSize: '12px', marginBottom: 0 }}>SĐT hội viên (WinClub)</label>
              <button
                type="button"
                className="wm-text-btn"
                style={{ padding: '2px 8px', fontSize: '11.5px', color: '#B71C1C', borderColor: '#FECACA', background: '#FFF5F5' }}
                onClick={() => {
                  setMemberTab(customer ? 'TIER' : 'LOOKUP');
                  setShowMemberModal(true);
                }}
              >
                Ưu đãi &amp; Hội viên
              </button>
            </div>
            <form onSubmit={handleLookupCustomer} style={{ display: 'flex', gap: '6px' }}>
              <input id="pos-member-phone" value={sdt} onChange={(e) => setSdt(e.target.value)} placeholder="Nhập SĐT khách hàng..." style={{ flex: 1, minWidth: 0, fontSize: '13px', padding: '6px 9px' }} />
              <button type="submit" className="btn-outline" style={{ padding: '6px 10px', fontSize: '12px', whiteSpace: 'nowrap' }} disabled={lookingUpCustomer}>
                {lookingUpCustomer ? '...' : 'Kiểm tra'}
              </button>
            </form>
            {customer && (
              <div style={{ marginTop: '6px', fontSize: '12px', color: '#B71C1C', background: '#FFF5F5', border: '1px solid #FECACA', padding: '8px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                  <span>
                    <b>{pick(customer, 'TenKH', 'tenkh')}</b> · {customerTier?.name} · <b>{customerPoints} điểm</b> (-{effectiveDiscountPct}%)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomer(null);
                      setSdt('');
                      setAppliedDiscountPct(5);
                      setRedeemPointsUsed(0);
                      setRedeemInputPoints('0');
                    }}
                    style={{ background: 'transparent', border: 'none', color: '#6B7280', fontWeight: 700, cursor: 'pointer' }}
                  >
                    x
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', borderTop: '1px dashed #FCA5A5', paddingTop: '6px' }}>
                  <span style={{ fontSize: '11.5px', color: '#7F1D1D', fontWeight: 600 }}>Trừ điểm (1đ = {pointValueVnd}đ):</span>
                  <input
                    type="number"
                    min="0"
                    max={maxRedeemPointsPos}
                    aria-label="Số điểm đổi trừ hóa đơn"
                    value={redeemInputPoints}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setRedeemInputPoints(raw);
                      const clamped = Math.min(maxRedeemPointsPos, Math.max(0, Math.floor(Number(raw) || 0)));
                      setRedeemPointsUsed(clamped);
                    }}
                    style={{ width: '64px', fontSize: '12px', padding: '3px 6px' }}
                  />
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ padding: '2px 7px', fontSize: '11px', fontWeight: 700 }}
                    disabled={customerPoints <= 0 || tamTinh <= giamGiaTheoHang}
                    onClick={() => {
                      setRedeemInputPoints(String(maxRedeemPointsPos));
                      setRedeemPointsUsed(maxRedeemPointsPos);
                    }}
                  >
                    Tối đa ({maxRedeemPointsPos} điểm)
                  </button>
                  {safeRedeemPointsUsed > 0 && (
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '2px 7px', fontSize: '11px' }}
                      onClick={() => {
                        setRedeemInputPoints('0');
                        setRedeemPointsUsed(0);
                      }}
                    >
                      Bỏ
                    </button>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px 8px', background: '#FFFFFF', border: '1px dashed #FECACA', borderRadius: '6px', padding: '6px 8px', fontSize: '11px', color: '#374151' }}>
                  <div>Số dư hiện có: <b>{customerPoints.toLocaleString()} điểm</b></div>
                  <div>Điểm dùng đơn này: <b style={{ color: '#B71C1C' }}>-{safeRedeemPointsUsed.toLocaleString()} điểm</b></div>
                  <div>Điểm cộng dự kiến: <b style={{ color: '#166534' }}>+{estimatedEarnedPoints.toLocaleString()} điểm</b></div>
                  <div>Số dư sau GD: <b style={{ color: '#D32F2F' }}>{afterOrderPoints.toLocaleString()} điểm</b></div>
                </div>
                <div style={{ fontSize: '10.5px', color: '#6B7280', lineHeight: 1.4 }}>
                  Quy tắc: Tích {earnSpendPerPoint.toLocaleString()}đ = 1 điểm (trên giá sau giảm, cộng khi hoàn tất) · Đổi 1 điểm = {pointValueVnd.toLocaleString()}đ (tối đa không vượt số dư &amp; tiền hàng; khóa chống trừ trùng <code>idempotency_key</code>).
                </div>
                {memberFrequentItems.length > 0 && (
                  <div style={{ borderTop: '1px dashed #FCA5A5', paddingTop: '6px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#991B1B', marginBottom: '4px' }}>
                      Gợi ý khách hàng thường mua:
                    </div>
                    <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                      {memberFrequentItems.map((sug) => (
                        <button
                          key={sug.MaSP}
                          type="button"
                          onClick={() => handleAddToCart(sug, 1)}
                          style={{
                            background: '#FFFFFF',
                            border: '1px solid #FCA5A5',
                            color: '#B91C1C',
                            borderRadius: '999px',
                            padding: '2px 8px',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          + {sug.TenSP.length > 22 ? `${sug.TenSP.slice(0, 20)}...` : sug.TenSP}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {customerMsg && !customer && (
              <div style={{ marginTop: '6px', fontSize: '12px', color: '#991B1B', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                <span>{customerMsg}</span>
                <button type="button" className="btn-outline" style={{ padding: '3px 8px', fontSize: '11.5px', whiteSpace: 'nowrap' }} onClick={openRegisterModal}>
                  Đăng ký
                </button>
              </div>
            )}
          </div>

            {posToast.text && (
              <div
                role="status"
                style={{
                  padding: '8px 10px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 700,
                  background: posToast.type === 'error' ? '#FEF2F2' : '#F0FDF4',
                  border: `1px solid ${posToast.type === 'error' ? '#FECACA' : '#86EFAC'}`,
                  color: posToast.type === 'error' ? '#991B1B' : '#166534',
                }}
              >
                {posToast.text}
              </div>
            )}

            <form onSubmit={handleQuickAddByCode} style={{ display: 'flex', gap: '6px' }}>
              <input
                aria-label="Quét barcode, nhập mã SP hoặc tên SP để thêm vào hóa đơn"
                value={quickAddCode}
                onChange={(e) => setQuickAddCode(e.target.value)}
                placeholder="Quét barcode / nhập mã SP hoặc tên rồi nhấn Enter..."
                style={{ flex: 1, minWidth: 0, fontSize: '12.5px', padding: '7px 9px' }}
              />
              <button type="submit" className="btn-red" style={{ padding: '7px 11px', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
                + Thêm
              </button>
            </form>

          <div className="sapo-inv-table-wrap">
            <table className="sapo-inv-table">
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Tên sản phẩm</th>
                  <th style={{ textAlign: 'right' }}>Đơn giá</th>
                  <th style={{ textAlign: 'center' }}>SL</th>
                  <th style={{ textAlign: 'right' }}>Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {cart.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: '#6B7280', padding: '22px 10px' }}>
                      Chưa có sản phẩm nào trong hóa đơn.
                    </td>
                  </tr>
                ) : (
                  cart.map((item) => {
                    const qty = getCartItemQty(item);
                    const price = getCartItemPrice(item);
                    return (
                      <tr key={item.MaSP}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <img
                              className="wm-cart-thumb"
                              src={getProductImageSrc(item)}
                              alt={item.TenSP}
                              referrerPolicy="no-referrer"
                              onError={(e) => handleProductImageError(e, item)}
                            />
                            <div>
                              <div style={{ fontWeight: 700, color: '#1F2937', lineHeight: 1.3 }}>{item.TenSP}</div>
                              <button type="button" onClick={() => handleRemoveFromCart(item.MaSP)} style={{ background: 'transparent', border: 'none', color: '#B71C1C', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0, marginTop: '2px' }}>
                                x Xóa
                              </button>
                            </div>
                          </div>
                        </td>
                        <td style={{ textAlign: 'right', fontSize: '11.5px', color: '#4B5563', whiteSpace: 'nowrap' }}>
                          {price.toLocaleString()}đ
                        </td>
                        <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div className="sapo-qty-box">
                            <button type="button" className="sapo-qty-btn" onClick={() => handleUpdateCartQty(item.MaSP, -1)}>-</button>
                            <span style={{ padding: '0 6px', fontWeight: 700 }}>{qty}</span>
                            <button type="button" className="sapo-qty-btn" onClick={() => handleUpdateCartQty(item.MaSP, 1)}>+</button>
                          </div>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap', color: '#111827' }}>
                          {(price * qty).toLocaleString()}đ
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4B5563' }}>
              <span>Tạm tính</span>
              <b>{tamTinh.toLocaleString()}đ</b>
            </div>
            <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
              <input
                value={voucherCodeInput}
                onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())}
                placeholder="Mã Voucher (VD: WINMART10)"
                style={{ flex: 1, minWidth: 0, fontSize: '12px', padding: '5px 8px' }}
              />
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '5px 9px', fontSize: '11.5px', whiteSpace: 'nowrap' }}
                onClick={() => setAppliedVoucherCode(voucherCodeInput.trim().toUpperCase())}
              >
                Áp mã
              </button>
              {appliedVoucherCode && (
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '5px 8px', fontSize: '11.5px', color: '#B91C1C' }}
                  onClick={() => {
                    setVoucherCodeInput('');
                    setAppliedVoucherCode('');
                  }}
                >
                  Hủy
                </button>
              )}
            </div>
            {smartPromoEval.voucherError && (
              <div style={{ fontSize: '11.5px', color: '#B91C1C', fontWeight: 600 }}>{smartPromoEval.voucherError}</div>
            )}
            {smartPromoEval.appliedRules.length > 0 && (
              <div style={{ background: '#F0FDF4', border: '1px solid #86EFAC', borderRadius: '6px', padding: '6px 8px', fontSize: '11.5px', color: '#166534' }}>
                <div style={{ fontWeight: 700, marginBottom: '2px' }}>
                  CTKM tự động đang áp dụng ({smartPromoEval.appliedRules.length}):
                </div>
                {smartPromoEval.appliedRules.map((ar) => (
                  <div key={ar.promoId} style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                    <span>• {ar.title}</span>
                    <b>{ar.discountVnd > 0 ? `-${ar.discountVnd.toLocaleString()}đ` : 'Quà tặng'}</b>
                  </div>
                ))}
              </div>
            )}
            {smartPromoDiscountVnd > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#166534', fontWeight: 700 }}>
                <span>Khuyến mãi thông minh &amp; Voucher</span>
                <b>-{smartPromoDiscountVnd.toLocaleString()}đ</b>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4B5563' }}>
              <span>Chiết khấu hạng {customer ? `(-${effectiveDiscountPct}%)` : ''}</span>
              <b>{giamGiaTheoHang > 0 ? `-${giamGiaTheoHang.toLocaleString()}đ` : '0đ'}</b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: giamGiaDoiDiem > 0 ? '#B71C1C' : '#4B5563' }}>
              <span>Giảm từ điểm ({safeRedeemPointsUsed} điểm)</span>
              <b>{giamGiaDoiDiem > 0 ? `-${giamGiaDoiDiem.toLocaleString()}đ` : '0đ'}</b>
            </div>
            {salesChannel === 'Online' && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#4B5563' }}>
                <span>Phí vận chuyển</span>
                <b>{phiVanChuyen > 0 ? `${phiVanChuyen.toLocaleString()}đ` : '0đ (Miễn phí)'}</b>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#166534', fontSize: '12px' }}>
              <span>Điểm dự kiến cộng ({earnSpendPerPoint.toLocaleString()}đ = 1đ)</span>
              <b>{customer ? `+${estimatedEarnedPoints} điểm` : 'Chưa gắn hội viên'}</b>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              <div>
                <label htmlFor="pos-sales-channel" style={{ fontSize: '12px', marginBottom: '3px' }}>Kênh bán</label>
                <select id="pos-sales-channel" value={salesChannel} onChange={(e) => setSalesChannel(e.target.value)} style={{ width: '100%', fontSize: '12.5px', padding: '7px 8px' }}>
                  <option value="Tại quầy">Tại quầy</option>
                  <option value="Online">Online / Giao hàng</option>
                </select>
              </div>
              <div>
                <label htmlFor="pos-payment-method" style={{ fontSize: '12px', marginBottom: '3px' }}>Thanh toán</label>
                <select id="pos-payment-method" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} style={{ width: '100%', fontSize: '12.5px', padding: '7px 8px' }}>
                  <option value="Tiền mặt">Tiền mặt</option>
                  <option value="Mã QR">Mã QR (VietQR)</option>
                  <option value="Chuyển khoản">Chuyển khoản</option>
                </select>
              </div>
            </div>

            {salesChannel === 'Online' && (
              <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                    <label htmlFor="pos-delivery-addr" style={{ fontSize: '11.5px', marginBottom: 0 }}>Địa điểm giao hàng</label>
                    {deliveryAddress.trim() && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(deliveryAddress.trim())}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: '11px', fontWeight: 700, color: '#D32F2F', textDecoration: 'none' }}
                      >
                        Mở Google Maps ↗
                      </a>
                    )}
                  </div>
                  <input id="pos-delivery-addr" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Số nhà, đường, phường..." style={{ width: '100%', fontSize: '12px', padding: '6px 8px' }} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  <div>
                    <label htmlFor="pos-carrier" style={{ fontSize: '11.5px', marginBottom: '2px' }}>Đơn vị vận chuyển</label>
                    <select id="pos-carrier" value={shippingCarrier} onChange={(e) => setShippingCarrier(e.target.value)} style={{ width: '100%', fontSize: '12px', padding: '6px 7px' }}>
                      <option value="WinMart Express">WinMart Express</option>
                      <option value="GrabExpress">GrabExpress</option>
                      <option value="AhaMove">AhaMove</option>
                      <option value="Khách tự nhận">Khách tự nhận</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pos-delivery-time" style={{ fontSize: '11.5px', marginBottom: '2px' }}>Thời gian giao</label>
                    <select id="pos-delivery-time" value={deliveryTime} onChange={(e) => setDeliveryTime(e.target.value)} style={{ width: '100%', fontSize: '12px', padding: '6px 7px' }}>
                      <option value="Giao nhanh 2–4 giờ">Giao nhanh 2–4 giờ</option>
                      <option value="Khung 08:00 - 12:00">Khung 08:00 - 12:00</option>
                      <option value="Khung 14:00 - 18:00">Khung 14:00 - 18:00</option>
                      <option value="Khung 18:00 - 21:00">Khung 18:00 - 21:00</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="pos-ship-fee" style={{ fontSize: '11.5px', marginBottom: '2px' }}>Phí vận chuyển (để trống = tự động 25.000đ, miễn phí từ 300.000đ)</label>
                  <input id="pos-ship-fee" type="number" min="0" step="1000" value={shippingFeeOverride} onChange={(e) => setShippingFeeOverride(e.target.value)} placeholder={`Tự động: ${autoShippingFee.toLocaleString()}đ`} style={{ width: '100%', fontSize: '12px', padding: '6px 8px' }} />
                </div>
              </div>
            )}

            {paymentMethod === 'Tiền mặt' ? (
              <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <label htmlFor="pos-cash-received" style={{ fontSize: '12px', fontWeight: 700, marginBottom: 0 }}>Tiền khách đưa</label>
                  <input
                    id="pos-cash-received"
                    type="number"
                    min="0"
                    step="1000"
                    value={cashReceivedInput}
                    onChange={(e) => setCashReceivedInput(e.target.value)}
                    placeholder={tongThanhToan.toLocaleString()}
                    style={{ width: '130px', textAlign: 'right', fontSize: '12.5px', fontWeight: 700, padding: '5px 8px' }}
                  />
                </div>
                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                  <button type="button" className="btn-outline" style={{ padding: '2px 7px', fontSize: '11px' }} onClick={() => setCashReceivedInput(String(tongThanhToan))}>Đúng tiền</button>
                  {[100000, 200000, 500000].map((amt) => (
                    <button key={amt} type="button" className="btn-outline" style={{ padding: '2px 7px', fontSize: '11px' }} onClick={() => setCashReceivedInput(String(amt))}>
                      {(amt / 1000).toLocaleString()}k
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', paddingTop: '4px', borderTop: '1px dashed #D1D5DB' }}>
                  <span>{cashShortAmount > 0 && cashReceivedInput !== '' ? 'Khách đưa còn thiếu' : 'Tiền thối lại khách'}</span>
                  <b style={{ color: cashShortAmount > 0 && cashReceivedInput !== '' ? '#B91C1C' : '#166534' }}>
                    {cashShortAmount > 0 && cashReceivedInput !== ''
                      ? `-${cashShortAmount.toLocaleString()}đ`
                      : `${cashChangeAmount.toLocaleString()}đ`}
                  </b>
                </div>
              </div>
            ) : (
              <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#991B1B' }}>Chọn kênh thanh toán VNPAY QR / Ngân hàng:</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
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
                        padding: '6px 7px',
                        borderRadius: '6px',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        border: vnpaySubOption === opt.id ? '1.5px solid #D32F2F' : '1px solid #D1D5DB',
                        background: vnpaySubOption === opt.id ? '#FFFFFF' : '#F9FAFB',
                        color: vnpaySubOption === opt.id ? '#B71C1C' : '#374151',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px',
                      }}
                    >
                      <BrandVectorMark name={opt.logo} size={18} />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: '11px', color: '#6B7280' }}>
                  Mở cổng thanh toán VNPAY QR khi bấm <b>Thanh toán QR / CK</b>; chỉ trừ kho &amp; điểm sau khi xác nhận đã nhận tiền.
                </div>
              </div>
            )}
          </div>

          <div className="sapo-total-highlight">
            <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#7F1D1D' }}>Tổng thanh toán</span>
            <b style={{ fontSize: '21px', fontWeight: 900, color: '#D32F2F' }}>{tongThanhToan.toLocaleString()}đ</b>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '9px 10px', fontSize: '12px', whiteSpace: 'nowrap', color: '#B91C1C', borderColor: '#FCA5A5' }}
              disabled={cart.length === 0 || checkingOut}
              onClick={handleClearCurrentCart}
              title="Hủy giỏ hàng hiện tại"
            >
              Hủy đơn
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '9px 10px', fontSize: '12px', whiteSpace: 'nowrap' }}
              disabled={cart.length === 0 || checkingOut}
              onClick={handleParkCurrentOrder}
              title="Lưu tạm hóa đơn đang lập để phục vụ khách tiếp theo"
            >
              Lưu tạm
            </button>
            <button type="button" className="btn-red" style={{ flex: 1, padding: '10px 12px', fontSize: '13.5px', whiteSpace: 'nowrap' }} disabled={checkingOut || cart.length === 0} onClick={handleCheckout}>
              {checkingOut ? 'Đang xử lý...' : paymentMethod === 'Tiền mặt' ? 'Thanh toán' : 'Thanh toán QR / CK'}
            </button>
            <button type="button" className="btn-outline" style={{ padding: '10px 12px', fontSize: '13px', whiteSpace: 'nowrap' }} onClick={handleOpenCloseShift}>
              Chốt ca
            </button>
          </div>
        </aside>
      </section>

      {/* KHU QUẢN LÝ THỐNG NHẤT: HÓA ĐƠN & CHỐT CA */}
      <section id="pos-invoice-section" className="wm-invoice-card">
        <div className="wm-member-tabs" role="tablist" aria-label="Quản lý Hóa đơn và Chốt ca">
          <button
            type="button"
            role="tab"
            aria-selected={invoiceSectionTab === 'INVOICES'}
            className={`wm-member-tab ${invoiceSectionTab === 'INVOICES' ? 'active' : ''}`}
            onClick={() => setInvoiceSectionTab('INVOICES')}
          >
            Hóa đơn bán hàng ({invoices.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={invoiceSectionTab === 'ONLINE_ORDERS'}
            className={`wm-member-tab ${invoiceSectionTab === 'ONLINE_ORDERS' ? 'active' : ''}`}
            onClick={() => setInvoiceSectionTab('ONLINE_ORDERS')}
          >
            Đơn hàng Online ({pendingOnlineOrdersCount} chờ · {onlineOrdersList.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={invoiceSectionTab === 'SHIFTS'}
            className={`wm-member-tab ${invoiceSectionTab === 'SHIFTS' ? 'active' : ''}`}
            onClick={() => {
              setInvoiceSectionTab('SHIFTS');
              refreshExpectedCash(false);
            }}
          >
            Thu chi &amp; Chốt ca ({shiftHistory.length})
          </button>
          <button
            type="button"
            className="btn-outline"
            style={{ marginLeft: 'auto', padding: '6px 12px', fontSize: '12.5px' }}
            onClick={() =>
              document
                .getElementById('pos-cart-panel')
                ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
            }
          >
            Giỏ đang mở ({totalCartItems} món)
          </button>
        </div>

        {invoiceSectionTab === 'ONLINE_ORDERS' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <SectionHeader
              title="Tiếp nhận & Xử lý đơn hàng trực tuyến (View Khách hàng <-> WinMart POS)"
              description="Kiểm tra tồn kho, đánh dấu nhặt hàng, đề xuất thay thế theo yêu cầu khách và đồng bộ trạng thái về tài khoản khách hàng"
              badge={`${pendingOnlineOrdersCount} đơn chờ xử lý`}
            />

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {['ALL', ...WINMART_ORDER_STATUSES].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={onlineStatusFilter === st ? 'btn-red' : 'btn-outline'}
                  style={{ padding: '5px 11px', fontSize: '12px' }}
                  onClick={() => setOnlineStatusFilter(st)}
                >
                  {st === 'ALL' ? `Tất cả (${onlineOrdersList.length})` : `${st} (${onlineOrdersList.filter((x) => x.OrderStatus === st).length})`}
                </button>
              ))}
            </div>

            {filteredOnlineOrders.length === 0 ? (
              <div className="wm-member-box" style={{ textAlign: 'center', color: '#6B7280' }}>
                Chưa có đơn hàng trực tuyến nào thuộc trạng thái này.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) minmax(300px, 1fr)', gap: '12px', alignItems: 'start' }}>
                <div className="wm-pos-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Mã đơn</th>
                        <th>Khách &amp; Giao hàng</th>
                        <th>Tổng tiền</th>
                        <th>Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOnlineOrders.map((ord) => {
                        const isSel = activeOnlineOrder?.MaHD === ord.MaHD;
                        return (
                          <tr
                            key={ord.MaHD}
                            onClick={() => {
                              setSelectedOnlineCode(ord.MaHD);
                              setOnlineCarrierInput(ord.DonViVanChuyen || 'WinMart Giao Nhanh 2h');
                            }}
                            style={{ cursor: 'pointer', background: isSel ? '#FFF5F5' : undefined }}
                          >
                            <td>
                              <b>#{ord.MaHD}</b>
                              <div style={{ fontSize: '11px', color: '#6B7280' }}>{ord.NgayTao ? new Date(ord.NgayTao).toLocaleString('vi-VN') : '-'}</div>
                            </td>
                            <td>
                              <div style={{ fontWeight: 700, color: '#111827' }}>{ord.NguoiNhan || ord.TenKH || 'Khách Online'}</div>
                              <div style={{ fontSize: '11.5px', color: '#4B5563' }}>{ord.DiaChiGiaoHang || '-'}</div>
                            </td>
                            <td><b style={{ color: '#D32F2F' }}>{Number(ord.TongTien || 0).toLocaleString()}đ</b></td>
                            <td>
                              <span className={ord.OrderStatus === 'Đã hủy' ? 'badge-danger' : ord.OrderStatus === 'Đã giao thành công' ? 'badge-ok' : 'badge-warning'} style={{ whiteSpace: 'nowrap' }}>
                                {ord.OrderStatus}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {activeOnlineOrder && (
                  <div className="wm-member-box" style={{ background: '#FFFFFF', border: '1px solid #FECACA', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #F3F4F6', paddingBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                      <b style={{ color: '#D32F2F', fontSize: '14.5px' }}>Soạn &amp; xử lý đơn #{activeOnlineOrder.MaHD}</b>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          style={{
                            padding: '4px 9px',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            borderRadius: '6px',
                            border: '1px solid #00B14F',
                            background: '#F0FDF4',
                            color: '#007A33',
                            cursor: 'pointer',
                          }}
                          onClick={() => setActiveGrabOrder(activeOnlineOrder)}
                        >
                          Điều phối GrabExpress
                        </button>
                        <button type="button" className="btn-outline" style={{ padding: '4px 9px', fontSize: '11.5px' }} onClick={() => handleOpenInvoiceDetail(activeOnlineOrder)}>
                          Xem HĐĐT &amp; QR
                        </button>
                      </div>
                    </div>
                    <div style={{ fontSize: '12px', color: '#374151', lineHeight: 1.55 }}>
                      <div><b>Khách nhận:</b> {activeOnlineOrder.NguoiNhan || activeOnlineOrder.TenKH || 'Khách lẻ'} ({activeOnlineOrder.SdtNguoiNhan || activeOnlineOrder.MaKH || '-'})</div>
                      <div><b>Giao đến:</b> {activeOnlineOrder.DiaChiGiaoHang || '-'}</div>
                      <div><b>Cửa hàng xử lý:</b> {activeOnlineOrder.DonViVanChuyen || 'WinMart Giao Nhanh 2h'}</div>
                      <div>
                        <b>Khi thiếu hàng:</b>{' '}
                        <span style={{ color: '#B71C1C', fontWeight: 700 }}>
                          {activeOnlineOrder.SubstitutionMode === 'NO_SUBSTITUTE' ? 'Không thay thế (Hoàn tiền món thiếu)' : 'Nhân viên gọi điện đề xuất SP thay thế'}
                        </span>
                      </div>
                    </div>

                    <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '8px 10px' }}>
                      <b style={{ fontSize: '12px', color: '#111827', display: 'block', marginBottom: '6px' }}>
                        Danh sách nhặt hàng ({Array.isArray(activeOnlineOrder.items) ? activeOnlineOrder.items.length : 0} món):
                      </b>
                      {(Array.isArray(activeOnlineOrder.items) ? activeOnlineOrder.items : []).map((it, idx) => {
                        const code = String(it.MaSP || it.masp || idx);
                        const checked = (activeOnlineOrder.pickedCodes || []).includes(code);
                        return (
                          <label key={`${code}-${idx}`} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', padding: '3px 0', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const cur = Array.isArray(activeOnlineOrder.pickedCodes) ? activeOnlineOrder.pickedCodes : [];
                                const nextPicked = cur.includes(code) ? cur.filter((x) => x !== code) : [...cur, code];
                                updateOnlineOrderWorkflow({
                                  orderCode: activeOnlineOrder.MaHD,
                                  staffUser: user,
                                  pickedCodes: nextPicked,
                                  note: `Đánh dấu nhặt hàng ${it.TenSP || code}`,
                                });
                                setOpsTick((t) => t + 1);
                              }}
                              style={{ accentColor: '#D32F2F' }}
                            />
                            <span style={{ textDecoration: checked ? 'line-through' : 'none', flex: 1 }}>
                              {it.TenSP || code} (x{it.SoLuong || 1})
                            </span>
                            <b>{Number(it.ThanhTien || (it.DonGia || 0) * (it.SoLuong || 1)).toLocaleString()}đ</b>
                          </label>
                        );
                      })}
                    </div>

                    <input
                      value={onlineSubProposal}
                      onChange={(e) => setOnlineSubProposal(e.target.value)}
                      placeholder="Đề xuất SP thay thế nếu thiếu (tùy chọn)..."
                      style={{ fontSize: '12px', padding: '6px 8px' }}
                    />
                    <input
                      value={onlineActionNote}
                      onChange={(e) => setOnlineActionNote(e.target.value)}
                      placeholder="Ghi chú bàn giao / shipper / lý do hủy..."
                      style={{ fontSize: '12px', padding: '6px 8px' }}
                    />

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {getNextOnlineOrderStatus(activeOnlineOrder.OrderStatus) && (
                        <button
                          type="button"
                          className="btn-red"
                          style={{ flex: 1, padding: '7px 10px', fontSize: '12.5px' }}
                          onClick={() => {
                            const nextStatus = getNextOnlineOrderStatus(activeOnlineOrder.OrderStatus);
                            updateOnlineOrderWorkflow({
                              orderCode: activeOnlineOrder.MaHD,
                              nextStatus,
                              staffUser: user,
                              carrierName: onlineCarrierInput || activeOnlineOrder.DonViVanChuyen,
                              substitutionProposal: onlineSubProposal,
                              note: onlineActionNote || `Chuyển sang ${nextStatus}`,
                            });
                            setOnlineActionNote('');
                            setOnlineSubProposal('');
                            setOpsTick((t) => t + 1);
                            showPosToast('success', `Đơn #${activeOnlineOrder.MaHD} đã chuyển sang "${nextStatus}".`);
                          }}
                        >
                          Chuyển: {getNextOnlineOrderStatus(activeOnlineOrder.OrderStatus)}
                        </button>
                      )}
                      {activeOnlineOrder.OrderStatus !== 'Đã hủy' && activeOnlineOrder.OrderStatus !== 'Đã giao thành công' && (
                        <button
                          type="button"
                          className="btn-outline"
                          style={{ padding: '7px 10px', fontSize: '12px', color: '#B91C1C', borderColor: '#FCA5A5' }}
                          onClick={() => {
                            updateOnlineOrderWorkflow({
                              orderCode: activeOnlineOrder.MaHD,
                              nextStatus: 'Đã hủy',
                              staffUser: user,
                              note: onlineActionNote || 'Hết hàng / Khách yêu cầu hủy',
                            });
                            setOnlineActionNote('');
                            setOpsTick((t) => t + 1);
                            showPosToast('success', `Đã hủy đơn #${activeOnlineOrder.MaHD} và thông báo tới khách hàng.`);
                          }}
                        >
                          Hủy đơn
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : invoiceSectionTab === 'INVOICES' ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
              <SectionHeader
                title="Hóa đơn bán hàng (HOADON)"
                description={`Doanh thu danh sách: ${totalInvoiceRevenue.toLocaleString()}đ · Lọc theo hình thức TT, khách hàng hoặc mã HĐ`}
                badge={`${invoices.length} HĐ`}
              />
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                {['ALL', 'POS', 'ONLINE'].map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    className={invoiceChannelFilter === ch ? 'btn-red' : 'btn-outline'}
                    style={{ padding: '5px 10px', fontSize: '12px' }}
                    onClick={() => setInvoiceChannelFilter(ch)}
                  >
                    {ch === 'ALL' ? 'Tất cả kênh' : ch === 'POS' ? 'Tại quầy' : 'Online'}
                  </button>
                ))}
                <button type="button" className={invoiceGroupMode === 'PAYMENT' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 11px', fontSize: '12.5px' }} onClick={() => { setInvoiceGroupMode('PAYMENT'); setSelectedInvoiceGroup(''); }}>Theo hình thức TT</button>
                <button type="button" className={invoiceGroupMode === 'CUSTOMER' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 11px', fontSize: '12.5px' }} onClick={() => { setInvoiceGroupMode('CUSTOMER'); setSelectedInvoiceGroup(''); }}>Theo khách hàng</button>
                <form onSubmit={(e) => { e.preventDefault(); loadInvoices(invoiceSearch); }} style={{ display: 'flex', gap: '6px' }}>
                  <input value={invoiceSearch} onChange={(e) => setInvoiceSearch(e.target.value)} placeholder="Mã HĐ hoặc SĐT..." style={{ width: '165px', fontSize: '13px', padding: '6px 8px' }} />
                  <button type="submit" className="btn-outline" style={{ padding: '6px 11px', fontSize: '12.5px' }}>Tra cứu</button>
                </form>
                <button
                  type="button"
                  className="btn-red"
                  style={{ padding: '6px 11px', fontSize: '12.5px', whiteSpace: 'nowrap' }}
                  onClick={() => {
                    setQrLookupError('');
                    setQrLookupInput('');
                    setShowQrLookupModal(true);
                  }}
                >
                  Quét / Tra cứu QR HĐ
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
              {invoices.length > 0 && (
                <button type="button" className={selectedInvoiceGroup === '__ALL__' && !invoiceSearch.trim() ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={() => { setInvoiceSearch(''); setSelectedInvoiceGroup((prev) => (prev === '__ALL__' ? '' : '__ALL__')); }}>
                  Tất cả ({invoices.length} HĐ)
                </button>
              )}
              {invoiceGroups.map((grp) => {
                const active = selectedInvoiceGroup === grp.key && !invoiceSearch.trim();
                return (
                  <button key={grp.key} type="button" className={active ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={() => { setInvoiceSearch(''); setSelectedInvoiceGroup(active ? '' : grp.key); }}>
                    {grp.key} ({grp.count} HĐ · {grp.total.toLocaleString()}đ)
                  </button>
                );
              })}
            </div>

            {visibleInvoices.length > 0 ? (
              <div className="wm-pos-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Mã HĐ</th>
                      <th>Thời gian</th>
                      <th>Kênh / Giao nhận</th>
                      <th>Thu ngân</th>
                      <th>Khách hàng</th>
                      <th>Hình thức</th>
                      <th>Giảm giá</th>
                      <th>Tổng tiền</th>
                      <th>HĐĐT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleInvoices.map((hd, idx) => {
                      const code = pick(hd, 'MaHD', 'mahd');
                      const cached = getCachedEInvoiceMeta(code);
                      const kenh = pick(hd, 'KenhBanHang', 'kenhbanhang') || cached?.KenhBanHang || 'Tại quầy';
                      return (
                        <tr key={`${code ?? 'hd'}-${idx}`} style={{ cursor: 'pointer' }} onClick={() => handleOpenInvoiceDetail(hd)}>
                          <td><b>{code}</b></td>
                          <td>{pick(hd, 'NgayTao', 'ngaytao') ? new Date(pick(hd, 'NgayTao', 'ngaytao')).toLocaleString('vi-VN') : '-'}</td>
                          <td><span className={/online/i.test(String(kenh)) ? 'badge-warning' : 'badge-ok'} style={{ whiteSpace: 'nowrap' }}>{kenh}</span></td>
                          <td>{pick(hd, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv') || '-'}</td>
                          <td>{pick(hd, 'MaKH', 'makh') || 'Khách lẻ'}</td>
                          <td>{pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') || '-'}</td>
                          <td>{Number(pick(hd, 'SoTienGiamGia', 'sotiengiamgia') ?? 0).toLocaleString()}đ</td>
                          <td><b style={{ color: '#D32F2F' }}>{Number(pick(hd, 'TongTien', 'tongtien') ?? 0).toLocaleString()}đ</b></td>
                          <td onClick={(e) => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>
                            <button type="button" className="wh-action-btn" onClick={() => handleOpenInvoiceDetail(hd)}>Xem HĐĐT</button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="wm-member-box" style={{ textAlign: 'center', color: '#6B7280' }}>
                Chưa có hóa đơn nào phù hợp.
              </div>
            )}
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <SectionHeader
                title="Chốt ca & Đối soát tiền mặt (CALAMVIEC)"
                description={`Thu ngân: ${user?.HoTen || user?.TenNhanVien || user?.MaNV || '-'} · Đồng bộ trực tiếp với hóa đơn tiền mặt`}
                badge={shiftName}
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn-outline" style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={() => refreshExpectedCash(false)}>
                  Làm mới đối soát
                </button>
                <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={handleOpenCloseShift}>
                  Lập phiếu chốt ca
                </button>
              </div>
            </div>

            <div className="wm-shift-kpi-grid">
              <div className="wm-member-box">
                <div style={{ fontSize: '12px', color: '#6B7280' }}>Tiền mặt hệ thống hôm nay</div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#D32F2F', marginTop: '4px' }}>
                  {Number(expectedCashInfo?.TienMatHeThong || 0).toLocaleString()}đ
                </div>
                <div style={{ fontSize: '11.5px', color: '#6B7280' }}>
                  {Number(expectedCashInfo?.SoDonTienMat || 0)} đơn tiền mặt (đối soát két)
                </div>
              </div>
              <div className="wm-member-box">
                <div style={{ fontSize: '12px', color: '#6B7280' }}>Chuyển khoản / VNPAY QR (Tách biệt)</div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#1D4ED8', marginTop: '4px' }}>
                  {Number(expectedCashInfo?.TienChuyenKhoanQR || 0).toLocaleString()}đ
                </div>
                <div style={{ fontSize: '11.5px', color: '#6B7280' }}>
                  {Number(expectedCashInfo?.SoDonChuyenKhoanQR || 0)} đơn QR/CK · Không tính vào tiền két
                </div>
              </div>
              <div className="wm-member-box">
                <div style={{ fontSize: '12px', color: '#6B7280' }}>Tiền két đầu ca mặc định</div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#111827', marginTop: '4px' }}>
                  {Number(openingCash || 0).toLocaleString()}đ
                </div>
                <div style={{ fontSize: '11.5px', color: '#6B7280' }}>Có thể chỉnh khi lập phiếu</div>
              </div>
              <div className="wm-member-box">
                <div style={{ fontSize: '12px', color: '#6B7280' }}>Số ca đã chốt lưu máy</div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#991B1B', marginTop: '4px' }}>
                  {shiftHistory.length} ca
                </div>
                <div style={{ fontSize: '11.5px', color: '#6B7280' }}>Cập nhật sau mỗi lần chốt</div>
              </div>
            </div>

            {/* Sổ Thu / Chi tiền mặt trong ca (CALAMVIEC) */}
            <div className="wm-member-box" style={{ background: '#FFFFFF', border: '1px solid #FECACA', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <b style={{ color: '#D32F2F', fontSize: '13.5px' }}>Quản lý thu chi tiền mặt trong ca</b>
                  <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '2px' }}>
                    Tiền dự kiến cuối ca = Đầu ca ({shiftCashReconciliation.openingCash.toLocaleString()}đ) + Thu POS ({shiftCashReconciliation.posCashSales.toLocaleString()}đ) + Thu khác ({shiftCashReconciliation.otherCashIn.toLocaleString()}đ) − Chi duyệt ({shiftCashReconciliation.approvedCashOut.toLocaleString()}đ) ={' '}
                    <b style={{ color: '#B71C1C' }}>{shiftCashReconciliation.expectedClosingCash.toLocaleString()}đ</b>
                  </div>
                </div>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const amt = Number(cashEntryAmount || 0);
                  if (!amt || !cashEntryReason.trim()) return;
                  const next = addCashLedgerEntry({
                    type: cashEntryType,
                    amount: amt,
                    reason: cashEntryReason,
                    staffUser: user,
                    shiftName,
                  });
                  setCashLedgerEntries(next);
                  setCashEntryAmount('');
                  setCashEntryReason('');
                  showPosToast('success', 'Đã ghi nhận chứng từ thu/chi tiền mặt trong ca.');
                }}
                style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}
              >
                <select value={cashEntryType} onChange={(e) => setCashEntryType(e.target.value)} style={{ fontSize: '12.5px', padding: '6px 8px' }}>
                  <option value="OUT">Chi nội bộ được duyệt (-)</option>
                  <option value="IN">Thu tiền mặt khác (+)</option>
                </select>
                <input type="number" min="1000" step="1000" value={cashEntryAmount} onChange={(e) => setCashEntryAmount(e.target.value)} placeholder="Số tiền (đ)..." required style={{ width: '135px', fontSize: '12.5px', padding: '6px 8px' }} />
                <input value={cashEntryReason} onChange={(e) => setCashEntryReason(e.target.value)} placeholder="Nội dung (VD: Đổi tiền lẻ, mua túi đóng gói, thu chênh lệch)..." required style={{ flex: 1, minWidth: '200px', fontSize: '12.5px', padding: '6px 8px' }} />
                <button type="submit" className="btn-red" style={{ padding: '6px 12px', fontSize: '12px' }}>Ghi sổ thu chi</button>
              </form>
              {shiftCashReconciliation.todayEntries.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '140px', overflowY: 'auto' }}>
                  {shiftCashReconciliation.todayEntries.map((ce) => (
                    <div key={ce.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '4px 8px', background: '#F9FAFB', borderRadius: '6px' }}>
                      <span><b>#{ce.id}</b> · {ce.reason} <span style={{ color: '#6B7280' }}>({ce.staffName})</span></span>
                      <b style={{ color: ce.type === 'IN' ? '#15803D' : '#B91C1C' }}>
                        {ce.type === 'IN' ? '+' : '-'}{Number(ce.amount || 0).toLocaleString()}đ
                      </b>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {shiftHistory.length > 0 ? (
              <div className="wm-pos-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Mã ca</th>
                      <th>Thời gian</th>
                      <th>Tên ca</th>
                      <th>Thu ngân</th>
                      <th>Đầu ca</th>
                      <th>Hệ thống</th>
                      <th>Thực tế</th>
                      <th>Chênh lệch</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shiftHistory.map((row) => {
                      const diff = Number(row.ChenhLech || 0);
                      return (
                        <tr key={row.MaCa}>
                          <td><b>{row.MaCa}</b></td>
                          <td>{row.ThoiGian ? new Date(row.ThoiGian).toLocaleString('vi-VN') : '-'}</td>
                          <td>{row.TenCa}</td>
                          <td>{row.ThuNgan || '-'}</td>
                          <td>{Number(row.TienKetDauCa || 0).toLocaleString()}đ</td>
                          <td>{Number(row.TienMatHeThong || 0).toLocaleString()}đ</td>
                          <td><b>{Number(row.DoanhThuTienMatThucTe || 0).toLocaleString()}đ</b></td>
                          <td style={{ color: diff === 0 ? '#15803D' : '#B71C1C', fontWeight: 700 }}>
                            {diff > 0 ? `+${diff.toLocaleString()}đ` : `${diff.toLocaleString()}đ`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="wm-member-box" style={{ textAlign: 'center', color: '#6B7280' }}>
                Chưa có lịch sử chốt ca nào được ghi nhận. Bấm <b>Lập phiếu chốt ca</b> để đối soát và chốt ca.
              </div>
            )}
          </div>
        )}
      </section>

      {showMemberModal && (
        <DetailModal title="Quản lý Khách hàng & Hội viên WinClub" subtitle={customer ? `Đang chọn: ${pick(customer, 'TenKH', 'tenkh')} (${pick(customer, 'MaKH', 'makh')}) · ${customerPoints} điểm · ${customerTier?.name}` : 'Tra cứu hội viên, thiết lập hạng chiết khấu, tích điểm và đổi điểm giảm giá POS'} width="760px" onClose={() => setShowMemberModal(false)}>
          <div className="wm-member-tabs" role="tablist" aria-label="Phân mục hội viên">
            {[
              { id: 'TIER', label: 'Hạng thành viên' },
              { id: 'EARN', label: 'Tích điểm' },
              { id: 'REDEEM', label: 'Đổi điểm' },
              { id: 'LOOKUP', label: 'Tra cứu & nhóm' },
            ].map((tabItem) => (
              <button key={tabItem.id} type="button" role="tab" aria-selected={memberTab === tabItem.id} className={`wm-member-tab ${memberTab === tabItem.id ? 'active' : ''}`} onClick={() => setMemberTab(tabItem.id)}>
                {tabItem.label}
              </button>
            ))}
          </div>

          {memberTab === 'TIER' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="wm-member-box">
                {customer ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <span>Hội viên hiện tại: <b>{pick(customer, 'TenKH', 'tenkh')}</b> · Điểm: <b>{customerPoints}</b> · Phân hạng: <b style={{ color: '#D32F2F' }}>{customerTier?.name}</b></span>
                    <span className="wm-badge wm-badge-ok">Đang áp dụng: -{effectiveDiscountPct}%</span>
                  </div>
                ) : (
                  <span>Chưa chọn hội viên vào giỏ POS. Hãy chọn hội viên ở tab <b>Tra cứu &amp; nhóm</b> hoặc nhập SĐT trong thẻ hóa đơn.</span>
                )}
              </div>

              <div className="wm-pos-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Hạng thành viên</th>
                      <th>Chi tiêu / Điểm</th>
                      <th>Chiết khấu (%)</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MEMBER_TIERS.map((tier) => {
                      const isCurrentTier = customerTier?.id === tier.id;
                      const isApplied = customer && effectiveDiscountPct === tier.discountPct;
                      return (
                        <tr key={tier.id} style={isCurrentTier ? { backgroundColor: '#FFF5F5' } : undefined}>
                          <td><b>{tier.name}</b>{isCurrentTier && <span className="wm-badge wm-badge-ok" style={{ marginLeft: '8px' }}>Hạng hiện tại</span>}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{tier.minSpend > 0 ? `Từ ${tier.minSpend.toLocaleString()}đ` : 'Mặc định'} · &gt;= {tier.minPoints} điểm</td>
                          <td style={{ whiteSpace: 'nowrap' }}><b style={{ color: '#D32F2F' }}>{tier.discountPct}%</b></td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <button type="button" className={isApplied ? 'btn-red' : 'btn-outline'} style={{ padding: '5px 10px', fontSize: '12px', whiteSpace: 'nowrap' }} disabled={!customer} onClick={() => { setAppliedDiscountPct(tier.discountPct); setShowMemberModal(false); }}>
                              {isApplied ? 'Đang áp dụng' : 'Áp dụng vào giỏ POS'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {memberTab === 'EARN' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="wm-member-box" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div>
                  <label htmlFor="earn-rate-input">Quy tắc tích điểm (VND / 1 điểm)</label>
                  <input id="earn-rate-input" type="number" min="1000" step="1000" value={earnSpendPerPoint} onChange={(e) => setEarnSpendPerPoint(Math.max(1000, Number(e.target.value) || 10000))} style={{ width: '100%' }} />
                  <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>
                    Tính trên tổng tiền sau giảm giá và chỉ cộng khi hóa đơn hoàn tất.
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '4px' }}>
                  <div>Tạm tính giỏ POS: <b>{tamTinh.toLocaleString()}đ</b></div>
                  <div>Tổng sau giảm giá: <b style={{ color: '#D32F2F' }}>{subtotalAfterDiscount.toLocaleString()}đ</b></div>
                  <div>Số dư hiện có: <b>{customerPoints.toLocaleString()} điểm</b> · Sau GD: <b style={{ color: '#D32F2F' }}>{afterOrderPoints.toLocaleString()} điểm</b></div>
                  <div>Điểm dự kiến cộng: <b style={{ color: '#166534' }}>+{estimatedEarnedPoints.toLocaleString()} điểm</b></div>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn-red" disabled={!customer} onClick={() => { setAppliedDiscountPct(customerTier?.discountPct || 5); setShowMemberModal(false); }}>
                  Áp dụng ưu đãi hội viên vào giỏ POS
                </button>
              </div>
            </div>
          )}

          {memberTab === 'REDEEM' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="wm-member-box" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div>
                  <label htmlFor="redeem-value-input">Quy tắc đổi thưởng (1 điểm = VND)</label>
                  <input id="redeem-value-input" type="number" min="100" step="100" value={pointValueVnd} onChange={(e) => setPointValueVnd(Math.max(100, Number(e.target.value) || 100))} style={{ width: '100%' }} />
                  <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>
                    Dùng tối đa {maxRedeemPointsPos.toLocaleString()} điểm (chống trừ trùng bằng <code>idempotency_key</code>, tự hoàn điểm khi hủy đơn).
                  </div>
                </div>
                <div>
                  <label htmlFor="redeem-pts-input">Số điểm muốn đổi (tối đa {maxRedeemPointsPos} điểm)</label>
                  <input id="redeem-pts-input" type="number" min="0" max={maxRedeemPointsPos} value={redeemInputPoints} onChange={(e) => setRedeemInputPoints(e.target.value)} disabled={!customer} style={{ width: '100%' }} />
                  {customer && (
                    <div style={{ fontSize: '11.5px', color: '#374151', marginTop: '4px' }}>
                      Hiện có: <b>{customerPoints}đ</b> · Dùng: <b style={{ color: '#B71C1C' }}>-{safeRedeemPointsUsed}</b> · Sau GD: <b style={{ color: '#D32F2F' }}>{afterOrderPoints}</b>
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn-outline" disabled={!customer} onClick={async () => { const ledger = await getLoyaltyLedgerApi(pick(customer, 'MaKH', 'makh')); setLoyaltyLedger(Array.isArray(ledger?.transactions) ? ledger.transactions : []); }}>
                  Tải sổ cái điểm
                </button>
                <button type="button" className="btn-red" disabled={!customer || customerPoints <= 0} onClick={() => { const cleanPts = Math.min(customerPoints, Math.max(0, Math.floor(Number(redeemInputPoints) || 0))); setRedeemPointsUsed(cleanPts); setShowMemberModal(false); }}>
                  Áp dụng giảm giá vào giỏ POS
                </button>
              </div>
              {customer && (
                <div className="wm-pos-table-wrap">
                  <table>
                    <thead><tr><th>Loại GD</th><th>Mã HĐ</th><th>Điểm (+/-)</th><th>Quy đổi</th><th>Số dư sau GD</th><th>Ghi chú</th></tr></thead>
                    <tbody>
                      {loyaltyLedger.length === 0 ? (
                        <tr><td colSpan={6} style={{ textAlign: 'center', color: '#6B7280' }}>Bấm "Tải sổ cái điểm" hoặc thanh toán đơn mới để xem lịch sử cộng/trừ/hoàn điểm.</td></tr>
                      ) : (
                        loyaltyLedger.map((tx, idx) => (
                          <tr key={`${tx.idempotency_key || idx}-${idx}`}>
                            <td><b>{tx.tx_type}</b></td>
                            <td>{tx.invoice_code || '-'}</td>
                            <td><b style={{ color: Number(tx.points_delta) >= 0 ? '#166534' : '#B71C1C' }}>{Number(tx.points_delta) >= 0 ? `+${tx.points_delta}` : tx.points_delta}</b></td>
                            <td>{Number(tx.vnd_equivalent || 0).toLocaleString()}đ</td>
                            <td><b>{tx.balance_after}</b></td>
                            <td style={{ fontSize: '12px' }}>{tx.note}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {memberTab === 'LOOKUP' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input value={memberSearchQuery} onChange={(e) => setMemberSearchQuery(e.target.value)} placeholder="Nhập SĐT hoặc tên khách hàng..." style={{ flex: 1, minWidth: '200px', fontSize: '13px', padding: '7px 10px' }} />
                <button type="button" className="btn-outline" style={{ padding: '7px 12px', fontSize: '12.5px' }} disabled={lookingUpCustomer || !memberSearchQuery.trim()} onClick={() => lookupAndSelectCustomer(memberSearchQuery)}>
                  {lookingUpCustomer ? 'Đang tìm...' : 'Tra cứu API theo SĐT'}
                </button>
                <button type="button" className="btn-red" style={{ padding: '7px 12px', fontSize: '12.5px' }} onClick={() => { setRegSdt(memberSearchQuery.trim()); setShowMemberModal(false); setShowRegisterModal(true); }}>
                  + Đăng ký hội viên
                </button>
              </div>
              <div className="wm-pos-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Thông tin</th>
                      <th>Điện thoại</th>
                      <th>Đơn hàng</th>
                      <th>Tổng chi tiêu</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCustomerSummaries.map((row) => (
                      <tr key={row.key}>
                        <td><b>{row.name}</b></td>
                        <td>{row.phone}</td>
                        <td><b>{row.orderCount}</b></td>
                        <td><b style={{ color: '#D32F2F' }}>{row.totalSpend.toLocaleString()}đ</b></td>
                        <td>
                          {row.isMember ? (
                            <button type="button" className="wm-text-btn" onClick={async () => { const found = await lookupAndSelectCustomer(row.maKH); if (found) setShowMemberModal(false); }}>
                              Chọn vào giỏ POS
                            </button>
                          ) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </DetailModal>
      )}

      {showRegisterModal && (
        <DetailModal title="Đăng ký hội viên khách hàng" width="440px" onClose={() => setShowRegisterModal(false)}>
          <form onSubmit={handleRegisterCustomer} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div><label htmlFor="reg-sdt">Số điện thoại (MaKH)</label><input id="reg-sdt" value={regSdt} onChange={(e) => setRegSdt(e.target.value)} required style={{ width: '100%' }} /></div>
            <div><label htmlFor="reg-ten">Họ tên khách hàng</label><input id="reg-ten" value={regTenKH} onChange={(e) => setRegTenKH(e.target.value)} placeholder="Nguyễn Văn A" required style={{ width: '100%' }} /></div>
            <div><label htmlFor="reg-diem">Điểm tích lũy ban đầu</label><input id="reg-diem" type="number" min="0" value={regDiem} onChange={(e) => setRegDiem(e.target.value)} style={{ width: '100%' }} /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowRegisterModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={registering}>{registering ? 'Đang lưu...' : 'Lưu hội viên'}</button>
            </div>
          </form>
        </DetailModal>
      )}

      {showCloseShiftModal && (
        <DetailModal title="Chốt ca làm việc (CALAMVIEC)" width="460px" onClose={() => setShowCloseShiftModal(false)}>
          <form onSubmit={handleCloseShift} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {expectedCashInfo && (
              <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '10px', fontSize: '13px', lineHeight: 1.6 }}>
                <div>Tiền mặt hệ thống hôm nay: <b>{Number(expectedCashInfo.TienMatHeThong || 0).toLocaleString()}đ</b> ({Number(expectedCashInfo.SoDonTienMat || 0)} đơn)</div>
                <div>Chuyển khoản / VNPAY QR hôm nay (tách biệt): <b style={{ color: '#1D4ED8' }}>{Number(expectedCashInfo.TienChuyenKhoanQR || 0).toLocaleString()}đ</b> ({Number(expectedCashInfo.SoDonChuyenKhoanQR || 0)} đơn)</div>
                <div>Tổng két tiền mặt dự kiến (Đầu ca + Tiền mặt): <b style={{ color: '#D32F2F' }}>{(Number(openingCash || 0) + Number(expectedCashInfo.TienMatHeThong || 0)).toLocaleString()}đ</b></div>
              </div>
            )}
            <div><label htmlFor="shift-name">Tên ca</label><input id="shift-name" value={shiftName} onChange={(e) => setShiftName(e.target.value)} required style={{ width: '100%' }} /></div>
            <div><label htmlFor="shift-open">Tiền két đầu ca (đ)</label><input id="shift-open" type="number" min="0" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} required style={{ width: '100%' }} /></div>
            <div><label htmlFor="shift-actual">Doanh thu tiền mặt thực tế (đ)</label><input id="shift-actual" type="number" min="0" value={actualCash} onChange={(e) => setActualCash(e.target.value)} required style={{ width: '100%' }} /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowCloseShiftModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={closingShift}>{closingShift ? 'Đang chốt ca...' : 'Xác nhận chốt ca'}</button>
            </div>
          </form>
        </DetailModal>
      )}

      {staffModalProduct && (
        <DetailModal title={`${staffModalProduct.MaSP} - ${staffModalProduct.TenSP}`} subtitle={`${staffModalProduct.TenLoai || 'Sản phẩm'} · ${staffModalProduct.NhomBaoQuan || 'Thường'}`} width="680px" onClose={() => setStaffModalProduct(null)}>
          <div className="wm-modal-brand-box">
            <img className="wm-modal-brand-logo" src={resolveMediaSrc(staffModalProduct.BrandLogo, 'brand')} alt={staffModalProduct.BrandName || staffModalProduct.TenNCC || 'Thương hiệu'} onError={handleBrandImgError} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#991B1B' }}>
                {staffModalProduct.BrandName || staffModalProduct.TenNCC || 'WinMart'}
                {staffModalProduct.BrandId ? ` (${staffModalProduct.BrandId})` : ''}
              </div>
              <img className="wm-modal-brand-banner" src={resolveMediaSrc(staffModalProduct.BannerUrl, 'banner')} alt={`Banner ${staffModalProduct.BrandName || 'WinMart'}`} onError={handleBannerImgError} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <button type="button" className={staffModalMode === 'DETAIL' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={() => setStaffModalMode('DETAIL')}>Xem chi tiết</button>
            <button type="button" className={staffModalMode === 'EDIT' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 12px', fontSize: '12.5px' }} disabled={!canEditProduct} onClick={() => setStaffModalMode('EDIT')}>Chỉnh sửa sản phẩm</button>
            <button type="button" className={staffModalMode === 'IMPORT' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 12px', fontSize: '12.5px' }} disabled={!isManager} onClick={() => setStaffModalMode('IMPORT')}>Nhập thêm hàng</button>
            <button type="button" className="wm-text-btn danger" style={{ padding: '6px 12px', fontSize: '12.5px' }} disabled={!isManager || staffModalProduct.SoLuongTonKho <= 0 || stoppingCode === staffModalProduct.MaSP} onClick={() => handleQuickStopSelling(staffModalProduct)}>
              {staffModalProduct.SoLuongTonKho <= 0 ? 'Đã ngừng bán' : 'Ngừng bán'}
            </button>
          </div>

          {staffModalMode === 'DETAIL' && (
            <div className="wm-staff-meta-box" style={{ padding: '12px', fontSize: '13.5px', lineHeight: 1.75 }}>
              <div>Mô tả: <b>{staffModalProduct.MoTa || '-'}</b></div>
              <div>Nhà cung cấp: <b>{staffModalProduct.TenNCC}</b> {staffModalProduct.MaNCC ? `(${staffModalProduct.MaNCC})` : ''}</div>
              <div>
                {!isCashier ? (
                  <>Giá nhập: <b>{staffModalProduct.GiaNhap > 0 ? `${staffModalProduct.GiaNhap.toLocaleString()}đ` : '-'}</b> · </>
                ) : null}
                Giá bán niêm yết: <b>{staffModalProduct.GiaBan.toLocaleString()}đ</b> · Giá áp dụng: <b style={{ color: '#D32F2F' }}>{staffModalProduct.GiaApDung.toLocaleString()}đ</b>
              </div>
              <div>Tồn kho hiện tại: <b>{staffModalProduct.SoLuongTonKho} {staffModalProduct.DonVi}</b> · HSD: <b>{formatDateVN(staffModalProduct.HSD)}</b> ({formatExpiryHint(staffModalProduct.HSD, staffModalProduct.SoNgayConLai)})</div>
            </div>
          )}

          {staffModalMode === 'EDIT' && canEditProduct && (
            <form onSubmit={handleSaveQuickEdit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '10px' }}>
              <div><label htmlFor="pos-edit-tensp">Tên sản phẩm</label><input id="pos-edit-tensp" value={editTenSP} onChange={(e) => setEditTenSP(e.target.value)} required style={{ width: '100%' }} /></div>
              <div><label htmlFor="pos-edit-maloai">Loại / Bảo quản</label><select id="pos-edit-maloai" value={editMaLoai} onChange={(e) => setEditMaLoai(e.target.value)} style={{ width: '100%' }}>{categories.map((c) => { const code = String(pick(c, 'MaLoai', 'maloai') ?? ''); return <option key={code} value={code}>{code} - {pick(c, 'TenLoai', 'tenloai')}</option>; })}</select></div>
              <div><label htmlFor="pos-edit-mancc">Nhà cung cấp</label><select id="pos-edit-mancc" value={editMaNCC} onChange={(e) => setEditMaNCC(e.target.value)} style={{ width: '100%' }}>{suppliers.map((s) => { const code = String(pick(s, 'MaNCC', 'mancc') ?? ''); return <option key={code} value={code}>{code} - {pick(s, 'TenNCC', 'tenncc')}</option>; })}</select></div>
              <div><label htmlFor="pos-edit-gianhap">Giá nhập (đ)</label><input id="pos-edit-gianhap" type="number" min="0" value={editGiaNhap} onChange={(e) => setEditGiaNhap(e.target.value)} required style={{ width: '100%' }} /></div>
              <div><label htmlFor="pos-edit-giaban">Giá bán (đ)</label><input id="pos-edit-giaban" type="number" min="0" value={editGiaBan} onChange={(e) => setEditGiaBan(e.target.value)} required style={{ width: '100%' }} /></div>
              <div><label htmlFor="pos-edit-donvi">Đơn vị tính</label><input id="pos-edit-donvi" value={editDonVi} onChange={(e) => setEditDonVi(e.target.value)} required style={{ width: '100%' }} /></div>
              <div><label htmlFor="pos-edit-tonkho">Số lượng tồn</label><input id="pos-edit-tonkho" type="number" min="0" value={editTonKho} onChange={(e) => setEditTonKho(e.target.value)} required style={{ width: '100%' }} /></div>
              <div><label htmlFor="pos-edit-hsd">Hạn sử dụng</label><input id="pos-edit-hsd" type="date" value={editHSD} onChange={(e) => setEditHSD(e.target.value)} required style={{ width: '100%' }} /></div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button type="button" className="btn-outline" onClick={() => setStaffModalProduct(null)}>Hủy</button>
                <button type="submit" className="btn-red" disabled={savingProduct}>{savingProduct ? 'Đang lưu...' : 'Lưu cập nhật'}</button>
              </div>
            </form>
          )}

          {staffModalMode === 'IMPORT' && isManager && (
            <form onSubmit={handleQuickImport} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div><label htmlFor="pos-imp-ncc">Nhà cung cấp</label><select id="pos-imp-ncc" value={impMaNCC} onChange={(e) => setImpMaNCC(e.target.value)} style={{ width: '100%' }}>{suppliers.map((s) => { const code = String(pick(s, 'MaNCC', 'mancc') ?? ''); return <option key={code} value={code}>{code} - {pick(s, 'TenNCC', 'tenncc')}</option>; })}</select></div>
              <div><label htmlFor="pos-imp-sl">Số lượng nhập</label><input id="pos-imp-sl" type="number" min="1" required value={impSoLuong} onChange={(e) => setImpSoLuong(e.target.value)} style={{ width: '100%' }} /></div>
              <div><label htmlFor="pos-imp-gia">Đơn giá nhập (đ)</label><input id="pos-imp-gia" type="number" min="0" required value={impDonGia} onChange={(e) => setImpDonGia(e.target.value)} style={{ width: '100%' }} /></div>
              <div><label htmlFor="pos-imp-hsd">Hạn sử dụng lô nhập (tùy chọn)</label><input id="pos-imp-hsd" type="date" value={impHSD} onChange={(e) => setImpHSD(e.target.value)} style={{ width: '100%' }} /></div>
              <div><label htmlFor="pos-imp-status">Trạng thái kiểm tra</label><select id="pos-imp-status" value={impTrangThai} onChange={(e) => setImpTrangThai(e.target.value)} style={{ width: '100%' }}><option value="Đã đạt">Đã đạt</option><option value="Lỗi đổi trả">Lỗi đổi trả</option><option value="Ghi nợ">Ghi nợ</option></select></div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button type="button" className="btn-outline" onClick={() => setStaffModalProduct(null)}>Hủy</button>
                <button type="submit" className="btn-red" disabled={importing}>{importing ? 'Đang nhập...' : 'Xác nhận nhập thêm'}</button>
              </div>
            </form>
          )}
        </DetailModal>
      )}

      {pendingVnpaySession && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, zIndex: 2147483000, background: 'rgba(15, 23, 42, 0.65)' }}
        >
          <VnpayGatewayModal
            orderCode={pendingVnpaySession.orderCode}
            amount={pendingVnpaySession.amount}
            initialOption={pendingVnpaySession.subOption}
            onCancel={() => {
              setPendingVnpaySession(null);
              showPosToast('error', 'Đã hủy giao dịch thanh toán QR / Chuyển khoản.');
            }}
            onSuccessPayment={(info) =>
              executePosCheckoutCommit({
                overrideOrderCode: pendingVnpaySession.orderCode,
                resolvedMethodLabel: info?.methodLabel || 'Thanh toán trực tuyến - VNPAY QR',
                bankName: info?.bankName || '',
                transferContent: info?.transferContent || `VNPAY ${pendingVnpaySession.orderCode}`,
                trangThaiThanhToan: 'Đã thanh toán',
              })
            }
          />
        </div>
      )}

      {showQrLookupModal && (
        <DetailModal
          title="Quét / Tra cứu Hóa đơn điện tử bằng mã QR"
          subtitle="Nhập mã xác thực QR ngẫu nhiên (WMQR-...), đường dẫn tra cứu trên hóa đơn hoặc mã hóa đơn"
          width="520px"
          onClose={() => setShowQrLookupModal(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setQrLookupError('');
              const res = resolveInvoiceLookupQuery(qrLookupInput, invoices);
              if (res.error) {
                setQrLookupError(res.error);
                return;
              }
              if (res.invoice) {
                setShowQrLookupModal(false);
                await handleOpenInvoiceDetail(res.invoice);
                return;
              }
              try {
                const detail = await getInvoiceDetailApi(res.invoiceCode);
                if (detail && (detail.MaHD || detail.mahd)) {
                  setShowQrLookupModal(false);
                  setActiveEInvoice(detail);
                  return;
                }
              } catch {}
              setQrLookupError(`Không tìm thấy hóa đơn ${res.invoiceCode} trong lịch sử giao dịch.`);
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
          >
            <div>
              <label htmlFor="pos-qr-lookup-input">Mã xác thực QR / Link tra cứu / Mã hóa đơn</label>
              <input
                id="pos-qr-lookup-input"
                value={qrLookupInput}
                onChange={(e) => setQrLookupInput(e.target.value)}
                placeholder="VD: WMQR-8K4M2P9X1Q hoặc https://.../?invoiceLookup=HD...&token=..."
                required
                style={{ width: '100%' }}
              />
            </div>
            {qrLookupError && <div className="alert-error">{qrLookupError}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowQrLookupModal(false)}>Đóng</button>
              <button type="submit" className="btn-red">Xác thực &amp; Mở hóa đơn</button>
            </div>
          </form>
        </DetailModal>
      )}

      {activeGrabOrder && (
        <GrabTrackingModal
          order={activeGrabOrder}
          isStaffMode={true}
          staffUser={user}
          onSynced={() => setOpsTick((t) => t + 1)}
          onClose={() => setActiveGrabOrder(null)}
        />
      )}

      {activeEInvoice && (
        <EInvoiceModal
          invoice={activeEInvoice}
          onClose={() => setActiveEInvoice(null)}
          onConfirmPayment={async (maHD) => {
            try {
              const res = await confirmInvoicePaymentApi(maHD);
              saveLocalSyncedInvoice({
                ...activeEInvoice,
                MaHD: maHD,
                TrangThaiThanhToan: 'Đã thanh toán',
                paid_at: res?.paid_at || new Date().toISOString(),
              });
              setActiveEInvoice((prev) =>
                prev ? { ...prev, TrangThaiThanhToan: 'Đã thanh toán', paid_at: res?.paid_at || new Date().toISOString() } : null
              );
              await Promise.all([loadInvoices(invoiceSearch), refreshExpectedCash(false)]);
              showPosToast('success', res?.message || `Đã xác nhận thanh toán cho hóa đơn #${maHD}.`);
            } catch (err) {
              showPosToast('error', 'Lỗi xác nhận thanh toán: ' + err.message);
            }
          }}
          onCancelInvoice={isManager ? async (maHD, reason) => {
            try {
              const res = await cancelRetailInvoiceApi(maHD, reason);
              // Hoàn tồn kho vào shared catalog nếu hóa đơn có danh sách items
              const invItems = Array.isArray(activeEInvoice?.items) ? activeEInvoice.items : [];
              if (invItems.length > 0) {
                const restoreMap = new Map(
                  invItems.map((it) => [
                    String(pick(it, 'MaSP', 'masp') ?? '').trim().toUpperCase(),
                    Number(pick(it, 'SoLuong', 'soluong', 'qty') ?? 0),
                  ])
                );
                const restored = effectiveProducts.map((p) => {
                  const code = String(pick(p, 'MaSP', 'masp') ?? '').trim().toUpperCase();
                  const addBack = restoreMap.get(code) || 0;
                  if (!addBack) return p;
                  const nextStock = Number(pick(p, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0) + addBack;
                  return { ...p, SoLuongTonKho: nextStock, SoLuongTon: nextStock, LocalOverride: true, UpdatedAt: Date.now() };
                });
                recordSaleOrReturnBatch({
                  items: invItems,
                  productsList: effectiveProducts,
                  isReturn: true,
                  refCode: maHD,
                  salesChannel: activeEInvoice?.KenhBanHang || 'Tại quầy',
                  actor: user,
                });
                syncProductsState(restored, 'pos-cancel-restore');
              }
              saveLocalSyncedInvoice({
                ...activeEInvoice,
                MaHD: maHD,
                status: 'cancelled',
                TrangThaiThanhToan: 'Đã hủy & Hoàn tiền',
                cancel_reason: reason,
              });
              setActiveEInvoice((prev) =>
                prev ? { ...prev, status: 'cancelled', TrangThaiThanhToan: 'Đã hủy & Hoàn tiền', cancel_reason: reason } : null
              );
              await Promise.all([loadInvoices(invoiceSearch), refreshExpectedCash(false)]);
              showPosToast('success', res.message || `Đã hủy hóa đơn #${maHD} và hoàn kho/điểm.`);
            } catch (err) {
              showPosToast('error', 'Lỗi hủy hóa đơn: ' + err.message);
            }
          } : undefined}
        />
      )}
    </div>
  );
}