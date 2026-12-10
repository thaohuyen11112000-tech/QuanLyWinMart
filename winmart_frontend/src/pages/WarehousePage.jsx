import { useEffect, useState } from 'react';
import {
  getCategoriesApi,
  getWarehouseProductsApi,
  createProductApi,
  updateProductApi,
  getSuppliersApi,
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

export default function WarehousePage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [filterMode, setFilterMode] = useState('ALL'); // ALL | NEAR_DATE | LOW_STOCK
  const [lowStockThreshold, setLowStockThreshold] = useState(20);
  const [searchText, setSearchText] = useState('');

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
  const [importTrangThai, setImportTrangThai] = useState('Đã đạt');

  const [disposeMaSP, setDisposeMaSP] = useState('');
  const [disposeSL, setDisposeSL] = useState('1');
  const [disposeLyDo, setDisposeLyDo] = useState('Hết hạn sử dụng');
  const [disposeHinhThuc, setDisposeHinhThuc] = useState('Tiêu hủy tại chỗ');

  const loadAll = async () => {
    try {
      const [prods, cats, supps] = await Promise.all([
        getWarehouseProductsApi(),
        getCategoriesApi().catch(() => []),
        getSuppliersApi().catch(() => []),
      ]);
      const prodList = Array.isArray(prods) ? prods : [];
      const catList = Array.isArray(cats) ? cats : [];
      const suppList = Array.isArray(supps) ? supps : [];

      setProducts(prodList);
      setCategories(catList);
      setSuppliers(suppList);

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
      console.error(err);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const normalized = products.map((p) => ({
    MaSP: String(pick(p, 'MaSP', 'masp') ?? ''),
    TenSP: String(pick(p, 'TenSP', 'tensp') ?? ''),
    HSD: String(pick(p, 'HSD', 'hsd') ?? ''),
    SoNgayConLai: Number(pick(p, 'SoNgayConLai', 'songayconlai') ?? 999),
    GiaNhap: Number(pick(p, 'GiaNhap', 'gianhap') ?? 0),
    GiaBan: Number(pick(p, 'GiaBan', 'giaban') ?? 0),
    DonVi: String(pick(p, 'DonVi', 'donvi') ?? ''),
    SoLuongTonKho: Number(pick(p, 'SoLuongTonKho', 'soluongtonkho') ?? 0),
    MaLoai: String(pick(p, 'MaLoai', 'maloai') ?? ''),
    MaNCC: String(pick(p, 'MaNCC', 'mancc') ?? ''),
    TenLoai: String(pick(p, 'TenLoai', 'tenloai') ?? ''),
    NhomBaoQuan: String(pick(p, 'NhomBaoQuan', 'nhombaoquan') ?? ''),
    TenNCC: String(pick(p, 'TenNCC', 'tenncc') ?? ''),
  }));

  const thresholdNum = Math.max(0, Number(lowStockThreshold) || 0);
  const nearDateList = normalized.filter((sp) => sp.SoNgayConLai <= 3);
  const lowStockList = normalized.filter((sp) => sp.SoLuongTonKho <= thresholdNum);

  const displayedProducts = normalized.filter((sp) => {
    const matchFilter =
      filterMode === 'ALL' ||
      (filterMode === 'NEAR_DATE' && sp.SoNgayConLai <= 3) ||
      (filterMode === 'LOW_STOCK' && sp.SoLuongTonKho <= thresholdNum);

    const q = searchText.trim().toLowerCase();
    const matchSearch =
      !q ||
      sp.MaSP.toLowerCase().includes(q) ||
      sp.TenSP.toLowerCase().includes(q) ||
      sp.TenLoai.toLowerCase().includes(q) ||
      sp.NhomBaoQuan.toLowerCase().includes(q);

    return matchFilter && matchSearch;
  });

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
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
    if (payload.GiaBan < payload.GiaNhap) {
      alert('Giá bán không được nhỏ hơn giá nhập!');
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

  const handleImport = async (e) => {
    e.preventDefault();
    try {
      const res = await importWarehouseApi({
        MaNCC: importMaNCC,
        MaSP: importMaSP,
        SoLuongNhap: Number(importSL),
        DonGiaNhap: Number(importGia),
        TrangThaiKiemTra: importTrangThai,
      });
      alert(res.message || 'Nhập kho thành công!');
      await loadAll();
    } catch (err) {
      alert('Lỗi nhập kho: ' + err.message);
    }
  };

  const handleDispose = async (e) => {
    e.preventDefault();
    try {
      const res = await disposeWarehouseApi({
        MaSP: disposeMaSP,
        SoLuongHuy: Number(disposeSL),
        LyDoHuy: disposeLyDo,
        HinhThucXuLy: disposeHinhThuc,
      });
      alert(res.message || 'Xuất hủy thành công!');
      await loadAll();
    } catch (err) {
      alert('Lỗi xuất hủy: ' + err.message);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="card">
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
            <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>Mã SP</label>
            <input
              value={maSP}
              onChange={(e) => setMaSP(e.target.value)}
              placeholder="VD: SP13"
              disabled={Boolean(editingMaSP)}
              required
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>Tên sản phẩm</label>
            <input
              value={tenSP}
              onChange={(e) => setTenSP(e.target.value)}
              placeholder="Tên sản phẩm..."
              required
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>
              Loại / Nhóm bảo quản
            </label>
            <select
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
                    {name} ({storage})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>Nhà cung cấp</label>
            <select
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
            <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>Giá nhập (đ)</label>
            <input
              type="number"
              min="0"
              value={giaNhap}
              onChange={(e) => setGiaNhap(e.target.value)}
              required
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>Giá bán (đ)</label>
            <input
              type="number"
              min="0"
              value={giaBan}
              onChange={(e) => setGiaBan(e.target.value)}
              required
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>Đơn vị tính</label>
            <input
              value={donVi}
              onChange={(e) => setDonVi(e.target.value)}
              placeholder="Gói, Hộp, Chai..."
              required
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>Số lượng tồn</label>
            <input
              type="number"
              min="0"
              value={tonKho}
              onChange={(e) => setTonKho(e.target.value)}
              required
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px' }}>Hạn sử dụng</label>
            <input
              type="date"
              value={hsd}
              onChange={(e) => setHsd(e.target.value)}
              required
              style={{ width: '100%' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px' }}>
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
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={filterMode === 'ALL' ? 'btn-red' : 'btn-outline'}
              onClick={() => setFilterMode('ALL')}
            >
              Tất cả ({normalized.length})
            </button>
            <button
              type="button"
              className={filterMode === 'NEAR_DATE' ? 'btn-red' : 'btn-outline'}
              onClick={() => setFilterMode('NEAR_DATE')}
            >
              Cận date &le; 3 ngày ({nearDateList.length})
            </button>
            <button
              type="button"
              className={filterMode === 'LOW_STOCK' ? 'btn-red' : 'btn-outline'}
              onClick={() => setFilterMode('LOW_STOCK')}
            >
              Sắp hết tồn kho &le; {thresholdNum} ({lowStockList.length})
            </button>
            <label style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              Ngưỡng tồn:
              <input
                type="number"
                min="0"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                style={{ width: '70px' }}
              />
            </label>
          </div>

          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Tìm mã, tên, loại hoặc bảo quản..."
          />
        </div>

        <table>
          <thead>
            <tr>
              <th>Mã SP</th>
              <th>Tên sản phẩm</th>
              <th>Loại / Bảo quản</th>
              <th>Giá nhập</th>
              <th>Giá bán</th>
              <th>Tồn kho</th>
              <th>Còn (ngày)</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {displayedProducts.map((sp) => (
              <tr key={sp.MaSP}>
                <td><b>{sp.MaSP}</b></td>
                <td>{sp.TenSP}</td>
                <td>
                  {sp.TenLoai} · <b>{sp.NhomBaoQuan}</b>
                </td>
                <td>{sp.GiaNhap.toLocaleString()}đ</td>
                <td><b style={{ color: '#D32F2F' }}>{sp.GiaBan.toLocaleString()}đ</b></td>
                <td>
                  <b>{sp.SoLuongTonKho}</b> {sp.DonVi}
                </td>
                <td>{sp.SoNgayConLai}</td>
                <td>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ padding: '4px 10px', fontSize: '12px' }}
                    onClick={() => startEditProduct(sp)}
                  >
                    Sửa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
        <form onSubmit={handleImport} className="card">
          <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>LẬP PHIẾU NHẬP KHO</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <select value={importMaNCC} onChange={(e) => setImportMaNCC(e.target.value)}>
              {suppliers.map((s) => (
                <option key={pick(s, 'MaNCC', 'mancc')} value={pick(s, 'MaNCC', 'mancc')}>
                  {pick(s, 'MaNCC', 'mancc')} - {pick(s, 'TenNCC', 'tenncc')}
                </option>
              ))}
            </select>
            <select value={importMaSP} onChange={(e) => setImportMaSP(e.target.value)}>
              {normalized.map((p) => (
                <option key={p.MaSP} value={p.MaSP}>
                  {p.MaSP} - {p.TenSP}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              value={importSL}
              onChange={(e) => setImportSL(e.target.value)}
              placeholder="Số lượng nhập"
            />
            <input
              type="number"
              min="0"
              value={importGia}
              onChange={(e) => setImportGia(e.target.value)}
              placeholder="Đơn giá nhập"
            />
            <select value={importTrangThai} onChange={(e) => setImportTrangThai(e.target.value)}>
              <option value="Đã đạt">Đã đạt</option>
              <option value="Lỗi đổi trả">Lỗi đổi trả</option>
              <option value="Ghi nợ">Ghi nợ</option>
            </select>
            <button type="submit" className="btn-red">Nhập kho</button>
          </div>
        </form>

        <form onSubmit={handleDispose} className="card">
          <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>LẬP PHIẾU XUẤT HỦY</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <select value={disposeMaSP} onChange={(e) => setDisposeMaSP(e.target.value)}>
              {normalized.map((p) => (
                <option key={p.MaSP} value={p.MaSP}>
                  {p.MaSP} - {p.TenSP} (Tồn: {p.SoLuongTonKho})
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              value={disposeSL}
              onChange={(e) => setDisposeSL(e.target.value)}
              placeholder="Số lượng hủy"
            />
            <input
              value={disposeLyDo}
              onChange={(e) => setDisposeLyDo(e.target.value)}
              placeholder="Lý do hủy"
            />
            <select value={disposeHinhThuc} onChange={(e) => setDisposeHinhThuc(e.target.value)}>
              <option value="Tiêu hủy tại chỗ">Tiêu hủy tại chỗ</option>
              <option value="Trả về nhà cung cấp">Trả về nhà cung cấp</option>
            </select>
            <button type="submit" className="btn-outline">Xuất hủy</button>
          </div>
        </form>
      </div>
    </div>
  );
}