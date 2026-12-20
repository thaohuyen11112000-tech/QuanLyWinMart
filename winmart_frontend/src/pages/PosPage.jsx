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
  checkoutApi,
  getShiftExpectedCashApi,
  closeShiftApi,
} from '../api';
import { CATALOG_IMAGE_PRODUCTS } from '../data/catalogImages.js';
import { BreadcrumbBar, DetailModal, SectionHeader } from '../components/HierarchyUi.jsx';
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

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const DEFAULT_PRODUCT_IMAGE = '/images/products/default-product.png';

const PRODUCT_SVG_FALLBACK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" viewBox="0 0 240 180"><rect width="240" height="180" fill="#F3F4F6"/><text x="120" y="96" text-anchor="middle" fill="#6B7280" font-family="Arial,sans-serif" font-size="13">WinMart</text></svg>'
  );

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
    : DEFAULT_PRODUCT_IMAGE;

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

const resolveProductImageSrc = (rawImage) => resolveMediaSrc(rawImage, 'product');

const createTwoStageImgErrorHandler = (kind = 'product') => {
  const isBrand = kind === 'brand';
  const isBanner = kind === 'banner';
  const fileFallback = isBrand
    ? DEFAULT_BRAND_IMAGE
    : isBanner
    ? DEFAULT_BANNER_IMAGE
    : DEFAULT_PRODUCT_IMAGE;
  const svgFallback = isBrand
    ? BRAND_SVG_FALLBACK
    : isBanner
    ? BANNER_SVG_FALLBACK
    : PRODUCT_SVG_FALLBACK;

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

const handleProductImgError = createTwoStageImgErrorHandler('product');
const handleBrandImgError = createTwoStageImgErrorHandler('brand');
const handleBannerImgError = createTwoStageImgErrorHandler('banner');

const normalizeImgKey = (val) =>
  String(val || '')
    .trim()
    .replace(/^\/public/, '')
    .toLowerCase();

const mergeProductsWithCatalog = (apiProducts) => {
  const apiList = Array.isArray(apiProducts) ? apiProducts : [];
  const catalogList = Array.isArray(CATALOG_IMAGE_PRODUCTS) ? CATALOG_IMAGE_PRODUCTS : [];
  if (apiList.length === 0) return catalogList;

  const existingImages = new Set(
    apiList
      .map((item) => normalizeImgKey(pick(item, 'HinhAnh', 'hinhanh', 'HinhAnhSP', 'imageUrl')))
      .filter(Boolean)
  );
  const existingCodes = new Set(
    apiList
      .map((item) => String(pick(item, 'MaSP', 'masp') ?? '').trim().toUpperCase())
      .filter(Boolean)
  );

  const extras = catalogList.filter((item) => {
    const imgKey = normalizeImgKey(item.HinhAnh);
    const codeKey = String(item.MaSP || '').trim().toUpperCase();
    return (!imgKey || !existingImages.has(imgKey)) && (!codeKey || !existingCodes.has(codeKey));
  });

  return [...apiList, ...extras];
};

const formatDateInput = (raw) => {
  if (!raw) return '2027-01-01';
  const s = String(raw);
  return s.length >= 10 ? s.slice(0, 10) : '2027-01-01';
};

const LOW_STOCK_LIMIT = 20;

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
  const todayIso = new Date().toISOString().slice(0, 10);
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
  if (child.mode === 'PROMO') {
    return sp.HasPublicPromo || sp.HasMemberOnlyPromo;
  }
  if (child.mode === 'MEMBER') {
    return sp.HasMemberOnlyPromo || sp.HasPublicPromo;
  }
  if (child.mode === 'NEAR_DATE') {
    return sp.IsNearDate || sp.IsExpired;
  }
  return true;
};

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
  const isManager = (user?.ChucVu || '').toLowerCase().includes('cửa hàng trưởng');

  const [products, setProducts] = useState([]);
  const [warehouseMap, setWarehouseMap] = useState({});
  const [promotions, setPromotions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState('');

  const [quickChip, setQuickChip] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('DEFAULT');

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
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [memberGroupFilter, setMemberGroupFilter] = useState('ALL');

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regSdt, setRegSdt] = useState('');
  const [regTenKH, setRegTenKH] = useState('');
  const [regDiem, setRegDiem] = useState('0');
  const [registering, setRegistering] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt');
  const [checkingOut, setCheckingOut] = useState(false);

  const [showCloseShiftModal, setShowCloseShiftModal] = useState(false);
  const [shiftName, setShiftName] = useState('Ca 1 (06:00 - 14:00)');
  const [openingCash, setOpeningCash] = useState('500000');
  const [actualCash, setActualCash] = useState('');
  const [expectedCashInfo, setExpectedCashInfo] = useState(null);
  const [closingShift, setClosingShift] = useState(false);

  const [invoices, setInvoices] = useState([]);
  const [invoiceGroupMode, setInvoiceGroupMode] = useState('PAYMENT');
  const [selectedInvoiceGroup, setSelectedInvoiceGroup] = useState('');
  const [invoiceSearch, setInvoiceSearch] = useState('');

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
          const code = String(pick(item, 'MaSP', 'masp') ?? '');
          if (code) whByCode[code] = item;
        });
      }
      const merged = mergeProductsWithCatalog(posData);
      setProducts(merged);
      setWarehouseMap(whByCode);
      setPromotions(Array.isArray(promoData) ? promoData : []);
      setCategories(Array.isArray(catData) ? catData : []);
      setSuppliers(Array.isArray(suppData) ? suppData : []);
    } catch (err) {
      setProducts(CATALOG_IMAGE_PRODUCTS);
      setProductsError(
        err?.message ||
          'Không thể tải danh sách sản phẩm bán hàng; đang hiển thị catalog ảnh nội bộ.'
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
      setInvoices(Array.isArray(data) ? data : []);
    } catch {
      // giữ danh sách hiện có nếu lỗi tạm thời
    }
  };

  useEffect(() => {
    loadProducts();
    loadInvoices();
  }, []);

  useEffect(() => {
    if (!invoiceJump) return;
    if (invoiceJump.groupMode) setInvoiceGroupMode(invoiceJump.groupMode);
    setSelectedInvoiceGroup(invoiceJump.groupKey || '');
    if (invoiceJump.query !== undefined) {
      setInvoiceSearch(invoiceJump.query);
      loadInvoices(invoiceJump.query);
    }
  }, [invoiceJump]);

  const effectiveProducts = useMemo(
    () => (products.length > 0 ? products : CATALOG_IMAGE_PRODUCTS),
    [products]
  );

  const normalizedProducts = useMemo(() => {
    return effectiveProducts.map((sp) => {
      const maSP = String(pick(sp, 'MaSP', 'masp') ?? '');
      const tenSP = String(pick(sp, 'TenSP', 'tensp') ?? '');
      const giaBan = Number(pick(sp, 'GiaBan', 'giaban') ?? 0);
      const donVi = String(pick(sp, 'DonVi', 'donvi') ?? 'SP');
      const tonKho = Number(pick(sp, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0);
      const hsd = String(pick(sp, 'HSD', 'hsd') ?? '');
      const soNgay = computeRemainingDays(hsd, pick(sp, 'SoNgayConLai', 'songayconlai'));
      const tenLoai = String(pick(sp, 'TenLoai', 'tenloai') ?? '');
      const nhomBaoQuan = String(pick(sp, 'NhomBaoQuan', 'nhombaoquan') ?? '');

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

      const rawImage =
        pick(sp, 'HinhAnh', 'hinhanh', 'HinhAnhSP', 'hinhanhsp', 'imageUrl', 'image') ??
        pick(wh, 'HinhAnh', 'hinhanh', 'HinhAnhSP', 'imageUrl');
      const hinhAnh = resolveProductImageSrc(rawImage);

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
      const isLowStock = !isOutOfStock && tonKho <= LOW_STOCK_LIMIT;
      const canSell = !isExpired && !isOutOfStock && giaBan > 0;
      const pathInfo = findPosPathForCategory(tenLoai);

      return {
        MaSP: maSP,
        TenSP: tenSP,
        HinhAnh: hinhAnh,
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
        IsOutOfStock: isOutOfStock,
        CanSell: canSell,
        Path: pathInfo,
      };
    });
  }, [effectiveProducts, warehouseMap, customer]);

  const activeLevel1 = POS_TREE.find((g) => g.id === level1Id) || null;
  const activeLevel2 = activeLevel1?.children?.find((c) => c.id === level2Id) || null;
  const isSearchActive = Boolean(search.trim());

  const catalogProducts = useMemo(() => {
    const list = normalizedProducts.filter((sp) => {
      if (isSearchActive) {
        const hit = matchesAccentInsensitive(
          `${sp.MaSP} ${sp.TenSP} ${sp.TenLoai} ${sp.NhomBaoQuan} ${sp.BrandId} ${sp.BrandName}`,
          search
        );
        if (!hit) return false;
      } else {
        if (activeLevel2) {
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
      if (quickChip === 'LOW_STOCK' && sp.SoLuongTonKho > LOW_STOCK_LIMIT) return false;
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
    activeLevel2,
    activeLevel1,
    quickChip,
    sortOrder,
  ]);

  const staffMetrics = useMemo(() => {
    const totalProducts = normalizedProducts.length;
    const lowStockCount = normalizedProducts.filter((sp) => sp.SoLuongTonKho <= LOW_STOCK_LIMIT).length;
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
    if (!isManager) {
      alert('Chỉ Cửa hàng trưởng mới có quyền cập nhật thông tin sản phẩm.');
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
      await updateProductApi(staffModalProduct.MaSP, {
        TenSP: editTenSP.trim(),
        MaLoai: editMaLoai || fallbackLoai,
        MaNCC: editMaNCC || fallbackNCC,
        HSD: editHSD,
        GiaNhap: gNhap,
        GiaBan: gBan,
        DonVi: editDonVi.trim() || staffModalProduct.DonVi || 'SP',
        SoLuongTonKho: ton,
      });
      alert(`Đã cập nhật sản phẩm ${staffModalProduct.MaSP}.`);
      setStaffModalProduct(null);
      await loadProducts();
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
      await updateProductApi(sp.MaSP, {
        TenSP: sp.TenSP,
        MaLoai: fallbackLoai,
        MaNCC: fallbackNCC,
        HSD: formatDateInput(sp.HSD),
        GiaNhap: sp.GiaNhap,
        GiaBan: sp.GiaBan,
        DonVi: sp.DonVi || 'SP',
        SoLuongTonKho: 0,
      });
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
    if (!sp.CanSell) {
      alert(
        sp.GiaBan <= 0
          ? `Sản phẩm ${sp.TenSP} chưa có giá bán, vui lòng cập nhật giá trước khi bán.`
          : sp.IsExpired
          ? `Sản phẩm ${sp.TenSP} đã hết hạn sử dụng, không thể bán.`
          : `Sản phẩm ${sp.TenSP} đã hết tồn kho.`
      );
      return;
    }
    const addQty = Math.max(1, Math.floor(Number(qtyOverride) || 1));
    const existing = cart.find((item) => item.MaSP === sp.MaSP);
    const currentInCart = existing ? Number(existing.SoLuong || 0) : 0;

    if (currentInCart + addQty > sp.SoLuongTonKho) {
      alert(`Số lượng vượt tồn kho (${sp.SoLuongTonKho} ${sp.DonVi}). Hiện giỏ đang có ${currentInCart}.`);
      return;
    }

    if (existing) {
      setCart(
        cart.map((item) =>
          item.MaSP === sp.MaSP
            ? {
                ...item,
                SoLuong: currentInCart + addQty,
                DonGia: sp.GiaApDung,
                MaxTonKho: sp.SoLuongTonKho,
                HinhAnh: sp.HinhAnh || item.HinhAnh,
              }
            : item
        )
      );
    } else {
      setCart([
        ...cart,
        {
          MaSP: sp.MaSP,
          TenSP: sp.TenSP,
          HinhAnh: sp.HinhAnh,
          DonGia: sp.GiaApDung,
          GiaGoc: sp.GiaBan,
          DonVi: sp.DonVi,
          SoLuong: addQty,
          MaxTonKho: sp.SoLuongTonKho,
        },
      ]);
    }
  };

  const handleUpdateCartQty = (maSP, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.MaSP !== maSP) return item;
          const next = Number(item.SoLuong || 0) + delta;
          if (next <= 0) return null;
          const maxStock = Number(item.MaxTonKho ?? 9999);
          if (next > maxStock) {
            alert(`Tồn kho tối đa của ${item.TenSP} là ${maxStock}.`);
            return item;
          }
          return { ...item, SoLuong: next };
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
        if (latest.SoLuongTonKho <= 0) {
          changed = true;
          return { ...item, HinhAnh: latest.HinhAnh };
        }
        const clampedQty = Math.min(Number(item.SoLuong || 1), latest.SoLuongTonKho);
        if (
          latest.GiaApDung !== item.DonGia ||
          latest.SoLuongTonKho !== item.MaxTonKho ||
          clampedQty !== item.SoLuong ||
          latest.HinhAnh !== item.HinhAnh
        ) {
          changed = true;
          if (clampedQty <= 0) return null;
          return {
            ...item,
            SoLuong: clampedQty,
            DonGia: latest.GiaApDung,
            GiaGoc: latest.GiaBan,
            MaxTonKho: latest.SoLuongTonKho,
            HinhAnh: latest.HinhAnh,
          };
        }
        return item;
      })
      .filter(Boolean);
    if (changed) setCart(synced);
  }, [normalizedProducts, cart, setCart]);

  const totalCartItems = cart.reduce((sum, item) => sum + Number(item.SoLuong || 0), 0);
  const tamTinh = cart.reduce((sum, item) => sum + Number(item.DonGia) * Number(item.SoLuong), 0);
  const customerPoints = Number(pick(customer, 'DiemTichLuy', 'diemtichluy') ?? 0);
  const customerTier = customer ? resolveMemberTier(customerPoints, 0) : null;
  const effectiveDiscountPct = customer ? Math.max(0, Number(appliedDiscountPct) || 0) : 0;
  const giamGiaTheoHang = customer ? Math.round((tamTinh * effectiveDiscountPct) / 100) : 0;
  const giamGiaDoiDiem = customer
    ? Math.min(
        Math.max(0, tamTinh - giamGiaTheoHang),
        Math.max(0, Number(redeemPointsUsed) || 0) * Math.max(1, Number(pointValueVnd) || 100)
      )
    : 0;
  const giamGiaHoiVien = Math.min(tamTinh, giamGiaTheoHang + giamGiaDoiDiem);
  const tongThanhToan = Math.max(0, tamTinh - giamGiaHoiVien);
  const estimatedEarnedPoints = Math.floor(
    tongThanhToan / Math.max(1000, Number(earnSpendPerPoint) || 10000)
  );

  const customerSummaries = useMemo(() => {
    const map = {};
    invoices.forEach((hd) => {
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

  const handleCheckout = async () => {
    if (cart.length === 0) {
      alert('Giỏ hàng đang trống.');
      return;
    }
    if (!user?.MaNV) {
      alert('Thiếu thông tin nhân viên thu ngân. Vui lòng đăng nhập lại.');
      return;
    }
    setCheckingOut(true);
    try {
      const res = await checkoutApi({
        MaNV: user.MaNV,
        MaKH: customer ? customer.MaKH : null,
        HinhThucThanhToan: paymentMethod,
        TongTien: tongThanhToan,
        SoTienGiamGia: giamGiaHoiVien,
        items: cart.map((item) => ({
          MaSP: item.MaSP,
          SoLuong: Number(item.SoLuong),
          DonGia: Number(item.DonGia),
        })),
      });
      alert(`${res.message || 'Thanh toán thành công'} · Mã HĐ: ${res.MaHD}`);
      setCart([]);
      setCustomer(null);
      setSdt('');
      setAppliedDiscountPct(5);
      setRedeemPointsUsed(0);
      setRedeemInputPoints('0');
      await Promise.all([loadProducts(), loadInvoices(invoiceSearch)]);
    } catch (err) {
      alert('Lỗi thanh toán: ' + err.message);
    } finally {
      setCheckingOut(false);
    }
  };

  const handleOpenCloseShift = async () => {
    setShowCloseShiftModal(true);
    setExpectedCashInfo(null);
    try {
      const info = await getShiftExpectedCashApi(user?.MaNV);
      setExpectedCashInfo(info);
      if (actualCash === '' && info && info.TienMatHeThong !== undefined) {
        setActualCash(String(Number(info.TienMatHeThong || 0)));
      }
    } catch {
      // bỏ qua nếu API chốt ca chưa có dữ liệu hôm nay
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    if (closingShift) return;
    if (!user?.MaNV) {
      alert('Thiếu thông tin nhân viên thu ngân. Vui lòng đăng nhập lại.');
      return;
    }
    setClosingShift(true);
    try {
      const res = await closeShiftApi({
        MaNV: user.MaNV,
        TenCa: shiftName.trim(),
        TienKetDauCa: Math.max(0, Number(openingCash) || 0),
        DoanhThuTienMatThucTe: Math.max(0, Number(actualCash) || 0),
      });
      alert(`${res.message || 'Chốt ca thành công'} · Mã ca: ${res.MaCa}`);
      setShowCloseShiftModal(false);
      setActualCash('');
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
    if (invoiceSearch.trim()) return invoices;
    if (selectedInvoiceGroup === '__ALL__') return invoices;
    if (selectedInvoiceGroup) {
      const found = invoiceGroups.find((g) => g.key === selectedInvoiceGroup);
      return found ? found.rows : invoices;
    }
    return [];
  }, [invoiceSearch, invoices, selectedInvoiceGroup, invoiceGroups]);

  const breadcrumbItems = [
    {
      label: 'Trang chủ',
      onClick: () => {
        setLevel1Id('');
        setLevel2Id('');
        setQuickChip('ALL');
        setSearch('');
      },
    },
  ];
  if (activeLevel1) {
    breadcrumbItems.push({ label: activeLevel1.title, onClick: () => setLevel2Id('') });
  }
  if (activeLevel2) breadcrumbItems.push({ label: activeLevel2.title });
  if (isSearchActive) breadcrumbItems.push({ label: `Tìm kiếm: "${search}"` });

  const pageHeading = isSearchActive
    ? `Kết quả cho "${search}"`
    : activeLevel2?.title || activeLevel1?.title || 'Bán hàng tại quầy (POS)';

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
        .sapo-pos-search-input:focus {
          border-color: #D32F2F;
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
          gap: 10px;
        }
        .sapo-pos-item {
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 10px;
          padding: 10px;
          text-align: left;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 8px;
          transition: border-color 0.15s, background-color 0.15s;
        }
        .sapo-pos-item:hover:not(:disabled) {
          border-color: #D32F2F;
          background: #FFF5F5;
        }
        .sapo-pos-item:disabled {
          opacity: 0.55;
          cursor: not-allowed;
          background: #F9FAFB;
        }
        .sapo-pos-item-thumb {
          width: 100%;
          height: 112px;
          border-radius: 8px;
          background: #F9FAFB;
          border: 1px solid #F3F4F6;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          padding: 6px;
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
          font-size: 14.5px;
          font-weight: 800;
          color: #D32F2F;
        }
        .sapo-pos-item-stock {
          font-size: 12px;
          color: #6B7280;
          white-space: nowrap;
        }
        .wm-table-thumb {
          width: 40px;
          height: 40px;
          border-radius: 6px;
          object-fit: contain;
          background: #F9FAFB;
          border: 1px solid #E5E7EB;
          padding: 2px;
          flex-shrink: 0;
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
        .wm-modal-product-img {
          width: 100%;
          max-height: 190px;
          object-fit: contain;
          background: #F9FAFB;
          border: 1px solid #E5E7EB;
          border-radius: 10px;
          padding: 10px;
          margin-bottom: 12px;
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
          top: 144px;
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
        .sapo-qty-btn:hover {
          background: #FEE2E2;
          color: #B71C1C;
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
        .sapo-alert-strip {
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 12px;
          padding: 14px 16px;
        }
        .sapo-alert-3col {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
          margin-top: 10px;
        }
        .sapo-alert-pill {
          background: #F4F6F8;
          border: 1px solid #E5E7EB;
          border-radius: 8px;
          padding: 10px 14px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          cursor: pointer;
          text-align: left;
        }
        .sapo-alert-pill:hover,
        .sapo-alert-pill.active {
          background: #FFF5F5;
          border-color: #D32F2F;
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
        .wm-staff-actions {
          display: inline-flex;
          flex-wrap: nowrap;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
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
        .wm-text-btn.danger:hover:not(:disabled) {
          background: #FEE2E2;
          border-color: #B71C1C;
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
        .wm-badge-warn {
          background: #FFF7ED;
          color: #9A3412;
          border: 1px solid #FED7AA;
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
          white-space: nowrap;
        }
        .wm-member-tab:hover:not(.active) {
          background: #FFF5F5;
          border-color: #FECACA;
          color: #B71C1C;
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
        @media (max-width: 1024px) {
          .sapo-pos-grid {
            grid-template-columns: 1fr;
          }
          .sapo-invoice-card {
            position: static;
          }
        }
        @media (max-width: 720px) {
          .sapo-pos-cards {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .sapo-alert-3col {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 480px) {
          .sapo-pos-cards {
            grid-template-columns: 1fr;
          }
          .sapo-panel,
          .sapo-invoice-card,
          .sapo-alert-strip,
          .wm-invoice-card {
            padding: 12px;
          }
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

      {/* KHU VỰC 1: BÁN HÀNG (POS) 2 CỘT */}
      <section className="sapo-pos-grid" aria-label="Bán hàng tại quầy POS">
        <div className="sapo-panel">
          {(activeLevel1 || activeLevel2 || isSearchActive) && (
            <BreadcrumbBar
              items={breadcrumbItems}
              onBack={() => {
                if (isSearchActive) setSearch('');
                else if (level2Id) setLevel2Id('');
                else if (level1Id) setLevel1Id('');
              }}
            />
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#B71C1C', margin: 0 }}>
              {pageHeading}
            </h2>
            <span style={{ fontSize: '12.5px', color: '#6B7280' }}>
              {catalogProducts.length} sản phẩm · Bấm thẻ để thêm vào hóa đơn
            </span>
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
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '7px 11px', fontSize: '12.5px' }}
                onClick={() => setSearch('')}
              >
                x
              </button>
            )}
          </div>

          <div className="sapo-chip-row">
            <button
              type="button"
              className={`sapo-chip ${quickChip === 'ALL' ? 'active' : ''}`}
              onClick={() => setQuickChip('ALL')}
            >
              Tất cả ({staffMetrics.totalProducts})
            </button>
            <button
              type="button"
              className={`sapo-chip ${quickChip === 'PROMO' ? 'active' : ''}`}
              onClick={() => setQuickChip(quickChip === 'PROMO' ? 'ALL' : 'PROMO')}
            >
              Khuyến mãi ({staffMetrics.promoProductCount})
            </button>
            <button
              type="button"
              className={`sapo-chip ${quickChip === 'NEAR_DATE' ? 'active' : ''}`}
              onClick={() => setQuickChip(quickChip === 'NEAR_DATE' ? 'ALL' : 'NEAR_DATE')}
            >
              Cận date ({staffMetrics.nearExpiryCount})
            </button>
            <button
              type="button"
              className={`sapo-chip ${quickChip === 'LOW_STOCK' ? 'active' : ''}`}
              onClick={() => setQuickChip(quickChip === 'LOW_STOCK' ? 'ALL' : 'LOW_STOCK')}
            >
              Cần nhập ({staffMetrics.lowStockCount})
            </button>
          </div>

          {loadingProducts && normalizedProducts.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: '#6B7280' }}>
              Đang tải danh sách sản phẩm...
            </div>
          ) : catalogProducts.length === 0 ? (
            <div style={{ padding: '28px', textAlign: 'center', color: '#6B7280', border: '1px dashed #D1D5DB', borderRadius: '10px' }}>
              Không tìm thấy sản phẩm phù hợp.
            </div>
          ) : (
            <div className="sapo-pos-cards">
              {catalogProducts.map((sp) => {
                const hasDiscount = sp.GiaApDung < sp.GiaBan;
                return (
                  <button
                    key={sp.MaSP}
                    type="button"
                    className="sapo-pos-item"
                    disabled={!sp.CanSell}
                    onClick={() => handleAddToCart(sp, 1)}
                  >
                    <div className="sapo-pos-item-thumb">
                      <img
                        src={resolveProductImageSrc(sp.HinhAnh)}
                        alt={sp.TenSP}
                        loading="lazy"
                        onError={handleProductImgError}
                      />
                    </div>
                    <div className="sapo-pos-item-name">{sp.TenSP}</div>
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
                        {sp.IsExpired
                          ? 'Hết hạn'
                          : sp.IsOutOfStock
                          ? 'Hết hàng'
                          : `Tồn: ${sp.SoLuongTonKho}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* CỘT PHẢI: THẺ HÓA ĐƠN THANH TOÁN CỐ ĐỊNH */}
        <aside id="pos-cart-panel" className="sapo-invoice-card" aria-label="Hóa đơn thanh toán">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #F3F4F6', paddingBottom: '10px' }}>
            <div>
              <h3 style={{ fontSize: '16.5px', fontWeight: 800, color: '#111827', margin: 0 }}>
                Hóa đơn thanh toán
              </h3>
              <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '2px' }}>
                Thu ngân: {user?.HoTen || user?.TenNhanVien || user?.MaNV || '-'}
              </div>
            </div>
            <span className="wm-badge wm-badge-ok">{totalCartItems} món</span>
          </div>

          <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <label htmlFor="pos-member-phone" style={{ fontSize: '12px', marginBottom: 0 }}>
                SĐT hội viên (WinClub)
              </label>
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
              <input
                id="pos-member-phone"
                value={sdt}
                onChange={(e) => setSdt(e.target.value)}
                placeholder="Nhập SĐT khách hàng..."
                style={{ flex: 1, minWidth: 0, fontSize: '13px', padding: '6px 9px' }}
              />
              <button
                type="submit"
                className="btn-outline"
                style={{ padding: '6px 10px', fontSize: '12px', whiteSpace: 'nowrap' }}
                disabled={lookingUpCustomer}
              >
                {lookingUpCustomer ? '...' : 'Kiểm tra'}
              </button>
            </form>
            {customer && (
              <div style={{ marginTop: '6px', fontSize: '12px', color: '#B71C1C', background: '#FFF5F5', border: '1px solid #FECACA', padding: '6px 8px', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                <span>
                  <b>{pick(customer, 'TenKH', 'tenkh')}</b> · {customerTier?.name} · {customerPoints} điểm (-{effectiveDiscountPct}%
                  {redeemPointsUsed > 0 ? ` & -${(redeemPointsUsed * pointValueVnd).toLocaleString()}đ` : ''})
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
            )}
            {customerMsg && !customer && (
              <div style={{ marginTop: '6px', fontSize: '12px', color: '#991B1B', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                <span>{customerMsg}</span>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '3px 8px', fontSize: '11.5px', whiteSpace: 'nowrap' }}
                  onClick={openRegisterModal}
                >
                  Đăng ký
                </button>
              </div>
            )}
          </div>

          <div className="sapo-inv-table-wrap">
            <table className="sapo-inv-table">
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Tên sản phẩm</th>
                  <th style={{ textAlign: 'center' }}>SL</th>
                  <th style={{ textAlign: 'right' }}>Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {cart.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', color: '#6B7280', padding: '22px 10px' }}>
                      Chưa có sản phẩm nào trong hóa đơn.
                    </td>
                  </tr>
                ) : (
                  cart.map((item) => (
                    <tr key={item.MaSP}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <img
                            className="wm-cart-thumb"
                            src={resolveProductImageSrc(item.HinhAnh)}
                            alt={item.TenSP}
                            onError={handleProductImgError}
                          />
                          <div>
                            <div style={{ fontWeight: 700, color: '#1F2937', lineHeight: 1.3 }}>
                              {item.TenSP}
                            </div>
                            <div style={{ fontSize: '11px', color: '#6B7280', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                              <span>{Number(item.DonGia).toLocaleString()}đ</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveFromCart(item.MaSP)}
                                style={{ background: 'transparent', border: 'none', color: '#B71C1C', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                              >
                                x Xóa
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div className="sapo-qty-box">
                          <button
                            type="button"
                            className="sapo-qty-btn"
                            onClick={() => handleUpdateCartQty(item.MaSP, -1)}
                          >
                            -
                          </button>
                          <span style={{ padding: '0 6px', fontWeight: 700 }}>{item.SoLuong}</span>
                          <button
                            type="button"
                            className="sapo-qty-btn"
                            onClick={() => handleUpdateCartQty(item.MaSP, 1)}
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap', color: '#111827' }}>
                        {(Number(item.DonGia) * Number(item.SoLuong)).toLocaleString()}đ
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4B5563' }}>
              <span>Tạm tính</span>
              <b>{tamTinh.toLocaleString()}đ</b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4B5563' }}>
              <span>Giảm giá hội viên</span>
              <b>-{giamGiaHoiVien.toLocaleString()}đ</b>
            </div>
            <div>
              <label htmlFor="pos-payment-method" style={{ fontSize: '12px', marginBottom: '3px' }}>
                Hình thức thanh toán
              </label>
              <select
                id="pos-payment-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 9px' }}
              >
                <option value="Tiền mặt">Tiền mặt</option>
                <option value="Mã QR">Mã QR</option>
                <option value="Thẻ ngân hàng">Thẻ ngân hàng</option>
              </select>
            </div>
          </div>

          <div className="sapo-total-highlight">
            <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#7F1D1D' }}>Tổng thanh toán</span>
            <b style={{ fontSize: '21px', fontWeight: 900, color: '#D32F2F' }}>
              {tongThanhToan.toLocaleString()}đ
            </b>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn-red"
              style={{ flex: 1, padding: '10px 12px', fontSize: '13.5px', whiteSpace: 'nowrap' }}
              disabled={checkingOut || cart.length === 0}
              onClick={handleCheckout}
            >
              {checkingOut ? 'Đang xử lý...' : 'Thanh toán'}
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '10px 12px', fontSize: '13px', whiteSpace: 'nowrap' }}
              onClick={handleOpenCloseShift}
            >
              Chốt ca
            </button>
          </div>
        </aside>
      </section>

      {/* KHU VỰC 2: KHO & CẢNH BÁO */}
      <section className="sapo-alert-strip" aria-label="Cảnh báo kho và bảng tồn kho">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '14px', fontWeight: 800, color: '#111827' }}>
            Cảnh báo kho &amp; khuyến mãi
          </div>
          {quickChip !== 'ALL' && (
            <button
              type="button"
              className="wm-text-btn"
              onClick={() => setQuickChip('ALL')}
            >
              Hiện tất cả ({staffMetrics.totalProducts})
            </button>
          )}
        </div>

        <div className="sapo-alert-3col">
          <button
            type="button"
            className={`sapo-alert-pill ${quickChip === 'LOW_STOCK' ? 'active' : ''}`}
            onClick={() => setQuickChip(quickChip === 'LOW_STOCK' ? 'ALL' : 'LOW_STOCK')}
          >
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Cần nhập</div>
              <div style={{ fontSize: '11.5px', color: '#4B5563' }}>Tồn &lt;= {LOW_STOCK_LIMIT}</div>
            </div>
            <b style={{ fontSize: '20px', fontWeight: 900, color: staffMetrics.lowStockCount > 0 ? '#D32F2F' : '#111827' }}>
              {staffMetrics.lowStockCount}
            </b>
          </button>

          <button
            type="button"
            className={`sapo-alert-pill ${quickChip === 'NEAR_DATE' ? 'active' : ''}`}
            onClick={() => setQuickChip(quickChip === 'NEAR_DATE' ? 'ALL' : 'NEAR_DATE')}
          >
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Sắp hết hạn</div>
              <div style={{ fontSize: '11.5px', color: '#4B5563' }}>Cận date / quá hạn</div>
            </div>
            <b style={{ fontSize: '20px', fontWeight: 900, color: staffMetrics.nearExpiryCount > 0 ? '#B45309' : '#111827' }}>
              {staffMetrics.nearExpiryCount}
            </b>
          </button>

          <button
            type="button"
            className={`sapo-alert-pill ${quickChip === 'PROMO' ? 'active' : ''}`}
            onClick={() => setQuickChip(quickChip === 'PROMO' ? 'ALL' : 'PROMO')}
          >
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Đang khuyến mãi</div>
              <div style={{ fontSize: '11.5px', color: '#4B5563' }}>{staffMetrics.activePromoCount} CT hiệu lực</div>
            </div>
            <b style={{ fontSize: '20px', fontWeight: 900, color: '#D32F2F' }}>
              {staffMetrics.promoProductCount}
            </b>
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '16px', marginBottom: '10px' }}>
          <div style={{ fontSize: '15px', fontWeight: 800, color: '#B71C1C' }}>
            Bảng tồn kho &amp; thao tác nhanh ({catalogProducts.length})
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '12.5px', color: '#6B7280' }}>Sắp xếp</span>
            <select
              aria-label="Sắp xếp bảng tồn kho"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              style={{ fontSize: '13px', padding: '6px 10px' }}
            >
              <option value="DEFAULT">Mặc định</option>
              <option value="PRICE_ASC">Giá: Thấp đến cao</option>
              <option value="PRICE_DESC">Giá: Cao đến thấp</option>
              <option value="NAME_ASC">Tên sản phẩm A–Z</option>
            </select>
          </div>
        </div>

        {loadingProducts && normalizedProducts.length === 0 ? (
          <div style={{ padding: '28px', textAlign: 'center', color: '#6B7280' }}>
            Đang tải bảng tồn kho...
          </div>
        ) : catalogProducts.length === 0 ? (
          <div style={{ padding: '28px', textAlign: 'center', color: '#6B7280', border: '1px dashed #D1D5DB', borderRadius: '10px' }}>
            Không có mặt hàng nào phù hợp.
          </div>
        ) : (
          <div className="wm-pos-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mã &amp; Tên sản phẩm</th>
                  <th>Giá nhập</th>
                  <th>Giá bán / KM</th>
                  <th>Tồn kho</th>
                  <th>Hạn sử dụng</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {catalogProducts.map((sp) => {
                  const hasDiscount = sp.GiaApDung < sp.GiaBan;
                  const belowCost = sp.GiaNhap > 0 && sp.GiaApDung < sp.GiaNhap;
                  return (
                    <tr
                      key={sp.MaSP}
                      style={
                        sp.IsExpired
                          ? { backgroundColor: '#FEF2F2' }
                          : sp.IsNearDate
                          ? { backgroundColor: '#FFFBEB' }
                          : undefined
                      }
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <img
                            className="wm-table-thumb"
                            src={resolveProductImageSrc(sp.HinhAnh)}
                            alt={sp.TenSP}
                            loading="lazy"
                            onError={handleProductImgError}
                          />
                          <div>
                            <div style={{ fontWeight: 700, color: '#111827' }}>
                              <span style={{ color: '#6B7280', marginRight: '6px' }}>{sp.MaSP}</span>
                              {sp.TenSP}
                            </div>
                            <div style={{ fontSize: '11.5px', color: '#6B7280' }}>
                              {sp.TenLoai || 'Chưa phân loại'} · {sp.NhomBaoQuan || 'Thường'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', color: '#4B5563' }}>
                        {sp.GiaNhap > 0 ? `${sp.GiaNhap.toLocaleString()}đ` : '-'}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <b style={{ color: '#D32F2F' }}>
                          {sp.GiaBan > 0 ? `${sp.GiaApDung.toLocaleString()}đ` : 'Chưa có giá'}
                        </b>
                        {sp.DonVi ? ` / ${sp.DonVi}` : ''}
                        {hasDiscount && (
                          <div style={{ fontSize: '11.5px', color: '#9CA3AF', textDecoration: 'line-through' }}>
                            {sp.GiaBan.toLocaleString()}đ
                          </div>
                        )}
                        {belowCost && (
                          <div style={{ fontSize: '11px', color: '#B45309', fontWeight: 600 }}>
                            Dưới giá nhập
                          </div>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <b style={{ color: sp.IsOutOfStock ? '#991B1B' : sp.IsLowStock ? '#B45309' : '#111827' }}>
                          {sp.SoLuongTonKho}
                        </b>{' '}
                        {sp.DonVi}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div>{formatDateVN(sp.HSD)}</div>
                        <div style={{ fontSize: '11.5px', color: '#6B7280' }}>
                          {formatExpiryHint(sp.HSD, sp.SoNgayConLai)}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '4px', alignItems: 'center', whiteSpace: 'nowrap' }}>
                          <span className={`wm-badge ${sp.IsExpired || sp.IsOutOfStock || sp.GiaBan <= 0 ? 'wm-badge-warn' : 'wm-badge-ok'}`}>
                            {sp.IsExpired
                              ? 'Hết hạn'
                              : sp.IsNearDate
                              ? 'Cận date'
                              : sp.IsOutOfStock
                              ? 'Hết hàng'
                              : sp.GiaBan <= 0
                              ? 'Chưa giá'
                              : sp.IsLowStock
                              ? 'Cần nhập'
                              : 'Đang bán'}
                          </span>
                          {hasDiscount && !sp.IsExpired && (
                            <span className="wm-badge wm-badge-ok">Đang KM</span>
                          )}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div className="wm-staff-actions">
                          <button type="button" className="wm-text-btn" onClick={() => openStaffModal(sp, 'DETAIL')}>
                            Chi tiết
                          </button>
                          <button type="button" className="wm-text-btn" disabled={!isManager} onClick={() => openStaffModal(sp, 'EDIT')}>
                            Sửa
                          </button>
                          <button type="button" className="wm-text-btn" disabled={!isManager} onClick={() => openStaffModal(sp, 'IMPORT')}>
                            Nhập
                          </button>
                          <button
                            type="button"
                            className="wm-text-btn danger"
                            disabled={!isManager || sp.SoLuongTonKho <= 0 || stoppingCode === sp.MaSP}
                            onClick={() => handleQuickStopSelling(sp)}
                          >
                            {stoppingCode === sp.MaSP
                              ? 'Đang xử lý...'
                              : sp.SoLuongTonKho <= 0
                              ? 'Đã ngừng'
                              : 'Ngừng bán'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section id="pos-invoice-section" className="wm-invoice-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <SectionHeader
            title="Hóa đơn bán hàng (HOADON)"
            description="Tra cứu theo mã hóa đơn hoặc mã khách hàng, hoặc bấm nhóm để xem danh sách"
            badge={`${invoices.length} HĐ gần đây`}
          />
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className={invoiceGroupMode === 'PAYMENT' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 11px', fontSize: '12.5px' }} onClick={() => { setInvoiceGroupMode('PAYMENT'); setSelectedInvoiceGroup(''); }}>Theo hình thức TT</button>
            <button type="button" className={invoiceGroupMode === 'CUSTOMER' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 11px', fontSize: '12.5px' }} onClick={() => { setInvoiceGroupMode('CUSTOMER'); setSelectedInvoiceGroup(''); }}>Theo khách hàng</button>
            <form onSubmit={(e) => { e.preventDefault(); loadInvoices(invoiceSearch); }} style={{ display: 'flex', gap: '6px' }}>
              <input value={invoiceSearch} onChange={(e) => setInvoiceSearch(e.target.value)} placeholder="Mã HĐ hoặc SĐT..." style={{ width: '165px', fontSize: '13px', padding: '6px 8px' }} />
              <button type="submit" className="btn-outline" style={{ padding: '6px 11px', fontSize: '12.5px' }}>Tra cứu</button>
            </form>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
          {invoices.length > 0 && (
            <button
              type="button"
              className={selectedInvoiceGroup === '__ALL__' && !invoiceSearch.trim() ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 12px', fontSize: '12.5px' }}
              onClick={() => {
                setInvoiceSearch('');
                setSelectedInvoiceGroup((prev) => (prev === '__ALL__' ? '' : '__ALL__'));
              }}
            >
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

        {visibleInvoices.length > 0 && (
          <div className="wm-pos-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mã HĐ</th>
                  <th>Thời gian</th>
                  <th>Thu ngân</th>
                  <th>Khách hàng</th>
                  <th>Hình thức</th>
                  <th>Giảm giá</th>
                  <th>Tổng tiền</th>
                </tr>
              </thead>
              <tbody>
                {visibleInvoices.map((hd, idx) => (
                  <tr key={`${pick(hd, 'MaHD', 'mahd') ?? 'hd'}-${idx}`}>
                    <td><b>{pick(hd, 'MaHD', 'mahd')}</b></td>
                    <td>{pick(hd, 'NgayTao', 'ngaytao') ? new Date(pick(hd, 'NgayTao', 'ngaytao')).toLocaleString('vi-VN') : '-'}</td>
                    <td>{pick(hd, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv') || '-'}</td>
                    <td>{pick(hd, 'MaKH', 'makh') || 'Khách lẻ'}</td>
                    <td>{pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') || '-'}</td>
                    <td>{Number(pick(hd, 'SoTienGiamGia', 'sotiengiamgia') ?? 0).toLocaleString()}đ</td>
                    <td><b style={{ color: '#D32F2F' }}>{Number(pick(hd, 'TongTien', 'tongtien') ?? 0).toLocaleString()}đ</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showMemberModal && (
        <DetailModal
          title="Quản lý Khách hàng & Hội viên WinClub"
          subtitle={
            customer
              ? `Đang chọn: ${pick(customer, 'TenKH', 'tenkh')} (${pick(customer, 'MaKH', 'makh')}) · ${customerPoints} điểm · ${customerTier?.name}`
              : 'Tra cứu hội viên, thiết lập hạng chiết khấu, tích điểm và đổi điểm giảm giá POS'
          }
          width="760px"
          onClose={() => setShowMemberModal(false)}
        >
          <div className="wm-member-tabs" role="tablist" aria-label="Phân mục hội viên">
            {[
              { id: 'TIER', label: 'Hạng thành viên' },
              { id: 'EARN', label: 'Tích điểm' },
              { id: 'REDEEM', label: 'Đổi điểm' },
              { id: 'LOOKUP', label: 'Tra cứu & nhóm' },
            ].map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                role="tab"
                aria-selected={memberTab === tabItem.id}
                className={`wm-member-tab ${memberTab === tabItem.id ? 'active' : ''}`}
                onClick={() => setMemberTab(tabItem.id)}
              >
                {tabItem.label}
              </button>
            ))}
          </div>

          {memberTab === 'TIER' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="wm-member-box">
                {customer ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <span>
                      Hội viên hiện tại: <b>{pick(customer, 'TenKH', 'tenkh')}</b> · Điểm: <b>{customerPoints}</b> · Phân hạng: <b style={{ color: '#D32F2F' }}>{customerTier?.name}</b>
                    </span>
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
                          <td>
                            <b>{tier.name}</b>
                            {isCurrentTier && (
                              <span className="wm-badge wm-badge-ok" style={{ marginLeft: '8px' }}>
                                Hạng hiện tại
                              </span>
                            )}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {tier.minSpend > 0 ? `Từ ${tier.minSpend.toLocaleString()}đ` : 'Mặc định'} · &gt;= {tier.minPoints} điểm
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <b style={{ color: '#D32F2F' }}>{tier.discountPct}%</b>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              className={isApplied ? 'btn-red' : 'btn-outline'}
                              style={{ padding: '5px 10px', fontSize: '12px', whiteSpace: 'nowrap' }}
                              disabled={!customer}
                              onClick={() => {
                                setAppliedDiscountPct(tier.discountPct);
                                setShowMemberModal(false);
                              }}
                            >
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
                  <input
                    id="earn-rate-input"
                    type="number"
                    min="1000"
                    step="1000"
                    value={earnSpendPerPoint}
                    onChange={(e) => setEarnSpendPerPoint(Math.max(1000, Number(e.target.value) || 10000))}
                    style={{ width: '100%' }}
                  />
                  <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>
                    Mỗi {Number(earnSpendPerPoint || 10000).toLocaleString()}đ thanh toán tích lũy +1 điểm WinClub.
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '4px' }}>
                  <div>Tạm tính giỏ POS: <b>{tamTinh.toLocaleString()}đ</b></div>
                  <div>Tổng sau giảm giá: <b style={{ color: '#D32F2F' }}>{tongThanhToan.toLocaleString()}đ</b></div>
                  <div>Điểm dự kiến cộng: <b style={{ color: '#B71C1C' }}>+{estimatedEarnedPoints} điểm</b></div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '12.5px', color: '#4B5563' }}>
                  Hệ thống tự động ghi nhận khách hàng và lưu MaKH khi nhấn Thanh toán.
                </span>
                <button
                  type="button"
                  className="btn-red"
                  disabled={!customer}
                  onClick={() => {
                    setAppliedDiscountPct(customerTier?.discountPct || 5);
                    setShowMemberModal(false);
                  }}
                >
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
                  <input
                    id="redeem-value-input"
                    type="number"
                    min="100"
                    step="100"
                    value={pointValueVnd}
                    onChange={(e) => setPointValueVnd(Math.max(100, Number(e.target.value) || 100))}
                    style={{ width: '100%' }}
                  />
                  <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>
                    Ví dụ: 1 điểm = {Number(pointValueVnd || 100).toLocaleString()}đ trừ trực tiếp vào hóa đơn.
                  </div>
                </div>
                <div>
                  <label htmlFor="redeem-pts-input">Số điểm muốn đổi cho giỏ hàng</label>
                  <input
                    id="redeem-pts-input"
                    type="number"
                    min="0"
                    max={Math.max(0, customerPoints)}
                    value={redeemInputPoints}
                    onChange={(e) => setRedeemInputPoints(e.target.value)}
                    disabled={!customer}
                    style={{ width: '100%' }}
                  />
                  <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>
                    Khả dụng: <b>{customerPoints} điểm</b> · Quy đổi:{' '}
                    <b style={{ color: '#D32F2F' }}>
                      {(Math.min(customerPoints, Math.max(0, Number(redeemInputPoints) || 0)) * (Number(pointValueVnd) || 100)).toLocaleString()}đ
                    </b>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[50, 100, customerPoints].filter((v, idx, arr) => v > 0 && arr.indexOf(v) === idx).map((pts) => (
                    <button
                      key={pts}
                      type="button"
                      className="wm-text-btn"
                      disabled={!customer || customerPoints < pts}
                      onClick={() => setRedeemInputPoints(String(pts))}
                    >
                      Dùng {pts} điểm
                    </button>
                  ))}
                  {redeemPointsUsed > 0 && (
                    <button
                      type="button"
                      className="wm-text-btn danger"
                      onClick={() => {
                        setRedeemPointsUsed(0);
                        setRedeemInputPoints('0');
                      }}
                    >
                      Hủy đổi điểm
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  className="btn-red"
                  disabled={!customer || customerPoints <= 0}
                  onClick={() => {
                    const cleanPts = Math.min(customerPoints, Math.max(0, Math.floor(Number(redeemInputPoints) || 0)));
                    setRedeemPointsUsed(cleanPts);
                    setShowMemberModal(false);
                  }}
                >
                  Áp dụng giảm giá vào giỏ POS
                </button>
              </div>
            </div>
          )}

          {memberTab === 'LOOKUP' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  value={memberSearchQuery}
                  onChange={(e) => setMemberSearchQuery(e.target.value)}
                  placeholder="Nhập SĐT hoặc tên khách hàng..."
                  style={{ flex: 1, minWidth: '200px', fontSize: '13px', padding: '7px 10px' }}
                />
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '7px 12px', fontSize: '12.5px', whiteSpace: 'nowrap' }}
                  disabled={lookingUpCustomer || !memberSearchQuery.trim()}
                  onClick={() => lookupAndSelectCustomer(memberSearchQuery)}
                >
                  {lookingUpCustomer ? 'Đang tìm...' : 'Tra cứu API theo SĐT'}
                </button>
                <button
                  type="button"
                  className="btn-red"
                  style={{ padding: '7px 12px', fontSize: '12.5px', whiteSpace: 'nowrap' }}
                  onClick={() => {
                    setRegSdt(memberSearchQuery.trim());
                    setShowMemberModal(false);
                    setShowRegisterModal(true);
                  }}
                >
                  + Đăng ký hội viên
                </button>
              </div>

              <div className="wm-query-chips" style={{ alignItems: 'center' }}>
                {[
                  { id: 'ALL', label: `Tất cả (${customerSummaries.length})` },
                  { id: 'VIP', label: 'Hội viên VIP' },
                  { id: 'REGULAR', label: 'Khách quen' },
                  { id: 'GUEST', label: 'Khách lẻ' },
                ].map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    className={`sapo-chip ${memberGroupFilter === grp.id ? 'active' : ''}`}
                    onClick={() => setMemberGroupFilter(grp.id)}
                  >
                    {grp.label}
                  </button>
                ))}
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
                    {filteredCustomerSummaries.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', color: '#6B7280' }}>
                          Chưa có dữ liệu khách hàng phù hợp. Hãy nhập SĐT và bấm &ldquo;Tra cứu API theo SĐT&rdquo;.
                        </td>
                      </tr>
                    ) : (
                      filteredCustomerSummaries.map((row) => (
                        <tr key={row.key}>
                          <td>
                            <div style={{ fontWeight: 700, color: '#111827' }}>{row.name}</div>
                            <div style={{ fontSize: '11.5px', color: '#6B7280' }}>
                              {row.isMember ? (row.tier?.name || 'Hội viên WiN') : 'Khách mua trực tiếp'}
                            </div>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>{row.phone}</td>
                          <td style={{ whiteSpace: 'nowrap' }}><b>{row.orderCount}</b></td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <b style={{ color: '#D32F2F' }}>{row.totalSpend.toLocaleString()}đ</b>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {row.isMember ? (
                              <button
                                type="button"
                                className="wm-text-btn"
                                onClick={async () => {
                                  const found = await lookupAndSelectCustomer(row.maKH);
                                  if (found) setShowMemberModal(false);
                                }}
                              >
                                Chọn vào giỏ POS
                              </button>
                            ) : (
                              <span style={{ fontSize: '11.5px', color: '#9CA3AF' }}>-</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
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
              <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '10px', fontSize: '13px' }}>
                Tiền mặt hệ thống hôm nay: <b>{Number(expectedCashInfo.TienMatHeThong || 0).toLocaleString()}đ</b> ({Number(expectedCashInfo.SoDonTienMat || 0)} đơn)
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
        <DetailModal title={`${staffModalProduct.MaSP} - ${staffModalProduct.TenSP}`} subtitle={`${staffModalProduct.TenLoai || 'Sản phẩm'} · ${staffModalProduct.NhomBaoQuan || 'Thường'}`} width="620px" onClose={() => setStaffModalProduct(null)}>
          <img
            className="wm-modal-product-img"
            src={resolveProductImageSrc(staffModalProduct.HinhAnh)}
            alt={staffModalProduct.TenSP}
            onError={handleProductImgError}
          />
          <div className="wm-modal-brand-box">
            <img
              className="wm-modal-brand-logo"
              src={resolveMediaSrc(staffModalProduct.BrandLogo, 'brand')}
              alt={staffModalProduct.BrandName || staffModalProduct.TenNCC || 'Thương hiệu'}
              onError={handleBrandImgError}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#991B1B' }}>
                {staffModalProduct.BrandName || staffModalProduct.TenNCC || 'WinMart'}
                {staffModalProduct.BrandId ? ` (${staffModalProduct.BrandId})` : ''}
              </div>
              <img
                className="wm-modal-brand-banner"
                src={resolveMediaSrc(staffModalProduct.BannerUrl, 'banner')}
                alt={`Banner ${staffModalProduct.BrandName || 'WinMart'}`}
                onError={handleBannerImgError}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <button type="button" className={staffModalMode === 'DETAIL' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={() => setStaffModalMode('DETAIL')}>Xem chi tiết</button>
            <button type="button" className={staffModalMode === 'EDIT' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 12px', fontSize: '12.5px' }} disabled={!isManager} onClick={() => setStaffModalMode('EDIT')}>Sửa thông tin</button>
            <button type="button" className={staffModalMode === 'IMPORT' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 12px', fontSize: '12.5px' }} disabled={!isManager} onClick={() => setStaffModalMode('IMPORT')}>Nhập thêm hàng</button>
            <button type="button" className="wm-text-btn danger" style={{ padding: '6px 12px', fontSize: '12.5px' }} disabled={!isManager || staffModalProduct.SoLuongTonKho <= 0 || stoppingCode === staffModalProduct.MaSP} onClick={() => handleQuickStopSelling(staffModalProduct)}>
              {staffModalProduct.SoLuongTonKho <= 0 ? 'Đã ngừng bán' : 'Ngừng bán'}
            </button>
          </div>

          {staffModalMode === 'DETAIL' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13.5px' }}>
              <div className="wm-staff-meta-box" style={{ padding: '12px', fontSize: '13.5px', lineHeight: 1.75 }}>
                <div>Nhà cung cấp: <b>{staffModalProduct.TenNCC}</b> {staffModalProduct.MaNCC ? `(${staffModalProduct.MaNCC})` : ''}</div>
                <div>Giá nhập: <b>{staffModalProduct.GiaNhap > 0 ? `${staffModalProduct.GiaNhap.toLocaleString()}đ` : '-'}</b> · Giá bán niêm yết: <b>{staffModalProduct.GiaBan.toLocaleString()}đ</b> · Giá áp dụng: <b style={{ color: '#D32F2F' }}>{staffModalProduct.GiaApDung.toLocaleString()}đ</b></div>
                <div>Lợi nhuận gộp tạm tính: <b>{(staffModalProduct.GiaApDung - staffModalProduct.GiaNhap).toLocaleString()}đ / {staffModalProduct.DonVi || 'SP'}</b></div>
                <div>Tồn kho hiện tại: <b>{staffModalProduct.SoLuongTonKho} {staffModalProduct.DonVi}</b> · HSD: <b>{formatDateVN(staffModalProduct.HSD)}</b> ({formatExpiryHint(staffModalProduct.HSD, staffModalProduct.SoNgayConLai)})</div>
              </div>
              {!isManager && (
                <div style={{ fontSize: '12.5px', color: '#6B7280' }}>
                  Tài khoản Thu ngân có thể xem đầy đủ dữ liệu nội bộ; thao tác Sửa, Nhập thêm và Ngừng bán dành cho Cửa hàng trưởng.
                </div>
              )}
            </div>
          )}

          {staffModalMode === 'EDIT' && isManager && (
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
    </div>
  );
}