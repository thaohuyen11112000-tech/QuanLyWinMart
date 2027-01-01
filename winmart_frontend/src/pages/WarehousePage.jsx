import { useEffect, useMemo, useState } from 'react';
import {
  getCategoriesApi,
  getWarehouseProductsApi,
  createProductApi,
  updateProductApi,
  deleteProductApi,
  getSuppliersApi,
  createSupplierApi,
  updateSupplierApi,
  getWarehouseHistoryApi,
  importWarehouseApi,
  createImportBatchApi,
  disposeWarehouseApi,
  createDisposeBatchApi,
  bulkUpdateWarehouseApi,
  getRetailLotsApi,
  getPriceHistoryApi,
  recordLocalPriceHistory,
  getInventoryMovementsApi,
  postInventoryMovementApi,
} from '../api';
import {
  STORE_LOCATIONS,
  UNIT_CONVERSION_PRESETS,
  applyStockMovementToLedger,
  getAllLotsFromProducts,
  getAllMovements,
  getLotsForProduct,
  getMovementTypeLabel,
  recordDirectStockDelta,
  subscribeInventoryLedger,
} from '../utils/inventoryLedger.js';
import { FULL_CATALOG_PRODUCTS, syncUnifiedCatalog } from '../data/fullCatalog.js';
import { loadSharedCatalog, saveSharedCatalog, subscribeSharedCatalog } from '../utils/catalogSync.js';
import {
  DEFAULT_CATEGORY_THRESHOLDS,
  DEFAULT_STORAGE_THRESHOLDS,
  STORAGE_BUCKET_LABELS,
  classifyLotExpiryTier,
  getDefaultLowStockConfig,
  getLowStockThresholdForProduct,
  inferStorageMeta,
  loadExpiryRulesConfig,
  loadLowStockConfig,
  saveExpiryRulesConfig,
  saveLowStockConfig,
  subscribeLowStockConfig,
} from '../utils/lowStockConfig.js';
import {
  PRICING_STORAGE_KEY,
  PRICING_UPDATED_EVENT,
  getCatalogItemKey,
  readSavedPricingMap,
  writeSavedPricingMap,
} from '../data/catalogPricingStore.js';
import { BreadcrumbBar, DetailModal, SectionHeader } from '../components/HierarchyUi.jsx';
import {
  STORAGE_GROUPS,
  classifyStorageGroup,
  formatDateVN,
  matchesAccentInsensitive,
  normalizeVietnamese,
} from '../utils/winmartHelpers.js';
import { submitApprovalRequest } from '../utils/staffOperationsStore.js';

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

const formatDateInput = (raw) => {
  if (!raw) return '2027-01-01';
  const s = String(raw);
  return s.length >= 10 ? s.slice(0, 10) : '2027-01-01';
};

