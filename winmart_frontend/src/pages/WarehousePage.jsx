import { useEffect, useState } from 'react';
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

const formatDateVN = (raw) => {
  if (!raw) return '-';
  const s = String(raw).slice(0, 10);
  const parts = s.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return s;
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

export default function WarehousePage({ user }) {
  const isManager = (user?.ChucVu || '').toLowerCase().includes('cửa hàng trưởng');

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [history, setHistory] = useState({ imports: [], disposals: [] });
  const [historyTab, setHistoryTab] = useState('imports');
  const [loadError, setLoadError] = useState('');

  // Bộ lọc & sắp xếp tồn kho
  const [filterMode, setFilterMode] = useState('ALL'); // ALL | NEAR_DATE | EXPIRED | LOW_STOCK
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [lowStockThreshold, setLowStockThreshold] = useState(20);
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('CODE_ASC'); // Mặc định theo Mã SP theo kịch bản
  const [pageSize, setPageSize] = useState(15);
  const [currentPage, setCurrentPage] = useState(1);

  // Form thêm / sửa sản phẩm
  const [editingMaSP, setEditingMaSP] = useState('');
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

  // Phiếu nhập / xuất hủy
  const [importMaSP, setImportMaSP] = useState('');
  const [importMaNCC, setImportMaNCC] = useState('');
  const [importSL, setImportSL] = useState('10');
  const [importGia, setImportGia] = useState('10000');
  const [importHSD, setImportHSD] = useState('');
  const [importTrangThai, setImportTrangThai] = useState('Đã đạt');
  const [importing, setImporting] = useState(false);

  const [disposeMaSP, setDisposeMaSP] = useState('');
  const [disposeSL, setDisposeSL] = useState('1');
  const [disposeLyDo, setDisposeLyDo] = useState('Hết hạn sử dụng');
  const [disposeHinhThuc, setDisposeHinhThuc] = useState('Tiêu hủy tại chỗ');
  const [disposing, setDisposing] = useState(false);

  const loadAll = async () => {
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
        setImportMaNCC(String(pick(suppList[0], 'MaNCC', 'mancc') ?? ''));
      }
      if (!importMaSP && prodList.length > 0) {
        setImportMaSP(String(pick(prodList[0], 'MaSP', 'masp') ?? ''));
      }
      if (!disposeMaSP && prodList.length > 0) {
        setDisposeMaSP(String(pick(prodList[0], 'MaSP', 'masp') ?? ''));
      }
    } catch (err) {
      setLoadError(err.message || 'Không thể tải dữ liệu kho hàng.');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const normalized = products.map((p) => {
    const hsdVal = String(pick(p, 'HSD', 'hsd') ?? '');
    const rawDays = pick(p, 'SoNgayConLai', 'songayconlai');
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
      NhomBaoQuan: String(pick(p, 'NhomBaoQuan', 'nhombaoquan') ?? ''),
      TenNCC: String(pick(p, 'TenNCC', 'tenncc') ?? ''),
    };
  });

  const thresholdNum = Math.max(0, Number(lowStockThreshold) || 0);
  const expiredList = normalized.filter((sp) => sp.SoNgayConLai < 0);
  const nearDateList = normalized.filter((sp) => sp.SoNgayConLai >= 0 && sp.SoNgayConLai <= 3);
  const lowStockList = normalized.filter((sp) => sp.SoLuongTonKho <= thresholdNum);
  const totalUnits = normalized.reduce((s, sp) => s + sp.SoLuongTonKho, 0);

  const displayedProducts = normalized
    .filter((sp) => {
      const matchFilter =
        filterMode === 'ALL' ||
        (filterMode === 'EXPIRED' && sp.SoNgayConLai < 0) ||
        (filterMode === 'NEAR_DATE' && sp.SoNgayConLai >= 0 && sp.SoNgayConLai <= 3) ||
        (filterMode === 'LOW_STOCK' && sp.SoLuongTonKho <= thresholdNum);

      const matchCat = categoryFilter === 'ALL' || sp.MaLoai === categoryFilter || sp.TenLoai === categoryFilter;

      const q = searchText.trim().toLowerCase();
      const matchSearch =
        !q ||
        sp.MaSP.toLowerCase().includes(q) ||
        sp.TenSP.toLowerCase().includes(q) ||
        sp.TenLoai.toLowerCase().includes(q) ||
        sp.NhomBaoQuan.toLowerCase().includes(q);

      return matchFilter && matchCat && matchSearch;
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

  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(displayedProducts.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts =
    pageSize === 0
      ? displayedProducts
      : displayedProducts.slice((safePage - 1) * pageSize, safePage * pageSize);

  const resetProductForm = () => {
    setEditingMaSP('');
    setMaSP('');
    setTenSP('');
    setGiaNhap('');
    setGiaBan('');
    setDonVi('Gói');
    setTonKho('0');
    setHsd('2027-06-30');
    if (categories.length > 0) {
      setMaLoai(String(pick(categories[0], 'MaLoai', 'maloai') ?? ''));
    }
    if (suppliers.length > 0) {
      setMaNCC(String(pick(suppliers[0], 'MaNCC', 'mancc') ?? ''));
    }
  };

  const startEditProduct = (sp) => {
    if (!isManager) {
      alert('Chỉ Cửa hàng trưởng mới có quyền chỉnh sửa thông tin sản phẩm.');
      return;
    }
    setEditingMaSP(sp.MaSP);
    setMaSP(sp.MaSP);
    setTenSP(sp.TenSP);
    setMaLoai(sp.MaLoai || String(pick(categories[0], 'MaLoai', 'maloai') ?? ''));
    setMaNCC(sp.MaNCC || String(pick(suppliers[0], 'MaNCC', 'mancc') ?? ''));
    setHsd(formatDateInput(sp.HSD));
    setGiaNhap(String(sp.GiaNhap));
    setGiaBan(String(sp.GiaBan));
    setDonVi(sp.DonVi || 'Gói');
    setTonKho(String(sp.SoLuongTonKho));
    setTimeout(() => {
      const formEl = document.getElementById('wh-product-form');
      if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleSaveProduct = async (e) => {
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
    if (!editingMaSP && payload.HSD < todayIso) {
      alert('Hạn sử dụng của sản phẩm mới không được nằm trong quá khứ!');
      return;
    }

    setSavingProduct(true);
    try {
      if (editingMaSP) {
        await updateProductApi(editingMaSP, payload);
        alert(`Đã cập nhật sản phẩm ${editingMaSP}!`);
      } else {
        await createProductApi(payload);
        alert(`Đã thêm sản phẩm ${payload.MaSP}!`);
      }
      resetProductForm();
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
    if (!window.confirm(`Bạn chắc chắn muốn xóa sản phẩm ${sp.MaSP} - ${sp.TenSP}?`)) {
      return;
    }
    try {
      const res = await deleteProductApi(sp.MaSP);
      alert(res.message || `Đã xóa sản phẩm ${sp.MaSP}!`);
      if (editingMaSP === sp.MaSP) resetProductForm();
      await loadAll();
    } catch (err) {
      alert('Không thể xóa sản phẩm: ' + err.message);
    }
  };

  const handleImport = async (e) => {
    e.preventDefault();
    if (importing) return;
    if (!isManager) {
      alert('Chỉ Cửa hàng trưởng mới có quyền lập phiếu nhập kho.');
      return;
    }
    const qty = Number(importSL);
    const price = Number(importGia);
    if (!importMaSP || !importMaNCC || !Number.isFinite(qty) || qty <= 0) {
      alert('Vui lòng chọn nhà cung cấp, sản phẩm và số lượng nhập lớn hơn 0!');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      alert('Đơn giá nhập không hợp lệ!');
      return;
    }
    const selectedProd = normalized.find((p) => p.MaSP === importMaSP);
    if (importTrangThai !== 'Lỗi đổi trả' && selectedProd && price > selectedProd.GiaBan) {
      alert(
        `Đơn giá nhập (${price.toLocaleString()}đ) không được lớn hơn giá bán hiện tại (${selectedProd.GiaBan.toLocaleString()}đ). Hãy cập nhật giá bán trước!`
      );
      return;
    }
    setImporting(true);
    try {
      const res = await importWarehouseApi({
        MaNCC: importMaNCC,
        MaSP: importMaSP,
        SoLuongNhap: qty,
        DonGiaNhap: price,
        TrangThaiKiemTra: importTrangThai,
        HSD: importHSD || null,
      });
      alert(res.message || 'Nhập kho thành công!');
      setImportHSD('');
      await loadAll();
    } catch (err) {
      alert('Lỗi nhập kho: ' + err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleDispose = async (e) => {
    e.preventDefault();
    if (disposing) return;
    if (!isManager) {
      alert('Chỉ Cửa hàng trưởng mới có quyền lập phiếu xuất hủy.');
      return;
    }
    const qty = Number(disposeSL);
    const targetProd = normalized.find((p) => p.MaSP === disposeMaSP);
    if (!targetProd || qty <= 0) {
      alert('Vui lòng chọn sản phẩm và số lượng hủy hợp lệ!');
      return;
    }
    if (qty > targetProd.SoLuongTonKho) {
      alert(`Số lượng hủy (${qty}) không thể lớn hơn tồn kho hiện tại (${targetProd.SoLuongTonKho})!`);
      return;
    }
    setDisposing(true);
    try {
      const res = await disposeWarehouseApi({
        MaSP: disposeMaSP,
        SoLuongHuy: qty,
        LyDoHuy: disposeLyDo,
        HinhThucXuLy: disposeHinhThuc,
      });
      alert(res.message || 'Xuất hủy thành công!');
      await loadAll();
    } catch (err) {
      alert('Lỗi xuất hủy: ' + err.message);
    } finally {
      setDisposing(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <style>{`
        .wh-kpi-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 14px;
        }
        .warehouse-actions-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
        }
        @media (max-width: 768px) {
          .wh-kpi-grid,
          .warehouse-actions-grid {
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

      {/* 1. 3 thẻ tổng quan nhanh */}
      <div className="wh-kpi-grid">
        <div className="card">
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>TỔNG MẶT HÀNG</div>
          <div style={{ fontSize: '26px', fontWeight: 700, color: '#D32F2F', marginTop: '4px' }}>
            {normalized.length}
          </div>
          <div style={{ fontSize: '12.5px', color: '#4b5563', marginTop: '4px' }}>
            Tổng đơn vị tồn: <b>{totalUnits.toLocaleString()}</b>
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>CẬN DATE (&le; 3 NGÀY)</div>
          <div style={{ fontSize: '26px', fontWeight: 700, color: '#d97706', marginTop: '4px' }}>
            {nearDateList.length}
          </div>
          <div style={{ fontSize: '12.5px', color: expiredList.length > 0 ? '#b91c1c' : '#4b5563', marginTop: '4px' }}>
            Đã quá hạn (&lt; 0 ngày): <b>{expiredList.length}</b> SP
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>
            SẮP HẾT TỒN KHO (&le; {thresholdNum})
          </div>
          <div style={{ fontSize: '26px', fontWeight: 700, color: '#15803d', marginTop: '4px' }}>
            {lowStockList.length}
          </div>
          <div style={{ fontSize: '12.5px', color: '#4b5563', marginTop: '4px' }}>
            Theo ngưỡng cảnh báo hiện tại
          </div>
        </div>
      </div>

      {/* 2. Thanh lọc & Bảng tồn kho */}
      <div className="card">
        <h3 style={{ color: '#D32F2F', marginBottom: '12px' }}>DANH SÁCH TỒN KHO &amp; HẠN SỬ DỤNG</h3>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '10px',
          }}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={filterMode === 'ALL' ? 'btn-red' : 'btn-outline'}
              onClick={() => { setFilterMode('ALL'); setCurrentPage(1); }}
            >
              Tất cả ({normalized.length})
            </button>
            <button
              type="button"
              className={filterMode === 'NEAR_DATE' ? 'btn-red' : 'btn-outline'}
              onClick={() => { setFilterMode('NEAR_DATE'); setCurrentPage(1); }}
            >
              Cận date &le; 3 ngày ({nearDateList.length})
            </button>
            <button
              type="button"
              className={filterMode === 'EXPIRED' ? 'btn-red' : 'btn-outline'}
              onClick={() => { setFilterMode('EXPIRED'); setCurrentPage(1); }}
            >
              Đã quá hạn ({expiredList.length})
            </button>
            <button
              type="button"
              className={filterMode === 'LOW_STOCK' ? 'btn-red' : 'btn-outline'}
              onClick={() => { setFilterMode('LOW_STOCK'); setCurrentPage(1); }}
            >
              Sắp hết tồn kho ({lowStockList.length})
            </button>
            <label htmlFor="wh-threshold" style={{ marginBottom: 0, display: 'flex', alignItems: 'center', gap: '4px' }}>
              Ngưỡng tồn:
              <input
                id="wh-threshold"
                type="number"
                min="0"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                style={{ width: '72px' }}
              />
            </label>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              aria-label="Lọc theo loại hoặc nhóm bảo quản"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
              style={{ maxWidth: '230px' }}
            >
              <option value="ALL">Mọi loại / bảo quản</option>
              {categories.map((c) => {
                const code = String(pick(c, 'MaLoai', 'maloai') ?? '');
                const name = String(pick(c, 'TenLoai', 'tenloai') ?? '');
                const storage = String(pick(c, 'NhomBaoQuan', 'nhombaoquan') ?? '');
                return (
                  <option key={code} value={code}>
                    {code} - {name} ({storage})
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Sắp xếp tồn kho"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="CODE_ASC">Sắp xếp: Mã SP (Mặc định)</option>
              <option value="HSD_ASC">Sắp xếp: HSD gần nhất (FEFO)</option>
              <option value="STOCK_ASC">Sắp xếp: Tồn kho tăng dần</option>
              <option value="STOCK_DESC">Sắp xếp: Tồn kho giảm dần</option>
              <option value="PRICE_ASC">Sắp xếp: Giá bán tăng dần</option>
              <option value="PRICE_DESC">Sắp xếp: Giá bán giảm dần</option>
            </select>

            <input
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm mã, tên, loại..."
              style={{ minWidth: 0, flex: '1 1 180px', maxWidth: '240px' }}
            />
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã SP</th>
                <th>Tên sản phẩm</th>
                <th>Loại / Bảo quản</th>
                <th>Giá nhập</th>
                <th>Giá bán</th>
                <th>Tồn kho</th>
                <th>Còn (ngày) &amp; HSD</th>
                {isManager && <th>Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {paginatedProducts.length === 0 ? (
                <tr>
                  <td colSpan={isManager ? 8 : 7} style={{ textAlign: 'center', color: '#6b7280' }}>
                    Không có sản phẩm nào phù hợp với điều kiện lọc.
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((sp) => {
                  const isExpired = sp.SoNgayConLai < 0;
                  const isNearDate = !isExpired && sp.SoNgayConLai <= 3;
                  return (
                    <tr
                      key={sp.MaSP}
                      className={isNearDate ? 'row-warning' : undefined}
                      style={isExpired ? { backgroundColor: '#fef2f2' } : undefined}
                    >
                      <td><b>{sp.MaSP}</b></td>
                      <td><b>{sp.TenSP}</b></td>
                      <td>
                        {sp.TenLoai} · <b>{sp.NhomBaoQuan}</b>
                      </td>
                      <td>{sp.GiaNhap.toLocaleString()}đ</td>
                      <td><b style={{ color: '#D32F2F' }}>{sp.GiaBan.toLocaleString()}đ</b></td>
                      <td>
                        <b>{sp.SoLuongTonKho}</b> {sp.DonVi}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <b>{sp.SoNgayConLai} ngày</b>
                          {isExpired ? (
                            <span className="badge-danger">Quá hạn</span>
                          ) : isNearDate ? (
                            <span className="badge-warning">Cận date</span>
                          ) : (
                            <span className="badge-ok">Còn hạn</span>
                          )}
                        </div>
                        <div style={{ fontSize: '11.5px', color: '#6b7280', marginTop: '2px' }}>
                          HSD: {formatDateVN(sp.HSD)}
                        </div>
                      </td>
                      {isManager && (
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ padding: '4px 10px', fontSize: '12px', marginRight: '6px' }}
                            onClick={() => startEditProduct(sp)}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ padding: '4px 10px', fontSize: '12px', borderColor: '#991b1b', color: '#991b1b' }}
                            onClick={() => handleDeleteProduct(sp)}
                          >
                            Xóa
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            marginTop: '12px',
            fontSize: '13px',
          }}
        >
          <div>
            Hiển thị <b>{paginatedProducts.length}</b> / <b>{displayedProducts.length}</b> sản phẩm
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <label htmlFor="wh-pagesize" style={{ marginBottom: 0, display: 'flex', alignItems: 'center', gap: '4px' }}>
              Mỗi trang:
              <select
                id="wh-pagesize"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={15}>15</option>
                <option value={30}>30</option>
                <option value={0}>Tất cả</option>
              </select>
            </label>
            {pageSize > 0 && totalPages > 1 && (
              <>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '4px 10px', fontSize: '12px', minHeight: 'auto' }}
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  Trước
                </button>
                <span>
                  Trang <b>{safePage}</b> / {totalPages}
                </span>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '4px 10px', fontSize: '12px', minHeight: 'auto' }}
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  Sau
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. Khu vực Thêm / Cập nhật sản phẩm */}
      {isManager ? (
        <div className="card" id="wh-product-form">
          <h3 style={{ color: '#D32F2F', marginBottom: '12px' }}>
            {editingMaSP ? `CẬP NHẬT SẢN PHẨM (${editingMaSP})` : 'THÊM SẢN PHẨM MỚI'}
          </h3>

          <form
            onSubmit={handleSaveProduct}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
              gap: '10px',
            }}
          >
            <div>
              <label htmlFor="wh-masp">Mã SP</label>
              <input
                id="wh-masp"
                value={maSP}
                onChange={(e) => setMaSP(e.target.value)}
                placeholder="VD: SP13"
                disabled={Boolean(editingMaSP)}
                required
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label htmlFor="wh-tensp">Tên sản phẩm</label>
              <input
                id="wh-tensp"
                value={tenSP}
                onChange={(e) => setTenSP(e.target.value)}
                placeholder="Tên sản phẩm..."
                required
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label htmlFor="wh-maloai">Loại / Nhóm bảo quản</label>
              <select
                id="wh-maloai"
                value={maLoai}
                onChange={(e) => setMaLoai(e.target.value)}
                required
                style={{ width: '100%' }}
              >
                {categories.map((c) => {
                  const code = String(pick(c, 'MaLoai', 'maloai') ?? '');
                  const name = String(pick(c, 'TenLoai', 'tenloai') ?? '');
                  const storage = String(pick(c, 'NhomBaoQuan', 'nhombaoquan') ?? '');
                  return (
                    <option key={code} value={code}>
                      {code} - {name} ({storage})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label htmlFor="wh-mancc">Nhà cung cấp</label>
              <select
                id="wh-mancc"
                value={maNCC}
                onChange={(e) => setMaNCC(e.target.value)}
                required
                style={{ width: '100%' }}
              >
                {suppliers.map((s) => {
                  const code = String(pick(s, 'MaNCC', 'mancc') ?? '');
                  const name = String(pick(s, 'TenNCC', 'tenncc') ?? '');
                  return (
                    <option key={code} value={code}>
                      {code} - {name}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label htmlFor="wh-gianhap">Giá nhập (đ)</label>
              <input
                id="wh-gianhap"
                type="number"
                min="0"
                value={giaNhap}
                onChange={(e) => setGiaNhap(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label htmlFor="wh-giaban">Giá bán (đ)</label>
              <input
                id="wh-giaban"
                type="number"
                min="0"
                value={giaBan}
                onChange={(e) => setGiaBan(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label htmlFor="wh-donvi">Đơn vị tính</label>
              <input
                id="wh-donvi"
                value={donVi}
                onChange={(e) => setDonVi(e.target.value)}
                placeholder="Gói, Hộp, Chai..."
                required
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label htmlFor="wh-tonkho">Số lượng tồn</label>
              <input
                id="wh-tonkho"
                type="number"
                min="0"
                value={tonKho}
                onChange={(e) => setTonKho(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label htmlFor="wh-hsd">Hạn sử dụng</label>
              <input
                id="wh-hsd"
                type="date"
                value={hsd}
                onChange={(e) => setHsd(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
              <button type="submit" className="btn-red" disabled={savingProduct}>
                {savingProduct ? 'Đang lưu...' : editingMaSP ? 'Lưu cập nhật' : 'Thêm sản phẩm'}
              </button>
              {editingMaSP && (
                <button type="button" className="btn-outline" onClick={resetProductForm}>
                  Hủy sửa
                </button>
              )}
            </div>
          </form>
        </div>
      ) : (
        <div className="card" style={{ color: '#4b5563', fontSize: '14px' }}>
          <h3 style={{ color: '#D32F2F', marginBottom: '6px' }}>CHẾ ĐỘ XEM KHO (THU NGÂN)</h3>
          <p>
            Các thao tác thêm/sửa/xóa sản phẩm, lập phiếu nhập kho và xuất hủy chỉ dành cho tài khoản{' '}
            <b>Cửa hàng trưởng</b>.
          </p>
        </div>
      )}

      {/* 4. 2 cột nghiệp vụ kho */}
      {isManager && (
        <div className="warehouse-actions-grid">
          <form onSubmit={handleImport} className="card">
            <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>LẬP PHIẾU NHẬP KHO</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div>
                <label htmlFor="imp-ncc">Nhà cung cấp</label>
                <select
                  id="imp-ncc"
                  value={importMaNCC}
                  onChange={(e) => setImportMaNCC(e.target.value)}
                  style={{ width: '100%' }}
                >
                  {suppliers.map((s) => (
                    <option key={pick(s, 'MaNCC', 'mancc')} value={pick(s, 'MaNCC', 'mancc')}>
                      {pick(s, 'MaNCC', 'mancc')} - {pick(s, 'TenNCC', 'tenncc')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="imp-sp">Sản phẩm nhập</label>
                <select
                  id="imp-sp"
                  value={importMaSP}
                  onChange={(e) => setImportMaSP(e.target.value)}
                  style={{ width: '100%' }}
                >
                  {normalized.map((p) => (
                    <option key={p.MaSP} value={p.MaSP}>
                      {p.MaSP} - {p.TenSP} (Giá bán: {p.GiaBan.toLocaleString()}đ)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="imp-sl">Số lượng nhập</label>
                <input
                  id="imp-sl"
                  type="number"
                  min="1"
                  required
                  value={importSL}
                  onChange={(e) => setImportSL(e.target.value)}
                  placeholder="Số lượng nhập"
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label htmlFor="imp-gia">Đơn giá nhập (đ)</label>
                <input
                  id="imp-gia"
                  type="number"
                  min="0"
                  required
                  value={importGia}
                  onChange={(e) => setImportGia(e.target.value)}
                  placeholder="Đơn giá nhập"
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label htmlFor="imp-hsd">Hạn sử dụng lô nhập (tùy chọn)</label>
                <input
                  id="imp-hsd"
                  type="date"
                  value={importHSD}
                  onChange={(e) => setImportHSD(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label htmlFor="imp-status">Trạng thái kiểm tra</label>
                <select
                  id="imp-status"
                  value={importTrangThai}
                  onChange={(e) => setImportTrangThai(e.target.value)}
                  style={{ width: '100%' }}
                >
                  <option value="Đã đạt">Đã đạt</option>
                  <option value="Lỗi đổi trả">Lỗi đổi trả</option>
                  <option value="Ghi nợ">Ghi nợ</option>
                </select>
                {importTrangThai === 'Lỗi đổi trả' && (
                  <div style={{ fontSize: '12px', color: '#b91c1c', marginTop: '4px' }}>
                    Lưu ý: Phiếu &ldquo;Lỗi đổi trả&rdquo; chỉ lưu chứng từ, không cộng vào tồn kho bán hàng.
                  </div>
                )}
              </div>
              <button type="submit" className="btn-red" style={{ marginTop: '4px' }} disabled={importing}>
                {importing ? 'Đang nhập...' : 'Nhập kho'}
              </button>
            </div>
          </form>

          <form onSubmit={handleDispose} className="card">
            <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>LẬP PHIẾU XUẤT HỦY</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div>
                <label htmlFor="disp-sp">Sản phẩm xuất hủy</label>
                <select
                  id="disp-sp"
                  value={disposeMaSP}
                  onChange={(e) => setDisposeMaSP(e.target.value)}
                  style={{ width: '100%' }}
                >
                  {normalized.map((p) => (
                    <option key={p.MaSP} value={p.MaSP}>
                      {p.MaSP} - {p.TenSP} (Tồn: {p.SoLuongTonKho})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="disp-sl">Số lượng hủy</label>
                <input
                  id="disp-sl"
                  type="number"
                  min="1"
                  required
                  value={disposeSL}
                  onChange={(e) => setDisposeSL(e.target.value)}
                  placeholder="Số lượng hủy"
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label htmlFor="disp-reason">Lý do hủy</label>
                <input
                  id="disp-reason"
                  required
                  value={disposeLyDo}
                  onChange={(e) => setDisposeLyDo(e.target.value)}
                  placeholder="Lý do hủy"
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label htmlFor="disp-method">Hình thức xử lý</label>
                <select
                  id="disp-method"
                  value={disposeHinhThuc}
                  onChange={(e) => setDisposeHinhThuc(e.target.value)}
                  style={{ width: '100%' }}
                >
                  <option value="Tiêu hủy tại chỗ">Tiêu hủy tại chỗ</option>
                  <option value="Trả về nhà cung cấp">Trả về nhà cung cấp</option>
                </select>
              </div>
              <button type="submit" className="btn-outline" style={{ marginTop: '4px' }} disabled={disposing}>
                {disposing ? 'Đang xử lý...' : 'Xuất hủy'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 5. Nhật ký nhập / xuất hủy */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <h3 style={{ color: '#D32F2F' }}>NHẬT KÝ NHẬP KHO &amp; XUẤT HỦY</h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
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
        </div>

        <div className="table-wrap">
          {historyTab === 'imports' ? (
            <table>
              <thead>
                <tr>
                  <th>Mã phiếu</th>
                  <th>Ngày giao</th>
                  <th>Sản phẩm</th>
                  <th>Nhà cung cấp</th>
                  <th>SL</th>
                  <th>Đơn giá</th>
                  <th>Kiểm tra</th>
                </tr>
              </thead>
              <tbody>
                {history.imports.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', color: '#6b7280' }}>
                      Chưa có dữ liệu phiếu nhập kho.
                    </td>
                  </tr>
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
                  <th>Hình thức xử lý</th>
                </tr>
              </thead>
              <tbody>
                {history.disposals.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: '#6b7280' }}>
                      Chưa có dữ liệu phiếu xuất hủy.
                    </td>
                  </tr>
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
      </div>
    </div>
  );
}
