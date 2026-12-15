import { useEffect, useMemo, useState } from 'react';
import {
  getCategoriesApi,
  getWarehouseProductsApi,
  createProductApi,
  updateProductApi,
  deleteProductApi,
  getSuppliersApi,
  getWarehouseHistoryApi,
  importWarehouseApi,
  disposeWarehouseApi,
} from '../api';
import { BreadcrumbBar, DetailModal, SectionHeader } from '../components/HierarchyUi.jsx';
import {
  STORAGE_GROUPS,
  classifyStorageGroup,
  formatDateVN,
  getCategoryVisual,
  matchesAccentInsensitive,
} from '../utils/winmartHelpers.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const formatDateInput = (raw) => {
  if (!raw) return '2027-01-01';
  const s = String(raw);
  return s.length >= 10 ? s.slice(0, 10) : '2027-01-01';
};

const computeRemainingDays = (hsdRaw, rawDays) => {
  if (rawDays !== undefined && rawDays !== null && !Number.isNaN(Number(rawDays))) {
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

export default function WarehousePage({ user, intent }) {
  const isManager = (user?.ChucVu || '').toLowerCase().includes('cửa hàng trưởng');

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [history, setHistory] = useState({ imports: [], disposals: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Điều hướng 3 tầng + cảnh báo nhanh
  const [selectedStorageId, setSelectedStorageId] = useState(''); // Cấp 1: COOL | FROZEN | DRY
  const [selectedCategoryKey, setSelectedCategoryKey] = useState(''); // Cấp 2: TenLoai / MaLoai
  const [alertFilterMode, setAlertFilterMode] = useState(''); // '' | EXPIRED | NEAR_DATE | LOW_STOCK
  const [lowStockThreshold, setLowStockThreshold] = useState(20);
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('CODE_ASC');

  // Panel chi tiết sản phẩm Cấp 3 (3 tab: PROFILE | IMPORT | DISPOSE)
  const [activeProduct, setActiveProduct] = useState(null);
  const [panelTab, setPanelTab] = useState('PROFILE');

  // Modal Thêm sản phẩm mới & Nhật ký kho
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyTab, setHistoryTab] = useState('imports');

  // Form Thêm / Cập nhật sản phẩm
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

  // Phiếu nhập / xuất hủy theo SP đang chọn
  const [importMaNCC, setImportMaNCC] = useState('');
  const [importSL, setImportSL] = useState('10');
  const [importGia, setImportGia] = useState('10000');
  const [importHSD, setImportHSD] = useState('');
  const [importTrangThai, setImportTrangThai] = useState('Đã đạt');
  const [importing, setImporting] = useState(false);

  const [disposeSL, setDisposeSL] = useState('1');
  const [disposeLyDo, setDisposeLyDo] = useState('Hết hạn sử dụng');
  const [disposeHinhThuc, setDisposeHinhThuc] = useState('Tiêu hủy tại chỗ');
  const [disposing, setDisposing] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [prods, cats, supps, hist] = await Promise.all([
        getWarehouseProductsApi(),
        getCategoriesApi().catch(() => []),
        getSuppliersApi().catch(() => []),
        getWarehouseHistoryApi().catch(() => ({ imports: [], disposals: [] })),
      ]);
      const prodList = Array.isArray(prods) ? prods : [];
      const catList = Array.isArray(cats) ? cats : [];
      const suppList = Array.isArray(supps) ? supps : [];

      setProducts(prodList);
      setCategories(catList);
      setSuppliers(suppList);
      setHistory({
        imports: Array.isArray(hist?.imports) ? hist.imports : [],
        disposals: Array.isArray(hist?.disposals) ? hist.disposals : [],
      });

      if (!maLoai && catList.length > 0) {
        setMaLoai(String(pick(catList[0], 'MaLoai', 'maloai') ?? ''));
      }
      if (!maNCC && suppList.length > 0) {
        setMaNCC(String(pick(suppList[0], 'MaNCC', 'mancc') ?? ''));
      }
    } catch (err) {
      setLoadError(err.message || 'Không thể tải dữ liệu kho hàng.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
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
      const hsdVal = String(pick(p, 'HSD', 'hsd') ?? '');
      const rawDays = pick(p, 'SoNgayConLai', 'songayconlai');
      const nhomBaoQuan = String(pick(p, 'NhomBaoQuan', 'nhombaoquan') ?? '');
      const storageGroup = classifyStorageGroup(nhomBaoQuan);
      return {
        MaSP: String(pick(p, 'MaSP', 'masp') ?? ''),
        TenSP: String(pick(p, 'TenSP', 'tensp') ?? ''),
        HSD: hsdVal,
        SoNgayConLai: computeRemainingDays(hsdVal, rawDays),
        GiaNhap: Number(pick(p, 'GiaNhap', 'gianhap') ?? 0),
        GiaBan: Number(pick(p, 'GiaBan', 'giaban') ?? 0),
        DonVi: String(pick(p, 'DonVi', 'donvi') ?? ''),
        SoLuongTonKho: Number(pick(p, 'SoLuongTonKho', 'soluongtonkho') ?? 0),
        MaLoai: String(pick(p, 'MaLoai', 'maloai') ?? ''),
        MaNCC: String(pick(p, 'MaNCC', 'mancc') ?? ''),
        TenLoai: String(pick(p, 'TenLoai', 'tenloai') ?? ''),
        NhomBaoQuan: nhomBaoQuan,
        TenNCC: String(pick(p, 'TenNCC', 'tenncc') ?? ''),
        StorageId: storageGroup.id,
        StorageTitle: storageGroup.shortTitle,
      };
    });
  }, [products]);

  const thresholdNum = Math.max(0, Number(lowStockThreshold) || 0);
  const expiredList = normalized.filter((sp) => sp.SoNgayConLai < 0);
  const nearDateList = normalized.filter((sp) => sp.SoNgayConLai >= 0 && sp.SoNgayConLai <= 3);
  const lowStockList = normalized.filter((sp) => sp.SoLuongTonKho <= thresholdNum);

  // Dữ liệu Cấp 1 (Nhóm điều kiện bảo quản)
  const level1StorageCards = useMemo(() => {
    return STORAGE_GROUPS.map((g) => {
      const items = normalized.filter((sp) => sp.StorageId === g.id);
      const totalStock = items.reduce((s, sp) => s + sp.SoLuongTonKho, 0);
      const totalValue = items.reduce((s, sp) => s + sp.SoLuongTonKho * sp.GiaNhap, 0);
      const expiredCount = items.filter((sp) => sp.SoNgayConLai < 0).length;
      const nearCount = items.filter((sp) => sp.SoNgayConLai >= 0 && sp.SoNgayConLai <= 3).length;
      return { ...g, items, totalStock, totalValue, expiredCount, nearCount };
    });
  }, [normalized]);

  const activeStorageGroup = level1StorageCards.find((g) => g.id === selectedStorageId) || null;

  // Dữ liệu Cấp 2 (Loại sản phẩm & Nhà cung cấp trong nhóm bảo quản đang chọn)
  const level2CategoryCards = useMemo(() => {
    if (!activeStorageGroup) return [];
    const map = {};
    activeStorageGroup.items.forEach((sp) => {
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
      if (sp.SoNgayConLai < 0) map[key].expiredCount += 1;
      else if (sp.SoNgayConLai <= 3) map[key].nearCount += 1;
    });
    return Object.values(map).sort((a, b) => a.tenLoai.localeCompare(b.tenLoai, 'vi'));
  }, [activeStorageGroup]);

  const activeCategoryObj = level2CategoryCards.find((c) => c.key === selectedCategoryKey) || null;

  // Dữ liệu Cấp 3 (Danh sách sản phẩm thuộc Cấp 2 HOẶC đang lọc cảnh báo / tìm kiếm)
  const isSearchMode = Boolean(searchText.trim());
  const showLevel3 = Boolean(activeCategoryObj || alertFilterMode || isSearchMode);

  const level3Products = useMemo(() => {
    if (!showLevel3) return [];
    return normalized
      .filter((sp) => {
        if (alertFilterMode === 'EXPIRED' && sp.SoNgayConLai >= 0) return false;
        if (alertFilterMode === 'NEAR_DATE' && (sp.SoNgayConLai < 0 || sp.SoNgayConLai > 3)) return false;
        if (alertFilterMode === 'LOW_STOCK' && sp.SoLuongTonKho > thresholdNum) return false;
        if (activeStorageGroup && sp.StorageId !== activeStorageGroup.id) return false;
        if (activeCategoryObj && (sp.TenLoai || sp.MaLoai || 'Khác') !== activeCategoryObj.key) return false;
        if (isSearchMode) {
          return matchesAccentInsensitive(
            `${sp.MaSP} ${sp.TenSP} ${sp.TenLoai} ${sp.NhomBaoQuan} ${sp.TenNCC}`,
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
    showLevel3,
    normalized,
    alertFilterMode,
    thresholdNum,
    activeStorageGroup,
    activeCategoryObj,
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
    if (categories.length > 0) setMaLoai(String(pick(categories[0], 'MaLoai', 'maloai') ?? ''));
    if (suppliers.length > 0) setMaNCC(String(pick(suppliers[0], 'MaNCC', 'mancc') ?? ''));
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

    setImportMaNCC(sp.MaNCC || String(pick(suppliers[0], 'MaNCC', 'mancc') ?? ''));
    setImportGia(String(sp.GiaNhap || 10000));
    setImportSL('10');
    setImportHSD('');
    setImportTrangThai('Đã đạt');

    setDisposeSL('1');
    setDisposeLyDo(sp.SoNgayConLai < 0 ? 'Đã hết hạn sử dụng' : 'Hư hỏng / cận date');
    setDisposeHinhThuc('Tiêu hủy tại chỗ');
  };

  const handleSaveProduct = async (e, isEditMode) => {
    e.preventDefault();
    if (!isManager) {
      alert('Chỉ Cửa hàng trưởng mới có quyền thêm hoặc cập nhật sản phẩm.');
      return;
    }
    const payload = {
      MaSP: maSP.trim(),
      TenSP: tenSP.trim(),
      MaLoai: maLoai,
      MaNCC: maNCC,
      HSD: hsd,
      GiaNhap: Number(giaNhap),
      GiaBan: Number(giaBan),
      DonVi: donVi.trim() || 'Gói',
      SoLuongTonKho: Number(tonKho),
    };

    if (!payload.MaSP || !payload.TenSP) {
      alert('Vui lòng nhập đầy đủ mã và tên sản phẩm!');
      return;
    }
    if (payload.GiaNhap < 0 || payload.SoLuongTonKho < 0) {
      alert('Giá nhập và số lượng tồn kho không được âm!');
      return;
    }
    if (payload.GiaBan <= 0) {
      alert('Giá bán phải lớn hơn 0đ!');
      return;
    }
    if (payload.GiaBan < payload.GiaNhap) {
      alert('Giá bán không được nhỏ hơn giá nhập!');
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    if (!isEditMode && payload.HSD < todayIso) {
      alert('Hạn sử dụng của sản phẩm mới không được nằm trong quá khứ!');
      return;
    }

    setSavingProduct(true);
    try {
      if (isEditMode) {
        await updateProductApi(activeProduct.MaSP, payload);
        alert(`Đã cập nhật sản phẩm ${activeProduct.MaSP}!`);
        setActiveProduct(null);
      } else {
        await createProductApi(payload);
        alert(`Đã thêm sản phẩm ${payload.MaSP}!`);
        setShowCreateModal(false);
      }
      await loadAll();
    } catch (err) {
      alert('Lỗi lưu sản phẩm: ' + err.message);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (sp) => {
    if (!isManager) {
      alert('Chỉ Cửa hàng trưởng mới có quyền xóa sản phẩm.');
      return;
    }
    if (!window.confirm(`Bạn chắc chắn muốn xóa sản phẩm ${sp.MaSP} - ${sp.TenSP}?`)) return;
    try {
      const res = await deleteProductApi(sp.MaSP);
      alert(res.message || `Đã xóa sản phẩm ${sp.MaSP}!`);
      setActiveProduct(null);
      await loadAll();
    } catch (err) {
      alert('Không thể xóa sản phẩm: ' + err.message);
    }
  };

  const handleImportForProduct = async (e) => {
    e.preventDefault();
    if (!activeProduct || importing) return;
    if (!isManager) {
      alert('Chỉ Cửa hàng trưởng mới có quyền lập phiếu nhập kho.');
      return;
    }
    const qty = Number(importSL);
    const price = Number(importGia);
    if (!importMaNCC || !Number.isFinite(qty) || qty <= 0) {
      alert('Vui lòng chọn nhà cung cấp và số lượng nhập lớn hơn 0!');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      alert('Đơn giá nhập không hợp lệ!');
      return;
    }
    if (importTrangThai !== 'Lỗi đổi trả' && price > activeProduct.GiaBan) {
      alert(
        `Đơn giá nhập (${price.toLocaleString()}đ) không được lớn hơn giá bán hiện tại (${activeProduct.GiaBan.toLocaleString()}đ).`
      );
      return;
    }
    setImporting(true);
    try {
      const res = await importWarehouseApi({
        MaNCC: importMaNCC,
        MaSP: activeProduct.MaSP,
        SoLuongNhap: qty,
        DonGiaNhap: price,
        TrangThaiKiemTra: importTrangThai,
        HSD: importHSD || null,
      });
      alert(res.message || 'Lập phiếu nhập kho thành công!');
      setActiveProduct(null);
      await loadAll();
    } catch (err) {
      alert('Lỗi nhập kho: ' + err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleDisposeForProduct = async (e) => {
    e.preventDefault();
    if (!activeProduct || disposing) return;
    if (!isManager) {
      alert('Chỉ Cửa hàng trưởng mới có quyền lập phiếu xuất hủy.');
      return;
    }
    const qty = Number(disposeSL);
    if (!Number.isFinite(qty) || qty <= 0) {
      alert('Số lượng xuất hủy phải lớn hơn 0!');
      return;
    }
    if (qty > activeProduct.SoLuongTonKho) {
      alert(`Số lượng hủy (${qty}) không thể lớn hơn tồn kho hiện tại (${activeProduct.SoLuongTonKho})!`);
      return;
    }
    setDisposing(true);
    try {
      const res = await disposeWarehouseApi({
        MaSP: activeProduct.MaSP,
        SoLuongHuy: qty,
        LyDoHuy: disposeLyDo,
        HinhThucXuLy: disposeHinhThuc,
      });
      alert(res.message || 'Lập phiếu xuất hủy thành công!');
      setActiveProduct(null);
      await loadAll();
    } catch (err) {
      alert('Lỗi xuất hủy: ' + err.message);
    } finally {
      setDisposing(false);
    }
  };

  const breadcrumbItems = [
    {
      label: 'Tất cả nhóm bảo quản',
      onClick: () => {
        setSelectedStorageId('');
        setSelectedCategoryKey('');
        setAlertFilterMode('');
        setSearchText('');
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
  } else if (alertFilterMode) {
    const labelMap = {
      EXPIRED: 'Cảnh báo: Đã quá hạn',
      NEAR_DATE: 'Cảnh báo: Cận date (0–3 ngày)',
      LOW_STOCK: `Cảnh báo: Sắp hết tồn kho (≤ ${thresholdNum})`,
    };
    breadcrumbItems.push({ label: labelMap[alertFilterMode] });
  } else if (isSearchMode) {
    breadcrumbItems.push({ label: `Tìm kiếm: "${searchText}"` });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <style>{`
        .wh-kpi-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 12px;
        }
        .wh-tier-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
          gap: 12px;
        }
        .wh-tier-card {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 10px;
          padding: 16px;
          text-align: left;
          cursor: pointer;
          transition: border-color 0.15s, box-shadow 0.15s;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 10px;
        }
        .wh-tier-card:hover {
          border-color: #D32F2F;
          box-shadow: 0 4px 12px rgba(211, 47, 47, 0.1);
        }
        .wh-alert-card {
          cursor: pointer;
          transition: transform 0.12s, border-color 0.12s;
        }
        .wh-alert-card:hover {
          border-color: #D32F2F;
        }
        @media (max-width: 768px) {
          .wh-kpi-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {loadError && (
        <div className="alert-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn-outline" onClick={loadAll}>
            Thử tải lại
          </button>
        </div>
      )}

      {/* 3 THẺ CẢNH BÁO NHANH Ở TRÊN */}
      <div className="wh-kpi-grid">
        <div
          className="card wh-alert-card"
          style={{ borderLeft: '4px solid #b91c1c', background: alertFilterMode === 'EXPIRED' ? '#fef2f2' : '#fff' }}
          onClick={() => {
            setSelectedStorageId('');
            setSelectedCategoryKey('');
            setAlertFilterMode((m) => (m === 'EXPIRED' ? '' : 'EXPIRED'));
          }}
        >
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>ĐÃ QUÁ HẠN (&lt; 0 NGÀY)</div>
          <div style={{ fontSize: '26px', fontWeight: 700, color: '#b91c1c', marginTop: '4px' }}>
            {expiredList.length} SP
          </div>
          <div style={{ fontSize: '12px', color: '#b91c1c', marginTop: '4px' }}>
            Bấm để xem &amp; lập phiếu xuất hủy →
          </div>
        </div>

        <div
          className="card wh-alert-card"
          style={{ borderLeft: '4px solid #d97706', background: alertFilterMode === 'NEAR_DATE' ? '#fffbeb' : '#fff' }}
          onClick={() => {
            setSelectedStorageId('');
            setSelectedCategoryKey('');
            setAlertFilterMode((m) => (m === 'NEAR_DATE' ? '' : 'NEAR_DATE'));
          }}
        >
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>CẬN DATE (0–3 NGÀY)</div>
          <div style={{ fontSize: '26px', fontWeight: 700, color: '#d97706', marginTop: '4px' }}>
            {nearDateList.length} SP
          </div>
          <div style={{ fontSize: '12px', color: '#b45309', marginTop: '4px' }}>
            Bấm để kiểm tra lô cần đẩy nhanh →
          </div>
        </div>

        <div
          className="card wh-alert-card"
          style={{ borderLeft: '4px solid #15803d', background: alertFilterMode === 'LOW_STOCK' ? '#f0fdf4' : '#fff' }}
          onClick={() => {
            setSelectedStorageId('');
            setSelectedCategoryKey('');
            setAlertFilterMode((m) => (m === 'LOW_STOCK' ? '' : 'LOW_STOCK'));
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>
              SẮP HẾT TỒN KHO (&le; {thresholdNum})
            </span>
            <input
              aria-label="Ngưỡng tồn kho"
              type="number"
              min="0"
              value={lowStockThreshold}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              style={{ width: '64px', padding: '3px 6px', fontSize: '12.5px' }}
            />
          </div>
          <div style={{ fontSize: '26px', fontWeight: 700, color: '#15803d', marginTop: '4px' }}>
            {lowStockList.length} SP
          </div>
          <div style={{ fontSize: '12px', color: '#15803d', marginTop: '4px' }}>
            Bấm để xem &amp; nhập thêm hàng →
          </div>
        </div>
      </div>

      {/* KHỐI ĐIỀU HƯỚNG KHO 3 TẦNG */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '12px',
          }}
        >
          <h3 style={{ color: '#D32F2F' }}>QUẢN LÝ KHO &amp; HẠN SỬ DỤNG</h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm mã, tên SP, loại, NCC..."
              style={{ minWidth: '200px' }}
            />
            <button type="button" className="btn-outline" onClick={() => setShowHistoryModal(true)}>
              Nhật ký Nhập / Hủy ({history.imports.length + history.disposals.length})
            </button>
            {isManager && (
              <button type="button" className="btn-red" onClick={openCreateModal}>
                + Thêm sản phẩm mới
              </button>
            )}
          </div>
        </div>

        <div className="wm-query-chips" style={{ marginBottom: '10px', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280', marginRight: '2px' }}>
            Truy vấn nhanh:
          </span>
          <button
            type="button"
            className={`wm-query-chip ${alertFilterMode === 'EXPIRED' ? 'active' : ''}`}
            onClick={() => {
              setSelectedStorageId('');
              setSelectedCategoryKey('');
              setAlertFilterMode('EXPIRED');
            }}
          >
            Quá hạn cần hủy ({expiredList.length})
          </button>
          <button
            type="button"
            className={`wm-query-chip ${alertFilterMode === 'NEAR_DATE' ? 'active' : ''}`}
            onClick={() => {
              setSelectedStorageId('');
              setSelectedCategoryKey('');
              setAlertFilterMode('NEAR_DATE');
            }}
          >
            Cận date 0–3 ngày ({nearDateList.length})
          </button>
          <button
            type="button"
            className={`wm-query-chip ${alertFilterMode === 'LOW_STOCK' ? 'active' : ''}`}
            onClick={() => {
              setSelectedStorageId('');
              setSelectedCategoryKey('');
              setAlertFilterMode('LOW_STOCK');
            }}
          >
            Sắp hết tồn kho ({lowStockList.length})
          </button>
          <button
            type="button"
            className={`wm-query-chip ${selectedStorageId === 'COOL' && !selectedCategoryKey ? 'active' : ''}`}
            onClick={() => {
              setAlertFilterMode('');
              setSelectedStorageId('COOL');
              setSelectedCategoryKey('');
            }}
          >
            Hàng Mát
          </button>
        </div>

        <BreadcrumbBar
          items={breadcrumbItems}
          onBack={() => {
            if (isSearchMode) {
              setSearchText('');
            } else if (alertFilterMode) {
              setAlertFilterMode('');
            } else if (selectedCategoryKey) {
              setSelectedCategoryKey('');
            } else if (selectedStorageId) {
              setSelectedStorageId('');
            }
          }}
        />

        {loading && normalized.length === 0 ? (
          <div style={{ padding: '24px 12px', textAlign: 'center', color: '#6B7280' }}>
            Đang tải dữ liệu kho hàng...
          </div>
        ) : !showLevel3 && !activeStorageGroup ? (
          <div>
            <SectionHeader
              title="Nhóm điều kiện bảo quản"
              description="Chọn nhóm bảo quản để xem các loại sản phẩm và nhà cung cấp tương ứng"
              badge={`${level1StorageCards.length} nhóm kho`}
            />
            <div className="wh-tier-grid">
              {level1StorageCards.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="wh-tier-card"
                  style={{ borderTop: `4px solid ${g.accent}` }}
                  onClick={() => {
                    setSelectedStorageId(g.id);
                    setSelectedCategoryKey('');
                    setAlertFilterMode('');
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <span style={{ fontSize: '24px' }}>{g.icon}</span>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: g.accent }}>Mở nhánh →</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '15.5px', color: '#111827' }}>{g.title}</div>
                  </div>
                  <div style={{ fontSize: '13px', color: '#4b5563', lineHeight: 1.7, borderTop: '1px solid #f3f4f6', paddingTop: '8px' }}>
                    <div>Số mặt hàng: <b>{g.items.length}</b> · Tổng tồn: <b>{g.totalStock.toLocaleString()}</b></div>
                    <div>Giá trị tồn (vốn): <b>{g.totalValue.toLocaleString()}đ</b></div>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '2px' }}>
                      {g.expiredCount > 0 && <span style={{ color: '#b91c1c' }}>Quá hạn: <b>{g.expiredCount}</b></span>}
                      {g.nearCount > 0 && <span style={{ color: '#d97706' }}>Cận date: <b>{g.nearCount}</b></span>}
                      {g.expiredCount === 0 && g.nearCount === 0 && <span style={{ color: '#15803d' }}>Trạng thái HSD tốt</span>}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : !showLevel3 && activeStorageGroup ? (
          <div>
            <SectionHeader
              title={`Loại sản phẩm thuộc "${activeStorageGroup.shortTitle}"`}
              description="Chọn loại hàng để xem danh sách sản phẩm và thao tác nhập/hủy"
              badge={`${level2CategoryCards.length} loại hàng`}
            />
            {level2CategoryCards.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#6b7280' }}>
                Chưa có sản phẩm nào trong nhóm bảo quản này.
              </div>
            ) : (
              <div className="wh-tier-grid">
                {level2CategoryCards.map((cat) => {
                  const visual = getCategoryVisual(cat.tenLoai, activeStorageGroup.shortTitle);
                  const suppNames = Array.from(cat.suppliers);
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      className="wh-tier-card"
                      onClick={() => setSelectedCategoryKey(cat.key)}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span style={{ fontSize: '20px' }}>{visual.icon}</span>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#D32F2F' }}>Xem DS →</span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '15px', color: '#111827', marginBottom: '4px' }}>
                          {cat.tenLoai}
                        </div>
                        <div style={{ fontSize: '12px', color: '#6b7280' }}>
                          NCC: {suppNames.length > 0 ? suppNames.join(', ') : '-'}
                        </div>
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#4b5563', borderTop: '1px solid #f3f4f6', paddingTop: '8px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <span>Mặt hàng: <b>{cat.items.length}</b></span>
                        <span>Tổng tồn: <b>{cat.totalStock.toLocaleString()}</b></span>
                        {cat.expiredCount > 0 && <span style={{ color: '#b91c1c' }}>Quá hạn: <b>{cat.expiredCount}</b></span>}
                        {cat.nearCount > 0 && <span style={{ color: '#d97706' }}>Cận date: <b>{cat.nearCount}</b></span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
              <SectionHeader
                title={activeCategoryObj ? activeCategoryObj.tenLoai : 'Danh sách sản phẩm phù hợp'}
                description="Bấm vào từng dòng để xem hồ sơ chi tiết, sửa thông tin, lập phiếu nhập hoặc xuất hủy"
                badge={`${level3Products.length} mặt hàng`}
              />
              <select aria-label="Sắp xếp" value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={{ fontSize: '13px' }}>
                <option value="CODE_ASC">Sắp xếp: Mã SP (Mặc định)</option>
                <option value="HSD_ASC">HSD gần nhất (FEFO)</option>
                <option value="STOCK_ASC">Tồn kho tăng dần</option>
                <option value="STOCK_DESC">Tồn kho giảm dần</option>
                <option value="PRICE_ASC">Giá bán tăng dần</option>
                <option value="PRICE_DESC">Giá bán giảm dần</option>
              </select>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mã SP</th>
                    <th>Tên sản phẩm</th>
                    {(alertFilterMode || isSearchMode) && <th>Phân loại kho</th>}
                    <th>Giá nhập / Bán</th>
                    <th>Tồn kho</th>
                    <th>Còn (ngày) &amp; Trạng thái HSD</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {level3Products.length === 0 ? (
                    <tr>
                      <td colSpan={alertFilterMode || isSearchMode ? 7 : 6} style={{ textAlign: 'center', color: '#6b7280' }}>
                        Không có sản phẩm nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    level3Products.map((sp) => {
                      const isExpired = sp.SoNgayConLai < 0;
                      const isNearDate = !isExpired && sp.SoNgayConLai <= 3;
                      return (
                        <tr
                          key={sp.MaSP}
                          className={isNearDate ? 'row-warning' : undefined}
                          style={{ cursor: 'pointer', ...(isExpired ? { backgroundColor: '#fef2f2' } : {}) }}
                          onClick={() => openProductPanel(sp, 'PROFILE')}
                        >
                          <td><b>{sp.MaSP}</b></td>
                          <td><b>{sp.TenSP}</b></td>
                          {(alertFilterMode || isSearchMode) && (
                            <td style={{ fontSize: '12px', color: '#4b5563' }}>
                              {sp.StorageTitle} › <b>{sp.TenLoai}</b>
                            </td>
                          )}
                          <td>
                            <span style={{ color: '#6b7280', fontSize: '12px' }}>{sp.GiaNhap.toLocaleString()}đ</span>
                            {' / '}
                            <b style={{ color: '#D32F2F' }}>{sp.GiaBan.toLocaleString()}đ</b>
                          </td>
                          <td><b>{sp.SoLuongTonKho}</b> {sp.DonVi}</td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <b>{sp.SoNgayConLai} ngày</b>
                              {isExpired ? (
                                <span className="badge-danger">Quá hạn</span>
                              ) : isNearDate ? (
                                <span className="badge-warning">Cận date</span>
                              ) : (
                                <span className="badge-ok">An toàn</span>
                              )}
                            </div>
                            <div style={{ fontSize: '11.5px', color: '#6b7280' }}>HSD: {formatDateVN(sp.HSD)}</div>
                          </td>
                          <td onClick={(e) => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              className="btn-outline"
                              style={{ padding: '4px 10px', fontSize: '12px' }}
                              onClick={() => openProductPanel(sp, 'PROFILE')}
                            >
                              Chi tiết / Xử lý
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* PANEL CHI TIẾT SẢN PHẨM CẤP 3 (HỒ SƠ + SỬA + NHẬP KHO + XUẤT HỦY) */}
      {activeProduct && (
        <DetailModal
          title={`${activeProduct.MaSP} — ${activeProduct.TenSP}`}
          subtitle={`${activeProduct.StorageTitle} / ${activeProduct.TenLoai}`}
          width="660px"
          onClose={() => setActiveProduct(null)}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <button
              type="button"
              className={panelTab === 'PROFILE' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 12px', fontSize: '13px' }}
              onClick={() => setPanelTab('PROFILE')}
            >
              Thông tin &amp; Sửa SP
            </button>
            {isManager && (
              <>
                <button
                  type="button"
                  className={panelTab === 'IMPORT' ? 'btn-red' : 'btn-outline'}
                  style={{ padding: '6px 12px', fontSize: '13px' }}
                  onClick={() => setPanelTab('IMPORT')}
                >
                  Lập Phiếu nhập kho
                </button>
                <button
                  type="button"
                  className={panelTab === 'DISPOSE' ? 'btn-red' : 'btn-outline'}
                  style={{ padding: '6px 12px', fontSize: '13px' }}
                  onClick={() => setPanelTab('DISPOSE')}
                >
                  Lập Phiếu xuất hủy
                </button>
              </>
            )}
          </div>

          {panelTab === 'PROFILE' && (
            <div>
              {(() => {
                const loiNhuan = activeProduct.GiaBan - activeProduct.GiaNhap;
                const bienLN =
                  activeProduct.GiaBan > 0 ? Math.round((loiNhuan / activeProduct.GiaBan) * 100) : 0;
                return (
                  <div
                    style={{
                      background: '#f9fafb',
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px',
                      padding: '12px',
                      fontSize: '13.5px',
                      lineHeight: 1.7,
                      marginBottom: '14px',
                    }}
                  >
                    <div>Nhà cung cấp: <b>{activeProduct.TenNCC}</b> ({activeProduct.MaNCC})</div>
                    <div>
                      Giá nhập: <b>{activeProduct.GiaNhap.toLocaleString()}đ</b> · Giá bán:{' '}
                      <b style={{ color: '#D32F2F' }}>{activeProduct.GiaBan.toLocaleString()}đ</b> · Biên lợi nhuận:{' '}
                      <b style={{ color: '#15803d' }}>
                        +{loiNhuan.toLocaleString()}đ ({bienLN}%)
                      </b>
                    </div>
                    <div>
                      Tồn kho: <b>{activeProduct.SoLuongTonKho} {activeProduct.DonVi}</b> · HSD:{' '}
                      <b>{formatDateVN(activeProduct.HSD)}</b> ({activeProduct.SoNgayConLai} ngày)
                    </div>
                  </div>
                );
              })()}

              {isManager ? (
                <form
                  onSubmit={(e) => handleSaveProduct(e, true)}
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '10px' }}
                >
                  <div>
                    <label htmlFor="edit-tensp">Tên sản phẩm</label>
                    <input id="edit-tensp" value={tenSP} onChange={(e) => setTenSP(e.target.value)} required style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label htmlFor="edit-maloai">Loại / Bảo quản</label>
                    <select id="edit-maloai" value={maLoai} onChange={(e) => setMaLoai(e.target.value)} style={{ width: '100%' }}>
                      {categories.map((c) => {
                        const code = String(pick(c, 'MaLoai', 'maloai') ?? '');
                        return (
                          <option key={code} value={code}>
                            {code} - {pick(c, 'TenLoai', 'tenloai')} ({pick(c, 'NhomBaoQuan', 'nhombaoquan')})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="edit-mancc">Nhà cung cấp</label>
                    <select id="edit-mancc" value={maNCC} onChange={(e) => setMaNCC(e.target.value)} style={{ width: '100%' }}>
                      {suppliers.map((s) => {
                        const code = String(pick(s, 'MaNCC', 'mancc') ?? '');
                        return (
                          <option key={code} value={code}>
                            {code} - {pick(s, 'TenNCC', 'tenncc')}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="edit-gianhap">Giá nhập (đ)</label>
                    <input id="edit-gianhap" type="number" min="0" value={giaNhap} onChange={(e) => setGiaNhap(e.target.value)} required style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label htmlFor="edit-giaban">Giá bán (đ)</label>
                    <input id="edit-giaban" type="number" min="0" value={giaBan} onChange={(e) => setGiaBan(e.target.value)} required style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label htmlFor="edit-donvi">Đơn vị tính</label>
                    <input id="edit-donvi" value={donVi} onChange={(e) => setDonVi(e.target.value)} required style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label htmlFor="edit-tonkho">Số lượng tồn</label>
                    <input id="edit-tonkho" type="number" min="0" value={tonKho} onChange={(e) => setTonKho(e.target.value)} required style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label htmlFor="edit-hsd">Hạn sử dụng</label>
                    <input id="edit-hsd" type="date" value={hsd} onChange={(e) => setHsd(e.target.value)} required style={{ width: '100%' }} />
                  </div>
                  <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginTop: '6px' }}>
                    <button type="submit" className="btn-red" disabled={savingProduct}>
                      {savingProduct ? 'Đang lưu...' : 'Lưu cập nhật'}
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ borderColor: '#991b1b', color: '#991b1b' }}
                      onClick={() => handleDeleteProduct(activeProduct)}
                    >
                      Xóa sản phẩm
                    </button>
                  </div>
                </form>
              ) : (
                <p style={{ fontSize: '13.5px', color: '#6b7280' }}>
                  Tài khoản Thu ngân chỉ có quyền xem thông tin tồn kho. Chỉnh sửa/nhập/hủy hàng dành cho Cửa hàng trưởng.
                </p>
              )}
            </div>
          )}

          {panelTab === 'IMPORT' && isManager && (
            <form onSubmit={handleImportForProduct} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label htmlFor="p-imp-ncc">Nhà cung cấp</label>
                <select id="p-imp-ncc" value={importMaNCC} onChange={(e) => setImportMaNCC(e.target.value)} style={{ width: '100%' }}>
                  {suppliers.map((s) => (
                    <option key={pick(s, 'MaNCC', 'mancc')} value={pick(s, 'MaNCC', 'mancc')}>
                      {pick(s, 'MaNCC', 'mancc')} - {pick(s, 'TenNCC', 'tenncc')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="p-imp-sl">Số lượng nhập</label>
                <input id="p-imp-sl" type="number" min="1" required value={importSL} onChange={(e) => setImportSL(e.target.value)} style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="p-imp-gia">Đơn giá nhập (đ)</label>
                <input id="p-imp-gia" type="number" min="0" required value={importGia} onChange={(e) => setImportGia(e.target.value)} style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="p-imp-hsd">Hạn sử dụng lô nhập (tùy chọn)</label>
                <input id="p-imp-hsd" type="date" value={importHSD} onChange={(e) => setImportHSD(e.target.value)} style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="p-imp-status">Trạng thái kiểm tra</label>
                <select id="p-imp-status" value={importTrangThai} onChange={(e) => setImportTrangThai(e.target.value)} style={{ width: '100%' }}>
                  <option value="Đã đạt">Đã đạt</option>
                  <option value="Lỗi đổi trả">Lỗi đổi trả</option>
                  <option value="Ghi nợ">Ghi nợ</option>
                </select>
                {importTrangThai === 'Lỗi đổi trả' && (
                  <div style={{ fontSize: '12px', color: '#b91c1c', marginTop: '4px' }}>
                    Phiếu &ldquo;Lỗi đổi trả&rdquo; chỉ lưu chứng từ, không cộng vào tồn kho bán hàng.
                  </div>
                )}
              </div>
              <button type="submit" className="btn-red" disabled={importing}>
                {importing ? 'Đang nhập...' : 'Xác nhận nhập kho'}
              </button>
            </form>
          )}

          {panelTab === 'DISPOSE' && isManager && (
            <form onSubmit={handleDisposeForProduct} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontSize: '13.5px', color: '#374151' }}>
                Tồn kho khả dụng hiện tại: <b>{activeProduct.SoLuongTonKho} {activeProduct.DonVi}</b>
              </div>
              <div>
                <label htmlFor="p-disp-sl">Số lượng hủy</label>
                <input id="p-disp-sl" type="number" min="1" required value={disposeSL} onChange={(e) => setDisposeSL(e.target.value)} style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="p-disp-reason">Lý do hủy</label>
                <input id="p-disp-reason" required value={disposeLyDo} onChange={(e) => setDisposeLyDo(e.target.value)} style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="p-disp-method">Hình thức xử lý</label>
                <select id="p-disp-method" value={disposeHinhThuc} onChange={(e) => setDisposeHinhThuc(e.target.value)} style={{ width: '100%' }}>
                  <option value="Tiêu hủy tại chỗ">Tiêu hủy tại chỗ</option>
                  <option value="Trả về nhà cung cấp">Trả về nhà cung cấp</option>
                </select>
              </div>
              <button type="submit" className="btn-red" disabled={disposing}>
                {disposing ? 'Đang xử lý...' : 'Xác nhận xuất hủy'}
              </button>
            </form>
          )}
        </DetailModal>
      )}

      {/* MODAL THÊM SẢN PHẨM MỚI */}
      {showCreateModal && isManager && (
        <DetailModal title="THÊM SẢN PHẨM MỚI VÀO KHO" width="640px" onClose={() => setShowCreateModal(false)}>
          <form
            onSubmit={(e) => handleSaveProduct(e, false)}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '10px' }}
          >
            <div>
              <label htmlFor="new-masp">Mã SP</label>
              <input id="new-masp" value={maSP} onChange={(e) => setMaSP(e.target.value)} placeholder="VD: SP13" required style={{ width: '100%' }} />
            </div>
            <div>
              <label htmlFor="new-tensp">Tên sản phẩm</label>
              <input id="new-tensp" value={tenSP} onChange={(e) => setTenSP(e.target.value)} placeholder="Tên sản phẩm..." required style={{ width: '100%' }} />
            </div>
            <div>
              <label htmlFor="new-maloai">Loại / Bảo quản</label>
              <select id="new-maloai" value={maLoai} onChange={(e) => setMaLoai(e.target.value)} required style={{ width: '100%' }}>
                {categories.map((c) => {
                  const code = String(pick(c, 'MaLoai', 'maloai') ?? '');
                  return (
                    <option key={code} value={code}>
                      {code} - {pick(c, 'TenLoai', 'tenloai')} ({pick(c, 'NhomBaoQuan', 'nhombaoquan')})
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label htmlFor="new-mancc">Nhà cung cấp</label>
              <select id="new-mancc" value={maNCC} onChange={(e) => setMaNCC(e.target.value)} required style={{ width: '100%' }}>
                {suppliers.map((s) => {
                  const code = String(pick(s, 'MaNCC', 'mancc') ?? '');
                  return (
                    <option key={code} value={code}>
                      {code} - {pick(s, 'TenNCC', 'tenncc')}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label htmlFor="new-gianhap">Giá nhập (đ)</label>
              <input id="new-gianhap" type="number" min="0" value={giaNhap} onChange={(e) => setGiaNhap(e.target.value)} required style={{ width: '100%' }} />
            </div>
            <div>
              <label htmlFor="new-giaban">Giá bán (đ)</label>
              <input id="new-giaban" type="number" min="0" value={giaBan} onChange={(e) => setGiaBan(e.target.value)} required style={{ width: '100%' }} />
            </div>
            <div>
              <label htmlFor="new-donvi">Đơn vị tính</label>
              <input id="new-donvi" value={donVi} onChange={(e) => setDonVi(e.target.value)} required style={{ width: '100%' }} />
            </div>
            <div>
              <label htmlFor="new-tonkho">Số lượng tồn ban đầu</label>
              <input id="new-tonkho" type="number" min="0" value={tonKho} onChange={(e) => setTonKho(e.target.value)} required style={{ width: '100%' }} />
            </div>
            <div>
              <label htmlFor="new-hsd">Hạn sử dụng</label>
              <input id="new-hsd" type="date" value={hsd} onChange={(e) => setHsd(e.target.value)} required style={{ width: '100%' }} />
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowCreateModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={savingProduct}>
                {savingProduct ? 'Đang lưu...' : 'Thêm sản phẩm'}
              </button>
            </div>
          </form>
        </DetailModal>
      )}

      {/* MODAL NHẬT KÝ NHẬP KHO & XUẤT HỦY */}
      {showHistoryModal && (
        <DetailModal title="NHẬT KÝ NHẬP KHO & XUẤT HỦY" width="760px" onClose={() => setShowHistoryModal(false)}>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <button
              type="button"
              className={historyTab === 'imports' ? 'btn-red' : 'btn-outline'}
              onClick={() => setHistoryTab('imports')}
            >
              Phiếu nhập ({history.imports.length})
            </button>
            <button
              type="button"
              className={historyTab === 'disposals' ? 'btn-red' : 'btn-outline'}
              onClick={() => setHistoryTab('disposals')}
            >
              Phiếu xuất hủy ({history.disposals.length})
            </button>
          </div>
          <div className="table-wrap">
            {historyTab === 'imports' ? (
              <table>
                <thead>
                  <tr>
                    <th>Mã phiếu</th>
                    <th>Ngày giao</th>
                    <th>Sản phẩm</th>
                    <th>NCC</th>
                    <th>SL</th>
                    <th>Đơn giá</th>
                    <th>Kiểm tra</th>
                  </tr>
                </thead>
                <tbody>
                  {history.imports.length === 0 ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có phiếu nhập kho.</td></tr>
                  ) : (
                    history.imports.map((row, idx) => (
                      <tr key={`${pick(row, 'MaPhieu', 'maphieu')}-${idx}`}>
                        <td><b>{pick(row, 'MaPhieu', 'maphieu')}</b></td>
                        <td>{formatDateVN(pick(row, 'NgayGiao', 'ngaygiao'))}</td>
                        <td>{pick(row, 'TenSP', 'tensp') || pick(row, 'MaSP', 'masp')}</td>
                        <td>{pick(row, 'TenNCC', 'tenncc') || pick(row, 'MaNCC', 'mancc')}</td>
                        <td><b>{Number(pick(row, 'SoLuongNhap', 'soluongnhap') ?? 0)}</b></td>
                        <td>{Number(pick(row, 'DonGiaNhap', 'dongianhap') ?? 0).toLocaleString()}đ</td>
                        <td>{pick(row, 'TrangThaiKiemTra', 'trangthaikiemtra')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Mã phiếu hủy</th>
                    <th>Ngày hủy</th>
                    <th>Sản phẩm</th>
                    <th>SL hủy</th>
                    <th>Lý do</th>
                    <th>Hình thức</th>
                  </tr>
                </thead>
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
    </div>
  );
}