const computeRemainingDays = (hsdRaw, rawDays) => {
  if (
    rawDays !== undefined &&
    rawDays !== null &&
    String(rawDays).trim() !== '' &&
    Number.isFinite(Number(rawDays))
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

const formatExpiryText = (hsd, soNgay) => {
  if (!hsd) return 'Chưa có HSD';
  if (soNgay < 0) return `Quá ${Math.abs(soNgay)} ngày`;
  if (soNgay === 0) return 'Hết hạn hôm nay';
  if (soNgay === 999) return 'Dài hạn';
  return `${soNgay} ngày`;
};

export default function WarehousePage({ user, intent }) {
  const chucVuNorm = normalizeVietnamese(user?.ChucVu || user?.role || '');
  const isManager =
    chucVuNorm.includes('cua hang truong') || chucVuNorm.includes('quan ly') || chucVuNorm === 'manager';
  const isWarehouse = !isManager && (chucVuNorm.includes('kho') || chucVuNorm === 'warehouse');
  const canManageWarehouse = isManager || isWarehouse;
  const canViewCost = isManager || isWarehouse;
  const canEditPrice = isManager;

  const [products, setProducts] = useState(() => loadSharedCatalog(FULL_CATALOG_PRODUCTS));
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [history, setHistory] = useState({ imports: [], disposals: [], salesExports: [] });
  const [slipSubTab, setSlipSubTab] = useState('IMPORTS'); // 'IMPORTS' | 'DISPOSALS' | 'SALES'
  const [activeSlipDetail, setActiveSlipDetail] = useState(null);

  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [editingSupplierCode, setEditingSupplierCode] = useState('');
  const [supCode, setSupCode] = useState('');
  const [supName, setSupName] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [savingSupplier, setSavingSupplier] = useState(false);

  const [showBatchImportModal, setShowBatchImportModal] = useState(false);
  const [batchImpMaNCC, setBatchImpMaNCC] = useState('');
  const [batchImpStatus, setBatchImpStatus] = useState('Đã đạt');
  const [batchImpNote, setBatchImpNote] = useState('');
  const [batchImpRows, setBatchImpRows] = useState([
    { MaSP: '', SoLuongNhap: '10', DonGiaNhap: '0', HSD: '2027-06-30', ViTri: STORE_LOCATIONS[0] },
  ]);
  const [savingBatchImport, setSavingBatchImport] = useState(false);

  const [showBatchDisposeModal, setShowBatchDisposeModal] = useState(false);
  const [batchDispReason, setBatchDispReason] = useState('Hết hạn sử dụng / Hư hỏng');
  const [batchDispMethod, setBatchDispMethod] = useState('Tiêu hủy tại chỗ');
  const [batchDispRows, setBatchDispRows] = useState([{ MaSP: '', SoLuongHuy: '1' }]);
  const [savingBatchDispose, setSavingBatchDispose] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState({ type: '', text: '' });

  const [selectedStorageId, setSelectedStorageId] = useState('');
  const [selectedCategoryKey, setSelectedCategoryKey] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');
  const [quickSection, setQuickSection] = useState('INVENTORY');
  const [alertFilterMode, setAlertFilterMode] = useState('');

  const [showQuickStocktakeModal, setShowQuickStocktakeModal] = useState(false);
  const [quickStocktakeQuery, setQuickStocktakeQuery] = useState('');
  const [quickStocktakeCounts, setQuickStocktakeCounts] = useState({});
  const [quickStocktakeReason, setQuickStocktakeReason] = useState('Kiểm kho định kỳ');
  const [savingQuickStocktake, setSavingQuickStocktake] = useState(false);

  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvInputText, setCsvInputText] = useState('MaSP,TenSP,SoLuongTonKho,GiaBan,HSD,MaLo,ViTri\nWM0001,,35,,2027-06-30,LOT-CSV-01,Kho lưu trữ (Kho sau)');
  const [importingCsv, setImportingCsv] = useState(false);
  const [lowStockConfig, setLowStockConfig] = useState(() => loadLowStockConfig());
  const [showThresholdModal, setShowThresholdModal] = useState(false);
  const [thresholdDraft, setThresholdDraft] = useState(() => loadLowStockConfig());
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('CODE_ASC');
  const [displayLimit, setDisplayLimit] = useState(100);

  const [activeProduct, setActiveProduct] = useState(null);
  const [panelTab, setPanelTab] = useState('PROFILE');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyTab, setHistoryTab] = useState('imports');
  const [showLotsHistoryModal, setShowLotsHistoryModal] = useState(false);
  const [lotsHistoryTab, setLotsHistoryTab] = useState('lots');
  const [retailLots, setRetailLots] = useState([]);
  const [priceHistory, setPriceHistory] = useState([]);
  const [movements, setMovements] = useState(() => getAllMovements());
  const [movementFilterType, setMovementFilterType] = useState('ALL');
  const [movementSearch, setMovementSearch] = useState('');
  const [selectedMaSPs, setSelectedMaSPs] = useState([]);

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkScope, setBulkScope] = useState('CATEGORY');
  const [bulkMaLoai, setBulkMaLoai] = useState('');
  const [bulkStorageGroup, setBulkStorageGroup] = useState('Đông lạnh');
  const [bulkPriceMode, setBulkPriceMode] = useState('NONE');
  const [bulkPriceValue, setBulkPriceValue] = useState('0');
  const [bulkStockMode, setBulkStockMode] = useState('NONE');
  const [bulkStockValue, setBulkStockValue] = useState('0');
  const [bulkHsdMode, setBulkHsdMode] = useState('NONE');
  const [bulkHsdValue, setBulkHsdValue] = useState('7');
  const [savingBulk, setSavingBulk] = useState(false);

  const [maSP, setMaSP] = useState('');
  const [tenSP, setTenSP] = useState('');
  const [maLoai, setMaLoai] = useState('');
  const [maNCC, setMaNCC] = useState('');
  const [hsd, setHsd] = useState('2027-06-30');
  const [giaNhap, setGiaNhap] = useState('');
  const [giaBan, setGiaBan] = useState('');
  const [donVi, setDonVi] = useState('Gói');
  const [tonKho, setTonKho] = useState('0');
  const [savingProduct, setSavingProduct] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState(false);

  const [importMaNCC, setImportMaNCC] = useState('');
  const [importSL, setImportSL] = useState('10');
  const [importUnitFactor, setImportUnitFactor] = useState('1');
  const [importLotCode, setImportLotCode] = useState('');
  const [importLocation, setImportLocation] = useState(STORE_LOCATIONS[0]);
  const [importGia, setImportGia] = useState('10000');
  const [importMfgDate, setImportMfgDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toLocalIsoDate(d);
  });
  const [importHSD, setImportHSD] = useState('');
  const [importTrangThai, setImportTrangThai] = useState('Đã đạt');
  const [importing, setImporting] = useState(false);

  const [lotExpiryFilter, setLotExpiryFilter] = useState('ALL');
  const [expiryRulesConfig, setExpiryRulesConfig] = useState(() => loadExpiryRulesConfig());
  const [showExpiryRulesBox, setShowExpiryRulesBox] = useState(false);

  const [disposeSL, setDisposeSL] = useState('1');
  const [disposeLotCode, setDisposeLotCode] = useState('');
  const [disposeLyDo, setDisposeLyDo] = useState('Hết hạn sử dụng');
  const [disposeHinhThuc, setDisposeHinhThuc] = useState('Tiêu hủy tại chỗ');
  const [disposing, setDisposing] = useState(false);

  const [stocktakeMode, setStocktakeMode] = useState('STOCKTAKE'); // 'STOCKTAKE' | 'ADJUSTMENT'
  const [stocktakeCounted, setStocktakeCounted] = useState('0');
  const [stocktakeDelta, setStocktakeDelta] = useState('0');
  const [stocktakeLotCode, setStocktakeLotCode] = useState('');
  const [stocktakeReason, setStocktakeReason] = useState('Kiểm kê kho định kỳ');
  const [adjustingStock, setAdjustingStock] = useState(false);

  const [transferQty, setTransferQty] = useState('5');
  const [transferLotCode, setTransferLotCode] = useState('');
  const [transferFrom, setTransferFrom] = useState(STORE_LOCATIONS[0]);
  const [transferTo, setTransferTo] = useState(STORE_LOCATIONS[1]);

  const showNotice = (type, text) => setNotice({ type, text });

  const loadAll = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [prods, cats, supps, hist, movs] = await Promise.all([
        getWarehouseProductsApi(),
        getCategoriesApi().catch(() => []),
        getSuppliersApi().catch(() => []),
        getWarehouseHistoryApi().catch(() => ({ imports: [], disposals: [] })),
        getInventoryMovementsApi().catch(() => getAllMovements()),
      ]);
      const prodList = Array.isArray(prods) ? prods : [];
      const catList = Array.isArray(cats) ? cats : [];
      const suppList = Array.isArray(supps) ? supps : [];

      const syncedList = syncUnifiedCatalog(prodList, {}, 'warehouse-sync');
      setProducts(syncedList);
      setCategories(catList);
      setSuppliers(suppList);
      setHistory({
        imports: Array.isArray(hist?.imports) ? hist.imports : [],
        disposals: Array.isArray(hist?.disposals) ? hist.disposals : [],
        salesExports: Array.isArray(hist?.salesExports) ? hist.salesExports : [],
      });
      setMovements(Array.isArray(movs) ? movs : getAllMovements());

      setMaLoai((prev) => prev || String(pick(catList[0], 'MaLoai', 'maloai') ?? ''));
      setMaNCC((prev) => prev || String(pick(suppList[0], 'MaNCC', 'mancc') ?? ''));
      setBulkMaLoai((prev) => prev || String(pick(catList[0], 'MaLoai', 'maloai') ?? ''));
    } catch (err) {
      setProducts(loadSharedCatalog(FULL_CATALOG_PRODUCTS));
      setLoadError(err.message || 'Không thể tải dữ liệu kho hàng từ máy chủ; đang dùng catalog đồng bộ.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    const unsubCatalog = subscribeSharedCatalog((nextList) => setProducts(nextList));
    const unsubLowStock = subscribeLowStockConfig((cfg) => setLowStockConfig(cfg));
    const unsubLedger = subscribeInventoryLedger(() => setMovements(getAllMovements()));
    return () => {
      unsubCatalog();
      unsubLowStock();
      unsubLedger();
    };
  }, []);

  useEffect(() => {
    const onStorage = (e) => {
      if (!e.key || e.key === PRICING_STORAGE_KEY) {
        setProducts(loadSharedCatalog(FULL_CATALOG_PRODUCTS));
      }
    };
    window.addEventListener(PRICING_UPDATED_EVENT, onStorage);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PRICING_UPDATED_EVENT, onStorage);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    if (!intent) return;
    if (intent.alertMode !== undefined) {
      setSelectedStorageId('');
      setSelectedCategoryKey('');
      setAlertFilterMode(intent.alertMode);
    }
    if (intent.search !== undefined) setSearchText(intent.search);
  }, [intent]);

  const normalized = useMemo(() => {
    return products.map((p) => {
      const hsdVal = String(pick(p, 'HSD', 'hsd', 'HanSuDung') ?? '');
      const rawDays = pick(p, 'SoNgayConLai', 'songayconlai');
      const tenLoai = String(pick(p, 'TenLoai', 'tenloai') ?? '');
      const rawNhom = String(pick(p, 'NhomBaoQuan', 'nhombaoquan') ?? '');
      const inferredMeta = inferStorageMeta(rawNhom, tenLoai);
      const nhomBaoQuan = rawNhom || inferredMeta.nhomText;
      const storageGroup = classifyStorageGroup(nhomBaoQuan);
      const lowThreshold = getLowStockThresholdForProduct(
        { TenLoai: tenLoai, NhomBaoQuan: nhomBaoQuan },
        lowStockConfig
      );
      return {
        ...p,
        MaSP: String(pick(p, 'MaSP', 'masp') ?? ''),
        Barcode: String(pick(p, 'Barcode', 'MaVach', 'mavach', 'barcode') ?? ''),
        TenSP: String(pick(p, 'TenSP', 'tensp') ?? ''),
        HSD: hsdVal,
        SoNgayConLai: computeRemainingDays(hsdVal, rawDays),
        GiaNhap: Number(pick(p, 'GiaNhap', 'gianhap') ?? 0),
        GiaBan: Number(pick(p, 'GiaBan', 'giaban') ?? 0),
        DonVi: String(pick(p, 'DonVi', 'donvi') ?? ''),
        SoLuongTonKho: Number(pick(p, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0),
        MaLoai: String(pick(p, 'MaLoai', 'maloai') ?? ''),
        MaNCC: String(pick(p, 'MaNCC', 'mancc') ?? ''),
        TenLoai: tenLoai,
        NhomBaoQuan: nhomBaoQuan,
        TenNCC: String(pick(p, 'TenNCC', 'tenncc') ?? ''),
        StorageId: storageGroup.id,
        StorageTitle: storageGroup.shortTitle,
        LowStockThreshold: lowThreshold,
      };
    });
  }, [products, lowStockConfig]);

  const expiredList = normalized.filter((sp) => Boolean(sp.HSD) && sp.SoNgayConLai < 0);
  const nearDateList = normalized.filter(
    (sp) => Boolean(sp.HSD) && sp.SoNgayConLai >= 0 && sp.SoNgayConLai <= 3
  );
  const lowStockList = normalized.filter((sp) => sp.SoLuongTonKho <= sp.LowStockThreshold);

  const storageCards = useMemo(() => {
    return STORAGE_GROUPS.map((g) => {
      const items = normalized.filter((sp) => sp.StorageId === g.id);
      const totalStock = items.reduce((s, sp) => s + sp.SoLuongTonKho, 0);
      const totalValue = items.reduce((s, sp) => s + sp.SoLuongTonKho * sp.GiaNhap, 0);
      const expiredCount = items.filter((sp) => Boolean(sp.HSD) && sp.SoNgayConLai < 0).length;
      const nearCount = items.filter(
        (sp) => Boolean(sp.HSD) && sp.SoNgayConLai >= 0 && sp.SoNgayConLai <= 3
      ).length;
      return { ...g, items, totalStock, totalValue, expiredCount, nearCount };
    });
  }, [normalized]);

  const activeStorageGroup = storageCards.find((g) => g.id === selectedStorageId) || null;

  const categoryCards = useMemo(() => {
    const sourceItems = activeStorageGroup ? activeStorageGroup.items : normalized;
    const map = {};
    sourceItems.forEach((sp) => {
      const key = sp.TenLoai || sp.MaLoai || 'Khác';
      if (!map[key]) {
        map[key] = {
          key,
          tenLoai: sp.TenLoai || key,
          items: [],
          suppliers: new Set(),
          totalStock: 0,
          expiredCount: 0,
          nearCount: 0,
        };
      }
      map[key].items.push(sp);
      if (sp.TenNCC) map[key].suppliers.add(sp.TenNCC);
      map[key].totalStock += sp.SoLuongTonKho;
      if (sp.HSD && sp.SoNgayConLai < 0) map[key].expiredCount += 1;
      else if (sp.HSD && sp.SoNgayConLai <= 3) map[key].nearCount += 1;
    });
    return Object.values(map).sort((a, b) => a.tenLoai.localeCompare(b.tenLoai, 'vi'));
  }, [activeStorageGroup, normalized]);

  const activeCategoryObj = categoryCards.find((c) => c.key === selectedCategoryKey) || null;
  const activeSupplierObj = useMemo(() => {
    if (!selectedSupplierId) return null;
    const found = suppliers.find((s) => String(pick(s, 'MaNCC', 'mancc') ?? '') === selectedSupplierId);
    return {
      MaNCC: selectedSupplierId,
      TenNCC: found ? String(pick(found, 'TenNCC', 'tenncc') ?? selectedSupplierId) : selectedSupplierId,
    };
  }, [selectedSupplierId, suppliers]);

  const supplierSummaryList = useMemo(() => {
    const map = {};
    suppliers.forEach((s) => {
      const code = String(pick(s, 'MaNCC', 'mancc') ?? '');
      if (!code) return;
      map[code] = {
        MaNCC: code,
        TenNCC: String(pick(s, 'TenNCC', 'tenncc') ?? code),
        DiaChi: String(pick(s, 'DiaChiNCC', 'diachincc', 'DiaChi', 'diachi') ?? ''),
        SDT: String(pick(s, 'SoDT', 'sodt', 'SDT', 'sdt') ?? ''),
        Email: String(pick(s, 'Email', 'email') ?? ''),
        count: 0,
        totalStock: 0,
        totalValue: 0,
      };
    });
    normalized.forEach((sp) => {
      const code = sp.MaNCC || 'OTHER';
      if (!map[code]) {
        map[code] = {
          MaNCC: code,
          TenNCC: sp.TenNCC || code,
          DiaChi: '',
          SDT: '',
          Email: '',
          count: 0,
          totalStock: 0,
          totalValue: 0,
        };
      }
      map[code].count += 1;
      map[code].totalStock += sp.SoLuongTonKho;
      map[code].totalValue += sp.SoLuongTonKho * sp.GiaNhap;
    });
    return Object.values(map).sort((a, b) => a.TenNCC.localeCompare(b.TenNCC, 'vi'));
  }, [suppliers, normalized]);

  const totalUnitsInStock = useMemo(
    () => normalized.reduce((sum, p) => sum + Number(p.SoLuongTonKho || 0), 0),
    [normalized]
  );
  const totalWarehouseValue = useMemo(
    () => normalized.reduce((sum, p) => sum + Number(p.SoLuongTonKho || 0) * Number(p.GiaNhap || 0), 0),
    [normalized]
  );

  const groupedImportSlips = useMemo(() => {
    const map = {};
    (history.imports || []).forEach((row) => {
      const code = String(pick(row, 'MaPhieu', 'maphieu') ?? '');
      if (!code) return;
      if (!map[code]) {
        map[code] = {
          slipType: 'IMPORT',
          MaPhieu: code,
          Ngay: pick(row, 'NgayGiao', 'ngaygiao'),
          MaNCC: pick(row, 'MaNCC', 'mancc') || '',
          TenNCC: pick(row, 'TenNCC', 'tenncc') || pick(row, 'MaNCC', 'mancc') || '',
          DiaChiNCC: pick(row, 'DiaChiNCC', 'diachincc') || '',
          SDTNCC: pick(row, 'SDTNCC', 'sdtncc') || '',
          TrangThaiKiemTra: pick(row, 'TrangThaiKiemTra', 'trangthaikiemtra') || 'Đã đạt',
          TongSoLuong: 0,
          TongTien: 0,
          items: [],
        };
      }
      const sl = Number(pick(row, 'SoLuongNhap', 'soluongnhap') ?? 0);
      const gia = Number(pick(row, 'DonGiaNhap', 'dongianhap') ?? 0);
      map[code].TongSoLuong += sl;
      map[code].TongTien += sl * gia;
      map[code].items.push({
        MaSP: pick(row, 'MaSP', 'masp'),
        TenSP: pick(row, 'TenSP', 'tensp') || pick(row, 'MaSP', 'masp'),
        DonVi: pick(row, 'DonVi', 'donvi') || 'SP',
        SoLuong: sl,
        DonGia: gia,
        ThanhTien: sl * gia,
      });
    });
    return Object.values(map);
  }, [history.imports]);

  const groupedDisposalSlips = useMemo(() => {
    const map = {};
    (history.disposals || []).forEach((row) => {
      const code = String(pick(row, 'MaPhieuHuy', 'maphieuhuy') ?? '');
      if (!code) return;
      if (!map[code]) {
        map[code] = {
          slipType: 'DISPOSAL',
          MaPhieu: code,
          Ngay: pick(row, 'NgayHuy', 'ngayhuy'),
          LyDoHuy: pick(row, 'LyDoHuy', 'lydohuy') || '',
          HinhThucXuLy: pick(row, 'HinhThucXuLy', 'hinhthucxuly') || '',
          TongSoLuong: 0,
          TongTien: 0,
          items: [],
        };
      }
      const sl = Number(pick(row, 'SoLuongHuy', 'soluonghuy') ?? 0);
      const gia = Number(pick(row, 'GiaNhap', 'gianhap') ?? 0);
      map[code].TongSoLuong += sl;
      map[code].TongTien += sl * gia;
      map[code].items.push({
        MaSP: pick(row, 'MaSP', 'masp'),
        TenSP: pick(row, 'TenSP', 'tensp') || pick(row, 'MaSP', 'masp'),
        DonVi: pick(row, 'DonVi', 'donvi') || 'SP',
        SoLuong: sl,
        DonGia: gia,
        ThanhTien: sl * gia,
      });
    });
    return Object.values(map);
  }, [history.disposals]);

  const groupedSalesExportSlips = useMemo(() => {
    const map = {};
    (history.salesExports || []).forEach((row) => {
      const code = String(pick(row, 'MaHD', 'mahd') ?? '');
      if (!code) return;
      if (!map[code]) {
        map[code] = {
          slipType: 'SALE',
          MaPhieu: code,
          Ngay: pick(row, 'NgayTao', 'ngaytao'),
          KenhBanHang: pick(row, 'KenhBanHang', 'kenhbanhang') || 'Tại quầy',
          TrangThaiThanhToan: pick(row, 'TrangThaiThanhToan', 'trangthaithanhtoan') || 'Đã thanh toán',
          TenNhanVien: pick(row, 'TenNhanVien', 'tennhanvien') || pick(row, 'MaNV', 'manv') || '',
          TenKH: pick(row, 'TenKH', 'tenkh') || 'Khách lẻ',
          TongSoLuong: 0,
          TongTien: 0,
          items: [],
        };
      }
      const sl = Number(pick(row, 'SoLuong', 'soluong') ?? 0);
      const gia = Number(pick(row, 'DonGia', 'dongia') ?? 0);
      map[code].TongSoLuong += sl;
      map[code].TongTien += sl * gia;
      map[code].items.push({
        MaSP: pick(row, 'MaSP', 'masp'),
        TenSP: pick(row, 'TenSP', 'tensp') || pick(row, 'MaSP', 'masp'),
        DonVi: pick(row, 'DonVi', 'donvi') || 'SP',
        SoLuong: sl,
        DonGia: gia,
        ThanhTien: sl * gia,
      });
    });
    return Object.values(map);
  }, [history.salesExports]);

  const isSearchMode = Boolean(searchText.trim());

  const slowMovingCodes = useMemo(() => {
    const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const recentOutCodes = new Set();
    movements.forEach((m) => {
      const mType = String(m.movement_type || '').toUpperCase();
      if (mType !== 'SALE' && mType !== 'DISPOSE') return;
      const t = m.created_at ? new Date(m.created_at).getTime() : 0;
      if (t >= cutoff && m.product_code) {
        recentOutCodes.add(String(m.product_code).trim().toUpperCase());
      }
    });
    return {
      recentOutCodes,
      count: normalized.filter((sp) => sp.SoLuongTonKho > 0 && !recentOutCodes.has(sp.MaSP.toUpperCase())).length,
    };
  }, [movements, normalized]);

  const locationSummaryList = useMemo(() => {
    const stats = Object.fromEntries(STORE_LOCATIONS.map((loc) => [loc, { location: loc, itemCount: 0, totalQty: 0 }]));
    normalized.forEach((sp) => {
      const lots = getLotsForProduct(sp);
      const seenLocs = new Set();
      lots.forEach((lot) => {
        const loc = lot.location || STORE_LOCATIONS[1];
        if (!stats[loc]) stats[loc] = { location: loc, itemCount: 0, totalQty: 0 };
        const q = Math.max(0, Number(lot.quantity_on_hand || 0));
        if (q > 0) {
          stats[loc].totalQty += q;
          if (!seenLocs.has(loc)) {
            stats[loc].itemCount += 1;
            seenLocs.add(loc);
          }
        }
      });
    });
    return STORE_LOCATIONS.map((loc) => stats[loc]);
  }, [normalized, movements]);

  const lowStockBySupplier = useMemo(() => {
    const supplierMetaMap = {};
    suppliers.forEach((s) => {
      const code = String(pick(s, 'MaNCC', 'mancc') ?? '');
      if (code) {
        supplierMetaMap[code] = {
          TenNCC: String(pick(s, 'TenNCC', 'tenncc') ?? code),
          SDT: String(pick(s, 'SDT', 'sdt') ?? ''),
        };
      }
    });
    const groups = {};
    lowStockList.forEach((sp) => {
      const code = sp.MaNCC || 'OTHER';
      const meta = supplierMetaMap[code] || {};
      if (!groups[code]) {
        groups[code] = {
          MaNCC: code,
          TenNCC: meta.TenNCC || sp.TenNCC || 'Nhà cung cấp khác',
          SDT: meta.SDT || '',
          items: [],
          totalMissing: 0,
        };
      }
      const missing = Math.max(1, sp.LowStockThreshold - sp.SoLuongTonKho);
      groups[code].items.push({ ...sp, SuggestedOrderQty: missing });
      groups[code].totalMissing += missing;
    });
    return Object.values(groups).sort((a, b) => b.items.length - a.items.length);
  }, [lowStockList, suppliers]);

  const filteredProducts = useMemo(() => {
    return normalized
      .filter((sp) => {
        if (alertFilterMode === 'EXPIRED' && !(sp.HSD && sp.SoNgayConLai < 0)) return false;
        if (
          alertFilterMode === 'NEAR_DATE' &&
          !(sp.HSD && sp.SoNgayConLai >= 0 && sp.SoNgayConLai <= 3)
        ) {
          return false;
        }
        if (alertFilterMode === 'LOW_STOCK' && sp.SoLuongTonKho > sp.LowStockThreshold) return false;
        if (alertFilterMode === 'OUT_OF_STOCK' && sp.SoLuongTonKho > 0) return false;
        if (alertFilterMode === 'SLOW_90D' && (sp.SoLuongTonKho <= 0 || slowMovingCodes.recentOutCodes.has(sp.MaSP.toUpperCase()))) {
          return false;
        }
        if (selectedLocation) {
          const lots = getLotsForProduct(sp);
          const hasLocStock = lots.some(
            (l) => (l.location || STORE_LOCATIONS[1]) === selectedLocation && Number(l.quantity_on_hand || 0) > 0
          );
          if (!hasLocStock) return false;
        }
        if (activeStorageGroup && sp.StorageId !== activeStorageGroup.id) return false;
        if (activeCategoryObj && (sp.TenLoai || sp.MaLoai || 'Khác') !== activeCategoryObj.key) return false;
        if (selectedSupplierId && sp.MaNCC !== selectedSupplierId) return false;
        if (isSearchMode) {
          return matchesAccentInsensitive(
            `${sp.MaSP} ${sp.Barcode || ''} ${sp.TenSP} ${sp.TenLoai} ${sp.NhomBaoQuan} ${sp.TenNCC}`,
            searchText
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'HSD_ASC') {
          if (a.SoNgayConLai !== b.SoNgayConLai) return a.SoNgayConLai - b.SoNgayConLai;
          return a.MaSP.localeCompare(b.MaSP, 'vi', { numeric: true });
        }
        if (sortBy === 'STOCK_ASC') return a.SoLuongTonKho - b.SoLuongTonKho;
        if (sortBy === 'STOCK_DESC') return b.SoLuongTonKho - a.SoLuongTonKho;
        if (sortBy === 'PRICE_ASC') return a.GiaBan - b.GiaBan;
        if (sortBy === 'PRICE_DESC') return b.GiaBan - a.GiaBan;
        return a.MaSP.localeCompare(b.MaSP, 'vi', { numeric: true });
      });
  }, [
    normalized,
    alertFilterMode,
    slowMovingCodes,
    selectedLocation,
    activeStorageGroup,
    activeCategoryObj,
    selectedSupplierId,
    isSearchMode,
    searchText,
    sortBy,
  ]);

  const openCreateModal = () => {
    setMaSP('');
    setTenSP('');
    setGiaNhap('');
    setGiaBan('');
    setDonVi('Gói');
    setTonKho('0');
    setHsd('2027-06-30');
    setMaLoai(String(pick(categories[0], 'MaLoai', 'maloai') ?? ''));
    setMaNCC(String(pick(suppliers[0], 'MaNCC', 'mancc') ?? ''));
    setShowCreateModal(true);
  };

  const openProductPanel = (sp, initialTab = 'PROFILE') => {
    setActiveProduct(sp);
    setPanelTab(initialTab);
    setMaSP(sp.MaSP);
    setTenSP(sp.TenSP);
    setMaLoai(sp.MaLoai || String(pick(categories[0], 'MaLoai', 'maloai') ?? ''));
    setMaNCC(sp.MaNCC || String(pick(suppliers[0], 'MaNCC', 'mancc') ?? ''));
    setHsd(formatDateInput(sp.HSD));
    setGiaNhap(String(sp.GiaNhap));
    setGiaBan(String(sp.GiaBan));
    setDonVi(sp.DonVi || 'Gói');
    setTonKho(String(sp.SoLuongTonKho));

    const pLots = getLotsForProduct(sp);
    const defaultLot = pLots[0]?.lot_code || `LOT-${sp.MaSP}-01`;
    setImportMaNCC(sp.MaNCC || String(pick(suppliers[0], 'MaNCC', 'mancc') ?? ''));
    setImportGia(String(sp.GiaNhap || 10000));
    const suggestedQty =
      sp.SoLuongTonKho <= sp.LowStockThreshold
        ? Math.max(10, sp.LowStockThreshold * 2 - sp.SoLuongTonKho)
        : 10;
    setImportSL(String(suggestedQty));
    setImportUnitFactor('1');
    setImportLotCode(`LOT-${sp.MaSP}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`);
    setImportLocation(STORE_LOCATIONS[0]);
    setImportHSD('');
    setImportTrangThai('Đã đạt');

    setDisposeSL('1');
    setDisposeLotCode(defaultLot);
    setDisposeLyDo(sp.HSD && sp.SoNgayConLai < 0 ? 'Đã hết hạn sử dụng' : 'Hư hỏng / cận date');
    setDisposeHinhThuc('Tiêu hủy tại chỗ');

    setStocktakeMode('STOCKTAKE');
    setStocktakeCounted(String(sp.SoLuongTonKho));
    setStocktakeDelta('0');
    setStocktakeLotCode(defaultLot);
    setStocktakeReason('Kiểm kê kho định kỳ');

    setTransferQty('5');
    setTransferLotCode(defaultLot);
    setTransferFrom(STORE_LOCATIONS[0]);
    setTransferTo(STORE_LOCATIONS[1]);
  };

  const toggleSelectProduct = (code) => {
    setSelectedMaSPs((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  };

  const applyCatalogOverrides = (patchByCode = {}) => {
    const nextList = products.map((p) => {
      const code = String(pick(p, 'MaSP', 'masp') ?? '').trim();
      const patch = patchByCode[code];
      if (!patch) return p;
      return {
        ...p,
        ...patch,
        SoLuongTon: patch.SoLuongTonKho !== undefined ? patch.SoLuongTonKho : p.SoLuongTon,
        LocalOverride: true,
        UpdatedAt: Date.now(),
      };
    });
    const saved = saveSharedCatalog(nextList, 'warehouse-edit');
    setProducts(saved);
    try {
      const savedPricing = readSavedPricingMap();
      Object.entries(patchByCode).forEach(([code, patch]) => {
        const prod = saved.find((item) => String(pick(item, 'MaSP', 'masp') ?? '').trim() === code);
        const k = getCatalogItemKey(prod || { MaSP: code });
        if (k) {
          savedPricing[k] = {
            ...(savedPricing[k] || {}),
            MaSP: code,
            ...(patch.GiaBan !== undefined ? { GiaBan: patch.GiaBan } : {}),
            ...(patch.SoLuongTonKho !== undefined
              ? { SoLuongTonKho: patch.SoLuongTonKho, SoLuongTon: patch.SoLuongTonKho }
              : {}),
          };
        }
      });
      writeSavedPricingMap(savedPricing, { silent: true });
    } catch {
      // ignore
    }
  };

  const allCategoryNames = useMemo(() => {
    const set = new Set(Object.keys(DEFAULT_CATEGORY_THRESHOLDS));
    normalized.forEach((sp) => {
      if (sp.TenLoai) set.add(sp.TenLoai);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [normalized]);

  const openThresholdConfigModal = () => {
    setThresholdDraft({
      byStorage: { ...DEFAULT_STORAGE_THRESHOLDS, ...(lowStockConfig.byStorage || {}) },
      byCategory: { ...DEFAULT_CATEGORY_THRESHOLDS, ...(lowStockConfig.byCategory || {}) },
    });
    setShowThresholdModal(true);
  };

  const handleSaveThresholds = (e) => {
    e.preventDefault();
    const saved = saveLowStockConfig(thresholdDraft);
    setLowStockConfig(saved);
    setShowThresholdModal(false);
    showNotice('success', 'Đã lưu cấu hình ngưỡng cảnh báo tồn thấp theo từng nhóm/loại sản phẩm.');
  };

  const quickStocktakeRows = useMemo(() => {
    const q = quickStocktakeQuery.trim();
    const source = q
      ? normalized.filter((sp) => matchesAccentInsensitive(`${sp.MaSP} ${sp.Barcode || ''} ${sp.TenSP} ${sp.TenLoai}`, q))
      : normalized;
    return source.slice(0, 20);
  }, [normalized, quickStocktakeQuery]);

  const handleSaveQuickStocktakeBatch = async (e) => {
    e.preventDefault();
    if (!canManageWarehouse || savingQuickStocktake) return;
    const entries = Object.entries(quickStocktakeCounts).filter(([code, val]) => {
      const item = normalized.find((sp) => sp.MaSP === code);
      return item && Number.isFinite(Number(val)) && Number(val) >= 0 && Math.trunc(Number(val)) !== item.SoLuongTonKho;
    });
    if (entries.length === 0) {
      showNotice('error', 'Chưa có mặt hàng nào thay đổi số lượng so với tồn hệ thống.');
      return;
    }
    setSavingQuickStocktake(true);
    try {
      const patchByCode = {};
      for (const [code, rawVal] of entries) {
        const sp = normalized.find((item) => item.MaSP === code);
        if (!sp) continue;
        const counted = Math.max(0, Math.trunc(Number(rawVal)));
        const movRes = applyStockMovementToLedger({
          product: sp,
          movementType: 'STOCKTAKE',
          countedQty: counted,
          reason: quickStocktakeReason.trim() || 'Kiểm kho nhanh định kỳ',
          actor: user,
        });
        patchByCode[sp.MaSP] = { SoLuongTonKho: movRes.nextStockQty };
        await postInventoryMovementApi({
          product_code: sp.MaSP,
          movement_type: 'STOCKTAKE',
          counted_qty: counted,
          reason: quickStocktakeReason.trim() || 'Kiểm kho nhanh định kỳ',
          actor_code: user?.MaNV || 'MANAGER',
          actor_name: user?.HoTen || 'Cửa hàng trưởng',
          actor_role: 'manager',
        }).catch(() => {});
      }
      applyCatalogOverrides(patchByCode);
      setMovements(getAllMovements());
      setQuickStocktakeCounts({});
      setShowQuickStocktakeModal(false);
      showNotice('success', `Đã lưu kiểm đếm nhanh cho ${entries.length} mặt hàng vào Sổ biến động kho.`);
    } finally {
      setSavingQuickStocktake(false);
    }
  };

  const handleImportCsvSubmit = async (e) => {
    e.preventDefault();
    if (!canManageWarehouse || importingCsv) return;
    const lines = csvInputText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      showNotice('error', 'File CSV cần có dòng tiêu đề và ít nhất 1 dòng dữ liệu.');
      return;
    }
    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const idxMaSP = headers.findIndex((h) => h === 'masp' || h === 'sku');
    const idxTenSP = headers.findIndex((h) => h === 'tensp' || h === 'name');
    const idxQty = headers.findIndex((h) => h === 'soluongtonkho' || h === 'soluong' || h === 'qty');
    const idxPrice = headers.findIndex((h) => h === 'giaban' || h === 'price');
    const idxHsd = headers.findIndex((h) => h === 'hsd' || h === 'expires_at');
    const idxLot = headers.findIndex((h) => h === 'malo' || h === 'lot_code');
    const idxLoc = headers.findIndex((h) => h === 'vitri' || h === 'location');
    if (idxMaSP < 0 || idxQty < 0) {
      showNotice('error', 'CSV bắt buộc có cột MaSP (hoặc SKU) và SoLuongTonKho (hoặc qty).');
      return;
    }
    setImportingCsv(true);
    try {
      const patchByCode = {};
      const addedItems = [];
      let updatedCount = 0;
      for (let i = 1; i < lines.length; i += 1) {
        const cols = lines[i].split(',').map((c) => c.trim());
        const code = (cols[idxMaSP] || '').toUpperCase();
        if (!code) continue;
        const qtyNum = Math.max(0, Math.trunc(Number(cols[idxQty] ?? 0)));
        const existing = normalized.find((sp) => sp.MaSP.toUpperCase() === code || (sp.Barcode && sp.Barcode.toUpperCase() === code));
        const nextPrice = idxPrice >= 0 && cols[idxPrice] ? Number(cols[idxPrice]) : existing?.GiaBan || 0;
        const nextHsd = idxHsd >= 0 && cols[idxHsd] ? cols[idxHsd].slice(0, 10) : existing?.HSD || '2027-06-30';
        const lotCode = (idxLot >= 0 && cols[idxLot]) || `CSV-${code}-${toLocalIsoDate().replace(/-/g, '')}`;
        const loc = (idxLoc >= 0 && cols[idxLoc]) || STORE_LOCATIONS[0];
        if (existing) {
          const movRes = applyStockMovementToLedger({
            product: existing,
            movementType: 'STOCKTAKE',
            countedQty: qtyNum,
            lotCode,
            expiresAt: nextHsd,
            locationTo: loc,
            reason: `Nhập kiểm đếm từ file CSV (${idxTenSP >= 0 && cols[idxTenSP] ? cols[idxTenSP] : existing.TenSP})`,
            actor: user,
          });
          patchByCode[existing.MaSP] = {
            SoLuongTonKho: movRes.nextStockQty,
            ...(Number.isFinite(nextPrice) && nextPrice > 0 ? { GiaBan: nextPrice } : {}),
            ...(nextHsd ? { HSD: nextHsd, HanSuDung: nextHsd } : {}),
          };
          updatedCount += 1;
        } else if (idxTenSP >= 0 && cols[idxTenSP]) {
          const newItem = {
            MaSP: code,
            TenSP: cols[idxTenSP],
            DonVi: 'SP',
            GiaBan: Number.isFinite(nextPrice) && nextPrice > 0 ? nextPrice : 15000,
            GiaNhap: Number.isFinite(nextPrice) && nextPrice > 0 ? Math.round(nextPrice * 0.72) : 10000,
            SoLuongTonKho: qtyNum,
            SoLuongTon: qtyNum,
            HSD: nextHsd,
            HanSuDung: nextHsd,
            TenLoai: 'Hàng nhập CSV',
            NhomBaoQuan: 'Nhiệt độ thường',
            LocalOverride: true,
            UpdatedAt: Date.now(),
          };
          applyStockMovementToLedger({
            product: { ...newItem, SoLuongTonKho: 0, SoLuongTon: 0 },
            movementType: 'IMPORT',
            rawQty: Math.max(1, qtyNum),
            lotCode,
            expiresAt: nextHsd,
            locationTo: loc,
            reason: `Tạo mới & nhập tồn từ CSV (${newItem.TenSP})`,
            actor: user,
          });
          addedItems.push(newItem);
          updatedCount += 1;
        }
      }
      if (updatedCount === 0) {
        showNotice('error', 'Không có dòng CSV hợp lệ khớp mã SP hoặc kèm TenSP để tạo mới.');
        return;
      }
      if (addedItems.length > 0) {
        const nextList = [...addedItems, ...products];
        const saved = saveSharedCatalog(nextList, 'warehouse-csv-import');
        setProducts(saved);
      }
      if (Object.keys(patchByCode).length > 0) {
        applyCatalogOverrides(patchByCode);
      }
      setMovements(getAllMovements());
      setShowCsvModal(false);
      showNotice('success', `Đã nhập sạch CSV cho ${updatedCount} sản phẩm và ghi sổ biến động kho.`);
    } catch (err) {
      showNotice('error', err?.message || 'Lỗi xử lý file CSV.');
    } finally {
      setImportingCsv(false);
    }
  };

  const bulkTargetProducts = useMemo(() => {
    if (bulkScope === 'SELECTED') {
      const selectedSet = new Set(selectedMaSPs);
      return normalized.filter((sp) => selectedSet.has(sp.MaSP));
    }
    if (bulkScope === 'STORAGE') {
      return normalized.filter((sp) =>
        matchesAccentInsensitive(sp.NhomBaoQuan || sp.StorageTitle, bulkStorageGroup)
      );
    }
    if (bulkScope === 'TENLOAI') {
      return normalized.filter((sp) => (sp.TenLoai || 'Khác') === bulkMaLoai);
    }
    return normalized.filter((sp) => sp.MaLoai === bulkMaLoai);
  }, [bulkScope, selectedMaSPs, normalized, bulkStorageGroup, bulkMaLoai]);

  const openBulkUpdateModal = (preferredScope) => {
    const scope =
      preferredScope ||
      (selectedMaSPs.length > 0 ? 'SELECTED' : activeCategoryObj?.tenLoai ? 'TENLOAI' : 'TENLOAI');
    setBulkScope(scope);
    if (scope === 'TENLOAI') {
      setBulkMaLoai(activeCategoryObj?.tenLoai || allCategoryNames[0] || '');
    } else if (activeCategoryObj?.maLoai) {
      setBulkMaLoai(activeCategoryObj.maLoai);
    } else if (!bulkMaLoai && categories.length > 0) {
      setBulkMaLoai(String(pick(categories[0], 'MaLoai', 'maloai') ?? ''));
    }
    if (activeStorageGroup?.shortTitle) {
      setBulkStorageGroup(activeStorageGroup.shortTitle);
    }
    setShowBulkModal(true);
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    if (!canManageWarehouse || savingBulk) {
      if (!canManageWarehouse) showNotice('error', 'Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới có quyền cập nhật hàng loạt.');
      return;
    }
    if (!canEditPrice && bulkPriceMode !== 'NONE') {
      showNotice('error', 'Chỉ Cửa hàng trưởng mới có quyền điều chỉnh giá bán hàng loạt.');
      return;
    }
    if (bulkPriceMode === 'NONE' && bulkStockMode === 'NONE' && bulkHsdMode === 'NONE') {
      showNotice('error', 'Vui lòng chọn ít nhất một nội dung cần cập nhật (Giá bán, Tồn kho hoặc HSD).');
      return;
    }
    if (bulkTargetProducts.length === 0) {
      showNotice('error', 'Không có sản phẩm nào trong phạm vi đã chọn.');
      return;
    }

    const patchByCode = {};
    const priceLog = [];
    for (const sp of bulkTargetProducts) {
      let nextPrice = Number(sp.GiaBan || 0);
      if (bulkPriceMode !== 'NONE') {
        const val = Number(bulkPriceValue) || 0;
        if (bulkPriceMode === 'SET') nextPrice = val;
        else if (bulkPriceMode === 'PERCENT') nextPrice = Math.round(nextPrice * (1 + val / 100));
        else nextPrice = Math.round(nextPrice + val);
        if (nextPrice <= 0 || nextPrice < Number(sp.GiaNhap || 0)) {
          showNotice('error', `Giá bán mới của ${sp.MaSP} (${nextPrice.toLocaleString()}đ) không hợp lệ hoặc thấp hơn giá nhập.`);
          return;
        }
      }

      let nextStock = Number(sp.SoLuongTonKho || 0);
      if (bulkStockMode !== 'NONE') {
        const sval = Math.trunc(Number(bulkStockValue) || 0);
        if (bulkStockMode === 'SET') nextStock = sval;
        else nextStock = nextStock + sval;
        if (nextStock < 0) {
          showNotice('error', `Tồn kho mới của ${sp.MaSP} (${nextStock}) không được âm.`);
          return;
        }
      }

      let nextHsd = String(sp.HSD || '').slice(0, 10);
      if (bulkHsdMode !== 'NONE' && String(bulkHsdValue).trim()) {
        if (bulkHsdMode === 'SET') nextHsd = String(bulkHsdValue).trim().slice(0, 10);
        else {
          const d = new Date(nextHsd || Date.now());
          d.setDate(d.getDate() + (Math.trunc(Number(bulkHsdValue)) || 0));
          nextHsd = d.toISOString().slice(0, 10);
        }
      }

      patchByCode[sp.MaSP] = {
        ...(bulkPriceMode !== 'NONE' ? { GiaBan: nextPrice } : {}),
        ...(bulkStockMode !== 'NONE' ? { SoLuongTonKho: nextStock } : {}),
        ...(bulkHsdMode !== 'NONE' ? { HSD: nextHsd, HanSuDung: nextHsd } : {}),
      };
      if (bulkPriceMode !== 'NONE' && nextPrice !== Number(sp.GiaBan || 0)) {
        priceLog.push({
          product_code: sp.MaSP,
          old_price: Number(sp.GiaBan || 0),
          new_price: nextPrice,
          change_reason: `Cập nhật hàng loạt (${bulkScope})`,
          scope_type: bulkScope.toLowerCase(),
          scope_value: bulkScope === 'STORAGE' ? bulkStorageGroup : bulkMaLoai || 'SELECTED',
          changed_by: user?.MaNV || 'MANAGER',
          changed_at: new Date().toISOString(),
        });
      }
    }

    const payload = {
      MaLoai: bulkScope === 'CATEGORY' ? bulkMaLoai : undefined,
      NhomBaoQuan: bulkScope === 'STORAGE' ? bulkStorageGroup : undefined,
      MaSPs:
        bulkScope === 'SELECTED'
          ? selectedMaSPs
          : bulkScope === 'TENLOAI'
          ? bulkTargetProducts.map((p) => p.MaSP)
          : undefined,
      PriceMode: bulkPriceMode !== 'NONE' ? bulkPriceMode : undefined,
      PriceValue: bulkPriceMode !== 'NONE' ? Number(bulkPriceValue) : undefined,
      StockMode: bulkStockMode !== 'NONE' ? bulkStockMode : undefined,
      StockValue: bulkStockMode !== 'NONE' ? Math.trunc(Number(bulkStockValue)) : undefined,
      HsdMode: bulkHsdMode !== 'NONE' ? bulkHsdMode : undefined,
      HsdValue: bulkHsdMode !== 'NONE' ? String(bulkHsdValue).trim() : undefined,
    };

    setSavingBulk(true);
    try {
      applyCatalogOverrides(patchByCode);
      bulkTargetProducts.forEach((sp) => {
        const nextQ = patchByCode[sp.MaSP]?.SoLuongTonKho;
        if (nextQ !== undefined && nextQ !== sp.SoLuongTonKho) {
          recordDirectStockDelta({
            product: sp,
            qtyBefore: sp.SoLuongTonKho,
            qtyAfter: nextQ,
            movementType: 'ADJUSTMENT',
            reason: `Điều chỉnh tồn hàng loạt (${bulkScope})`,
            actor: user,
          });
        }
      });
      if (priceLog.length > 0) recordLocalPriceHistory(priceLog);
      let serverMsg = '';
      try {
        const res = await bulkUpdateWarehouseApi(payload, bulkTargetProducts.filter((p) => /^SP\d+$/i.test(p.MaSP)));
        serverMsg = res?.message || '';
      } catch {
        // Bỏ qua lỗi khi SP chỉ nằm trên catalog đồng bộ frontend
      }
      showNotice(
        'success',
        serverMsg || `Đã cập nhật hàng loạt ${bulkTargetProducts.length} sản phẩm và đồng bộ sang POS / Kệ hàng.`
      );
      setShowBulkModal(false);
      setSelectedMaSPs([]);
    } catch (err) {
      showNotice('error', 'Lỗi cập nhật hàng loạt: ' + err.message);
    } finally {
      setSavingBulk(false);
    }
  };

  const openLotsAndPriceHistoryModal = async (initialTab = 'lots') => {
    setLotsHistoryTab(initialTab);
    setShowLotsHistoryModal(true);
    const [lotsData, histData] = await Promise.all([
      getRetailLotsApi(normalized).catch(() => []),
      getPriceHistoryApi().catch(() => []),
    ]);
    setRetailLots(Array.isArray(lotsData) ? lotsData : []);
    setPriceHistory(Array.isArray(histData) ? histData : []);
  };

  const handleSaveProduct = async (e, isEditMode) => {
    e.preventDefault();
    if (!canManageWarehouse || savingProduct) {
      if (!canManageWarehouse) showNotice('error', 'Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới có quyền thêm hoặc cập nhật sản phẩm.');
      return;
    }
    const payload = {
      MaSP: maSP.trim(),
      TenSP: tenSP.trim(),
      MaLoai: maLoai,
      MaNCC: maNCC,
      HSD: hsd,
      GiaNhap: Number(giaNhap),
      GiaBan: isEditMode && !canEditPrice ? Number(activeProduct?.GiaBan ?? giaBan) : Number(giaBan),
      DonVi: donVi.trim() || 'Gói',
      SoLuongTonKho: Number(tonKho),
    };

    if (!payload.MaSP || !payload.TenSP) {
      showNotice('error', 'Vui lòng nhập đầy đủ mã và tên sản phẩm.');
      return;
    }
    if (payload.GiaNhap < 0 || payload.SoLuongTonKho < 0) {
      showNotice('error', 'Giá nhập và số lượng tồn kho không được âm.');
      return;
    }
    if (payload.GiaBan <= 0) {
      showNotice('error', 'Giá bán phải lớn hơn 0đ.');
      return;
    }
    if (payload.GiaBan < payload.GiaNhap) {
      showNotice('error', 'Giá bán không được nhỏ hơn giá nhập.');
      return;
    }
    const todayLocalIso = toLocalIsoDate();
    if (!isEditMode && payload.HSD < todayLocalIso) {
      showNotice('error', 'Hạn sử dụng của sản phẩm mới không được nằm trong quá khứ.');
      return;
    }

    setSavingProduct(true);
    try {
      if (isEditMode) {
        applyCatalogOverrides({
          [activeProduct.MaSP]: {
            TenSP: payload.TenSP,
            MaLoai: payload.MaLoai,
            MaNCC: payload.MaNCC,
            HSD: payload.HSD,
            HanSuDung: payload.HSD,
            GiaNhap: payload.GiaNhap,
            GiaBan: payload.GiaBan,
            DonVi: payload.DonVi,
            SoLuongTonKho: payload.SoLuongTonKho,
          },
        });
        if (payload.SoLuongTonKho !== activeProduct.SoLuongTonKho) {
          recordDirectStockDelta({
            product: activeProduct,
            qtyBefore: activeProduct.SoLuongTonKho,
            qtyAfter: payload.SoLuongTonKho,
            movementType: 'ADJUSTMENT',
            reason: 'Điều chỉnh số lượng từ form hồ sơ sản phẩm',
            actor: user,
          });
        }
        try {
          await updateProductApi(activeProduct.MaSP, payload);
        } catch (apiErr) {
          if (!/(404|không tìm thấy)/i.test(String(apiErr?.message || '')) && /^SP\d+$/i.test(activeProduct.MaSP)) {
            throw apiErr;
          }
        }
        showNotice('success', `Đã cập nhật sản phẩm ${activeProduct.MaSP}${payload.SoLuongTonKho !== activeProduct.SoLuongTonKho ? ' & ghi nhận biến động kho' : ''}.`);
        setActiveProduct(null);
      } else {
        await createProductApi(payload);
        if (payload.SoLuongTonKho > 0) {
          recordDirectStockDelta({
            product: payload,
            qtyBefore: 0,
            qtyAfter: payload.SoLuongTonKho,
            movementType: 'IMPORT',
            reason: 'Khởi tạo tồn ban đầu khi thêm sản phẩm',
            actor: user,
          });
        }
        showNotice('success', `Đã thêm sản phẩm ${payload.MaSP}.`);
        setShowCreateModal(false);
        await loadAll();
      }
    } catch (err) {
      showNotice('error', 'Lỗi lưu sản phẩm: ' + err.message);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (sp) => {
    if (!isManager || deletingProduct) {
      if (!isManager) showNotice('error', 'Chỉ Cửa hàng trưởng mới có quyền xóa sản phẩm.');
      return;
    }
    if (!window.confirm(`Bạn chắc chắn muốn xóa sản phẩm ${sp.MaSP} - ${sp.TenSP}?`)) return;
    setDeletingProduct(true);
    try {
      const res = await deleteProductApi(sp.MaSP);
      showNotice('success', res.message || `Đã xóa sản phẩm ${sp.MaSP}.`);
      setActiveProduct(null);
      await loadAll();
    } catch (err) {
      showNotice('error', 'Không thể xóa sản phẩm: ' + err.message);
    } finally {
      setDeletingProduct(false);
    }
  };

  const handleImportForProduct = async (e) => {
    e.preventDefault();
    if (!activeProduct || importing) return;
    if (!canManageWarehouse) {
      showNotice('error', 'Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới có quyền lập phiếu nhập kho.');
      return;
    }
    const rawQty = Math.trunc(Number(importSL));
    const factor = Math.max(1, Math.trunc(Number(importUnitFactor) || 1));
    const totalAddQty = rawQty * factor;
    const price = Number(importGia);
    if (!Number.isFinite(rawQty) || rawQty <= 0) {
      showNotice('error', 'Số lượng nhập phải lớn hơn 0.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      showNotice('error', 'Đơn giá nhập không hợp lệ.');
      return;
    }
    if (importTrangThai !== 'Lỗi đổi trả' && price > activeProduct.GiaBan) {
      showNotice(
        'error',
        `Đơn giá nhập (${price.toLocaleString()}đ) không được lớn hơn giá bán hiện tại (${activeProduct.GiaBan.toLocaleString()}đ).`
      );
      return;
    }
    setImporting(true);
    try {
      const selectedPreset = UNIT_CONVERSION_PRESETS.find((u) => String(u.factor) === String(factor));
      const unitDesc = factor > 1 ? selectedPreset?.unitName || `Kiện x${factor}` : activeProduct.DonVi;
      const effLotCode = importLotCode.trim() || `LOT-${activeProduct.MaSP}-${Date.now().toString().slice(-4)}`;
      const effHsd = importHSD || activeProduct.HSD || toLocalIsoDate();

      let serverMsg = '';
      if (importMaNCC && /^SP\d+$/i.test(activeProduct.MaSP)) {
        try {
          const res = await importWarehouseApi({
            MaNCC: importMaNCC,
            MaSP: activeProduct.MaSP,
            SoLuongNhap: totalAddQty,
            DonGiaNhap: price,
            TrangThaiKiemTra: importTrangThai,
            HSD: importHSD || null,
          });
          serverMsg = res?.message || '';
        } catch {
          // Tiếp tục cập nhật sổ kho & catalog nếu SP chỉ có trên catalog
        }
      }

      if (importTrangThai !== 'Lỗi đổi trả') {
        const movRes = applyStockMovementToLedger({
          product: activeProduct,
          movementType: 'IMPORT',
          rawQty,
          unitFactor: factor,
          inputUnit: unitDesc,
          lotCode: effLotCode,
          mfgDate: importMfgDate,
          receivedAt: toLocalIsoDate(),
          expiresAt: effHsd,
          locationFrom: importMaNCC || activeProduct.MaNCC || 'Nhà cung cấp',
          locationTo: importLocation,
          reason: `Nhập lô ${effLotCode} (${rawQty} × ${factor} = +${totalAddQty} ${activeProduct.DonVi}) · ${importTrangThai}`,
          actor: user,
        });

        applyCatalogOverrides({
          [activeProduct.MaSP]: {
            SoLuongTonKho: movRes.nextStockQty,
            GiaNhap: price > 0 ? price : activeProduct.GiaNhap,
            HSD: movRes.nextHsd || effHsd,
            HanSuDung: movRes.nextHsd || effHsd,
          },
        });

        await postInventoryMovementApi({
          product_code: activeProduct.MaSP,
          movement_type: 'IMPORT',
          qty_delta: rawQty,
          unit: unitDesc,
          unit_factor: factor,
          lot_code: effLotCode,
          expires_at: effHsd,
          location_from: importMaNCC || 'NCC',
          location_to: importLocation,
          reason: `Nhập kho lô ${effLotCode} (${importTrangThai})`,
          actor_code: user?.MaNV || 'MANAGER',
          actor_name: user?.HoTen || 'Cửa hàng trưởng',
          actor_role: 'manager',
        }).catch(() => {});
      }

      showNotice(
        'success',
        serverMsg ||
          (importTrangThai === 'Lỗi đổi trả'
            ? 'Đã ghi nhận phiếu "Lỗi đổi trả" (không cộng vào tồn kho bán).'
            : `Đã nhập +${totalAddQty} ${activeProduct.DonVi} vào lô ${effLotCode} và ghi nhận vào sổ biến động kho.`)
      );
      setActiveProduct(null);
      setMovements(getAllMovements());
    } catch (err) {
      showNotice('error', 'Lỗi nhập kho: ' + err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleDisposeForProduct = async (e) => {
    e.preventDefault();
    if (!activeProduct || disposing) return;
    if (!canManageWarehouse) {
      showNotice('error', 'Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới có quyền lập phiếu xuất hủy.');
      return;
    }
    const qty = Math.trunc(Number(disposeSL));
    if (!Number.isFinite(qty) || qty <= 0) {
      showNotice('error', 'Số lượng xuất hủy phải lớn hơn 0.');
      return;
    }
    if (qty > activeProduct.SoLuongTonKho) {
      showNotice('error', `Số lượng hủy (${qty}) không thể lớn hơn tồn kho hiện tại (${activeProduct.SoLuongTonKho}).`);
      return;
    }
    setDisposing(true);
    try {
      let serverMsg = '';
      if (/^SP\d+$/i.test(activeProduct.MaSP)) {
        try {
          const res = await disposeWarehouseApi({
            MaSP: activeProduct.MaSP,
            SoLuongHuy: qty,
            LyDoHuy: disposeLyDo,
            HinhThucXuLy: disposeHinhThuc,
          });
          serverMsg = res?.message || '';
        } catch {
          // Cho phép xử lý tiếp trên sổ cái kho & catalog
        }
      }

      const movRes = applyStockMovementToLedger({
        product: activeProduct,
        movementType: 'DISPOSE',
        rawQty: qty,
        lotCode: disposeLotCode,
        locationFrom: 'Kho lưu trữ (Kho sau)',
        locationTo: disposeHinhThuc,
        reason: `${disposeLyDo} (${disposeHinhThuc})`,
        actor: user,
      });

      applyCatalogOverrides({
        [activeProduct.MaSP]: {
          SoLuongTonKho: movRes.nextStockQty,
          HSD: movRes.nextHsd || activeProduct.HSD,
          HanSuDung: movRes.nextHsd || activeProduct.HSD,
        },
      });

      await postInventoryMovementApi({
        product_code: activeProduct.MaSP,
        movement_type: 'DISPOSE',
        qty_delta: -qty,
        lot_code: disposeLotCode,
        location_from: 'Kho lưu trữ',
        location_to: disposeHinhThuc,
        reason: `${disposeLyDo} (${disposeHinhThuc})`,
        actor_code: user?.MaNV || 'MANAGER',
        actor_name: user?.HoTen || 'Cửa hàng trưởng',
        actor_role: 'manager',
      }).catch(() => {});

      showNotice('success', serverMsg || `Đã xuất hủy -${qty} ${activeProduct.DonVi} cho ${activeProduct.MaSP} (tồn còn ${movRes.nextStockQty}) và ghi nhật ký.`);
      setActiveProduct(null);
      setMovements(getAllMovements());
    } catch (err) {
      showNotice('error', 'Lỗi xuất hủy: ' + err.message);
    } finally {
      setDisposing(false);
    }
  };

  const openCreateSupplierModal = () => {
    setEditingSupplierCode('');
    setSupCode(`NCC${String(suppliers.length + 1).padStart(2, '0')}`);
    setSupName('');
    setSupAddress('');
    setSupPhone('');
    setSupEmail('');
    setShowSupplierModal(true);
  };

  const openEditSupplierModal = (s) => {
    setEditingSupplierCode(s.MaNCC);
    setSupCode(s.MaNCC);
    setSupName(s.TenNCC || '');
    setSupAddress(s.DiaChi || '');
    setSupPhone(s.SDT || '');
    setSupEmail(s.Email || '');
    setShowSupplierModal(true);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    if (!supName.trim()) {
      showNotice('error', 'Vui lòng nhập tên nhà cung cấp.');
      return;
    }
    setSavingSupplier(true);
    try {
      if (editingSupplierCode) {
        await updateSupplierApi(editingSupplierCode, {
          TenNCC: supName.trim(),
          DiaChiNCC: supAddress.trim(),
          SoDT: supPhone.trim(),
          Email: supEmail.trim(),
        });
        showNotice('success', `Đã cập nhật thông tin nhà cung cấp ${supName.trim()}.`);
      } else {
        await createSupplierApi({
          MaNCC: supCode.trim(),
          TenNCC: supName.trim(),
          DiaChiNCC: supAddress.trim(),
          SoDT: supPhone.trim(),
          Email: supEmail.trim(),
        });
        showNotice('success', `Đã thêm nhà cung cấp ${supName.trim()}.`);
      }
      setShowSupplierModal(false);
      await loadAll();
    } catch (err) {
      showNotice('error', 'Lỗi lưu nhà cung cấp: ' + err.message);
    } finally {
      setSavingSupplier(false);
    }
  };

  const openBatchImportSlipModal = () => {
    const firstSup = String(pick(suppliers[0], 'MaNCC', 'mancc') ?? 'NCC01');
    const firstProd = normalized[0];
    setBatchImpMaNCC(selectedSupplierId || firstSup);
    setBatchImpStatus('Đã đạt');
    setBatchImpNote('');
    setBatchImpRows([
      {
        MaSP: firstProd?.MaSP || '',
        SoLuongNhap: '10',
        DonGiaNhap: String(firstProd?.GiaNhap || 0),
        HSD: '2027-06-30',
        ViTri: STORE_LOCATIONS[0],
      },
    ]);
    setShowBatchImportModal(true);
  };

  const handleSubmitBatchImport = async (e) => {
    e.preventDefault();
    const validRows = batchImpRows.filter((r) => r.MaSP && Number(r.SoLuongNhap) > 0);
    if (!batchImpMaNCC || validRows.length === 0) {
      showNotice('error', 'Vui lòng chọn nhà cung cấp và ít nhất 1 sản phẩm nhập hợp lệ.');
      return;
    }
    setSavingBatchImport(true);
    try {
      const apiRows = validRows.filter((r) => /^SP\d+$/i.test(r.MaSP));
      let createdSlip = null;
      if (apiRows.length === validRows.length) {
        createdSlip = await createImportBatchApi({
          MaNCC: batchImpMaNCC,
          TrangThaiKiemTra: batchImpStatus,
          GhiChu: batchImpNote,
          items: validRows.map((r) => ({
            MaSP: r.MaSP,
            SoLuongNhap: Math.trunc(Number(r.SoLuongNhap)),
            DonGiaNhap: Number(r.DonGiaNhap || 0),
            HSD: r.HSD || null,
            ViTri: r.ViTri || STORE_LOCATIONS[0],
          })),
        });
      }

      const slipCode = createdSlip?.MaPhieu || `PN${String(Date.now()).slice(-6)}`;
      const overrides = {};
      const localImportRows = [];
      if (batchImpStatus !== 'Lỗi đổi trả') {
        validRows.forEach((r, idx) => {
          const prod = normalized.find((p) => p.MaSP === r.MaSP);
          if (!prod) return;
          const addQty = Math.trunc(Number(r.SoLuongNhap));
          const unitCost = Number(r.DonGiaNhap || prod.GiaNhap || 0);
          const movRes = applyStockMovementToLedger({
            product: prod,
            movementType: 'IMPORT',
            rawQty: addQty,
            unitFactor: 1,
            inputUnit: prod.DonVi,
            lotCode: `${slipCode}-${idx + 1}`,
            receivedAt: toLocalIsoDate(),
            expiresAt: r.HSD || prod.HSD || toLocalIsoDate(),
            locationFrom: batchImpMaNCC,
            locationTo: r.ViTri || STORE_LOCATIONS[0],
            reason: `Phiếu nhập ${slipCode} (${batchImpStatus})`,
            refCode: slipCode,
            actor: user,
          });
          overrides[prod.MaSP] = {
            SoLuongTonKho: movRes.nextStockQty,
            GiaNhap: unitCost > 0 ? unitCost : prod.GiaNhap,
            HSD: movRes.nextHsd || r.HSD || prod.HSD,
            HanSuDung: movRes.nextHsd || r.HSD || prod.HSD,
          };
          localImportRows.push({
            MaPhieu: slipCode,
            NgayGiao: toLocalIsoDate(),
            TrangThaiKiemTra: batchImpStatus,
            MaNCC: batchImpMaNCC,
            TenNCC: supplierSummaryList.find((s) => s.MaNCC === batchImpMaNCC)?.TenNCC || batchImpMaNCC,
            MaSP: prod.MaSP,
            TenSP: prod.TenSP,
            DonVi: prod.DonVi,
            SoLuongNhap: addQty,
            DonGiaNhap: unitCost,
          });
        });
        applyCatalogOverrides(overrides);
      }
      if (!createdSlip) {
        setHistory((prev) => ({ ...prev, imports: [...localImportRows, ...(prev.imports || [])] }));
      } else {
        await loadAll();
      }
      setMovements(getAllMovements());
      setShowBatchImportModal(false);
      setQuickSection('IMPORT');
      setSlipSubTab('IMPORTS');
      showNotice('success', createdSlip?.message || `Đã lập phiếu nhập #${slipCode} (${validRows.length} mặt hàng) và cập nhật tồn kho!`);
    } catch (err) {
      showNotice('error', 'Lỗi lập phiếu nhập: ' + err.message);
    } finally {
      setSavingBatchImport(false);
    }
  };

  const openBatchDisposeSlipModal = () => {
    const stocked = normalized.find((p) => p.SoLuongTonKho > 0) || normalized[0];
    setBatchDispReason('Hàng hết hạn / Hư hỏng');
    setBatchDispMethod('Tiêu hủy tại chỗ');
    setBatchDispRows([{ MaSP: stocked?.MaSP || '', SoLuongHuy: '1' }]);
    setShowBatchDisposeModal(true);
  };

  const handleSubmitBatchDispose = async (e) => {
    e.preventDefault();
    const validRows = batchDispRows.filter((r) => r.MaSP && Number(r.SoLuongHuy) > 0);
    if (!batchDispReason.trim() || validRows.length === 0) {
      showNotice('error', 'Vui lòng nhập lý do xuất kho và chọn ít nhất 1 sản phẩm.');
      return;
    }
    for (const r of validRows) {
      const prod = normalized.find((p) => p.MaSP === r.MaSP);
      if (!prod || Number(r.SoLuongHuy) > prod.SoLuongTonKho) {
        showNotice('error', `Số lượng xuất ${r.MaSP} (${r.SoLuongHuy}) vượt tồn kho (${prod?.SoLuongTonKho ?? 0}).`);
        return;
      }
    }
    setSavingBatchDispose(true);
    try {
      const apiRows = validRows.filter((r) => /^SP\d+$/i.test(r.MaSP));
      let createdSlip = null;
      if (apiRows.length === validRows.length) {
        createdSlip = await createDisposeBatchApi({
          LyDoHuy: batchDispReason.trim(),
          HinhThucXuLy: batchDispMethod,
          items: validRows.map((r) => ({
            MaSP: r.MaSP,
            SoLuongHuy: Math.trunc(Number(r.SoLuongHuy)),
          })),
        });
      }
      const slipCode = createdSlip?.MaPhieuHuy || `PH${String(Date.now()).slice(-6)}`;
      const overrides = {};
      const localDispRows = [];
      validRows.forEach((r) => {
        const prod = normalized.find((p) => p.MaSP === r.MaSP);
        if (!prod) return;
        const qtyOut = Math.trunc(Number(r.SoLuongHuy));
        const movRes = applyStockMovementToLedger({
          product: prod,
          movementType: 'DISPOSE',
          rawQty: qtyOut,
          locationFrom: 'Kho lưu trữ (Kho sau)',
          locationTo: batchDispMethod,
          reason: `Phiếu xuất ${slipCode}: ${batchDispReason.trim()}`,
          refCode: slipCode,
          actor: user,
        });
        overrides[prod.MaSP] = {
          SoLuongTonKho: movRes.nextStockQty,
          HSD: movRes.nextHsd || prod.HSD,
          HanSuDung: movRes.nextHsd || prod.HSD,
        };
        localDispRows.push({
          MaPhieuHuy: slipCode,
          NgayHuy: toLocalIsoDate(),
          LyDoHuy: batchDispReason.trim(),
          HinhThucXuLy: batchDispMethod,
          MaSP: prod.MaSP,
          TenSP: prod.TenSP,
          DonVi: prod.DonVi,
          SoLuongHuy: qtyOut,
          GiaNhap: prod.GiaNhap || 0,
        });
      });
      applyCatalogOverrides(overrides);
      if (!createdSlip) {
        setHistory((prev) => ({ ...prev, disposals: [...localDispRows, ...(prev.disposals || [])] }));
      } else {
        await loadAll();
      }
      setMovements(getAllMovements());
      setShowBatchDisposeModal(false);
      setQuickSection('IMPORT');
      setSlipSubTab('DISPOSALS');
      showNotice('success', createdSlip?.message || `Đã lập phiếu xuất #${slipCode} (${validRows.length} mặt hàng) và trừ tồn kho!`);
    } catch (err) {
      showNotice('error', 'Lỗi lập phiếu xuất: ' + err.message);
    } finally {
      setSavingBatchDispose(false);
    }
  };

  const handleStocktakeSubmit = async (e) => {
    e.preventDefault();
    if (!activeProduct || adjustingStock) return;
    if (!canManageWarehouse) {
      showNotice('error', 'Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới có quyền xác nhận điều chỉnh / kiểm đếm kho.');
      return;
    }
    if (!stocktakeReason.trim()) {
      showNotice('error', 'Vui lòng nhập lý do kiểm đếm / điều chỉnh kho.');
      return;
    }
    setAdjustingStock(true);
    try {
      const movRes = applyStockMovementToLedger({
        product: activeProduct,
        movementType: stocktakeMode,
        countedQty: stocktakeMode === 'STOCKTAKE' ? Number(stocktakeCounted) : null,
        rawQty: stocktakeMode === 'ADJUSTMENT' ? Number(stocktakeDelta) : 0,
        lotCode: stocktakeLotCode,
        reason: stocktakeReason.trim(),
        actor: user,
      });

      applyCatalogOverrides({
        [activeProduct.MaSP]: {
          SoLuongTonKho: movRes.nextStockQty,
        },
      });

      await postInventoryMovementApi({
        product_code: activeProduct.MaSP,
        movement_type: stocktakeMode,
        counted_qty: stocktakeMode === 'STOCKTAKE' ? Number(stocktakeCounted) : undefined,
        qty_delta: stocktakeMode === 'ADJUSTMENT' ? Number(stocktakeDelta) : undefined,
        lot_code: stocktakeLotCode,
        reason: stocktakeReason.trim(),
        actor_code: user?.MaNV || 'MANAGER',
        actor_name: user?.HoTen || 'Cửa hàng trưởng',
        actor_role: 'manager',
      }).catch(() => {});

      showNotice(
        'success',
        `Đã ghi nhận ${stocktakeMode === 'STOCKTAKE' ? 'kiểm đếm' : 'điều chỉnh'} ${activeProduct.MaSP}: ${movRes.movement.qty_before} → ${movRes.nextStockQty} (${movRes.movement.qty_delta >= 0 ? `+${movRes.movement.qty_delta}` : movRes.movement.qty_delta}).`
      );
      setActiveProduct((prev) => (prev ? { ...prev, SoLuongTonKho: movRes.nextStockQty } : null));
      setMovements(getAllMovements());
    } catch (err) {
      showNotice('error', err.message || 'Lỗi điều chỉnh tồn kho.');
    } finally {
      setAdjustingStock(false);
    }
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    if (!activeProduct || !canManageWarehouse) {
      showNotice('error', 'Chỉ Cửa hàng trưởng hoặc Nhân viên kho mới có quyền chuyển vị trí lưu trữ.');
      return;
    }
    try {
      const movRes = applyStockMovementToLedger({
        product: activeProduct,
        movementType: 'TRANSFER',
        rawQty: Number(transferQty),
        lotCode: transferLotCode,
        locationFrom: transferFrom,
        locationTo: transferTo,
        reason: `Chuyển ${transferQty} ${activeProduct.DonVi} từ ${transferFrom} sang ${transferTo}`,
        actor: user,
      });
      await postInventoryMovementApi({
        product_code: activeProduct.MaSP,
        movement_type: 'TRANSFER',
        lot_code: transferLotCode,
        location_from: transferFrom,
        location_to: transferTo,
        reason: movRes.movement.reason,
        actor_code: user?.MaNV || 'MANAGER',
        actor_name: user?.HoTen || 'Cửa hàng trưởng',
        actor_role: 'manager',
      }).catch(() => {});
      showNotice('success', movRes.movement.reason);
      setMovements(getAllMovements());
    } catch (err) {
      showNotice('error', err.message);
    }
  };

  const filteredMovements = useMemo(() => {
    const q = movementSearch.trim();
    return movements.filter((m) => {
      if (movementFilterType !== 'ALL' && String(m.movement_type || '').toUpperCase() !== movementFilterType) {
        return false;
      }
      if (!q) return true;
      return matchesAccentInsensitive(
        `${m.product_code} ${m.product_name} ${m.lot_code} ${m.reason} ${m.ref_code} ${m.actor_name}`,
        q
      );
    });
  }, [movements, movementFilterType, movementSearch]);

  const handleExportMovementsCsv = () => {
    const headers = ['MaBienDong', 'ThoiGian', 'MaSP', 'TenSP', 'Loai', 'MaLo', 'HSD', 'ThayDoi', 'TonTruoc', 'TonSau', 'DonVi', 'ViTriNguon', 'ViTriDich', 'LyDo', 'NguoiThucHien'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filteredMovements.map((m) => [
      m.movement_code,
      m.created_at ? new Date(m.created_at).toLocaleString('vi-VN') : '',
      m.product_code,
      m.product_name,
      getMovementTypeLabel(m.movement_type),
      m.lot_code || '',
      m.expires_at || '',
      m.qty_delta,
      m.qty_before,
      m.qty_after,
      m.unit || '',
      m.location_from || '',
      m.location_to || '',
      m.reason || '',
      m.actor_name || '',
    ].map(esc).join(','));
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `so-bien-dong-kho-winmart-${toLocalIsoDate()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportInventoryCsv = () => {
    const headers = ['MaSP', 'TenSP', 'LoaiHang', 'NhomBaoQuan', 'NhaCungCap', 'TonKho', 'NguongMin', 'DonVi', 'GiaBan', 'HSD', 'TrangThai'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filteredProducts.map((sp) => {
      const isExp = Boolean(sp.HSD) && sp.SoNgayConLai < 0;
      const status = isExp ? 'Qua han' : sp.SoLuongTonKho <= 0 ? 'Het hang' : sp.SoLuongTonKho <= sp.LowStockThreshold ? 'Ton thap' : 'Con hang';
      return [
        sp.MaSP,
        sp.TenSP,
        sp.TenLoai,
        sp.NhomBaoQuan,
        sp.TenNCC,
        sp.SoLuongTonKho,
        sp.LowStockThreshold,
        sp.DonVi,
        sp.GiaBan,
        sp.HSD || '',
        status,
      ].map(esc).join(',');
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ton-kho-winmart-${toLocalIsoDate()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const outOfStockList = useMemo(
    () => normalized.filter((sp) => sp.SoLuongTonKho <= 0),
    [normalized]
  );

  const activeFilterTags = [];
  if (activeStorageGroup) {
    activeFilterTags.push({
      key: 'storage',
      label: `Lưu kho: ${activeStorageGroup.shortTitle}`,
      onRemove: () => setSelectedStorageId(''),
    });
  }
  if (activeCategoryObj) {
    activeFilterTags.push({
      key: 'category',
      label: `Loại: ${activeCategoryObj.tenLoai}`,
      onRemove: () => setSelectedCategoryKey(''),
    });
  }
  if (selectedSupplierId && activeSupplierObj) {
    activeFilterTags.push({
      key: 'supplier',
      label: `NCC: ${activeSupplierObj.TenNCC}`,
      onRemove: () => setSelectedSupplierId(''),
    });
  }
  if (selectedLocation) {
    activeFilterTags.push({
      key: 'location',
      label: `Vị trí: ${selectedLocation}`,
      onRemove: () => setSelectedLocation(''),
    });
  }
  if (alertFilterMode) {
    const labelMap = {
      EXPIRED: 'Đã quá hạn',
      NEAR_DATE: 'Cận date (0–3 ngày)',
      LOW_STOCK: 'Tồn thấp theo ngưỡng từng loại/nhóm',
      OUT_OF_STOCK: 'Hết hàng (Tồn = 0)',
      SLOW_90D: 'Chậm xuất (90 ngày)',
    };
    activeFilterTags.push({
      key: 'alert',
      label: `Trạng thái: ${labelMap[alertFilterMode]}`,
      onRemove: () => setAlertFilterMode(''),
    });
  }
  if (isSearchMode) {
    activeFilterTags.push({
      key: 'search',
      label: `Từ khóa: "${searchText.trim()}"`,
      onRemove: () => setSearchText(''),
    });
  }

  const clearAllFilters = () => {
    setSelectedStorageId('');
    setSelectedCategoryKey('');
    setSelectedSupplierId('');
    setSelectedLocation('');
    setAlertFilterMode('');
    setSearchText('');
  };

  const breadcrumbItems = [
    {
      label: 'Quản lý kho',
      onClick: () => {
        clearAllFilters();
        setQuickSection('INVENTORY');
      },
    },
  ];
  if (activeStorageGroup) {
    breadcrumbItems.push({
      label: activeStorageGroup.shortTitle,
      onClick: () => setSelectedCategoryKey(''),
    });
  }
  if (activeCategoryObj) {
    breadcrumbItems.push({ label: activeCategoryObj.tenLoai });
  } else if (activeSupplierObj) {
    breadcrumbItems.push({ label: `NCC: ${activeSupplierObj.TenNCC}` });
  } else if (alertFilterMode) {
    const labelMap = {
      EXPIRED: 'Đã quá hạn',
      NEAR_DATE: 'Cận date (0–3 ngày)',
      LOW_STOCK: 'Tồn thấp (theo từng loại/nhóm)',
      OUT_OF_STOCK: 'Hết hàng (Tồn = 0)',
      SLOW_90D: 'Hàng chậm xuất (90 ngày)',
    };
    breadcrumbItems.push({ label: labelMap[alertFilterMode] });
  } else if (isSearchMode) {
    breadcrumbItems.push({ label: `Tìm kiếm: "${searchText}"` });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <style>{`
        .wh-sidebar-layout { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 14px; align-items: start; }
        .wh-side-item { width: 100%; text-align: left; background: transparent; border: none; border-radius: 6px; padding: 7px 10px; font-size: 13px; color: #1f2937; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 6px; }
        .wh-side-item:hover { background: #f9fafb; }
        .wh-side-item.active { background: #FFF5F5; border: 1px solid #FECACA; color: #D32F2F; font-weight: 700; }
        .wh-entry-strip { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
        .wh-entry-btn { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px; padding: 11px 14px; text-align: left; cursor: pointer; }
        .wh-entry-btn:hover { background: #FFF5F5; border-color: #FECACA; }
        .wh-entry-btn.active { background: #FFF5F5; border-color: #D32F2F; box-shadow: inset 3px 0 0 #D32F2F; }
        .wh-entry-title { font-size: 13.5px; font-weight: 800; color: #1F2937; }
        .wh-entry-btn.active .wh-entry-title { color: #B71C1C; }
        .wh-entry-sub { font-size: 11.5px; color: #6B7280; margin-top: 2px; }
        .wh-active-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 12px; }
        .wh-filter-tag { display: inline-flex; align-items: center; gap: 6px; background: #FFF5F5; color: #B71C1C; border: 1px solid #FECACA; border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600; }
        .wh-filter-tag button { background: transparent; border: none; color: #B71C1C; font-weight: 800; cursor: pointer; padding: 0 2px; line-height: 1; }
        .wh-table-wrap { width: 100%; overflow-x: auto; border: 1px solid #E5E7EB; border-radius: 10px; background: #FFFFFF; }
        .wh-table-wrap table { width: 100%; border-collapse: collapse; margin-top: 0; }
        .wh-table-wrap th { background: #FFF5F5; color: #991B1B; border-bottom: 1px solid #FECACA; padding: 11px 14px; font-size: 12.5px; font-weight: 700; white-space: nowrap; }
        .wh-table-wrap td { padding: 12px 14px; border-bottom: 1px solid #F3F4F6; font-size: 13px; vertical-align: middle; }
        .wh-table-wrap tbody tr:hover { background: #FFF5F5; }
        .wh-action-group { display: inline-flex; align-items: center; gap: 5px; flex-wrap: nowrap; white-space: nowrap; }
        .wh-action-btn { background: #FFFFFF; color: #374151; border: 1px solid #D1D5DB; border-radius: 6px; padding: 4px 8px; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; }
        .wh-action-btn:hover:not(:disabled) { border-color: #D32F2F; color: #D32F2F; background: #FFF5F5; }
        .wh-tier-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
        .wh-tier-card { background: #ffffff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 14px 16px; text-align: left; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; }
        .wh-tier-card:hover { border-color: #D32F2F; background: #FFF5F5; }
        @media (max-width: 960px) { .wh-sidebar-layout { grid-template-columns: 1fr; } .wh-entry-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 520px) { .wh-entry-strip { grid-template-columns: 1fr; } }
      `}</style>

      {notice.text && (
        <div
          role="status"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 600,
            background: notice.type === 'error' ? '#FEF2F2' : '#F0FDF4',
            border: `1px solid ${notice.type === 'error' ? '#FECACA' : '#86EFAC'}`,
            color: notice.type === 'error' ? '#991B1B' : '#166534',
          }}
        >
          <span>{notice.text}</span>
          <button type="button" className="btn-outline" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => setNotice({ type: '', text: '' })}>
            Đóng
          </button>
        </div>
      )}

      {loadError && (
        <div className="alert-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn-outline" onClick={loadAll}>
            Thử tải lại
          </button>
        </div>
      )}

      <div className="wh-sidebar-layout">
        <aside className="card" style={{ padding: '12px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#D32F2F', textTransform: 'uppercase', padding: '4px 8px 8px 8px', borderBottom: '1px solid #e5e7eb', marginBottom: '8px' }}>
            Nhóm kho &amp; Cảnh báo
          </div>

          <button
            type="button"
            className={`wh-side-item ${!selectedStorageId && !selectedCategoryKey && !alertFilterMode && !isSearchMode ? 'active' : ''}`}
            onClick={() => { setSelectedStorageId(''); setSelectedCategoryKey(''); setAlertFilterMode(''); setSearchText(''); }}
          >
            <span>Tất cả nhóm bảo quản</span>
            <span style={{ fontSize: '11.5px', color: '#6b7280' }}>{normalized.length}</span>
          </button>

          {storageCards.map((g) => {
            const storageLimit = lowStockConfig?.byStorage?.[g.id] ?? 15;
            return (
              <button
                key={g.id}
                type="button"
                className={`wh-side-item ${selectedStorageId === g.id && !selectedCategoryKey ? 'active' : ''}`}
                onClick={() => {
                  setAlertFilterMode('');
                  const nextId = selectedStorageId === g.id ? '' : g.id;
                  setSelectedStorageId(nextId);
                  setSelectedCategoryKey('');
                }}
              >
                <span>{g.shortTitle} <span style={{ fontSize: '11px', color: '#9CA3AF' }}>(&le;{storageLimit})</span></span>
                <span style={{ fontSize: '11.5px', color: '#6b7280' }}>{g.items.length}</span>
              </button>
            );
          })}

          <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #e5e7eb' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 8px 6px 8px' }}>
              <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>Cảnh báo tồn &amp; HSD</span>
              <button
                type="button"
                onClick={openThresholdConfigModal}
                style={{ background: 'transparent', border: 'none', color: '#D32F2F', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                Sửa ngưỡng
              </button>
            </div>
            <button
              type="button"
              className={`wh-side-item ${alertFilterMode === 'EXPIRED' ? 'active' : ''}`}
              onClick={() => { setSelectedStorageId(''); setSelectedCategoryKey(''); setAlertFilterMode(alertFilterMode === 'EXPIRED' ? '' : 'EXPIRED'); }}
            >
              <span>Đã quá hạn (&lt; 0n)</span>
              <span style={{ fontSize: '11.5px', color: '#b91c1c', fontWeight: 700 }}>{expiredList.length}</span>
            </button>
            <button
              type="button"
              className={`wh-side-item ${alertFilterMode === 'NEAR_DATE' ? 'active' : ''}`}
              onClick={() => { setSelectedStorageId(''); setSelectedCategoryKey(''); setAlertFilterMode(alertFilterMode === 'NEAR_DATE' ? '' : 'NEAR_DATE'); }}
            >
              <span>Cận date (0–3n)</span>
              <span style={{ fontSize: '11.5px', color: '#b45309', fontWeight: 700 }}>{nearDateList.length}</span>
            </button>
            <button
              type="button"
              className={`wh-side-item ${alertFilterMode === 'LOW_STOCK' ? 'active' : ''}`}
              onClick={() => { setSelectedStorageId(''); setSelectedCategoryKey(''); setAlertFilterMode(alertFilterMode === 'LOW_STOCK' ? '' : 'LOW_STOCK'); }}
            >
              <span>Tồn thấp (theo loại)</span>
              <span style={{ fontSize: '11.5px', color: '#B71C1C', fontWeight: 700 }}>{lowStockList.length}</span>
            </button>
            <button
              type="button"
              className={`wh-side-item ${alertFilterMode === 'SLOW_90D' ? 'active' : ''}`}
              onClick={() => { setSelectedStorageId(''); setSelectedCategoryKey(''); setAlertFilterMode(alertFilterMode === 'SLOW_90D' ? '' : 'SLOW_90D'); }}
            >
              <span>Chậm xuất (90 ngày)</span>
              <span style={{ fontSize: '11.5px', color: '#4B5563', fontWeight: 700 }}>{slowMovingCodes.count}</span>
            </button>
            <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280', padding: '0 8px 4px 8px' }}>
                Vị trí lưu trữ
              </div>
              {locationSummaryList.map((loc) => (
                <button
                  key={loc.location}
                  type="button"
                  className={`wh-side-item ${selectedLocation === loc.location ? 'active' : ''}`}
                  style={{ padding: '5px 8px', fontSize: '12px' }}
                  onClick={() => {
                    setSelectedLocation(selectedLocation === loc.location ? '' : loc.location);
                    setQuickSection('INVENTORY');
                  }}
                >
                  <span>{loc.location.replace(' (Kho sau)', '').replace(' (Kệ bán)', '')}</span>
                  <span style={{ fontSize: '11px', color: '#6b7280' }}>{loc.itemCount}</span>
                </button>
              ))}
            </div>
            <div style={{ marginTop: '6px', padding: '7px 8px', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '6px', fontSize: '11px', color: '#4B5563', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Đông lạnh:</span>
                <input
                  aria-label="Ngưỡng tồn Đông lạnh"
                  type="number"
                  min="0"
                  value={lowStockConfig?.byStorage?.FROZEN ?? 8}
                  onChange={(e) => {
                    const next = saveLowStockConfig({
                      ...lowStockConfig,
                      byStorage: { ...lowStockConfig.byStorage, FROZEN: Math.max(0, Number(e.target.value) || 0) },
                    });
                    setLowStockConfig(next);
                  }}
                  style={{ width: '48px', padding: '2px 4px', fontSize: '11px' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Hàng mát:</span>
                <input
                  aria-label="Ngưỡng tồn Hàng mát"
                  type="number"
                  min="0"
                  value={lowStockConfig?.byStorage?.COOL ?? 12}
                  onChange={(e) => {
                    const next = saveLowStockConfig({
                      ...lowStockConfig,
                      byStorage: { ...lowStockConfig.byStorage, COOL: Math.max(0, Number(e.target.value) || 0) },
                    });
                    setLowStockConfig(next);
                  }}
                  style={{ width: '48px', padding: '2px 4px', fontSize: '11px' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Nhiệt độ thường:</span>
                <input
                  aria-label="Ngưỡng tồn Nhiệt độ thường"
                  type="number"
                  min="0"
                  value={lowStockConfig?.byStorage?.DRY ?? 15}
                  onChange={(e) => {
                    const next = saveLowStockConfig({
                      ...lowStockConfig,
                      byStorage: { ...lowStockConfig.byStorage, DRY: Math.max(0, Number(e.target.value) || 0) },
                    });
                    setLowStockConfig(next);
                  }}
                  style={{ width: '48px', padding: '2px 4px', fontSize: '11px' }}
                />
              </div>
            </div>
          </div>

          {categoryCards.length > 0 && (
            <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280', padding: '0 8px 6px 8px' }}>
                Loại sản phẩm
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', maxHeight: '220px', overflowY: 'auto' }}>
                {categoryCards.map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    className={`wh-side-item ${selectedCategoryKey === cat.key ? 'active' : ''}`}
                    style={{ padding: '5px 8px', fontSize: '12px' }}
                    onClick={() => { setAlertFilterMode(''); setSelectedCategoryKey(selectedCategoryKey === cat.key ? '' : cat.key); }}
                  >
                    <span>{cat.tenLoai}</span>
                    <span style={{ fontSize: '11px', color: '#6b7280' }}>{cat.items.length}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <section className="card">
          {lowStockList.length > 0 && (
            <div
              role="alert"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
                padding: '9px 12px',
                marginBottom: '12px',
                borderRadius: '8px',
                background: '#FEF2F2',
                border: '1px solid #FCA5A5',
                color: '#991B1B',
                fontSize: '12.5px',
              }}
            >
              <span>
                <b>Cảnh báo đặt hàng lại:</b> Có <b>{lowStockList.length}</b> mặt hàng dưới ngưỡng an toàn (thuộc <b>{lowStockBySupplier.length}</b> nhà cung cấp).
              </span>
              <button
                type="button"
                className="btn-red"
                style={{ padding: '4px 10px', fontSize: '12px', whiteSpace: 'nowrap' }}
                onClick={() => {
                  clearAllFilters();
                  setQuickSection('REORDER');
                }}
              >
                Xem sắp hết theo NCC
              </button>
            </div>
          )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '10px', marginBottom: '12px' }} aria-label="Thống kê kho nhanh">
                <button
                  type="button"
                  onClick={() => { clearAllFilters(); setQuickSection('INVENTORY'); }}
                  style={{ textAlign: 'left', background: '#FFFFFF', border: !alertFilterMode ? '1.5px solid #D32F2F' : '1px solid #E5E7EB', borderRadius: '10px', padding: '11px 14px', cursor: 'pointer' }}
                >
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6B7280' }}>Tổng số mã sản phẩm (SKU)</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#111827', marginTop: '3px' }}>{normalized.length.toLocaleString()}</div>
                  <div style={{ fontSize: '11px', color: '#16A34A', fontWeight: 700, marginTop: '2px' }}>{categoryCards.length} loại · {supplierSummaryList.length} NCC</div>
                </button>
                <div
                  style={{ textAlign: 'left', background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '11px 14px' }}
                >
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6B7280' }}>Tổng SL đơn vị tồn kho</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#D32F2F', marginTop: '3px' }}>{totalUnitsInStock.toLocaleString()}</div>
                  <div style={{ fontSize: '11px', color: '#4B5563', fontWeight: 600, marginTop: '2px' }}>
                    {canViewCost ? `Giá trị: ${totalWarehouseValue.toLocaleString()}đ` : 'Tổng tồn khả dụng & dự trữ'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setQuickSection('INVENTORY'); setAlertFilterMode(alertFilterMode === 'LOW_STOCK' ? '' : 'LOW_STOCK'); }}
                  style={{ textAlign: 'left', background: '#FFFFFF', border: alertFilterMode === 'LOW_STOCK' ? '1.5px solid #D97706' : '1px solid #E5E7EB', borderRadius: '10px', padding: '11px 14px', cursor: 'pointer' }}
                >
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6B7280' }}>Tồn kho thấp</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#D97706', marginTop: '3px' }}>{lowStockList.length.toLocaleString()}</div>
                  <div style={{ fontSize: '11px', color: '#92400E', fontWeight: 600, marginTop: '2px' }}>Đề xuất nhập {lowStockBySupplier.length} NCC</div>
                </button>
                <button
                  type="button"
                  onClick={() => { setQuickSection('INVENTORY'); setAlertFilterMode(alertFilterMode === 'OUT_OF_STOCK' ? '' : 'OUT_OF_STOCK'); }}
                  style={{ textAlign: 'left', background: '#FFFFFF', border: alertFilterMode === 'OUT_OF_STOCK' ? '1.5px solid #DC2626' : '1px solid #E5E7EB', borderRadius: '10px', padding: '11px 14px', cursor: 'pointer' }}
                >
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6B7280' }}>Hết hàng (Tồn = 0)</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#DC2626', marginTop: '3px' }}>{outOfStockList.length.toLocaleString()}</div>
                  <div style={{ fontSize: '11px', color: '#B91C1C', fontWeight: 600, marginTop: '2px' }}>Cần nhập bổ sung ngay</div>
                </button>
                <button
                  type="button"
                  onClick={() => { setQuickSection('INVENTORY'); setAlertFilterMode(alertFilterMode === 'NEAR_DATE' ? 'EXPIRED' : 'NEAR_DATE'); }}
                  style={{ textAlign: 'left', background: '#FFFFFF', border: alertFilterMode === 'NEAR_DATE' || alertFilterMode === 'EXPIRED' ? '1.5px solid #B91C1C' : '1px solid #E5E7EB', borderRadius: '10px', padding: '11px 14px', cursor: 'pointer' }}
                >
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6B7280' }}>Cận date / Quá hạn</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#B91C1C', marginTop: '3px' }}>{(nearDateList.length + expiredList.length).toLocaleString()}</div>
                  <div style={{ fontSize: '11px', color: '#6B7280', fontWeight: 600, marginTop: '2px' }}>Cận: {nearDateList.length} · Quá hạn: {expiredList.length}</div>
                </button>
              </div>

          <div className="wh-entry-strip" role="tablist" aria-label="Lối vào nhanh quản lý kho">
            <button type="button" role="tab" aria-selected={quickSection === 'PRODUCTS'} className={`wh-entry-btn ${quickSection === 'PRODUCTS' ? 'active' : ''}`} onClick={() => setQuickSection('PRODUCTS')}>
              <div className="wh-entry-title">Danh sách sản phẩm</div>
              <div className="wh-entry-sub">{normalized.length} mã SKU</div>
            </button>
            <button type="button" role="tab" aria-selected={quickSection === 'INVENTORY'} className={`wh-entry-btn ${quickSection === 'INVENTORY' ? 'active' : ''}`} onClick={() => setQuickSection('INVENTORY')}>
              <div className="wh-entry-title">Tồn kho</div>
              <div className="wh-entry-sub">Cận date: {nearDateList.length} · Quá hạn: {expiredList.length}</div>
            </button>
            <button type="button" role="tab" aria-selected={quickSection === 'REORDER'} className={`wh-entry-btn ${quickSection === 'REORDER' ? 'active' : ''}`} onClick={() => { clearAllFilters(); setQuickSection('REORDER'); }}>
              <div className="wh-entry-title">Đặt lại theo NCC</div>
              <div className="wh-entry-sub" style={{ color: lowStockList.length > 0 ? '#B91C1C' : '#6B7280', fontWeight: lowStockList.length > 0 ? 700 : 400 }}>{lowStockList.length} SP · {lowStockBySupplier.length} NCC</div>
            </button>
            <button type="button" role="tab" aria-selected={quickSection === 'IMPORT'} className={`wh-entry-btn ${quickSection === 'IMPORT' ? 'active' : ''}`} onClick={() => setQuickSection('IMPORT')}>
              <div className="wh-entry-title">Phiếu Nhập &amp; Xuất kho</div>
              <div className="wh-entry-sub">{groupedImportSlips.length} nhập · {groupedDisposalSlips.length + groupedSalesExportSlips.length} xuất</div>
            </button>
            <button type="button" role="tab" aria-selected={quickSection === 'SUPPLIERS'} className={`wh-entry-btn ${quickSection === 'SUPPLIERS' ? 'active' : ''}`} onClick={() => { setSelectedSupplierId(''); setQuickSection('SUPPLIERS'); }}>
              <div className="wh-entry-title">Nhà cung cấp</div>
              <div className="wh-entry-sub">{supplierSummaryList.length} đối tác cung ứng</div>
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
            <h3 style={{ color: '#D32F2F', margin: 0 }}>Quản lý kho &amp; hạn sử dụng</h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Tìm mã, tên SP, loại, NCC..." style={{ minWidth: '190px', fontSize: '13px', padding: '6px 9px' }} />
              <button type="button" className="btn-outline" style={{ padding: '6px 11px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={handleExportInventoryCsv}>
                Xuất CSV kho
              </button>
              <button type="button" className="btn-outline" style={{ padding: '6px 11px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={openThresholdConfigModal}>
                Ngưỡng tồn theo loại
              </button>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '6px 11px', fontSize: '12.5px', whiteSpace: 'nowrap', borderColor: '#B71C1C', color: '#B71C1C' }}
                onClick={() => {
                  setHistoryTab('movements');
                  setShowHistoryModal(true);
                }}
              >
                Sổ biến động kho ({movements.length})
              </button>
              <button type="button" className="btn-outline" style={{ padding: '6px 11px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={() => openLotsAndPriceHistoryModal('lots')}>
                Lô FEFO &amp; Lịch sử giá
              </button>
              {canManageWarehouse && (
                <>
                  <button type="button" className="btn-outline" style={{ padding: '6px 11px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={() => { setQuickStocktakeCounts({}); setShowQuickStocktakeModal(true); }}>
                    Kiểm đếm nhanh
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ padding: '6px 11px', fontSize: '12.5px', whiteSpace: 'nowrap' }}
                    onClick={() => {
                      const sampleCode = normalized[0]?.MaSP || 'GRB0001';
                      setCsvInputText(`MaSP,TenSP,SoLuongTonKho,GiaBan,HSD,MaLo,ViTri\n${sampleCode},,35,,2027-06-30,LOT-CSV-01,Kho lưu trữ (Kho sau)`);
                      setShowCsvModal(true);
                    }}
                  >
                    Nhập CSV
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ padding: '6px 12px', fontSize: '12.5px', whiteSpace: 'nowrap', borderColor: '#D32F2F', color: '#D32F2F' }}
                    onClick={() => openBulkUpdateModal()}
                  >
                    {canEditPrice ? 'Cập nhật hàng loạt (Giá / Tồn / HSD)' : 'Cập nhật tồn / HSD hàng loạt'}{selectedMaSPs.length > 0 ? ` · ${selectedMaSPs.length}` : ''}
                  </button>
                  <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={openCreateModal}>
                    + Thêm sản phẩm
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="wm-query-chips" style={{ marginBottom: '10px', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#6B7280', marginRight: '2px' }}>Lọc nhanh:</span>
            <button type="button" className={`wm-query-chip ${alertFilterMode === 'EXPIRED' ? 'active' : ''}`} onClick={() => { setSelectedStorageId(''); setSelectedCategoryKey(''); setQuickSection('INVENTORY'); setAlertFilterMode(alertFilterMode === 'EXPIRED' ? '' : 'EXPIRED'); }}>
              Quá hạn ({expiredList.length})
            </button>
            <button type="button" className={`wm-query-chip ${alertFilterMode === 'NEAR_DATE' ? 'active' : ''}`} onClick={() => { setSelectedStorageId(''); setSelectedCategoryKey(''); setQuickSection('INVENTORY'); setAlertFilterMode(alertFilterMode === 'NEAR_DATE' ? '' : 'NEAR_DATE'); }}>
              Cận date 0–3 ngày ({nearDateList.length})
            </button>
            <button type="button" className={`wm-query-chip ${alertFilterMode === 'LOW_STOCK' ? 'active' : ''}`} onClick={() => { setSelectedStorageId(''); setSelectedCategoryKey(''); setQuickSection('INVENTORY'); setAlertFilterMode(alertFilterMode === 'LOW_STOCK' ? '' : 'LOW_STOCK'); }}>
              Sắp hết tồn ({lowStockList.length})
            </button>
            <button type="button" className={`wm-query-chip ${alertFilterMode === 'SLOW_90D' ? 'active' : ''}`} onClick={() => { setSelectedStorageId(''); setSelectedCategoryKey(''); setQuickSection('INVENTORY'); setAlertFilterMode(alertFilterMode === 'SLOW_90D' ? '' : 'SLOW_90D'); }}>
              Chậm xuất 90 ngày ({slowMovingCodes.count})
            </button>
            <button type="button" className={`wm-query-chip ${selectedStorageId === 'COOL' && !selectedCategoryKey ? 'active' : ''}`} onClick={() => { setAlertFilterMode(''); setQuickSection('INVENTORY'); setSelectedStorageId(selectedStorageId === 'COOL' ? '' : 'COOL'); setSelectedCategoryKey(''); }}>
              Hàng mát
            </button>
          </div>

          {activeFilterTags.length > 0 && (
            <div className="wh-active-tags" aria-label="Bộ lọc đang áp dụng">
              {activeFilterTags.map((tag) => (
                <span key={tag.key} className="wh-filter-tag">
                  <span>{tag.label}</span>
                  <button type="button" aria-label={`Xóa lọc ${tag.label}`} onClick={tag.onRemove}>x</button>
                </span>
              ))}
              {activeFilterTags.length > 1 && (
                <button type="button" onClick={clearAllFilters} style={{ background: 'transparent', border: 'none', color: '#6B7280', fontSize: '12px', fontWeight: 700, cursor: 'pointer', padding: '2px 6px' }}>
                  Xóa tất cả
                </button>
              )}
            </div>
          )}

          <BreadcrumbBar
            items={breadcrumbItems}
            onBack={() => {
              if (isSearchMode) setSearchText('');
              else if (alertFilterMode) setAlertFilterMode('');
              else if (selectedSupplierId) setSelectedSupplierId('');
              else if (selectedCategoryKey) setSelectedCategoryKey('');
              else if (selectedStorageId) setSelectedStorageId('');
            }}
          />

          {loading && normalized.length === 0 ? (
            <div style={{ padding: '24px 12px', textAlign: 'center', color: '#6B7280' }}>Đang tải dữ liệu kho hàng...</div>
          ) : quickSection === 'REORDER' && !isSearchMode && !alertFilterMode && !selectedCategoryKey && !selectedStorageId && !selectedSupplierId && !selectedLocation ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <SectionHeader
                title="Sắp hết hàng & Đề xuất đặt lại (nhóm theo Nhà cung cấp)"
                description="Danh sách các mặt hàng có tồn kho nhỏ hơn hoặc bằng mức đặt hàng lại theo từng loại"
                badge={`${lowStockList.length} SP · ${lowStockBySupplier.length} NCC`}
              />
              {lowStockBySupplier.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: '#166534', background: '#F0FDF4', border: '1px solid #86EFAC', borderRadius: '10px', fontWeight: 700 }}>
                  Tất cả sản phẩm đều đang trên ngưỡng đặt hàng lại.
                </div>
              ) : (
                lowStockBySupplier.map((grp) => (
                  <div key={grp.MaNCC} style={{ border: '1px solid #FECACA', borderRadius: '10px', background: '#FFFFFF', overflow: 'hidden' }}>
                    <div style={{ background: '#FFF5F5', padding: '10px 14px', borderBottom: '1px solid #FECACA', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <b style={{ color: '#991B1B', fontSize: '14px' }}>{grp.TenNCC}</b> <span style={{ fontSize: '12px', color: '#6B7280' }}>({grp.MaNCC}{grp.SDT ? ` · SĐT: ${grp.SDT}` : ''})</span>
                      </div>
                      <span className="badge-danger">{grp.items.length} SP dưới ngưỡng · Gợi ý nhập tối thiểu +{grp.totalMissing}</span>
                    </div>
                    <div className="wh-table-wrap" style={{ border: 'none', borderRadius: 0 }}>
                      <table>
                        <thead>
                          <tr><th>Sản phẩm</th><th>Tồn hiện tại</th><th>Ngưỡng đặt lại</th><th>Đề xuất nhập</th><th>Thao tác</th></tr>
                        </thead>
                        <tbody>
                          {grp.items.map((sp) => (
                            <tr key={sp.MaSP}>
                              <td><b>{sp.MaSP}</b> · {sp.TenSP}</td>
                              <td style={{ color: '#B91C1C', fontWeight: 700 }}>{sp.SoLuongTonKho} {sp.DonVi}</td>
                              <td>&le; {sp.LowStockThreshold} {sp.DonVi}</td>
                              <td><b style={{ color: '#166534' }}>+{sp.SuggestedOrderQty} {sp.DonVi}</b></td>
                              <td style={{ whiteSpace: 'nowrap' }}>
                                <div className="wh-action-group">
                                  <button type="button" className="wh-action-btn" onClick={() => openProductPanel(sp, 'PROFILE')}>Chi tiết</button>
                                  {canManageWarehouse && (
                                    <>
                                      <button
                                        type="button"
                                        className="wh-action-btn"
                                        onClick={() => {
                                          submitApprovalRequest({
                                            type: 'Đề xuất nhập hàng',
                                            title: `Đề xuất nhập ${sp.MaSP} (+${sp.SuggestedOrderQty} ${sp.DonVi})`,
                                            detail: `Sản phẩm "${sp.TenSP}" hiện tồn ${sp.SoLuongTonKho} ${sp.DonVi} (ngưỡng <= ${sp.LowStockThreshold}). Đề xuất nhập từ NCC ${grp.TenNCC}.`,
                                            productCode: sp.MaSP,
                                            supplierName: grp.TenNCC,
                                            qty: sp.SuggestedOrderQty,
                                            amount: Math.round((sp.GiaNhap || sp.GiaBan * 0.72) * sp.SuggestedOrderQty),
                                            staffUser: user,
                                          });
                                          showNotice('success', `Đã gửi đề xuất nhập ${sp.MaSP} (+${sp.SuggestedOrderQty} ${sp.DonVi}) tới Cửa hàng trưởng phê duyệt.`);
                                        }}
                                      >
                                        Gửi CHT duyệt
                                      </button>
                                      <button type="button" className="wh-action-btn" onClick={() => openProductPanel(sp, 'IMPORT')}>Nhập ngay</button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : quickSection === 'SUPPLIERS' && !selectedSupplierId ? (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
                <SectionHeader title="Quản lý & Phân loại Nhà cung cấp" description="Chọn nhà cung cấp để xem sản phẩm cung ứng hoặc thêm/cập nhật đối tác NHACUNGCAP" badge={`${supplierSummaryList.length} nhà cung cấp`} />
                {canManageWarehouse && (
                  <button type="button" className="btn-red" style={{ padding: '7px 13px', fontSize: '12.5px' }} onClick={openCreateSupplierModal}>
                    + Thêm nhà cung cấp
                  </button>
                )}
              </div>
              <div className="wh-tier-grid">
                {supplierSummaryList.map((s) => (
                  <div key={s.MaNCC} className="wh-tier-card" style={{ cursor: 'pointer' }} onClick={() => { setSelectedSupplierId(s.MaNCC); setQuickSection('INVENTORY'); }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '4px' }}>
                        <div style={{ fontWeight: 700, fontSize: '14px', color: '#111827' }}>{s.TenNCC}</div>
                        <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#D32F2F', whiteSpace: 'nowrap' }}>{s.MaNCC}</span>
                      </div>
                      {s.DiaChi && <div style={{ fontSize: '11.5px', color: '#4B5563', marginBottom: '2px' }}>{s.DiaChi}</div>}
                      {(s.SDT || s.Email) && (
                        <div style={{ fontSize: '11.5px', color: '#6B7280' }}>
                          {s.SDT ? `SĐT: ${s.SDT}` : ''}{s.SDT && s.Email ? ' · ' : ''}{s.Email || ''}
                        </div>
                      )}
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#374151', borderTop: '1px solid #F3F4F6', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <span>Mã hàng: <b>{s.count}</b> · Tồn: <b>{s.totalStock.toLocaleString()}</b></span>
                      {canManageWarehouse && (
                        <button
                          type="button"
                          className="wh-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditSupplierModal(s);
                          }}
                        >
                          Sửa NCC
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : quickSection === 'IMPORT' && !isSearchMode && !alertFilterMode && !selectedCategoryKey && !selectedStorageId && !selectedSupplierId ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <SectionHeader
                  title="Phiếu Nhập hàng & Phiếu Xuất kho"
                  description="Lập phiếu nhập NCC nhiều mặt hàng, phiếu xuất hủy hoặc kiểm tra phiếu xuất bán POS/Online kèm in chứng từ"
                  badge={`${groupedImportSlips.length} nhập · ${groupedDisposalSlips.length} xuất hủy · ${groupedSalesExportSlips.length} xuất bán`}
                />
                {canManageWarehouse && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" className="btn-red" style={{ padding: '7px 13px', fontSize: '12.5px' }} onClick={openBatchImportSlipModal}>
                      + Lập phiếu nhập hàng
                    </button>
                    <button type="button" className="btn-outline" style={{ padding: '7px 13px', fontSize: '12.5px', borderColor: '#B71C1C', color: '#B71C1C' }} onClick={openBatchDisposeSlipModal}>
                      + Lập phiếu xuất kho / Hủy
                    </button>
                  </div>
                )}
              </div>

              <div className="wm-query-chips">
                <button type="button" className={`wm-query-chip ${slipSubTab === 'IMPORTS' ? 'active' : ''}`} onClick={() => setSlipSubTab('IMPORTS')}>
                  Phiếu nhập hàng ({groupedImportSlips.length})
                </button>
                <button type="button" className={`wm-query-chip ${slipSubTab === 'DISPOSALS' ? 'active' : ''}`} onClick={() => setSlipSubTab('DISPOSALS')}>
                  Phiếu xuất hủy ({groupedDisposalSlips.length})
                </button>
                <button type="button" className={`wm-query-chip ${slipSubTab === 'SALES' ? 'active' : ''}`} onClick={() => setSlipSubTab('SALES')}>
                  Phiếu xuất bán POS/Online ({groupedSalesExportSlips.length})
                </button>
              </div>

              {slipSubTab === 'IMPORTS' && (
                <div className="wh-table-wrap">
                  <table>
                    <thead>
                      <tr><th>Mã phiếu nhập</th><th>Ngày giao</th><th>Nhà cung cấp</th><th>Số mặt hàng</th><th>Tổng SL nhập</th>{canViewCost && <th>Tổng tiền nhập</th>}<th>Kiểm tra</th><th>Chứng từ</th></tr>
                    </thead>
                    <tbody>
                      {groupedImportSlips.length === 0 ? (
                        <tr><td colSpan={canViewCost ? 8 : 7} style={{ textAlign: 'center', color: '#6B7280' }}>Chưa có phiếu nhập kho nào.</td></tr>
                      ) : (
                        groupedImportSlips.map((slip) => (
                          <tr key={slip.MaPhieu} style={{ cursor: 'pointer' }} onClick={() => setActiveSlipDetail(slip)}>
                            <td><b>{slip.MaPhieu}</b></td>
                            <td style={{ whiteSpace: 'nowrap' }}>{formatDateVN(slip.Ngay)}</td>
                            <td><b>{slip.TenNCC}</b><div style={{ fontSize: '11.5px', color: '#6B7280' }}>{slip.MaNCC}</div></td>
                            <td>{slip.items.length} SP</td>
                            <td><b>{slip.TongSoLuong.toLocaleString()}</b></td>
                            {canViewCost && <td style={{ whiteSpace: 'nowrap' }}><b style={{ color: '#D32F2F' }}>{slip.TongTien.toLocaleString()}đ</b></td>}
                            <td style={{ whiteSpace: 'nowrap' }}><span className={slip.TrangThaiKiemTra === 'Lỗi đổi trả' ? 'badge-danger' : 'badge-ok'}>{slip.TrangThaiKiemTra}</span></td>
                            <td onClick={(e) => e.stopPropagation()}><button type="button" className="wh-action-btn" onClick={() => setActiveSlipDetail(slip)}>Xem &amp; In phiếu</button></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {slipSubTab === 'DISPOSALS' && (
                <div className="wh-table-wrap">
                  <table>
                    <thead>
                      <tr><th>Mã phiếu xuất</th><th>Ngày xuất</th><th>Số mặt hàng</th><th>Tổng SL xuất</th>{canViewCost && <th>Giá trị vốn</th>}<th>Lý do xuất/hủy</th><th>Hình thức xử lý</th><th>Chứng từ</th></tr>
                    </thead>
                    <tbody>
                      {groupedDisposalSlips.length === 0 ? (
                        <tr><td colSpan={canViewCost ? 8 : 7} style={{ textAlign: 'center', color: '#6B7280' }}>Chưa có phiếu xuất hủy nào.</td></tr>
                      ) : (
                        groupedDisposalSlips.map((slip) => (
                          <tr key={slip.MaPhieu} style={{ cursor: 'pointer' }} onClick={() => setActiveSlipDetail(slip)}>
                            <td><b>{slip.MaPhieu}</b></td>
                            <td style={{ whiteSpace: 'nowrap' }}>{formatDateVN(slip.Ngay)}</td>
                            <td>{slip.items.length} SP</td>
                            <td><b style={{ color: '#B91C1C' }}>-{slip.TongSoLuong.toLocaleString()}</b></td>
                            {canViewCost && <td style={{ whiteSpace: 'nowrap' }}>{slip.TongTien.toLocaleString()}đ</td>}
                            <td>{slip.LyDoHuy}</td>
                            <td><span className="badge-warning">{slip.HinhThucXuLy}</span></td>
                            <td onClick={(e) => e.stopPropagation()}><button type="button" className="wh-action-btn" onClick={() => setActiveSlipDetail(slip)}>Xem &amp; In phiếu</button></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {slipSubTab === 'SALES' && (
                <div className="wh-table-wrap">
                  <table>
                    <thead>
                      <tr><th>Mã phiếu xuất (HĐ)</th><th>Ngày xuất</th><th>Kênh bán</th><th>Nhân viên</th><th>Khách hàng</th><th>Tổng SL xuất</th><th>Tổng giá trị</th><th>Chứng từ</th></tr>
                    </thead>
                    <tbody>
                      {groupedSalesExportSlips.length === 0 ? (
                        <tr><td colSpan={8} style={{ textAlign: 'center', color: '#6B7280' }}>Chưa có phiếu xuất bán nào.</td></tr>
                      ) : (
                        groupedSalesExportSlips.map((slip) => (
                          <tr key={slip.MaPhieu} style={{ cursor: 'pointer' }} onClick={() => setActiveSlipDetail(slip)}>
                            <td><b>{slip.MaPhieu}</b></td>
                            <td style={{ whiteSpace: 'nowrap' }}>{formatDateVN(slip.Ngay)}</td>
                            <td><span className="badge-ok">{slip.KenhBanHang}</span></td>
                            <td>{slip.TenNhanVien}</td>
                            <td>{slip.TenKH}</td>
                            <td><b style={{ color: '#B91C1C' }}>-{slip.TongSoLuong.toLocaleString()}</b></td>
                            <td style={{ whiteSpace: 'nowrap' }}><b>{slip.TongTien.toLocaleString()}đ</b></td>
                            <td onClick={(e) => e.stopPropagation()}><button type="button" className="wh-action-btn" onClick={() => setActiveSlipDetail(slip)}>Xem &amp; In phiếu</button></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <b style={{ fontSize: '14px', color: '#111827' }}>Sản phẩm sắp hết cần nhập bổ sung ({lowStockList.length})</b>
                <button type="button" className="btn-outline" style={{ padding: '5px 11px', fontSize: '12px' }} onClick={() => setQuickSection('INVENTORY')}>Xem toàn bộ tồn kho</button>
              </div>
              <div className="wh-table-wrap">
                <table>
                  <thead>
                    <tr><th>Sản phẩm</th><th>Nhà cung cấp</th><th>Có thể bán</th><th>Tồn kho</th><th>Hạn dùng</th><th>Thao tác</th></tr>
                  </thead>
                  <tbody>
                    {(lowStockList.length > 0 ? lowStockList : normalized.slice(0, 8)).map((sp) => {
                      const isExpired = Boolean(sp.HSD) && sp.SoNgayConLai < 0;
                      const sellable = !isExpired && sp.SoLuongTonKho > 0 ? sp.SoLuongTonKho : 0;
                      return (
                        <tr key={sp.MaSP}>
                          <td>
                            <div style={{ fontWeight: 700, color: '#111827' }}>{sp.TenSP}</div>
                            <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{sp.MaSP} · {sp.TenLoai}</div>
                          </td>
                          <td><span style={{ fontSize: '12px', fontWeight: 600 }}>{sp.TenNCC}</span></td>
                          <td style={{ whiteSpace: 'nowrap' }}><b>{sellable}</b></td>
                          <td style={{ whiteSpace: 'nowrap' }}><b>{sp.SoLuongTonKho}</b> {sp.DonVi}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{formatDateVN(sp.HSD)}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <div className="wh-action-group">
                              <button type="button" className="wh-action-btn" onClick={() => openProductPanel(sp, 'PROFILE')}>Chi tiết</button>
                              {canManageWarehouse && (
                                <button type="button" className="wh-action-btn" onClick={() => openProductPanel(sp, 'IMPORT')}>Nhập thêm</button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                <SectionHeader
                  title={quickSection === 'PRODUCTS' ? 'Danh sách sản phẩm' : activeSupplierObj ? `Nhà cung cấp: ${activeSupplierObj.TenNCC}` : activeCategoryObj ? activeCategoryObj.tenLoai : 'Bảng tồn kho'}
                  description={`Tổng trong kho: ${normalized.length.toLocaleString()} mã SP · ${totalUnitsInStock.toLocaleString()} đơn vị · Khớp bộ lọc: ${filteredProducts.length.toLocaleString()} SP`}
                  badge={`Hiển thị ${Math.min(displayLimit, filteredProducts.length).toLocaleString()} / ${filteredProducts.length.toLocaleString()} (Kho ${normalized.length.toLocaleString()})`}
                />
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <select
                    aria-label="Lọc theo loại sản phẩm"
                    value={selectedCategoryKey}
                    onChange={(e) => setSelectedCategoryKey(e.target.value)}
                    style={{ fontSize: '12.5px', maxWidth: '185px' }}
                  >
                    <option value="">Tất cả loại SP ({categoryCards.length})</option>
                    {categoryCards.map((c) => (
                      <option key={c.key} value={c.key}>{c.tenLoai} ({c.items.length})</option>
                    ))}
                  </select>
                  <select
                    aria-label="Lọc theo nhà cung cấp"
                    value={selectedSupplierId}
                    onChange={(e) => setSelectedSupplierId(e.target.value)}
                    style={{ fontSize: '12.5px', maxWidth: '205px' }}
                  >
                    <option value="">Tất cả nhà cung cấp ({supplierSummaryList.length})</option>
                    {supplierSummaryList.map((s) => (
                      <option key={s.MaNCC} value={s.MaNCC}>{s.TenNCC} ({s.count} SP)</option>
                    ))}
                  </select>
                  <select aria-label="Sắp xếp" value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={{ fontSize: '12.5px' }}>
                    <option value="CODE_ASC">Sắp xếp: Mã SP</option>
                    <option value="HSD_ASC">HSD gần nhất</option>
                    <option value="STOCK_ASC">Tồn kho tăng dần</option>
                    <option value="STOCK_DESC">Tồn kho giảm dần</option>
                    <option value="PRICE_ASC">Giá bán tăng dần</option>
                    <option value="PRICE_DESC">Giá bán giảm dần</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', marginBottom: '12px', padding: '10px 14px', background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '10px', fontSize: '13px' }}>
                <div><span style={{ color: '#6B7280' }}>Tổng SP trong kho: </span><b style={{ color: '#111827' }}>{normalized.length.toLocaleString()} SP</b> <span style={{ color: '#6B7280', fontSize: '12px' }}>(Lọc: {filteredProducts.length.toLocaleString()})</span></div>
                <div><span style={{ color: '#6B7280' }}>Tổng tồn đang lọc: </span><b style={{ color: '#111827' }}>{filteredProducts.reduce((s, p) => s + p.SoLuongTonKho, 0).toLocaleString()}</b></div>
                <div><span style={{ color: '#6B7280' }}>Có thể bán: </span><b style={{ color: '#111827' }}>{filteredProducts.reduce((s, p) => s + (!(Boolean(p.HSD) && p.SoNgayConLai < 0) && p.SoLuongTonKho > 0 ? p.SoLuongTonKho : 0), 0).toLocaleString()}</b></div>
                {canViewCost ? (
                  <div><span style={{ color: '#6B7280' }}>Giá trị tồn (giá vốn): </span><b style={{ color: '#D32F2F' }}>{filteredProducts.reduce((s, p) => s + p.SoLuongTonKho * p.GiaNhap, 0).toLocaleString()}đ</b></div>
                ) : (
                  <div><span style={{ color: '#6B7280' }}>Sắp hết (dưới ngưỡng): </span><b style={{ color: '#B91C1C' }}>{filteredProducts.filter((p) => p.SoLuongTonKho <= p.LowStockThreshold).length} SP</b></div>
                )}
              </div>

              {canManageWarehouse && selectedMaSPs.length > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: '8px 12px', marginBottom: '10px', borderRadius: '8px', background: '#FEF2F2', border: '1px solid #FCA5A5', fontSize: '13px' }}>
                  <span>Đang chọn <b>{selectedMaSPs.length}</b> sản phẩm để thao tác hàng loạt</span>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" className="btn-red" style={{ padding: '5px 11px', fontSize: '12px' }} onClick={() => openBulkUpdateModal('SELECTED')}>
                      {canEditPrice ? 'Chỉnh Giá / Tồn / HSD hàng loạt' : 'Chỉnh Tồn / HSD hàng loạt'}
                    </button>
                    <button type="button" className="btn-outline" style={{ padding: '5px 11px', fontSize: '12px' }} onClick={() => setSelectedMaSPs([])}>
                      Bỏ chọn
                    </button>
                  </div>
                </div>
              )}

              <div className="wh-table-wrap">
                <table>
                  <thead>
                    <tr>
                      {canManageWarehouse && (
                        <th style={{ width: '34px', textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            aria-label="Chọn tất cả sản phẩm đang lọc"
                            checked={filteredProducts.length > 0 && filteredProducts.every((p) => selectedMaSPs.includes(p.MaSP))}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedMaSPs(filteredProducts.map((p) => p.MaSP));
                              } else {
                                setSelectedMaSPs([]);
                              }
                            }}
                          />
                        </th>
                      )}
                      <th>Sản phẩm</th><th>Nhà cung cấp</th><th>Có thể bán</th><th>Tồn kho</th><th>Hạn dùng</th><th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProducts.length === 0 ? (
                      <tr><td colSpan={canManageWarehouse ? 7 : 6} style={{ textAlign: 'center', color: '#6B7280' }}>Không có sản phẩm nào phù hợp.</td></tr>
                    ) : (
                      filteredProducts.slice(0, displayLimit).map((sp) => {
                        const isExpired = Boolean(sp.HSD) && sp.SoNgayConLai < 0;
                        const isNearDate = !isExpired && Boolean(sp.HSD) && sp.SoNgayConLai <= 3;
                        const isLowStock = sp.SoLuongTonKho <= sp.LowStockThreshold;
                        const sellableQty = !isExpired && sp.SoLuongTonKho > 0 ? sp.SoLuongTonKho : 0;
                        const isChecked = selectedMaSPs.includes(sp.MaSP);
                        return (
                          <tr key={sp.MaSP} className={isNearDate ? 'row-warning' : undefined} style={{ cursor: 'pointer', ...(isExpired ? { backgroundColor: '#FEF2F2' } : {}) }} onClick={() => openProductPanel(sp, 'PROFILE')}>
                            {canManageWarehouse && (
                              <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  aria-label={`Chọn ${sp.TenSP}`}
                                  checked={isChecked}
                                  onChange={() => toggleSelectProduct(sp.MaSP)}
                                />
                              </td>
                            )}
                            <td>
                              <div style={{ fontWeight: 700, color: '#111827' }}><span style={{ color: '#6B7280', marginRight: '6px' }}>{sp.MaSP}</span>{sp.TenSP}</div>
                              <div style={{ fontSize: '11.5px', color: '#6B7280' }}>
                                {sp.TenLoai || sp.StorageTitle} · {canViewCost ? `Nhập ${sp.GiaNhap.toLocaleString()}đ / ` : ''}Bán <b style={{ color: '#D32F2F' }}>{sp.GiaBan.toLocaleString()}đ</b> · Ngưỡng tồn &le;{sp.LowStockThreshold}
                              </div>
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#1F2937' }}>{sp.TenNCC || 'Chưa gán NCC'}</div>
                              <div style={{ fontSize: '11px', color: '#6B7280' }}>{sp.MaNCC || '-'}</div>
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
                                <b>{sellableQty}</b>
                                {isExpired ? <span className="badge-danger">Hết hạn</span> : sp.SoLuongTonKho <= 0 ? <span className="badge-danger">Hết hàng</span> : isNearDate ? <span className="badge-warning">Cận date</span> : isLowStock ? <span className="badge-warning">Tồn thấp</span> : <span className="badge-ok">Có thể bán</span>}
                              </div>
                            </td>
                            <td style={{ whiteSpace: 'nowrap', minWidth: '145px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', gap: '8px', marginBottom: '4px' }}>
                                <b>{sp.SoLuongTonKho} {sp.DonVi}</b>
                                <span style={{ color: '#6B7280' }}>Min: {sp.LowStockThreshold}</span>
                              </div>
                              <div style={{ width: '100%', height: '6px', background: '#E5E7EB', borderRadius: '999px', overflow: 'hidden' }}>
                                <div
                                  style={{
                                    height: '100%',
                                    width: `${Math.min(100, Math.round((sp.SoLuongTonKho / Math.max(1, sp.LowStockThreshold * 2)) * 100))}%`,
                                    background: sp.SoLuongTonKho <= 0 ? '#DC2626' : isLowStock ? '#F59E0B' : '#10B981',
                                    borderRadius: '999px',
                                  }}
                                />
                              </div>
                              {isLowStock && (
                                <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#B45309', marginTop: '3px' }}>
                                  Đề xuất nhập: +{Math.max(10, sp.LowStockThreshold * 2 - sp.SoLuongTonKho)} {sp.DonVi}
                                </div>
                              )}
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <div>{formatDateVN(sp.HSD)}</div>
                              <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{formatExpiryText(sp.HSD, sp.SoNgayConLai)}</div>
                            </td>
                            <td onClick={(e) => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>
                              <div className="wh-action-group">
                                <button type="button" className="wh-action-btn" onClick={() => openProductPanel(sp, 'PROFILE')}>Chi tiết</button>
                                {canManageWarehouse && (
                                  <>
                                    <button type="button" className="wh-action-btn" onClick={() => openProductPanel(sp, 'STOCKTAKE')}>Kiểm đếm</button>
                                    <button type="button" className="wh-action-btn" onClick={() => openProductPanel(sp, 'IMPORT')}>Nhập</button>
                                    <button type="button" className="wh-action-btn" onClick={() => openProductPanel(sp, 'DISPOSE')}>Hủy</button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {filteredProducts.length > displayLimit && (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', marginTop: '12px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '12.5px', color: '#6B7280' }}>
                    Đang hiển thị {displayLimit.toLocaleString()} / {filteredProducts.length.toLocaleString()} sản phẩm khớp bộ lọc
                  </span>
                  <button type="button" className="btn-outline" style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={() => setDisplayLimit((prev) => prev + 100)}>
                    Xem thêm 100 SP
                  </button>
                  <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={() => setDisplayLimit(filteredProducts.length)}>
                    Hiện tất cả ({filteredProducts.length.toLocaleString()} SP)
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {activeProduct && (() => {
        const activeProductLots = getLotsForProduct(activeProduct);
        const activeProductMovements = getAllMovements(activeProduct.MaSP);
        const importFactorNum = Math.max(1, Math.trunc(Number(importUnitFactor) || 1));
        const importQtyPreview = Math.max(0, Math.trunc(Number(importSL) || 0)) * importFactorNum;
        const stocktakeDiff =
          stocktakeMode === 'STOCKTAKE'
            ? Math.trunc(Number(stocktakeCounted) || 0) - Number(activeProduct.SoLuongTonKho || 0)
            : Math.trunc(Number(stocktakeDelta) || 0);

        return (
        <DetailModal title={`${activeProduct.MaSP} — ${activeProduct.TenSP}`} subtitle={`${activeProduct.StorageTitle} / ${activeProduct.TenLoai}`} width="740px" onClose={() => setActiveProduct(null)}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <button type="button" className={panelTab === 'PROFILE' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 11px', fontSize: '12.5px' }} onClick={() => setPanelTab('PROFILE')}>Thông tin &amp; Sửa SP</button>
            <button type="button" className={panelTab === 'LOTS' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 11px', fontSize: '12.5px' }} onClick={() => setPanelTab('LOTS')}>Lô hàng &amp; Vị trí ({activeProductLots.length})</button>
            {canManageWarehouse && (
              <>
                <button type="button" className={panelTab === 'STOCKTAKE' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 11px', fontSize: '12.5px' }} onClick={() => setPanelTab('STOCKTAKE')}>Kiểm đếm &amp; Điều chỉnh</button>
                <button type="button" className={panelTab === 'IMPORT' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 11px', fontSize: '12.5px' }} onClick={() => setPanelTab('IMPORT')}>Phiếu nhập kho</button>
                <button type="button" className={panelTab === 'DISPOSE' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 11px', fontSize: '12.5px' }} onClick={() => setPanelTab('DISPOSE')}>Phiếu xuất hủy</button>
              </>
            )}
            <button type="button" className={panelTab === 'MOVEMENTS' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 11px', fontSize: '12.5px' }} onClick={() => setPanelTab('MOVEMENTS')}>Biến động kho ({activeProductMovements.length})</button>
          </div>

          {panelTab === 'PROFILE' && (
            <div>
              {(() => {
                const loiNhuan = activeProduct.GiaBan - activeProduct.GiaNhap;
                const bienLN = activeProduct.GiaBan > 0 ? Math.round((loiNhuan / activeProduct.GiaBan) * 100) : 0;
                const locBreakdown = STORE_LOCATIONS.map((loc) => ({
                  loc,
                  qty: activeProductLots
                    .filter((l) => (l.location || STORE_LOCATIONS[1]) === loc)
                    .reduce((s, l) => s + Math.max(0, Number(l.quantity_on_hand || 0)), 0),
                }));
                const ledgerDeltaSum = activeProductMovements.reduce((s, m) => s + Number(m.qty_delta || 0), 0);
                return (
                  <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '12px', fontSize: '13.5px', lineHeight: 1.7, marginBottom: '14px' }}>
                    <div>Nhà cung cấp: <b>{activeProduct.TenNCC}</b> ({activeProduct.MaNCC})</div>
                    <div>
                      {canViewCost ? (
                        <>Giá nhập: <b>{activeProduct.GiaNhap.toLocaleString()}đ</b> · </>
                      ) : null}
                      Giá bán: <b style={{ color: '#D32F2F' }}>{activeProduct.GiaBan.toLocaleString()}đ</b>
                      {canViewCost ? (
                        <> · Lợi nhuận: <b>+{loiNhuan.toLocaleString()}đ ({bienLN}%)</b></>
                      ) : (
                        <span style={{ color: '#6B7280', fontSize: '12px' }}> (Giá vốn ẩn theo phân quyền Thu ngân)</span>
                      )}
                    </div>
                    <div>Tồn kho: <b>{activeProduct.SoLuongTonKho} {activeProduct.DonVi}</b> (Ngưỡng cảnh báo: &le;{activeProduct.LowStockThreshold}) · HSD gần nhất: <b>{formatDateVN(activeProduct.HSD)}</b> ({formatExpiryText(activeProduct.HSD, activeProduct.SoNgayConLai)})</div>
                    <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px dashed #D1D5DB', fontSize: '12.5px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      {locBreakdown.map((item) => (
                        <span key={item.loc}>{item.loc.replace(' (Kho sau)', '').replace(' (Kệ bán)', '')}: <b>{item.qty}</b></span>
                      ))}
                      <span style={{ color: '#4B5563' }}>· Tổng delta sổ biến động: <b>{ledgerDeltaSum >= 0 ? `+${ledgerDeltaSum}` : ledgerDeltaSum}</b> ({activeProductMovements.length} lượt)</span>
                    </div>
                  </div>
                );
              })()}

              {canManageWarehouse ? (
                <form onSubmit={(e) => handleSaveProduct(e, true)} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '10px' }}>
                  <div><label htmlFor="edit-tensp">Tên sản phẩm</label><input id="edit-tensp" value={tenSP} onChange={(e) => setTenSP(e.target.value)} required style={{ width: '100%' }} /></div>
                  <div>
                    <label htmlFor="edit-maloai">Loại / Bảo quản</label>
                    <select id="edit-maloai" value={maLoai} onChange={(e) => setMaLoai(e.target.value)} style={{ width: '100%' }}>
                      {categories.map((c) => {
                        const code = String(pick(c, 'MaLoai', 'maloai') ?? '');
                        return <option key={code} value={code}>{code} - {pick(c, 'TenLoai', 'tenloai')} ({pick(c, 'NhomBaoQuan', 'nhombaoquan')})</option>;
                      })}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="edit-mancc">Nhà cung cấp (*)</label>
                    <select id="edit-mancc" required value={maNCC} onChange={(e) => setMaNCC(e.target.value)} style={{ width: '100%' }}>
                      {suppliers.map((s) => {
                        const code = String(pick(s, 'MaNCC', 'mancc') ?? '');
                        return <option key={code} value={code}>{code} - {pick(s, 'TenNCC', 'tenncc')}</option>;
                      })}
                    </select>
                  </div>
                  <div><label htmlFor="edit-gianhap">Giá nhập (đ)</label><input id="edit-gianhap" type="number" min="0" value={giaNhap} onChange={(e) => setGiaNhap(e.target.value)} required style={{ width: '100%' }} /></div>
                  <div>
                    <label htmlFor="edit-giaban">Giá bán (đ){!canEditPrice ? ' (Cửa hàng trưởng)' : ''}</label>
                    <input id="edit-giaban" type="number" min="0" value={giaBan} disabled={!canEditPrice} onChange={(e) => setGiaBan(e.target.value)} required style={{ width: '100%' }} />
                  </div>
                  <div><label htmlFor="edit-donvi">Đơn vị tính</label><input id="edit-donvi" value={donVi} onChange={(e) => setDonVi(e.target.value)} required style={{ width: '100%' }} /></div>
                  <div>
                    <label htmlFor="edit-tonkho">Số lượng tồn (tự ghi sổ biến động)</label>
                    <input id="edit-tonkho" type="number" min="0" value={tonKho} onChange={(e) => setTonKho(e.target.value)} required style={{ width: '100%' }} />
                  </div>
                  <div><label htmlFor="edit-hsd">Hạn sử dụng</label><input id="edit-hsd" type="date" value={hsd} onChange={(e) => setHsd(e.target.value)} required style={{ width: '100%' }} /></div>
                  <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginTop: '6px' }}>
                    <button type="submit" className="btn-red" disabled={savingProduct || deletingProduct}>{savingProduct ? 'Đang lưu...' : 'Lưu cập nhật'}</button>
                    {isManager && (
                      <button type="button" className="btn-outline" style={{ borderColor: '#991b1b', color: '#991b1b' }} disabled={savingProduct || deletingProduct} onClick={() => handleDeleteProduct(activeProduct)}>{deletingProduct ? 'Đang xóa...' : 'Xóa sản phẩm'}</button>
                    )}
                  </div>
                </form>
              ) : (
                <p style={{ fontSize: '13.5px', color: '#6b7280' }}>Tài khoản Thu ngân chỉ có quyền xem thông tin tồn kho, lô FEFO và nhật ký biến động. Nghiệp vụ kiểm đếm, nhập, hủy hàng dành cho Nhân viên kho và Cửa hàng trưởng.</p>
              )}
            </div>
          )}

          {panelTab === 'LOTS' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="wh-table-wrap">
                <table>
                  <thead>
                    <tr><th>Mã lô</th><th>Vị trí</th><th>Ngày SX / Nhập</th><th>SL đầu / Còn</th><th>HSD &amp; Còn lại</th><th>Trạng thái FEFO</th></tr>
                  </thead>
                  <tbody>
                    {activeProductLots.map((lot) => {
                      const tier = classifyLotExpiryTier(lot.expires_at, activeProduct, expiryRulesConfig);
                      return (
                        <tr key={lot.lot_code}>
                          <td><b>{lot.lot_code}</b></td>
                          <td>{lot.location || 'Quầy trưng bày (Kệ bán)'}</td>
                          <td style={{ fontSize: '11.5px', whiteSpace: 'nowrap' }}>
                            NSX: {formatDateVN(lot.mfg_date)}<br />
                            Nhập: {formatDateVN(lot.received_at)}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {lot.initial_qty ?? lot.quantity_on_hand} / <b style={{ color: '#D32F2F' }}>{lot.quantity_on_hand}</b> {lot.unit}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <div>{formatDateVN(lot.expires_at)}</div>
                            <div style={{ fontSize: '11px', color: tier.daysLeft < 0 ? '#B91C1C' : '#4B5563' }}>
                              {tier.daysLeft < 0 ? `Quá ${Math.abs(tier.daysLeft)} ngày` : `Còn ${tier.daysLeft} ngày`}
                            </div>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <span className={lot.quantity_on_hand <= 0 ? 'badge-warning' : tier.badgeClass}>
                              {lot.quantity_on_hand <= 0 ? 'Hết tồn lô' : !tier.allowSale ? 'Ngừng bán (Quá hạn)' : `${tier.label} · Ưu tiên FEFO`}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {canManageWarehouse && (
                <form onSubmit={handleTransferSubmit} style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '12px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px', alignItems: 'end' }}>
                  <div style={{ gridColumn: '1 / -1', fontWeight: 700, fontSize: '13px', color: '#111827' }}>Chuyển vị trí lô hàng (Kho sau &harr; Quầy trưng bày)</div>
                  <div>
                    <label htmlFor="tr-lot">Mã lô</label>
                    <select id="tr-lot" value={transferLotCode} onChange={(e) => setTransferLotCode(e.target.value)} style={{ width: '100%' }}>
                      {activeProductLots.map((l) => <option key={l.lot_code} value={l.lot_code}>{l.lot_code} ({l.quantity_on_hand} {l.unit})</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="tr-qty">Số lượng chuyển</label>
                    <input id="tr-qty" type="number" min="1" value={transferQty} onChange={(e) => setTransferQty(e.target.value)} style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label htmlFor="tr-from">Từ vị trí</label>
                    <select id="tr-from" value={transferFrom} onChange={(e) => setTransferFrom(e.target.value)} style={{ width: '100%' }}>
                      {STORE_LOCATIONS.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="tr-to">Sang vị trí</label>
                    <select id="tr-to" value={transferTo} onChange={(e) => setTransferTo(e.target.value)} style={{ width: '100%' }}>
                      {STORE_LOCATIONS.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
                    </select>
                  </div>
                  <button type="submit" className="btn-red" style={{ height: '36px' }}>Ghi nhận chuyển vị trí</button>
                </form>
              )}
            </div>
          )}

          {panelTab === 'STOCKTAKE' && canManageWarehouse && (
            <form onSubmit={handleStocktakeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" className={stocktakeMode === 'STOCKTAKE' ? 'btn-red' : 'btn-outline'} style={{ fontSize: '12.5px', padding: '5px 11px' }} onClick={() => setStocktakeMode('STOCKTAKE')}>
                  Kiểm đếm thực tế
                </button>
                <button type="button" className={stocktakeMode === 'ADJUSTMENT' ? 'btn-red' : 'btn-outline'} style={{ fontSize: '12.5px', padding: '5px 11px' }} onClick={() => setStocktakeMode('ADJUSTMENT')}>
                  Điều chỉnh tăng / giảm (+/-)
                </button>
              </div>

              <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '10px 12px', fontSize: '13px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <span>Tồn hệ thống hiện tại: <b>{activeProduct.SoLuongTonKho} {activeProduct.DonVi}</b></span>
                <span>Chênh lệch ghi sổ: <b style={{ color: stocktakeDiff < 0 ? '#B91C1C' : '#166534' }}>{stocktakeDiff >= 0 ? `+${stocktakeDiff}` : stocktakeDiff} {activeProduct.DonVi}</b></span>
                <span>Tồn mới sau ghi sổ: <b>{Math.max(0, Number(activeProduct.SoLuongTonKho || 0) + stocktakeDiff)} {activeProduct.DonVi}</b></span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                {stocktakeMode === 'STOCKTAKE' ? (
                  <div>
                    <label htmlFor="st-counted">Số lượng đếm thực tế ({activeProduct.DonVi})</label>
                    <input id="st-counted" type="number" min="0" required value={stocktakeCounted} onChange={(e) => setStocktakeCounted(e.target.value)} style={{ width: '100%' }} />
                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                      {[-5, -1, 1, 5].map((step) => (
                        <button
                          key={step}
                          type="button"
                          className="btn-outline"
                          style={{ padding: '4px 10px', fontSize: '12.5px', fontWeight: 700, minWidth: '44px' }}
                          onClick={() => setStocktakeCounted((prev) => String(Math.max(0, Math.trunc(Number(prev) || 0) + step)))}
                        >
                          {step > 0 ? `+${step}` : step}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="st-delta">Số lượng thay đổi (+/- {activeProduct.DonVi})</label>
                    <input id="st-delta" type="number" required value={stocktakeDelta} onChange={(e) => setStocktakeDelta(e.target.value)} placeholder="VD: -2 hoặc +5" style={{ width: '100%' }} />
                  </div>
                )}
                <div>
                  <label htmlFor="st-lot">Áp dụng cho lô</label>
                  <select id="st-lot" value={stocktakeLotCode} onChange={(e) => setStocktakeLotCode(e.target.value)} style={{ width: '100%' }}>
                    {activeProductLots.map((l) => <option key={l.lot_code} value={l.lot_code}>{l.lot_code} (tồn {l.quantity_on_hand})</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="st-reason">Lý do kiểm đếm / điều chỉnh (bắt buộc để truy vết)</label>
                <input id="st-reason" required value={stocktakeReason} onChange={(e) => setStocktakeReason(e.target.value)} placeholder="VD: Kiểm kho cuối ngày, vỡ hỏng..." style={{ width: '100%' }} />
              </div>

              <button type="submit" className="btn-red" disabled={adjustingStock}>
                {adjustingStock ? 'Đang ghi nhận...' : 'Lưu biến động vào Sổ kho'}
              </button>
            </form>
          )}

          {panelTab === 'IMPORT' && canManageWarehouse && (
            <form onSubmit={handleImportForProduct} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label htmlFor="p-imp-ncc">Nhà cung cấp</label>
                  <select id="p-imp-ncc" value={importMaNCC} onChange={(e) => setImportMaNCC(e.target.value)} style={{ width: '100%' }}>
                    {suppliers.length === 0 && <option value={activeProduct.MaNCC || 'NCC01'}>{activeProduct.TenNCC || 'NCC mặc định'}</option>}
                    {suppliers.map((s) => <option key={pick(s, 'MaNCC', 'mancc')} value={pick(s, 'MaNCC', 'mancc')}>{pick(s, 'MaNCC', 'mancc')} - {pick(s, 'TenNCC', 'tenncc')}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="p-imp-loc">Vị trí nhận hàng</label>
                  <select id="p-imp-loc" value={importLocation} onChange={(e) => setImportLocation(e.target.value)} style={{ width: '100%' }}>
                    {STORE_LOCATIONS.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label htmlFor="p-imp-sl">Số lượng nhập (theo ĐVT nhập)</label>
                  <input id="p-imp-sl" type="number" min="1" required value={importSL} onChange={(e) => setImportSL(e.target.value)} style={{ width: '100%' }} />
                </div>
                <div>
                  <label htmlFor="p-imp-unit">Đơn vị nhập &amp; Quy đổi sang {activeProduct.DonVi}</label>
                  <select id="p-imp-unit" value={importUnitFactor} onChange={(e) => setImportUnitFactor(e.target.value)} style={{ width: '100%' }}>
                    {UNIT_CONVERSION_PRESETS.map((u) => <option key={u.factor} value={u.factor}>{u.label}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ background: '#F0FDF4', border: '1px solid #86EFAC', borderRadius: '6px', padding: '7px 10px', fontSize: '12.5px', color: '#166534' }}>
                Quy đổi vào tồn kho bán lẻ: <b>+{importQtyPreview} {activeProduct.DonVi}</b>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div><label htmlFor="p-imp-lot">Mã lô nhập</label><input id="p-imp-lot" value={importLotCode} onChange={(e) => setImportLotCode(e.target.value)} placeholder={`LOT-${activeProduct.MaSP}-NEW`} style={{ width: '100%' }} /></div>
                <div><label htmlFor="p-imp-mfg">Ngày sản xuất</label><input id="p-imp-mfg" type="date" value={importMfgDate} onChange={(e) => setImportMfgDate(e.target.value)} style={{ width: '100%' }} /></div>
                <div><label htmlFor="p-imp-hsd">Hạn sử dụng lô nhập</label><input id="p-imp-hsd" type="date" value={importHSD} onChange={(e) => setImportHSD(e.target.value)} style={{ width: '100%' }} /></div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div><label htmlFor="p-imp-gia">Đơn giá nhập (đ / {activeProduct.DonVi})</label><input id="p-imp-gia" type="number" min="0" required value={importGia} onChange={(e) => setImportGia(e.target.value)} style={{ width: '100%' }} /></div>
                <div>
                  <label htmlFor="p-imp-status">Trạng thái kiểm tra</label>
                  <select id="p-imp-status" value={importTrangThai} onChange={(e) => setImportTrangThai(e.target.value)} style={{ width: '100%' }}>
                    <option value="Đã đạt">Đã đạt</option>
                    <option value="Lỗi đổi trả">Lỗi đổi trả</option>
                    <option value="Ghi nợ">Ghi nợ</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button type="submit" className="btn-red" style={{ flex: 1 }} disabled={importing}>{importing ? 'Đang nhập...' : 'Xác nhận nhập lô vào kho'}</button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => {
                    const addQty = Number(importQtyPreview || 1);
                    const unitCost = Number(importGia || activeProduct.GiaNhap || 0);
                    submitApprovalRequest({
                      type: 'Đề xuất nhập hàng',
                      title: `Đề xuất nhập ${activeProduct.MaSP} (+${addQty} ${activeProduct.DonVi})`,
                      detail: `Kho đề xuất nhập "${activeProduct.TenSP}" từ NCC ${importMaNCC || activeProduct.MaNCC || 'NCC mặc định'} vào ${importLocation}.`,
                      productCode: activeProduct.MaSP,
                      supplierName: importMaNCC || activeProduct.TenNCC || '',
                      qty: addQty,
                      amount: Math.round(unitCost * addQty),
                      staffUser: user,
                    });
                    showNotice('success', `Đã gửi đề xuất nhập ${activeProduct.MaSP} (+${addQty} ${activeProduct.DonVi}) tới Cửa hàng trưởng phê duyệt.`);
                  }}
                >
                  Gửi CHT duyệt đề xuất nhập
                </button>
              </div>
            </form>
          )}

          {panelTab === 'DISPOSE' && canManageWarehouse && (
            <form onSubmit={handleDisposeForProduct} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontSize: '13.5px', color: '#374151' }}>Tồn kho khả dụng hiện tại: <b>{activeProduct.SoLuongTonKho} {activeProduct.DonVi}</b></div>
              <div>
                <label htmlFor="p-disp-lot">Xuất hủy từ lô (FEFO nếu bỏ trống)</label>
                <select id="p-disp-lot" value={disposeLotCode} onChange={(e) => setDisposeLotCode(e.target.value)} style={{ width: '100%' }}>
                  {activeProductLots.map((l) => <option key={l.lot_code} value={l.lot_code}>{l.lot_code} · Tồn {l.quantity_on_hand} {l.unit} · HSD {formatDateVN(l.expires_at)}</option>)}
                </select>
              </div>
              <div><label htmlFor="p-disp-sl">Số lượng hủy</label><input id="p-disp-sl" type="number" min="1" required value={disposeSL} onChange={(e) => setDisposeSL(e.target.value)} style={{ width: '100%' }} /></div>
              <div><label htmlFor="p-disp-reason">Lý do hủy</label><input id="p-disp-reason" required value={disposeLyDo} onChange={(e) => setDisposeLyDo(e.target.value)} style={{ width: '100%' }} /></div>
              <div>
                <label htmlFor="p-disp-method">Hình thức xử lý</label>
                <select id="p-disp-method" value={disposeHinhThuc} onChange={(e) => setDisposeHinhThuc(e.target.value)} style={{ width: '100%' }}>
                  <option value="Tiêu hủy tại chỗ">Tiêu hủy tại chỗ</option>
                  <option value="Trả về nhà cung cấp">Trả về nhà cung cấp</option>
                </select>
              </div>
              <button type="submit" className="btn-red" disabled={disposing}>{disposing ? 'Đang xử lý...' : 'Xác nhận xuất hủy'}</button>
            </form>
          )}

          {panelTab === 'MOVEMENTS' && (
            <div className="wh-table-wrap">
              <table>
                <thead><tr><th>Thời gian</th><th>Loại biến động</th><th>Mã lô / HSD</th><th>Thay đổi</th><th>Trước &rarr; Sau</th><th>Lý do / Người thực hiện</th></tr></thead>
                <tbody>
                  {activeProductMovements.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', color: '#6B7280' }}>Sản phẩm này chưa phát sinh biến động nhập/xuất/điều chỉnh nào.</td></tr>
                  ) : (
                    activeProductMovements.map((m, idx) => (
                      <tr key={`${m.movement_code}-${idx}`}>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>{m.created_at ? new Date(m.created_at).toLocaleString('vi-VN') : '-'}</td>
                        <td style={{ whiteSpace: 'nowrap' }}><b>{getMovementTypeLabel(m.movement_type)}</b></td>
                        <td style={{ fontSize: '12px' }}>{m.lot_code || '-'}<div style={{ color: '#6B7280' }}>{formatDateVN(m.expires_at)}</div></td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 800, color: m.qty_delta > 0 ? '#166534' : m.qty_delta < 0 ? '#B91C1C' : '#374151' }}>
                          {m.qty_delta > 0 ? `+${m.qty_delta}` : m.qty_delta === 0 && m.transfer_qty ? `↔ ${m.transfer_qty}` : m.qty_delta} {activeProduct.DonVi}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{m.qty_before} &rarr; <b>{m.qty_after}</b></td>
                        <td style={{ fontSize: '12px' }}><div>{m.reason}</div><div style={{ color: '#6B7280' }}>{m.actor_name}</div></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </DetailModal>
        );
      })()}

      {showCreateModal && canManageWarehouse && (
        <DetailModal title="Thêm sản phẩm mới vào kho" width="640px" onClose={() => setShowCreateModal(false)}>
          <form onSubmit={(e) => handleSaveProduct(e, false)} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '10px' }}>
            <div><label htmlFor="new-masp">Mã SP</label><input id="new-masp" value={maSP} onChange={(e) => setMaSP(e.target.value)} placeholder="VD: SP13" required style={{ width: '100%' }} /></div>
            <div><label htmlFor="new-tensp">Tên sản phẩm</label><input id="new-tensp" value={tenSP} onChange={(e) => setTenSP(e.target.value)} placeholder="Tên sản phẩm..." required style={{ width: '100%' }} /></div>
            <div>
              <label htmlFor="new-maloai">Loại / Bảo quản</label>
              <select id="new-maloai" value={maLoai} onChange={(e) => setMaLoai(e.target.value)} required style={{ width: '100%' }}>
                {categories.map((c) => {
                  const code = String(pick(c, 'MaLoai', 'maloai') ?? '');
                  return <option key={code} value={code}>{code} - {pick(c, 'TenLoai', 'tenloai')} ({pick(c, 'NhomBaoQuan', 'nhombaoquan')})</option>;
                })}
              </select>
            </div>
            <div>
              <label htmlFor="new-mancc">Nhà cung cấp</label>
              <select id="new-mancc" value={maNCC} onChange={(e) => setMaNCC(e.target.value)} required style={{ width: '100%' }}>
                {suppliers.map((s) => {
                  const code = String(pick(s, 'MaNCC', 'mancc') ?? '');
                  return <option key={code} value={code}>{code} - {pick(s, 'TenNCC', 'tenncc')}</option>;
                })}
              </select>
            </div>
            <div><label htmlFor="new-gianhap">Giá nhập (đ)</label><input id="new-gianhap" type="number" min="0" value={giaNhap} onChange={(e) => setGiaNhap(e.target.value)} required style={{ width: '100%' }} /></div>
            <div><label htmlFor="new-giaban">Giá bán (đ)</label><input id="new-giaban" type="number" min="0" value={giaBan} onChange={(e) => setGiaBan(e.target.value)} required style={{ width: '100%' }} /></div>
            <div><label htmlFor="new-donvi">Đơn vị tính</label><input id="new-donvi" value={donVi} onChange={(e) => setDonVi(e.target.value)} required style={{ width: '100%' }} /></div>
            <div><label htmlFor="new-tonkho">Số lượng tồn ban đầu</label><input id="new-tonkho" type="number" min="0" value={tonKho} onChange={(e) => setTonKho(e.target.value)} required style={{ width: '100%' }} /></div>
            <div><label htmlFor="new-hsd">Hạn sử dụng</label><input id="new-hsd" type="date" value={hsd} onChange={(e) => setHsd(e.target.value)} required style={{ width: '100%' }} /></div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowCreateModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={savingProduct}>{savingProduct ? 'Đang lưu...' : 'Thêm sản phẩm'}</button>
            </div>
          </form>
        </DetailModal>
      )}

      {showThresholdModal && (
        <DetailModal
          title="Cấu hình ngưỡng cảnh báo Tồn thấp theo nhóm & loại sản phẩm"
          subtitle="Mỗi nhóm bảo quản và từng loại hàng có mức tồn an toàn riêng thay vì áp chung 1 ngưỡng cứng"
          width="680px"
          onClose={() => setShowThresholdModal(false)}
        >
          <form onSubmit={handleSaveThresholds} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontWeight: 700, fontSize: '13px', color: '#B71C1C', marginBottom: '8px' }}>
                Ngưỡng mặc định theo Nhóm bảo quản
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
                {Object.entries(STORAGE_BUCKET_LABELS).map(([key, label]) => (
                  <div key={key}>
                    <label htmlFor={`thr-stg-${key}`}>{label}</label>
                    <input
                      id={`thr-stg-${key}`}
                      type="number"
                      min="0"
                      value={thresholdDraft?.byStorage?.[key] ?? 10}
                      onChange={(e) =>
                        setThresholdDraft((prev) => ({
                          ...prev,
                          byStorage: { ...prev.byStorage, [key]: Math.max(0, Number(e.target.value) || 0) },
                        }))
                      }
                      style={{ width: '100%' }}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontWeight: 700, fontSize: '13px', color: '#111827', marginBottom: '8px' }}>
                Ngưỡng chi tiết theo từng Loại sản phẩm
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '8px', maxHeight: '300px', overflowY: 'auto', paddingRight: '4px' }}>
                {allCategoryNames.map((catName) => (
                  <div key={catName} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', border: '1px solid #E5E7EB', borderRadius: '6px', padding: '6px 10px', background: '#FFFFFF' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#1F2937' }}>{catName}</span>
                    <input
                      aria-label={`Ngưỡng tồn ${catName}`}
                      type="number"
                      min="0"
                      value={thresholdDraft?.byCategory?.[catName] ?? thresholdDraft?.byStorage?.[inferStorageMeta('', catName).id] ?? 15}
                      onChange={(e) =>
                        setThresholdDraft((prev) => ({
                          ...prev,
                          byCategory: {
                            ...prev.byCategory,
                            [catName]: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      style={{ width: '68px', padding: '4px 6px', fontSize: '12.5px' }}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', borderTop: '1px solid #E5E7EB', paddingTop: '10px' }}>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setThresholdDraft(getDefaultLowStockConfig())}
              >
                Khôi phục mặc định
              </button>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn-outline" onClick={() => setShowThresholdModal(false)}>Hủy</button>
                <button type="submit" className="btn-red">Lưu ngưỡng tồn thấp</button>
              </div>
            </div>
          </form>
        </DetailModal>
      )}

      {showBulkModal && canManageWarehouse && (
        <DetailModal
          title="Cập nhật Giá bán, Tồn kho & Hạn sử dụng hàng loạt"
          subtitle="Áp dụng đồng thời cho cả Loại sản phẩm, Nhóm bảo quản (Hàng mát / Đông lạnh / Đồ khô) hoặc các SP đã chọn"
          width="700px"
          onClose={() => setShowBulkModal(false)}
        >
          <form onSubmit={handleBulkSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontWeight: 700, fontSize: '13px', color: '#B71C1C', marginBottom: '8px' }}>1. Chọn phạm vi áp dụng</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                <div>
                  <label htmlFor="bulk-scope">Áp dụng theo</label>
                  <select id="bulk-scope" value={bulkScope} onChange={(e) => {
                    const nextScope = e.target.value;
                    setBulkScope(nextScope);
                    if (nextScope === 'TENLOAI') setBulkMaLoai(allCategoryNames[0] || '');
                    else if (nextScope === 'CATEGORY') setBulkMaLoai(String(pick(categories[0], 'MaLoai', 'maloai') ?? ''));
                  }} style={{ width: '100%' }}>
                    <option value="TENLOAI">Theo Ngành hàng / Tên loại SP</option>
                    <option value="CATEGORY">Theo Mã loại (LOAISANPHAM)</option>
                    <option value="STORAGE">Theo Nhóm bảo quản</option>
                    <option value="SELECTED">Các sản phẩm đã tick ({selectedMaSPs.length})</option>
                  </select>
                </div>
                {bulkScope === 'TENLOAI' && (
                  <div>
                    <label htmlFor="bulk-tenloai">Tên loại sản phẩm</label>
                    <select id="bulk-tenloai" value={bulkMaLoai} onChange={(e) => setBulkMaLoai(e.target.value)} style={{ width: '100%' }}>
                      {allCategoryNames.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  </div>
                )}
                {bulkScope === 'CATEGORY' && (
                  <div>
                    <label htmlFor="bulk-maloai">Loại sản phẩm</label>
                    <select id="bulk-maloai" value={bulkMaLoai} onChange={(e) => setBulkMaLoai(e.target.value)} style={{ width: '100%' }}>
                      {categories.map((c) => {
                        const code = String(pick(c, 'MaLoai', 'maloai') ?? '');
                        return <option key={code} value={code}>{code} - {pick(c, 'TenLoai', 'tenloai')}</option>;
                      })}
                    </select>
                  </div>
                )}
                {bulkScope === 'STORAGE' && (
                  <div>
                    <label htmlFor="bulk-storage">Nhóm bảo quản</label>
                    <select id="bulk-storage" value={bulkStorageGroup} onChange={(e) => setBulkStorageGroup(e.target.value)} style={{ width: '100%' }}>
                      {STORAGE_GROUPS.map((g) => (
                        <option key={g.id} value={g.shortTitle}>{g.shortTitle}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div style={{ marginTop: '8px', fontSize: '12.5px', color: '#374151' }}>
                Số sản phẩm sẽ cập nhật: <b style={{ color: '#D32F2F' }}>{bulkTargetProducts.length} mặt hàng</b>
                {bulkTargetProducts.length > 0 && ` (${bulkTargetProducts.slice(0, 4).map((p) => p.TenSP).join(', ')}${bulkTargetProducts.length > 4 ? '...' : ''})`}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px 12px', background: '#FFFFFF' }}>
                <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '6px', color: '#111827' }}>2. Điều chỉnh Giá bán {!canEditPrice ? '(Cửa hàng trưởng)' : ''}</div>
                <select value={bulkPriceMode} disabled={!canEditPrice} onChange={(e) => setBulkPriceMode(e.target.value)} style={{ width: '100%', marginBottom: '8px' }}>
                  <option value="NONE">-- Không đổi giá --</option>
                  {canEditPrice && (
                    <>
                      <option value="PERCENT">Tăng / Giảm theo % (VD: -10 hoặc 5)</option>
                      <option value="DELTA">Cộng / Trừ số tiền (đ)</option>
                      <option value="SET">Đặt giá bán mới cố định (đ)</option>
                    </>
                  )}
                </select>
                {canEditPrice && bulkPriceMode !== 'NONE' && (
                  <input
                    type="number"
                    value={bulkPriceValue}
                    onChange={(e) => setBulkPriceValue(e.target.value)}
                    placeholder={bulkPriceMode === 'PERCENT' ? 'VD: -10' : 'Số tiền đ'}
                    style={{ width: '100%' }}
                  />
                )}
              </div>

              <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px 12px', background: '#FFFFFF' }}>
                <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '6px', color: '#111827' }}>3. Điều chỉnh Tồn kho</div>
                <select value={bulkStockMode} onChange={(e) => setBulkStockMode(e.target.value)} style={{ width: '100%', marginBottom: '8px' }}>
                  <option value="NONE">-- Không đổi tồn --</option>
                  <option value="DELTA">Nhập thêm / Giảm tồn (+/- SL)</option>
                  <option value="SET">Đặt lại số lượng tồn cố định</option>
                </select>
                {bulkStockMode !== 'NONE' && (
                  <input
                    type="number"
                    value={bulkStockValue}
                    onChange={(e) => setBulkStockValue(e.target.value)}
                    placeholder="VD: +20 hoặc 50"
                    style={{ width: '100%' }}
                  />
                )}
              </div>

              <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px 12px', background: '#FFFFFF' }}>
                <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '6px', color: '#111827' }}>4. Điều chỉnh Hạn sử dụng</div>
                <select value={bulkHsdMode} onChange={(e) => setBulkHsdMode(e.target.value)} style={{ width: '100%', marginBottom: '8px' }}>
                  <option value="NONE">-- Không đổi HSD --</option>
                  <option value="SHIFT_DAYS">Cộng / Trừ số ngày HSD (+/-)</option>
                  <option value="SET">Đặt chung 1 ngày HSD mới</option>
                </select>
                {bulkHsdMode === 'SHIFT_DAYS' && (
                  <>
                    <input type="number" value={bulkHsdValue} onChange={(e) => setBulkHsdValue(e.target.value)} placeholder="Số ngày..." style={{ width: '100%', marginBottom: '6px' }} />
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {[5, 14, 90, 180].map((d) => (
                        <button key={d} type="button" className="wh-action-btn" onClick={() => setBulkHsdValue(String(d))}>+{d} ngày</button>
                      ))}
                    </div>
                  </>
                )}
                {bulkHsdMode === 'SET' && (
                  <input type="date" value={/^\d{4}-\d{2}-\d{2}$/.test(bulkHsdValue) ? bulkHsdValue : toLocalIsoDate()} onChange={(e) => setBulkHsdValue(e.target.value)} style={{ width: '100%' }} />
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', paddingTop: '4px' }}>
              <span style={{ fontSize: '12px', color: '#6B7280' }}>Hệ thống tự động kiểm tra giá bán mới phải lớn hơn hoặc bằng giá nhập, và tồn kho không âm.</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn-outline" onClick={() => setShowBulkModal(false)}>Hủy</button>
                <button type="submit" className="btn-red" disabled={savingBulk}>
                  {savingBulk ? 'Đang cập nhật...' : `Áp dụng cho ${bulkTargetProducts.length} SP`}
                </button>
              </div>
            </div>
          </form>
        </DetailModal>
      )}

      {showLotsHistoryModal && (() => {
        const mergedLots = getAllLotsFromProducts(products).map((lot) => ({
          ...lot,
          tier: classifyLotExpiryTier(lot.expires_at, { TenLoai: lot.brand_line }, expiryRulesConfig),
        }));
        const filteredModalLots = mergedLots.filter((lot) => {
          if (lotExpiryFilter === 'ALL') return true;
          return lot.tier.key === lotExpiryFilter;
        });
        return (
        <DetailModal title="Quản lý Hạn sử dụng, Lô hàng (FEFO) & Lịch sử đổi giá" subtitle="Ưu tiên xuất hàng có HSD gần nhất trước (FEFO) · Khóa xuất bán lô quá hạn" width="940px" onClose={() => setShowLotsHistoryModal(false)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className={lotsHistoryTab === 'lots' ? 'btn-red' : 'btn-outline'} onClick={() => setLotsHistoryTab('lots')}>Theo dõi Lô &amp; HSD - FEFO ({mergedLots.length})</button>
              <button type="button" className={lotsHistoryTab === 'price_history' ? 'btn-red' : 'btn-outline'} onClick={() => setLotsHistoryTab('price_history')}>Lịch sử thay đổi giá ({priceHistory.length})</button>
            </div>
            {lotsHistoryTab === 'lots' && (
              <button type="button" className="btn-outline" style={{ fontSize: '12px', padding: '5px 10px' }} onClick={() => setShowExpiryRulesBox((v) => !v)}>
                {showExpiryRulesBox ? 'Ẩn cấu hình mốc HSD' : 'Cấu hình mốc cảnh báo HSD theo nhóm'}
              </button>
            )}
          </div>

          {lotsHistoryTab === 'lots' && showExpiryRulesBox && (
            <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '10px 12px', marginBottom: '12px', fontSize: '12px' }}>
              <div style={{ fontWeight: 700, color: '#B71C1C', marginBottom: '6px' }}>Cấu hình mốc ngày phân loại HSD theo nhóm hàng (không áp cứng chung):</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
                {[
                  { key: 'DRY', label: 'Hàng Nhiệt Độ Thường' },
                  { key: 'COOL', label: 'Hàng Mát (Sữa / Tươi sống)' },
                  { key: 'FROZEN', label: 'Hàng Đông Lạnh' },
                ].map((grp) => (
                  <div key={grp.key} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '6px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <b style={{ color: '#111827' }}>{grp.label}</b>
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 0 }}>
                      <span>Bình thường (trên X ngày):</span>
                      <input type="number" min="2" style={{ width: '58px', padding: '2px 5px' }} value={expiryRulesConfig[grp.key]?.normalOver ?? 15} onChange={(e) => setExpiryRulesConfig((prev) => saveExpiryRulesConfig({ ...prev, [grp.key]: { ...prev[grp.key], normalOver: Number(e.target.value) || 15 } }))} />
                    </label>
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 0 }}>
                      <span>Sắp hết hạn (từ X ngày):</span>
                      <input type="number" min="1" style={{ width: '58px', padding: '2px 5px' }} value={expiryRulesConfig[grp.key]?.nearStart ?? 7} onChange={(e) => setExpiryRulesConfig((prev) => saveExpiryRulesConfig({ ...prev, [grp.key]: { ...prev[grp.key], nearStart: Number(e.target.value) || 7 } }))} />
                    </label>
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 0 }}>
                      <span>Cần xử lý (từ X ngày):</span>
                      <input type="number" min="1" style={{ width: '58px', padding: '2px 5px' }} value={expiryRulesConfig[grp.key]?.handleStart ?? 3} onChange={(e) => setExpiryRulesConfig((prev) => saveExpiryRulesConfig({ ...prev, [grp.key]: { ...prev[grp.key], handleStart: Number(e.target.value) || 3 } }))} />
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}

          {lotsHistoryTab === 'lots' && (
            <div className="wm-query-chips" style={{ marginBottom: '10px' }}>
              {[
                { id: 'ALL', label: `Tất cả (${mergedLots.length})` },
                { id: 'EXPIRED', label: `Đã quá hạn · Ngừng bán (${mergedLots.filter((l) => l.tier.key === 'EXPIRED').length})` },
                { id: 'URGENT', label: `0–2 ngày · Khẩn cấp (${mergedLots.filter((l) => l.tier.key === 'URGENT').length})` },
                { id: 'HANDLE', label: `3–6 ngày · Cần xử lý (${mergedLots.filter((l) => l.tier.key === 'HANDLE').length})` },
                { id: 'NEAR', label: `7–15 ngày · Sắp hết hạn (${mergedLots.filter((l) => l.tier.key === 'NEAR').length})` },
                { id: 'NORMAL', label: `Bình thường (${mergedLots.filter((l) => l.tier.key === 'NORMAL').length})` },
              ].map((f) => (
                <button key={f.id} type="button" className={`wm-query-chip ${lotExpiryFilter === f.id ? 'active' : ''}`} onClick={() => setLotExpiryFilter(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
          )}

          <div className="wh-table-wrap">
            {lotsHistoryTab === 'lots' ? (
              <table>
                <thead><tr><th>Lô hàng</th><th>Sản phẩm</th><th>Ngày nhập / NSX</th><th>Hạn sử dụng</th><th>SL đầu / Còn</th><th>Trạng thái HSD &amp; FEFO</th><th>Thao tác</th></tr></thead>
                <tbody>
                  {filteredModalLots.length === 0 ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', color: '#6b7280' }}>Không có lô hàng nào phù hợp bộ lọc.</td></tr>
                  ) : (
                    filteredModalLots.slice(0, 120).map((lot, idx) => (
                      <tr key={`${lot.lot_code}-${idx}`}>
                        <td><b>{lot.lot_code}</b></td>
                        <td><b>{lot.product_name}</b> <div style={{ fontSize: '11px', color: '#6B7280' }}>{lot.product_code} · {lot.tier.storageLabel}</div></td>
                        <td style={{ fontSize: '11.5px', whiteSpace: 'nowrap' }}>
                          Nhập: {formatDateVN(lot.received_at)}<br />
                          NSX: {formatDateVN(lot.mfg_date)}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <b>{formatDateVN(lot.expires_at)}</b>
                          <div style={{ fontSize: '11px', color: lot.tier.daysLeft < 0 ? '#B91C1C' : '#4B5563' }}>
                            {lot.tier.daysLeft < 0 ? `Quá ${Math.abs(lot.tier.daysLeft)} ngày` : `Còn ${lot.tier.daysLeft} ngày`}
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{lot.initial_qty ?? lot.quantity_on_hand} / <b style={{ color: '#D32F2F' }}>{lot.quantity_on_hand}</b> {lot.unit}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span className={lot.quantity_on_hand <= 0 ? 'badge-warning' : lot.tier.badgeClass}>
                            {lot.quantity_on_hand <= 0 ? 'Hết tồn lô' : !lot.tier.allowSale ? 'Ngừng bán (Chặn POS)' : `${lot.tier.label} · Ưu tiên FEFO`}
                          </span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="wh-action-btn"
                            onClick={() => {
                              const target = normalizedProducts.find((p) => p.MaSP === lot.product_code);
                              if (target) {
                                setShowLotsHistoryModal(false);
                                openProductPanel(target, lot.tier.daysLeft < 0 ? 'DISPOSE' : 'LOTS');
                              }
                            }}
                          >
                            {lot.tier.daysLeft < 0 ? 'Xuất hủy' : 'Chi tiết lô'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table>
                <thead><tr><th>Thời gian</th><th>Mã SP</th><th>Phạm vi</th><th>Giá cũ</th><th>Giá mới</th><th>Lý do</th><th>Người sửa</th></tr></thead>
                <tbody>
                  {priceHistory.length === 0 ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có lịch sử điều chỉnh giá hàng loạt.</td></tr>
                  ) : (
                    priceHistory.map((row, idx) => (
                      <tr key={`${row.product_code}-${idx}`}>
                        <td style={{ whiteSpace: 'nowrap' }}>{row.changed_at ? new Date(row.changed_at).toLocaleString('vi-VN') : '-'}</td>
                        <td><b>{row.product_code}</b></td>
                        <td>{row.scope_type} ({row.scope_value})</td>
                        <td style={{ textDecoration: 'line-through', color: '#6B7280' }}>{Number(row.old_price || 0).toLocaleString()}đ</td>
                        <td><b style={{ color: '#D32F2F' }}>{Number(row.new_price || 0).toLocaleString()}đ</b></td>
                        <td>{row.change_reason}</td>
                        <td>{row.changed_by}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </DetailModal>
        );
      })()}

      {showHistoryModal && (
        <DetailModal title="Sổ biến động kho & Nhật ký Nhập / Hủy" subtitle="Mọi thay đổi tồn kho đều được ghi vết (Nhập hàng, Xuất bán, Hủy hỏng, Kiểm đếm, Điều chỉnh, Chuyển vị trí)" width="900px" onClose={() => setShowHistoryModal(false)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className={historyTab === 'movements' ? 'btn-red' : 'btn-outline'} onClick={() => setHistoryTab('movements')}>Sổ biến động ({movements.length})</button>
              <button type="button" className={historyTab === 'imports' ? 'btn-red' : 'btn-outline'} onClick={() => setHistoryTab('imports')}>Phiếu nhập NCC ({history.imports.length})</button>
              <button type="button" className={historyTab === 'disposals' ? 'btn-red' : 'btn-outline'} onClick={() => setHistoryTab('disposals')}>Phiếu xuất hủy ({history.disposals.length})</button>
            </div>
            {historyTab === 'movements' && (
              <button type="button" className="btn-outline" style={{ fontSize: '12px', padding: '5px 10px' }} onClick={handleExportMovementsCsv}>
                Xuất CSV sổ kho
              </button>
            )}
          </div>

          {historyTab === 'movements' && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px', alignItems: 'center' }}>
              <input
                value={movementSearch}
                onChange={(e) => setMovementSearch(e.target.value)}
                placeholder="Tìm mã SP, tên SP, lô, lý do, người thực hiện..."
                style={{ flex: 1, minWidth: '220px', fontSize: '12.5px', padding: '6px 9px' }}
              />
              <select value={movementFilterType} onChange={(e) => setMovementFilterType(e.target.value)} style={{ fontSize: '12.5px', padding: '6px 9px' }}>
                <option value="ALL">Tất cả loại biến động</option>
                <option value="IMPORT">Nhập kho</option>
                <option value="SALE">Xuất bán</option>
                <option value="SALE_RETURN">Hoàn trả hủy đơn</option>
                <option value="DISPOSE">Xuất hủy / Hỏng</option>
                <option value="STOCKTAKE">Kiểm đếm thực tế</option>
                <option value="ADJUSTMENT">Điều chỉnh tồn</option>
                <option value="TRANSFER">Chuyển vị trí</option>
              </select>
            </div>
          )}

          <div className="wh-table-wrap">
            {historyTab === 'movements' ? (
              <table>
                <thead>
                  <tr><th>Thời gian</th><th>Sản phẩm</th><th>Loại</th><th>Lô / HSD</th><th>Thay đổi</th><th>Trước &rarr; Sau</th><th>Vị trí</th><th>Lý do &amp; Người thực hiện</th></tr>
                </thead>
                <tbody>
                  {filteredMovements.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: 'center', color: '#6B7280' }}>Chưa có bản ghi biến động kho nào khớp bộ lọc.</td></tr>
                  ) : (
                    filteredMovements.map((m, idx) => (
                      <tr key={`${m.movement_code}-${idx}`}>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>{m.created_at ? new Date(m.created_at).toLocaleString('vi-VN') : '-'}</td>
                        <td><b>{m.product_code}</b><div style={{ fontSize: '12px', color: '#374151' }}>{m.product_name}</div></td>
                        <td style={{ whiteSpace: 'nowrap' }}><span className={m.qty_delta > 0 ? 'badge-ok' : m.qty_delta < 0 ? 'badge-danger' : 'badge-warning'}>{getMovementTypeLabel(m.movement_type)}</span></td>
                        <td style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>{m.lot_code || '-'}<div>{formatDateVN(m.expires_at)}</div></td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 800, color: m.qty_delta > 0 ? '#166534' : m.qty_delta < 0 ? '#B91C1C' : '#374151' }}>
                          {m.qty_delta > 0 ? `+${m.qty_delta}` : m.qty_delta === 0 && m.transfer_qty ? `↔ ${m.transfer_qty}` : m.qty_delta} {m.unit}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{m.qty_before} &rarr; <b>{m.qty_after}</b></td>
                        <td style={{ fontSize: '11.5px' }}>{m.location_from ? `${m.location_from} → ${m.location_to || '-'}` : m.location_to || '-'}</td>
                        <td style={{ fontSize: '12px' }}><div>{m.reason}</div><div style={{ color: '#6B7280' }}>{m.actor_name}</div></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : historyTab === 'imports' ? (
              <table>
                <thead><tr><th>Mã phiếu</th><th>Ngày giao</th><th>Sản phẩm</th><th>NCC</th><th>SL</th>{canViewCost && <th>Đơn giá</th>}<th>Kiểm tra</th></tr></thead>
                <tbody>
                  {history.imports.length === 0 ? (
                    <tr><td colSpan={canViewCost ? 7 : 6} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có phiếu nhập kho.</td></tr>
                  ) : (
                    history.imports.map((row, idx) => (
                      <tr key={`${pick(row, 'MaPhieu', 'maphieu')}-${idx}`}>
                        <td><b>{pick(row, 'MaPhieu', 'maphieu')}</b></td>
                        <td>{formatDateVN(pick(row, 'NgayGiao', 'ngaygiao'))}</td>
                        <td>{pick(row, 'TenSP', 'tensp') || pick(row, 'MaSP', 'masp')}</td>
                        <td>{pick(row, 'TenNCC', 'tenncc') || pick(row, 'MaNCC', 'mancc')}</td>
                        <td><b>{Number(pick(row, 'SoLuongNhap', 'soluongnhap') ?? 0)}</b></td>
                        {canViewCost && <td>{Number(pick(row, 'DonGiaNhap', 'dongianhap') ?? 0).toLocaleString()}đ</td>}
                        <td>{pick(row, 'TrangThaiKiemTra', 'trangthaikiemtra')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table>
                <thead><tr><th>Mã phiếu hủy</th><th>Ngày hủy</th><th>Sản phẩm</th><th>SL hủy</th><th>Lý do</th><th>Hình thức</th></tr></thead>
                <tbody>
                  {history.disposals.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có phiếu xuất hủy.</td></tr>
                  ) : (
                    history.disposals.map((row, idx) => (
                      <tr key={`${pick(row, 'MaPhieuHuy', 'maphieuhuy')}-${idx}`}>
                        <td><b>{pick(row, 'MaPhieuHuy', 'maphieuhuy')}</b></td>
                        <td>{formatDateVN(pick(row, 'NgayHuy', 'ngayhuy'))}</td>
                        <td>{pick(row, 'TenSP', 'tensp') || pick(row, 'MaSP', 'masp')}</td>
                        <td><b>{Number(pick(row, 'SoLuongHuy', 'soluonghuy') ?? 0)}</b></td>
                        <td>{pick(row, 'LyDoHuy', 'lydohuy')}</td>
                        <td>{pick(row, 'HinhThucXuLy', 'hinhthucxuly')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </DetailModal>
      )}

      {showQuickStocktakeModal && canManageWarehouse && (
        <DetailModal
          title="Chế độ Kiểm đếm nhanh (Thân thiện di động)"
          subtitle="Chạm -5 / -1 / +1 / +5 để đối chiếu tồn thực tế theo đợt kiểm kho; mọi chênh lệch tự ghi vào Sổ biến động"
          width="780px"
          onClose={() => setShowQuickStocktakeModal(false)}
        >
          <form onSubmit={handleSaveQuickStocktakeBatch} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                value={quickStocktakeQuery}
                onChange={(e) => setQuickStocktakeQuery(e.target.value)}
                placeholder="Quét / gõ nhanh mã SP, tên mặt hàng..."
                style={{ flex: 1, minWidth: '210px', fontSize: '13.5px', padding: '8px 10px' }}
              />
              <input
                value={quickStocktakeReason}
                onChange={(e) => setQuickStocktakeReason(e.target.value)}
                placeholder="Lý do đợt kiểm kho..."
                required
                style={{ flex: 1, minWidth: '180px', fontSize: '13.5px', padding: '8px 10px' }}
              />
            </div>

            <div className="wh-table-wrap" style={{ maxHeight: '380px', overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr><th>Sản phẩm</th><th>Hệ thống</th><th>Đếm thực tế (- / + chạm nhanh)</th><th>Chênh lệch</th></tr>
                </thead>
                <tbody>
                  {quickStocktakeRows.map((sp) => {
                    const currentVal = quickStocktakeCounts[sp.MaSP] !== undefined ? Number(quickStocktakeCounts[sp.MaSP]) : sp.SoLuongTonKho;
                    const diff = currentVal - sp.SoLuongTonKho;
                    return (
                      <tr key={sp.MaSP}>
                        <td><b>{sp.MaSP}</b><div style={{ fontSize: '12px', color: '#4B5563' }}>{sp.TenSP}</div></td>
                        <td style={{ whiteSpace: 'nowrap' }}><b>{sp.SoLuongTonKho}</b> {sp.DonVi}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <button type="button" className="btn-outline" style={{ padding: '6px 9px', minWidth: '38px', fontWeight: 700 }} onClick={() => setQuickStocktakeCounts((prev) => ({ ...prev, [sp.MaSP]: Math.max(0, currentVal - 5) }))}>-5</button>
                            <button type="button" className="btn-outline" style={{ padding: '6px 9px', minWidth: '36px', fontWeight: 700 }} onClick={() => setQuickStocktakeCounts((prev) => ({ ...prev, [sp.MaSP]: Math.max(0, currentVal - 1) }))}>-1</button>
                            <input
                              aria-label={`Đếm thực tế ${sp.MaSP}`}
                              type="number"
                              min="0"
                              value={currentVal}
                              onChange={(e) => setQuickStocktakeCounts((prev) => ({ ...prev, [sp.MaSP]: Math.max(0, Math.trunc(Number(e.target.value) || 0)) }))}
                              style={{ width: '64px', textAlign: 'center', fontWeight: 700, padding: '6px 4px' }}
                            />
                            <button type="button" className="btn-outline" style={{ padding: '6px 9px', minWidth: '36px', fontWeight: 700 }} onClick={() => setQuickStocktakeCounts((prev) => ({ ...prev, [sp.MaSP]: currentVal + 1 }))}>+1</button>
                            <button type="button" className="btn-outline" style={{ padding: '6px 9px', minWidth: '38px', fontWeight: 700 }} onClick={() => setQuickStocktakeCounts((prev) => ({ ...prev, [sp.MaSP]: currentVal + 5 }))}>+5</button>
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 800, color: diff < 0 ? '#B91C1C' : diff > 0 ? '#166534' : '#6B7280' }}>
                          {diff > 0 ? `+${diff}` : diff}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowQuickStocktakeModal(false)}>Đóng</button>
              <button type="submit" className="btn-red" disabled={savingQuickStocktake}>
                {savingQuickStocktake ? 'Đang lưu...' : 'Lưu các chênh lệch vào Sổ kho'}
              </button>
            </div>
          </form>
        </DetailModal>
      )}

      {showCsvModal && canManageWarehouse && (
        <DetailModal
          title="Nhập dữ liệu kiểm đếm / tồn đầu kỳ từ CSV"
          subtitle="Dán hoặc tải file CSV sạch (cột: MaSP, TenSP, SoLuongTonKho, GiaBan, HSD, MaLo, ViTri). Mọi thay đổi được ghi vào Sổ biến động kho."
          width="660px"
          onClose={() => setShowCsvModal(false)}
        >
          <form onSubmit={handleImportCsvSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <label htmlFor="wh-csv-file">Chọn file .csv từ máy (hoặc chỉnh sửa trực tiếp bên dưới)</label>
              <input
                id="wh-csv-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  f.text().then((txt) => setCsvInputText(txt));
                }}
              />
            </div>
            <textarea
              aria-label="Nội dung CSV"
              rows={7}
              value={csvInputText}
              onChange={(e) => setCsvInputText(e.target.value)}
              style={{ width: '100%', fontFamily: 'monospace', fontSize: '12px', padding: '8px' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowCsvModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={importingCsv}>
                {importingCsv ? 'Đang nhập...' : 'Xác nhận nhập CSV & Ghi sổ kho'}
              </button>
            </div>
          </form>
        </DetailModal>
      )}

      {showSupplierModal && canManageWarehouse && (
        <DetailModal
          title={editingSupplierCode ? `Cập nhật nhà cung cấp (${editingSupplierCode})` : 'Thêm nhà cung cấp mới'}
          width="540px"
          onClose={() => setShowSupplierModal(false)}
        >
          <form onSubmit={handleSaveSupplier} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label htmlFor="sup-code">Mã NCC (*)</label>
              <input id="sup-code" value={supCode} disabled={Boolean(editingSupplierCode)} onChange={(e) => setSupCode(e.target.value)} required style={{ width: '100%' }} />
            </div>
            <div>
              <label htmlFor="sup-name">Tên nhà cung cấp (*)</label>
              <input id="sup-name" value={supName} onChange={(e) => setSupName(e.target.value)} required placeholder="VD: Công ty CP Sữa Việt Nam" style={{ width: '100%' }} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label htmlFor="sup-addr">Địa chỉ</label>
              <input id="sup-addr" value={supAddress} onChange={(e) => setSupAddress(e.target.value)} placeholder="Địa chỉ trụ sở / kho NCC" style={{ width: '100%' }} />
            </div>
            <div>
              <label htmlFor="sup-phone">Số điện thoại</label>
              <input id="sup-phone" value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="028..." style={{ width: '100%' }} />
            </div>
            <div>
              <label htmlFor="sup-email">Email liên hệ</label>
              <input id="sup-email" type="email" value={supEmail} onChange={(e) => setSupEmail(e.target.value)} placeholder="contact@ncc.vn" style={{ width: '100%' }} />
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowSupplierModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={savingSupplier}>{savingSupplier ? 'Đang lưu...' : 'Lưu nhà cung cấp'}</button>
            </div>
          </form>
        </DetailModal>
      )}

      {showBatchImportModal && canManageWarehouse && (
        <DetailModal
          title="Lập phiếu nhập hàng nhiều sản phẩm (PHIEUNHAPHANG)"
          subtitle="Tự động cộng tồn kho, cập nhật giá nhập, tạo lô FEFO và ghi sổ biến động kho"
          width="820px"
          onClose={() => setShowBatchImportModal(false)}
        >
          <form onSubmit={handleSubmitBatchImport} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label htmlFor="b-imp-ncc">Nhà cung cấp (*)</label>
                <select id="b-imp-ncc" required value={batchImpMaNCC} onChange={(e) => setBatchImpMaNCC(e.target.value)} style={{ width: '100%' }}>
                  {supplierSummaryList.map((s) => (
                    <option key={s.MaNCC} value={s.MaNCC}>{s.MaNCC} - {s.TenNCC}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="b-imp-st">Trạng thái kiểm tra</label>
                <select id="b-imp-st" value={batchImpStatus} onChange={(e) => setBatchImpStatus(e.target.value)} style={{ width: '100%' }}>
                  <option value="Đã đạt">Đã đạt (Cộng tồn kho)</option>
                  <option value="Ghi nợ">Ghi nợ (Cộng tồn kho)</option>
                  <option value="Lỗi đổi trả">Lỗi đổi trả (Không cộng tồn)</option>
                </select>
              </div>
            </div>

            <div className="wh-table-wrap">
              <table>
                <thead>
                  <tr><th>Sản phẩm</th><th>SL nhập</th><th>Đơn giá nhập</th><th>HSD lô</th><th>Vị trí</th><th>Xóa</th></tr>
                </thead>
                <tbody>
                  {batchImpRows.map((row, idx) => (
                    <tr key={`imp-line-${idx}`}>
                      <td>
                        <select
                          value={row.MaSP}
                          onChange={(e) => {
                            const code = e.target.value;
                            const p = normalized.find((x) => x.MaSP === code);
                            setBatchImpRows((prev) => prev.map((r, i) => (i === idx ? { ...r, MaSP: code, DonGiaNhap: String(p?.GiaNhap || r.DonGiaNhap || 0) } : r)));
                          }}
                          style={{ minWidth: '210px', width: '100%' }}
                        >
                          {normalized.slice(0, 120).map((p) => (
                            <option key={p.MaSP} value={p.MaSP}>{p.MaSP} - {p.TenSP} (Tồn {p.SoLuongTonKho})</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          type="number"
                          min="1"
                          value={row.SoLuongNhap}
                          onChange={(e) => setBatchImpRows((prev) => prev.map((r, i) => (i === idx ? { ...r, SoLuongNhap: e.target.value } : r)))}
                          style={{ width: '76px' }}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          value={row.DonGiaNhap}
                          onChange={(e) => setBatchImpRows((prev) => prev.map((r, i) => (i === idx ? { ...r, DonGiaNhap: e.target.value } : r)))}
                          style={{ width: '105px' }}
                        />
                      </td>
                      <td>
                        <input
                          type="date"
                          value={row.HSD}
                          onChange={(e) => setBatchImpRows((prev) => prev.map((r, i) => (i === idx ? { ...r, HSD: e.target.value } : r)))}
                        />
                      </td>
                      <td>
                        <select
                          value={row.ViTri}
                          onChange={(e) => setBatchImpRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ViTri: e.target.value } : r)))}
                        >
                          {STORE_LOCATIONS.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
                        </select>
                      </td>
                      <td>
                        {batchImpRows.length > 1 && (
                          <button type="button" className="wh-action-btn" onClick={() => setBatchImpRows((prev) => prev.filter((_, i) => i !== idx))}>Bỏ</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  const nextProd = normalized[batchImpRows.length] || normalized[0];
                  setBatchImpRows((prev) => [...prev, { MaSP: nextProd?.MaSP || '', SoLuongNhap: '10', DonGiaNhap: String(nextProd?.GiaNhap || 0), HSD: '2027-06-30', ViTri: STORE_LOCATIONS[0] }]);
                }}
              >
                + Thêm dòng sản phẩm
              </button>
              <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#D32F2F' }}>
                Tổng tiền phiếu nhập: {batchImpRows.reduce((s, r) => s + Number(r.SoLuongNhap || 0) * Number(r.DonGiaNhap || 0), 0).toLocaleString()}đ
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowBatchImportModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={savingBatchImport}>{savingBatchImport ? 'Đang lưu phiếu...' : 'Xác nhận lập phiếu nhập'}</button>
            </div>
          </form>
        </DetailModal>
      )}

      {showBatchDisposeModal && canManageWarehouse && (
        <DetailModal
          title="Lập phiếu xuất kho / xuất hủy nhiều sản phẩm (PHIEUHUYHANG)"
          subtitle="Tự động kiểm tra tồn kho (không cho xuất vượt tồn), trừ kho và ghi nhận Sổ biến động"
          width="740px"
          onClose={() => setShowBatchDisposeModal(false)}
        >
          <form onSubmit={handleSubmitBatchDispose} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label htmlFor="b-disp-reason">Lý do xuất kho / hủy hàng (*)</label>
                <input id="b-disp-reason" required value={batchDispReason} onChange={(e) => setBatchDispReason(e.target.value)} style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="b-disp-method">Hình thức xử lý</label>
                <select id="b-disp-method" value={batchDispMethod} onChange={(e) => setBatchDispMethod(e.target.value)} style={{ width: '100%' }}>
                  <option value="Tiêu hủy tại chỗ">Tiêu hủy tại chỗ</option>
                  <option value="Trả về nhà cung cấp">Trả về nhà cung cấp</option>
                  <option value="Xuất điều chuyển nội bộ">Xuất điều chuyển nội bộ</option>
                </select>
              </div>
            </div>

            <div className="wh-table-wrap">
              <table>
                <thead><tr><th>Sản phẩm</th><th>Tồn hiện tại</th><th>SL xuất</th><th>Xóa</th></tr></thead>
                <tbody>
                  {batchDispRows.map((row, idx) => {
                    const pObj = normalized.find((p) => p.MaSP === row.MaSP);
                    return (
                      <tr key={`disp-line-${idx}`}>
                        <td>
                          <select
                            value={row.MaSP}
                            onChange={(e) => setBatchDispRows((prev) => prev.map((r, i) => (i === idx ? { ...r, MaSP: e.target.value } : r)))}
                            style={{ minWidth: '240px', width: '100%' }}
                          >
                            {normalized.slice(0, 120).map((p) => (
                              <option key={p.MaSP} value={p.MaSP}>{p.MaSP} - {p.TenSP} (Tồn {p.SoLuongTonKho})</option>
                            ))}
                          </select>
                        </td>
                        <td><b>{pObj?.SoLuongTonKho ?? 0}</b> {pObj?.DonVi || ''}</td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            max={Math.max(1, Number(pObj?.SoLuongTonKho || 1))}
                            value={row.SoLuongHuy}
                            onChange={(e) => setBatchDispRows((prev) => prev.map((r, i) => (i === idx ? { ...r, SoLuongHuy: e.target.value } : r)))}
                            style={{ width: '82px' }}
                          />
                        </td>
                        <td>
                          {batchDispRows.length > 1 && (
                            <button type="button" className="wh-action-btn" onClick={() => setBatchDispRows((prev) => prev.filter((_, i) => i !== idx))}>Bỏ</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  const nextProd = normalized.find((p) => p.SoLuongTonKho > 0 && !batchDispRows.some((r) => r.MaSP === p.MaSP)) || normalized[0];
                  setBatchDispRows((prev) => [...prev, { MaSP: nextProd?.MaSP || '', SoLuongHuy: '1' }]);
                }}
              >
                + Thêm dòng sản phẩm
              </button>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn-outline" onClick={() => setShowBatchDisposeModal(false)}>Hủy</button>
                <button type="submit" className="btn-red" disabled={savingBatchDispose}>{savingBatchDispose ? 'Đang xử lý...' : 'Xác nhận xuất kho'}</button>
              </div>
            </div>
          </form>
        </DetailModal>
      )}

      {activeSlipDetail && (
        <DetailModal
          title={
            activeSlipDetail.slipType === 'IMPORT'
              ? `PHIẾU NHẬP KHO #${activeSlipDetail.MaPhieu}`
              : activeSlipDetail.slipType === 'DISPOSAL'
              ? `PHIẾU XUẤT HỦY #${activeSlipDetail.MaPhieu}`
              : `PHIẾU XUẤT BÁN #${activeSlipDetail.MaPhieu}`
          }
          subtitle={`Ngày chứng từ: ${formatDateVN(activeSlipDetail.Ngay)}`}
          width="740px"
          onClose={() => setActiveSlipDetail(null)}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '12px 14px', fontSize: '13px', lineHeight: 1.7 }}>
              <div><b>Siêu thị WinMart+</b> · Chứng từ quản trị kho vận</div>
              {activeSlipDetail.slipType === 'IMPORT' && (
                <>
                  <div>Nhà cung cấp: <b>{activeSlipDetail.TenNCC}</b> ({activeSlipDetail.MaNCC})</div>
                  {activeSlipDetail.DiaChiNCC && <div>Địa chỉ NCC: {activeSlipDetail.DiaChiNCC} {activeSlipDetail.SDTNCC ? `· SĐT: ${activeSlipDetail.SDTNCC}` : ''}</div>}
                  <div>Trạng thái kiểm tra: <span className="badge-ok">{activeSlipDetail.TrangThaiKiemTra}</span></div>
                </>
              )}
              {activeSlipDetail.slipType === 'DISPOSAL' && (
                <>
                  <div>Lý do xuất/hủy: <b>{activeSlipDetail.LyDoHuy}</b></div>
                  <div>Hình thức xử lý: <b>{activeSlipDetail.HinhThucXuLy}</b></div>
                </>
              )}
              {activeSlipDetail.slipType === 'SALE' && (
                <>
                  <div>Kênh bán: <b>{activeSlipDetail.KenhBanHang}</b> · Nhân viên: <b>{activeSlipDetail.TenNhanVien}</b></div>
                  <div>Khách hàng: <b>{activeSlipDetail.TenKH}</b> · Trạng thái: <b>{activeSlipDetail.TrangThaiThanhToan}</b></div>
                </>
              )}
            </div>

            <div className="wh-table-wrap">
              <table>
                <thead><tr><th>STT</th><th>Mã SP</th><th>Tên sản phẩm</th><th>ĐVT</th><th>Số lượng</th>{canViewCost && <th>Đơn giá</th>}<th>Thành tiền</th></tr></thead>
                <tbody>
                  {(activeSlipDetail.items || []).map((it, idx) => (
                    <tr key={`${it.MaSP}-${idx}`}>
                      <td>{idx + 1}</td>
                      <td><b>{it.MaSP}</b></td>
                      <td>{it.TenSP}</td>
                      <td>{it.DonVi}</td>
                      <td><b>{Number(it.SoLuong || 0).toLocaleString()}</b></td>
                      {canViewCost && <td>{Number(it.DonGia || 0).toLocaleString()}đ</td>}
                      <td><b style={{ color: '#D32F2F' }}>{Number(it.ThanhTien || 0).toLocaleString()}đ</b></td>
                    </tr>
                  ))}
                  <tr style={{ background: '#FFF5F5' }}>
                    <td colSpan={4}><b>Tổng cộng ({activeSlipDetail.items?.length || 0} mặt hàng)</b></td>
                    <td><b>{Number(activeSlipDetail.TongSoLuong || 0).toLocaleString()}</b></td>
                    {canViewCost && <td />}
                    <td><b style={{ color: '#B71C1C' }}>{Number(activeSlipDetail.TongTien || 0).toLocaleString()}đ</b></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ fontSize: '12px', color: '#6B7280' }}>Người lập phiếu · Thủ kho · Cửa hàng trưởng (Ký, ghi rõ họ tên)</div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn-outline" onClick={() => setActiveSlipDetail(null)}>Đóng</button>
                <button type="button" className="btn-red" onClick={() => window.print()}>In phiếu chứng từ</button>
              </div>
            </div>
          </div>
        </DetailModal>
      )}
    </div>
  );
}