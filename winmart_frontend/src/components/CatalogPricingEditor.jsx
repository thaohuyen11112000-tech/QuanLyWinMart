import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATALOG_IMAGE_PRODUCTS } from '../data/catalogImages.js';
import {
  exportPricingJson,
  importPricingJson,
  PRICING_STORAGE_KEY,
  PRICING_UPDATED_EVENT,
  resetPricingMap,
  savePricingRows,
  syncPricingRowsWithCatalog,
} from '../data/catalogPricingStore.js';

const getLocalDateStamp = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
};

export default function CatalogPricingEditor({
  catalog = CATALOG_IMAGE_PRODUCTS,
  title = 'Quản lý bảng giá & tồn kho Catalog (Nội bộ)',
}) {
  const [rows, setRows] = useState(() => syncPricingRowsWithCatalog(catalog));
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [stockFilter, setStockFilter] = useState('ALL');
  const [bulkPercent, setBulkPercent] = useState('0');
  const [status, setStatus] = useState({ type: '', text: '' });

  const fileInputRef = useRef(null);

  const syncFromCatalog = useCallback(
    (message = '') => {
      const nextRows = syncPricingRowsWithCatalog(catalog);
      setRows(nextRows);
      if (message) setStatus({ type: 'ok', text: message });
    },
    [catalog]
  );

  useEffect(() => {
    syncFromCatalog();
  }, [syncFromCatalog]);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === PRICING_STORAGE_KEY) {
        setRows(syncPricingRowsWithCatalog(catalog, { persist: false }));
      }
    };
    const onCustomUpdate = () => {
      setRows(syncPricingRowsWithCatalog(catalog, { persist: false }));
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(PRICING_UPDATED_EVENT, onCustomUpdate);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(PRICING_UPDATED_EVENT, onCustomUpdate);
    };
  }, [catalog]);

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(rows.map((r) => r.TenLoai)))],
    [rows]
  );

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (category !== 'ALL' && r.TenLoai !== category) return false;
      if (stockFilter === 'OUT' && r.SoLuongTonKho > 0) return false;
      if (stockFilter === 'LOW' && (r.SoLuongTonKho === 0 || r.SoLuongTonKho > 10)) return false;
      if (!q) return true;
      return `${r.MaSP} ${r.TenSP} ${r.TenLoai} ${r.fileName}`.toLowerCase().includes(q);
    });
  }, [rows, query, category, stockFilter]);

  const summary = useMemo(() => {
    const totalQty = visibleRows.reduce((s, r) => s + (Number(r.SoLuongTonKho) || 0), 0);
    const totalValue = visibleRows.reduce(
      (s, r) => s + (Number(r.GiaBan) || 0) * (Number(r.SoLuongTonKho) || 0),
      0
    );
    const outCount = visibleRows.filter((r) => (Number(r.SoLuongTonKho) || 0) <= 0).length;
    return { count: visibleRows.length, totalQty, totalValue, outCount };
  }, [visibleRows]);

  const updateRow = (key, field, rawValue) => {
    const next = rows.map((r) => {
      if (r.key !== key) return r;
      if (field === 'GiaBan') {
        const val = Math.max(0, Math.round(Number(rawValue) || 0));
        return { ...r, GiaBan: val };
      }
      if (field === 'SoLuongTonKho') {
        const val = Math.max(0, Math.floor(Number(rawValue) || 0));
        return { ...r, SoLuongTonKho: val, SoLuongTon: val };
      }
      return { ...r, [field]: rawValue };
    });
    setRows(next);
    savePricingRows(next);
    setStatus({ type: 'ok', text: 'Đã lưu vào localStorage.' });
  };

  const handleApplyBulkPercent = () => {
    const pct = Number(bulkPercent);
    if (!Number.isFinite(pct) || pct === 0) {
      setStatus({ type: 'err', text: 'Nhập % điều chỉnh khác 0 (VD: 10 hoặc -5).' });
      return;
    }
    const factor = 1 + pct / 100;
    const visibleKeys = new Set(visibleRows.map((r) => r.key));
    const next = rows.map((r) => {
      if (!visibleKeys.has(r.key)) return r;
      const adjusted = Math.max(0, Math.round((r.GiaBan * factor) / 500) * 500);
      return { ...r, GiaBan: adjusted };
    });
    setRows(next);
    savePricingRows(next);
    setStatus({
      type: 'ok',
      text: `Đã điều chỉnh giá ${pct > 0 ? `+${pct}%` : `${pct}%`} cho ${visibleRows.length} sản phẩm đang hiển thị.`,
    });
  };

  const handleExport = () => {
    const jsonStr = exportPricingJson(rows, catalog);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `winmart-catalog-pricing-${getLocalDateStamp()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus({ type: 'ok', text: `Đã xuất ${rows.length} sản phẩm ra JSON.` });
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = importPricingJson(text, catalog);
      setRows(result.rows);
      setStatus({
        type: 'ok',
        text: `Đã nhập JSON: khớp ${result.matchedCount}/${result.totalCatalog} SP (bỏ qua ${result.ignoredCount} mục lạ).`,
      });
    } catch (err) {
      setStatus({ type: 'err', text: err?.message || 'Không thể đọc file JSON.' });
    }
  };

  const handleReset = () => {
    const next = resetPricingMap(catalog);
    setRows(next);
    setStatus({ type: 'ok', text: 'Đã khôi phục giá & tồn kho mặc định theo catalog.' });
  };

  return (
    <section className="wm-pricing-editor" style={{ padding: 16, background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16 }}>{title}</h3>
          <div style={{ fontSize: 12, color: '#6b7280' }}>
            Tự động đồng bộ thêm/bớt theo catalog · Lưu cục bộ (localStorage) · Không hiển thị ở trang khách hàng
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => syncFromCatalog('Đã đồng bộ catalog mới nhất.')}>
            Đồng bộ catalog
          </button>
          <button type="button" onClick={handleExport}>
            Xuất JSON
          </button>
          <button type="button" onClick={() => fileInputRef.current?.click()}>
            Nhập JSON
          </button>
          <button type="button" onClick={handleReset}>
            Khôi phục mặc định
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm mã, tên SP, file ảnh..."
          style={{ padding: '6px 10px', minWidth: 220, border: '1px solid #d1d5db', borderRadius: 6 }}
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6 }}>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'ALL' ? 'Tất cả danh mục' : c}
            </option>
          ))}
        </select>
        <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} style={{ padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6 }}>
          <option value="ALL">Mọi tồn kho</option>
          <option value="LOW">Sắp hết (1 - 10)</option>
          <option value="OUT">Hết hàng (0)</option>
        </select>

        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center', marginLeft: 'auto' }}>
          <input
            type="number"
            step="1"
            value={bulkPercent}
            onChange={(e) => setBulkPercent(e.target.value)}
            style={{ width: 72, padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6 }}
            aria-label="Phần trăm điều chỉnh giá"
          />
          <button type="button" onClick={handleApplyBulkPercent}>
            Sửa giá hàng loạt (%)
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, marginBottom: 10 }}>
        <span>SP hiển thị: <b>{summary.count}</b></span>
        <span>Tổng tồn: <b>{summary.totalQty.toLocaleString()}</b></span>
        <span>Hết hàng: <b>{summary.outCount}</b></span>
        <span>Giá trị tồn ước tính: <b>{summary.totalValue.toLocaleString()}đ</b></span>
        {status.text ? (
          <span style={{ color: status.type === 'err' ? '#b91c1c' : '#15803d', fontWeight: 600 }}>
            {status.text}
          </span>
        ) : null}
      </div>

      <div style={{ overflowX: 'auto', maxHeight: 520 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead style={{ position: 'sticky', top: 0, background: '#f9fafb', zIndex: 1 }}>
            <tr>
              <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e5e7eb' }}>Mã</th>
              <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e5e7eb' }}>Sản phẩm</th>
              <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e5e7eb' }}>Danh mục</th>
              <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e5e7eb' }}>Đơn vị</th>
              <th style={{ textAlign: 'right', padding: 8, borderBottom: '1px solid #e5e7eb' }}>Giá bán (đ)</th>
              <th style={{ textAlign: 'right', padding: 8, borderBottom: '1px solid #e5e7eb' }}>Tồn kho</th>
              <th style={{ textAlign: 'right', padding: 8, borderBottom: '1px solid #e5e7eb' }}>Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((r) => (
              <tr key={r.key}>
                <td style={{ padding: 6, borderBottom: '1px solid #f1f5f9' }}>{r.MaSP}</td>
                <td style={{ padding: 6, borderBottom: '1px solid #f1f5f9' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <img
                      src={r.HinhAnh}
                      alt={r.TenSP}
                      width={32}
                      height={32}
                      style={{ objectFit: 'contain', borderRadius: 4, border: '1px solid #e5e7eb', background: '#fafafa' }}
                      loading="lazy"
                    />
                    <span>{r.TenSP}</span>
                  </div>
                </td>
                <td style={{ padding: 6, borderBottom: '1px solid #f1f5f9' }}>{r.TenLoai}</td>
                <td style={{ padding: 6, borderBottom: '1px solid #f1f5f9' }}>
                  <input
                    value={r.DonVi}
                    onChange={(e) => updateRow(r.key, 'DonVi', e.target.value)}
                    style={{ width: 74, padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: 4 }}
                  />
                </td>
                <td style={{ padding: 6, borderBottom: '1px solid #f1f5f9', textAlign: 'right' }}>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={r.GiaBan}
                    onChange={(e) => updateRow(r.key, 'GiaBan', e.target.value)}
                    style={{ width: 112, textAlign: 'right', padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: 4 }}
                  />
                </td>
                <td style={{ padding: 6, borderBottom: '1px solid #f1f5f9', textAlign: 'right' }}>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={r.SoLuongTonKho}
                    onChange={(e) => updateRow(r.key, 'SoLuongTonKho', e.target.value)}
                    style={{ width: 84, textAlign: 'right', padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: 4 }}
                  />
                </td>
                <td style={{ padding: 6, borderBottom: '1px solid #f1f5f9', textAlign: 'right' }}>
                  {(r.GiaBan * r.SoLuongTonKho).toLocaleString()}đ
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}