import { useEffect, useMemo, useState } from 'react';
import {
  createImportBatchApi,
  getRecentInvoicesApi,
  getReportSummaryApi,
  getSuppliersApi,
  getWarehouseProductsApi,
  importWarehouseApi,
} from '../api';
import { FULL_CATALOG_PRODUCTS, syncUnifiedCatalog } from '../data/fullCatalog.js';
import { loadSharedCatalog, saveSharedCatalog } from '../utils/catalogSync.js';
import { applyStockMovementToLedger, getAllMovements } from '../utils/inventoryLedger.js';
import { computeDemandForecast } from '../utils/winmartIntelligenceEngine.js';
import { WINMART_BRANCHES, createSupplierPO, ensureBranchStocks, loadSupplierPOs } from '../utils/enterpriseOpsStore.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const readLocalInvoicesSafe = () => {
  try {
    const raw = localStorage.getItem('winmart_local_synced_invoices_v1');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export default function DemandForecastPage({ user, quickData = {}, onOpenWarehouseProduct }) {
  const [products, setProducts] = useState(() => loadSharedCatalog(FULL_CATALOG_PRODUCTS));
  const [invoices, setInvoices] = useState(() =>
    Array.isArray(quickData?.quickInvoices) && quickData.quickInvoices.length > 0
      ? quickData.quickInvoices
      : readLocalInvoicesSafe()
  );
  const [topProducts, setTopProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  const [windowDays, setWindowDays] = useState(14);
  const [leadTimeDays, setLeadTimeDays] = useState(2);
  const [safetyDays, setSafetyDays] = useState(3);
  const [seasonMode, setSeasonMode] = useState('NORMAL'); // 'NORMAL' | 'WEEKEND' | 'HOLIDAY' | 'PROMO'
  const [fcTab, setFcTab] = useState('FORECAST'); // 'FORECAST' | 'REPLENISH'
  const [replSelectedMap, setReplSelectedMap] = useState({});
  const [replQtyMap, setReplQtyMap] = useState({});
  const [replSupplierMap, setReplSupplierMap] = useState({});
  const [creatingBatchPO, setCreatingBatchPO] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedCode, setSelectedCode] = useState('');
  const [creatingImportCode, setCreatingImportCode] = useState('');
  const [notice, setNotice] = useState({ type: '', text: '' });

  useEffect(() => {
    Promise.all([
      getWarehouseProductsApi().catch(() => null),
      getRecentInvoicesApi().catch(() => null),
      getReportSummaryApi().catch(() => null),
      getSuppliersApi().catch(() => null),
    ]).then(([prods, invs, rep, sups]) => {
      if (Array.isArray(prods) && prods.length > 0) {
        setProducts(syncUnifiedCatalog(prods, {}, 'forecast-sync'));
      }
      if (Array.isArray(invs) && invs.length > 0) {
        const local = readLocalInvoicesSafe();
        const seen = new Set();
        const merged = [];
        [...local, ...invs].forEach((r) => {
          const id = String(pick(r, 'MaHD', 'mahd') || '').trim();
          if (id && seen.has(id)) return;
          if (id) seen.add(id);
          merged.push(r);
        });
        setInvoices(merged);
      }
      if (rep && Array.isArray(rep.TopSanPham)) {
        setTopProducts(rep.TopSanPham);
      }
      if (Array.isArray(sups)) {
        setSuppliers(sups);
      }
    });
  }, []);

  const seasonMultiplier = seasonMode === 'HOLIDAY' ? 1.5 : seasonMode === 'PROMO' ? 1.35 : seasonMode === 'WEEKEND' ? 1.2 : 1;

  const forecast = useMemo(() => {
    const raw = computeDemandForecast({
      products,
      invoices,
      movements: getAllMovements(),
      topProductsFromReport: topProducts,
      windowDays,
      leadTimeDays,
      safetyDays,
    });
    if (seasonMultiplier === 1) return raw;
    const adjusted = raw.items.map((it) => {
      const adjD = Number((it.avgDailyD * seasonMultiplier).toFixed(2));
      const rp = Math.ceil(adjD * it.leadTimeL);
      const ss = Math.ceil(adjD * it.safetyDaysS);
      const q = Math.max(0, Math.ceil(adjD * (it.leadTimeL + it.safetyDaysS) - it.currentStockI));
      const dr = adjD > 0 ? Math.round((it.currentStockI / adjD) * 10) / 10 : 99;
      return {
        ...it,
        avgDailyD: adjD,
        reorderPoint: rp,
        safetyStock: ss,
        suggestedQtyQ: q,
        daysRemaining: dr,
        status: dr <= it.leadTimeL ? 'KHẨN CẤP' : q > 0 ? 'CẦN ĐẶT LẠI' : 'AN TOÀN',
      };
    });
    return {
      ...raw,
      items: adjusted,
      urgentCount: adjusted.filter((x) => x.suggestedQtyQ > 0).length,
      totalSuggestedQ: adjusted.reduce((s, x) => s + x.suggestedQtyQ, 0),
    };
  }, [products, invoices, topProducts, windowDays, leadTimeDays, safetyDays, seasonMultiplier]);

  const branchStocksMap = useMemo(() => ensureBranchStocks(products), [products]);
  const pendingPoQtyMap = useMemo(() => {
    const map = {};
    loadSupplierPOs()
      .filter((po) => po.status !== 'Đã giao')
      .forEach((po) => {
        (po.items || []).forEach((it) => {
          const code = String(it.MaSP || '').trim().toUpperCase();
          if (code) map[code] = (map[code] || 0) + Number(it.orderedQty || 0);
        });
      });
    return map;
  }, [products, creatingBatchPO]);

  const replenishCandidates = useMemo(
    () =>
      forecast.items
        .filter((it) => it.suggestedQtyQ > 0)
        .slice(0, 60)
        .map((it) => {
          const pendingQty = Number(pendingPoQtyMap[it.MaSP] || 0);
          const packSize = /lốc|hộp|chai|lon/i.test(`${it.DonVi} ${it.TenSP}`) ? 6 : 1;
          const rawNet = Math.max(0, it.suggestedQtyQ - pendingQty);
          const netQty = rawNet > 0 ? Math.ceil(rawNet / packSize) * packSize : 0;
          return { ...it, pendingQty, packSize, netSuggestedQ: netQty };
        }),
    [forecast.items, pendingPoQtyMap]
  );

  const filteredItems = useMemo(() => {
    return forecast.items.filter((it) => {
      if (statusFilter === 'NEED_IMPORT' && it.suggestedQtyQ <= 0) return false;
      if (statusFilter === 'URGENT' && it.status !== 'KHẨN CẤP') return false;
      if (searchText.trim()) {
        const hay = `${it.MaSP} ${it.TenSP} ${it.TenLoai} ${it.TenNCC}`.toLowerCase();
        if (!hay.includes(searchText.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [forecast.items, statusFilter, searchText]);

  const activeItem = useMemo(() => {
    return (
      forecast.items.find((x) => x.MaSP === selectedCode) ||
      filteredItems[0] ||
      forecast.items[0] ||
      null
    );
  }, [forecast.items, filteredItems, selectedCode]);

  // Chuẩn bị dữ liệu biểu đồ Inventory Forecast vs Actual (Image 14) cho sản phẩm đang chọn
  const trajectory = useMemo(() => {
    if (!activeItem) return null;
    const I = activeItem.currentStockI;
    const D = Math.max(0.5, activeItem.avgDailyD);
    const L = activeItem.leadTimeL;
    const S = activeItem.safetyDaysS;
    const Q = activeItem.suggestedQtyQ;
    const horizon = L + S + 5;
    const points = [];
    for (let day = 0; day <= horizon; day += 1) {
      const stockWithoutOrder = Math.max(0, Math.round(I - D * day));
      const arrives = day >= L ? Q : 0;
      const stockWithOrder = Math.max(0, Math.round(I - D * day + arrives));
      points.push({
        day,
        label: day === 0 ? 'Hôm nay' : `+${day}n`,
        baseline: stockWithoutOrder,
        projected: stockWithOrder,
        isArrival: day === L && Q > 0,
      });
    }
    const w = 540;
    const h = 215;
    const padL = 52;
    const padR = 24;
    const padT = 36;
    const padB = 38;
    const innerW = w - padL - padR;
    const innerH = h - padT - padB;
    const maxY = Math.max(20, activeItem.reorderPoint * 1.4, ...points.map((p) => Math.max(p.baseline, p.projected)));
    const mapped = points.map((p, idx) => {
      const x = padL + (idx / Math.max(1, points.length - 1)) * innerW;
      const yBase = padT + innerH - (p.baseline / maxY) * innerH;
      const yProj = padT + innerH - (p.projected / maxY) * innerH;
      return { ...p, x, yBase, yProj };
    });
    const reorderY = padT + innerH - (activeItem.reorderPoint / maxY) * innerH;
    return { w, h, padL, padR, padT, padB, innerW, innerH, maxY, mapped, reorderY };
  }, [activeItem]);

  const handleCreateSuggestedImport = async (item) => {
    if (!item || item.suggestedQtyQ <= 0 || creatingImportCode) return;
    setCreatingImportCode(item.MaSP);
    setNotice({ type: '', text: '' });
    const qty = item.suggestedQtyQ;
    const maNCC = String(pick(item.raw, 'MaNCC', 'mancc') || pick(suppliers[0], 'MaNCC', 'mancc') || 'NCC01');
    const unitCost = Number(pick(item.raw, 'GiaNhap', 'gianhap') || 10000);
    const futureHsd = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const lotCode = `LOT-DB-${item.MaSP}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`;
    try {
      try {
        await importWarehouseApi({
          MaSP: item.MaSP,
          MaNCC: maNCC,
          SoLuongNhap: qty,
          DonGiaNhap: unitCost,
          HSD: futureHsd,
          TrangThaiKiemTra: 'Đã đạt (Từ đề xuất dự báo)',
        });
      } catch {
        // Lưu đồng bộ trên sổ biến động kho cục bộ khi sản phẩm thuộc catalog nội bộ hoặc API tạm ngưng
      }

      const movRes = applyStockMovementToLedger({
        product: { ...item.raw, MaSP: item.MaSP, TenSP: item.TenSP, DonVi: item.DonVi, SoLuongTonKho: item.currentStockI },
        movementType: 'IMPORT',
        rawQty: qty,
        unitFactor: 1,
        unitName: item.DonVi,
        lotCode,
        expiresAt: futureHsd,
        locationTo: 'Kho lưu trữ (Kho sau)',
        reason: `Nhập hàng theo đề xuất dự báo (D=${item.avgDailyD}, L=${item.leadTimeL}n, S=${item.safetyDaysS}n)`,
        actor: user,
      });

      const nextCatalog = products.map((p) => {
        const c = String(pick(p, 'MaSP', 'masp') || '').trim().toUpperCase();
        if (c !== item.MaSP) return p;
        return {
          ...p,
          SoLuongTonKho: movRes.nextStockQty,
          SoLuongTon: movRes.nextStockQty,
          LocalOverride: true,
          UpdatedAt: Date.now(),
        };
      });
      const saved = saveSharedCatalog(nextCatalog, 'forecast-import');
      setProducts(saved);
      setNotice({
        type: 'success',
        text: `Đã tạo phiếu nhập +${qty} ${item.DonVi} cho "${item.TenSP}" (Lô ${lotCode}). Tồn mới: ${movRes.nextStockQty} ${item.DonVi}.`,
      });
    } finally {
      setCreatingImportCode('');
    }
  };

  const handleCreateBatchReplenishment = async () => {
    const pickedItems = replenishCandidates.filter((it) => Boolean(replSelectedMap[it.MaSP]));
    if (pickedItems.length === 0) {
      setNotice({ type: 'error', text: 'Vui lòng tích chọn ít nhất 1 sản phẩm cần bổ sung.' });
      return;
    }
    setCreatingBatchPO(true);
    setNotice({ type: '', text: '' });
    const futureHsd = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    try {
      const groupedBySupplier = {};
      const allBatchLines = [];
      let nextCatalog = [...products];

      pickedItems.forEach((it) => {
        const qty = Math.max(1, Number(replQtyMap[it.MaSP] ?? it.suggestedQtyQ) || it.suggestedQtyQ);
        const maNCC =
          replSupplierMap[it.MaSP] ||
          String(pick(it.raw, 'MaNCC', 'mancc') || pick(suppliers[0], 'MaNCC', 'mancc') || 'NCC01');
        const supObj = suppliers.find((s) => String(pick(s, 'MaNCC', 'mancc')) === maNCC);
        const tenNCC = String(pick(supObj, 'TenNCC', 'tenncc') || it.TenNCC || maNCC);
        const unitCost = Number(pick(it.raw, 'GiaNhap', 'gianhap') || 15000);
        if (!groupedBySupplier[maNCC]) groupedBySupplier[maNCC] = { maNCC, tenNCC, items: [] };
        groupedBySupplier[maNCC].items.push({ MaSP: it.MaSP, TenSP: it.TenSP, orderedQty: qty, unitPrice: unitCost });
        allBatchLines.push({ MaSP: it.MaSP, MaNCC: maNCC, SoLuongNhap: qty, DonGiaNhap: unitCost, HSD: futureHsd, item: it });
      });

      const primarySup = Object.keys(groupedBySupplier)[0] || 'NCC01';
      try {
        await createImportBatchApi({
          MaNCC: primarySup,
          TrangThaiKiemTra: 'Đã đạt (Trạm bổ sung thông minh)',
          items: allBatchLines.map((l) => ({
            MaSP: l.MaSP,
            SoLuongNhap: l.SoLuongNhap,
            DonGiaNhap: l.DonGiaNhap,
            HSD: l.HSD,
          })),
        });
      } catch {
        // Fallback cục bộ nếu API tạm ngưng hoặc mã nằm ở catalog mở rộng
      }

      Object.values(groupedBySupplier).forEach((grp) => {
        createSupplierPO({
          maNCC: grp.maNCC,
          tenNCC: grp.tenNCC,
          items: grp.items,
          actorName: user?.HoTen || 'Trạm bổ sung WinMart',
        });
      });

      allBatchLines.forEach((l) => {
        const movRes = applyStockMovementToLedger({
          product: { ...l.item.raw, MaSP: l.MaSP, TenSP: l.item.TenSP, DonVi: l.item.DonVi, SoLuongTonKho: l.item.currentStockI },
          movementType: 'IMPORT',
          rawQty: l.SoLuongNhap,
          unitFactor: 1,
          unitName: l.item.DonVi,
          lotCode: `LOT-SR-${l.MaSP}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
          expiresAt: futureHsd,
          locationTo: 'Kho lưu trữ (Kho sau)',
          reason: `Smart Replenishment: bổ sung ${l.SoLuongNhap} ${l.item.DonVi} (${l.MaNCC})`,
          actor: user,
        });
        nextCatalog = nextCatalog.map((p) =>
          String(pick(p, 'MaSP', 'masp') || '').trim().toUpperCase() === l.MaSP
            ? { ...p, SoLuongTonKho: movRes.nextStockQty, SoLuongTon: movRes.nextStockQty, LocalOverride: true, UpdatedAt: Date.now() }
            : p
        );
      });

      setProducts(saveSharedCatalog(nextCatalog, 'smart-replenishment-batch'));
      setReplSelectedMap({});
      setNotice({
        type: 'success',
        text: `Đã tạo thành công phiếu nhập hàng loạt & ${Object.keys(groupedBySupplier).length} đơn đặt hàng gửi Cổng NCC cho ${allBatchLines.length} mặt hàng!`,
      });
    } finally {
      setCreatingBatchPO(false);
    }
  };

  const weekdayMax = Math.max(1, ...forecast.orderedWeekdays.map((d) => d.soldQty));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <style>{`
        .fc-kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
        .fc-kpi-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; padding: 13px 15px; }
        .fc-mid-grid { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(300px, 1fr); gap: 14px; align-items: stretch; }
        @media (max-width: 1080px) { .fc-mid-grid { grid-template-columns: 1fr; } .fc-kpi-grid { grid-template-columns: repeat(2, 1fr); } }
        @media (max-width: 560px) { .fc-kpi-grid { grid-template-columns: 1fr; } }
      `}</style>

      {notice.text && (
        <div
          role="status"
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 600,
            background: notice.type === 'error' ? '#FEF2F2' : '#F0FDF4',
            border: `1px solid ${notice.type === 'error' ? '#FECACA' : '#86EFAC'}`,
            color: notice.type === 'error' ? '#991B1B' : '#166534',
          }}
        >
          {notice.text}
        </div>
      )}

      <div className="wm-query-chips" style={{ marginBottom: '2px' }}>
        <button type="button" className={`wm-query-chip ${fcTab === 'FORECAST' ? 'active' : ''}`} onClick={() => setFcTab('FORECAST')}>
          Dự báo nhu cầu (Demand Forecasting)
        </button>
        <button type="button" className={`wm-query-chip ${fcTab === 'REPLENISH' ? 'active' : ''}`} onClick={() => setFcTab('REPLENISH')}>
          Trạm bổ sung hàng loạt — Smart Replenishment ({replenishCandidates.length} SP cần nhập)
        </button>
      </div>

      {/* 4 KPI Cards (giống ảnh 11) */}
      <div className="fc-kpi-grid">
        <div className="fc-kpi-card">
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Tổng tồn kho hiện tại (I)</div>
          <div style={{ fontSize: '21px', fontWeight: 800, color: '#111827', marginTop: '4px' }}>{forecast.totalInventoryI.toLocaleString()} SP</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '2px' }}>{forecast.items.length.toLocaleString()} mặt hàng theo dõi</div>
        </div>
        <div className="fc-kpi-card">
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Dự báo nhu cầu {windowDays} ngày tới</div>
          <div style={{ fontSize: '21px', fontWeight: 800, color: '#D32F2F', marginTop: '4px' }}>{forecast.totalForecastNextN.toLocaleString()} SP</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '2px' }}>Tính theo trung bình D mỗi ngày</div>
        </div>
        <div className="fc-kpi-card">
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Cần nhập hàng bổ sung</div>
          <div style={{ fontSize: '21px', fontWeight: 800, color: '#D97706', marginTop: '4px' }}>{forecast.urgentCount} SP</div>
          <div style={{ fontSize: '11.5px', color: '#92400E', marginTop: '2px' }}>Thời gian giao NCC: {leadTimeDays} ngày</div>
        </div>
        <div className="fc-kpi-card">
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Tổng SL đề xuất nhập (+Q)</div>
          <div style={{ fontSize: '21px', fontWeight: 800, color: '#16A34A', marginTop: '4px' }}>+{forecast.totalSuggestedQ.toLocaleString()} SP</div>
          <div style={{ fontSize: '11.5px', color: '#166534', marginTop: '2px' }}>Dự trữ an toàn S = {safetyDays} ngày</div>
        </div>
      </div>

      {/* Bộ tham số công thức dự báo (Mục 7.3) */}
      <div className="card" style={{ padding: '12px 16px', background: '#FFF5F5', borderColor: '#FECACA', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ fontSize: '12.5px', color: '#7F1D1D', lineHeight: 1.5 }}>
          <b>Công thức đề xuất nhập WinMart:</b>{' '}
          <code>D = Tổng SL bán trong N ngày / N</code> &nbsp;·&nbsp;{' '}
          <code>Q = max(0, D × (L + S) − I)</code>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', fontSize: '12px' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginBottom: 0 }}>
            <span>Chu kỳ N (ngày):</span>
            <select value={windowDays} onChange={(e) => setWindowDays(Number(e.target.value))} style={{ padding: '4px 8px', fontSize: '12px' }}>
              <option value={7}>7 ngày</option>
              <option value={14}>14 ngày</option>
              <option value={30}>30 ngày</option>
            </select>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginBottom: 0 }}>
            <span>Chờ giao L (ngày):</span>
            <input type="number" min="1" max="14" value={leadTimeDays} onChange={(e) => setLeadTimeDays(Math.max(1, Number(e.target.value) || 1))} style={{ width: '52px', padding: '4px 6px', fontSize: '12px' }} />
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginBottom: 0 }}>
            <span>Dự trữ S (ngày):</span>
            <input type="number" min="1" max="14" value={safetyDays} onChange={(e) => setSafetyDays(Math.max(1, Number(e.target.value) || 1))} style={{ width: '52px', padding: '4px 6px', fontSize: '12px' }} />
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginBottom: 0 }}>
            <span>Kịch bản mùa vụ:</span>
            <select value={seasonMode} onChange={(e) => setSeasonMode(e.target.value)} style={{ padding: '4px 8px', fontSize: '12px' }}>
              <option value="NORMAL">Ngày thường (x1.0)</option>
              <option value="WEEKEND">Cuối tuần (x1.2)</option>
              <option value="PROMO">Đang chạy CTKM (x1.35)</option>
              <option value="HOLIDAY">Dịp Lễ / Tết (x1.5)</option>
            </select>
          </label>
        </div>
      </div>

      {fcTab === 'REPLENISH' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(290px, 1fr)', gap: '14px', alignItems: 'start' }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ color: '#D32F2F', margin: 0 }}>Trạm bổ sung hàng hóa thông minh (Smart Replenishment)</h3>
              <div style={{ fontSize: '12.5px', color: '#4B5563', marginTop: '3px' }}>
                Tự động khấu trừ hàng đang về từ PO, làm tròn theo quy cách đóng gói (thùng/lốc) và tạo đơn hàng loạt chỉ 1 bấm.
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '6px 11px', fontSize: '12.5px' }}
                onClick={() => {
                  const allSelected = replenishCandidates.every((it) => replSelectedMap[it.MaSP]);
                  if (allSelected) {
                    setReplSelectedMap({});
                  } else {
                    const next = {};
                    replenishCandidates.forEach((it) => { next[it.MaSP] = true; });
                    setReplSelectedMap(next);
                  }
                }}
              >
                {replenishCandidates.length > 0 && replenishCandidates.every((it) => replSelectedMap[it.MaSP])
                  ? 'Bỏ chọn tất cả'
                  : `Chọn tất cả (${replenishCandidates.length})`}
              </button>
              <button
                type="button"
                className="btn-red"
                style={{ padding: '7px 14px', fontSize: '12.5px' }}
                disabled={creatingBatchPO}
                onClick={handleCreateBatchReplenishment}
              >
                {creatingBatchPO
                  ? 'Đang tạo phiếu nhập & PO...'
                  : `Tạo phiếu nhập hàng loạt (${replenishCandidates.filter((it) => replSelectedMap[it.MaSP]).length} SP)`}
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: '36px' }}>Chọn</th>
                  <th>Sản phẩm (SKU)</th>
                  <th>Nhà cung cấp</th>
                  <th>Tồn / Đang về</th>
                  <th>Quy cách</th>
                  <th>SL đề xuất nhập</th>
                  <th>Đơn giá nhập</th>
                  <th>Dự chi</th>
                </tr>
              </thead>
              <tbody>
                {replenishCandidates.length === 0 ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', color: '#6B7280', padding: '24px' }}>Tất cả mặt hàng đang đủ tồn an toàn.</td></tr>
                ) : (
                  replenishCandidates.map((it) => {
                    const checked = Boolean(replSelectedMap[it.MaSP]);
                    const qty = Number(replQtyMap[it.MaSP] ?? (it.netSuggestedQ || it.suggestedQtyQ));
                    const cost = Number(pick(it.raw, 'GiaNhap', 'gianhap') || 15000);
                    const curSup =
                      replSupplierMap[it.MaSP] ||
                      String(pick(it.raw, 'MaNCC', 'mancc') || pick(suppliers[0], 'MaNCC', 'mancc') || 'NCC01');
                    return (
                      <tr key={it.MaSP} style={{ background: checked ? '#FFF5F5' : undefined }}>
                        <td>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => setReplSelectedMap((m) => ({ ...m, [it.MaSP]: e.target.checked }))}
                            style={{ width: '16px', height: '16px', accentColor: '#D32F2F' }}
                          />
                        </td>
                        <td>
                          <b>{it.TenSP}</b>
                          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{it.MaSP} · Dự báo bán: {it.avgDailyD}/n</div>
                        </td>
                        <td>
                          <select
                            value={curSup}
                            onChange={(e) => setReplSupplierMap((m) => ({ ...m, [it.MaSP]: e.target.value }))}
                            style={{ fontSize: '12px', padding: '4px 6px', maxWidth: '155px' }}
                          >
                            {suppliers.length > 0 ? (
                              suppliers.map((s) => {
                                const code = String(pick(s, 'MaNCC', 'mancc') || '');
                                return <option key={code} value={code}>{code} - {pick(s, 'TenNCC', 'tenncc')}</option>;
                              })
                            ) : (
                              <option value={curSup}>{it.TenNCC || curSup}</option>
                            )}
                          </select>
                        </td>
                        <td>
                          <b>{it.currentStockI}</b> {it.DonVi}
                          {it.pendingQty > 0 && <div style={{ fontSize: '11px', color: '#2563EB', fontWeight: 700 }}>Đang về: +{it.pendingQty}</div>}
                        </td>
                        <td><span className="badge-ok">Bội {it.packSize}</span></td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            value={qty}
                            onChange={(e) => setReplQtyMap((m) => ({ ...m, [it.MaSP]: Math.max(1, Number(e.target.value) || 1) }))}
                            style={{ width: '72px', padding: '4px 6px', fontSize: '12.5px', fontWeight: 700, color: '#D32F2F' }}
                          />
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{cost.toLocaleString()}đ</td>
                        <td style={{ whiteSpace: 'nowrap' }}><b>{(qty * cost).toLocaleString()}đ</b></td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Trợ lý AI Đề xuất nhập hàng thông minh */}
        <aside className="card" style={{ background: 'linear-gradient(180deg, #FFF5F5 0%, #FFFFFF 45%)', borderColor: '#FECACA', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <b style={{ color: '#D32F2F', fontSize: '14.5px' }}>Trợ lý AI Smart Replenishment</b>
            <span className="badge-danger">Khẩn cấp: {replenishCandidates.filter((x) => x.status === 'KHẨN CẤP').length}</span>
          </div>
          <div style={{ fontSize: '12px', color: '#4B5563', lineHeight: 1.5 }}>
            Dựa trên tồn kho thực tế, hàng đang đặt tại PO, mức tồn an toàn và bội số đóng gói, AI đề xuất ưu tiên nhập ngay các mặt hàng sau:
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
            {replenishCandidates.slice(0, 4).map((it) => (
              <div key={it.MaSP} style={{ background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 10px', fontSize: '12px' }}>
                <b style={{ color: '#111827' }}>{it.TenSP}</b>
                <div style={{ color: '#6B7280', marginTop: '2px' }}>
                  Tồn: <b>{it.currentStockI}</b> · Đang về PO: <b>{it.pendingQty}</b> · Cần nhập: <b style={{ color: '#D32F2F' }}>+{it.netSuggestedQ || it.suggestedQtyQ} {it.DonVi}</b>
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn-red"
            style={{ width: '100%', fontSize: '12.5px', padding: '8px 10px' }}
            onClick={() => {
              const nextSel = {};
              replenishCandidates.slice(0, 5).forEach((it) => { nextSel[it.MaSP] = true; });
              setReplSelectedMap(nextSel);
              setNotice({ type: 'success', text: 'AI đã chọn sẵn 5 mặt hàng ưu tiên nhập cao nhất bên trái. Bấm "Tạo phiếu nhập hàng loạt" để phát hành PO.' });
            }}
          >
            AI Tự động chọn Top 5 cần nhập gấp
          </button>
        </aside>
        </div>
      ) : (
      <>

      {/* Biểu đồ Dự báo tồn kho vs Nhu cầu + Sức mua theo Thứ */}
      <div className="fc-mid-grid">
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
            <div>
              <h3 style={{ color: '#D32F2F', margin: 0, fontSize: '15px' }}>
                Biểu đồ dự báo tồn kho: {activeItem?.TenSP || 'Sản phẩm'}
              </h3>
              <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '2px' }}>
                Bán TB <b>D = {activeItem?.avgDailyD} {activeItem?.DonVi}/ngày</b> · Tồn hiện tại <b>I = {activeItem?.currentStockI}</b> · Đề xuất nhập <b>Q = +{activeItem?.suggestedQtyQ} {activeItem?.DonVi}</b>
              </div>
            </div>
            {activeItem && activeItem.suggestedQtyQ > 0 && (
              <button
                type="button"
                className="btn-red"
                style={{ padding: '6px 12px', fontSize: '12px', whiteSpace: 'nowrap' }}
                disabled={creatingImportCode === activeItem.MaSP}
                onClick={() => handleCreateSuggestedImport(activeItem)}
              >
                {creatingImportCode === activeItem.MaSP ? 'Đang tạo phiếu...' : `+ Tạo phiếu nhập (+${activeItem.suggestedQtyQ})`}
              </button>
            )}
          </div>

          {trajectory && (
            <svg viewBox={`0 0 ${trajectory.w} ${trajectory.h}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Biểu đồ dự báo nhu cầu và điểm đặt lại">
              <defs>
                <marker id="fc-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                  <path d="M 0 0 L 6 3 L 0 6 Z" fill="#374151" />
                </marker>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((r) => {
                const y = trajectory.padT + trajectory.innerH - r * trajectory.innerH;
                return (
                  <g key={r}>
                    {r > 0 && <line x1={trajectory.padL} y1={y} x2={trajectory.w - trajectory.padR} y2={y} stroke="#F3F4F6" strokeWidth="1" />}
                    <text x={trajectory.padL - 7} y={y + 3.5} textAnchor="end" fontSize="9.5" fontWeight="600" fill="#4B5563">
                      {Math.round(trajectory.maxY * r)}
                    </text>
                  </g>
                );
              })}

              {/* Trục Oy & Ox */}
              <line x1={trajectory.padL} y1={trajectory.padT + trajectory.innerH} x2={trajectory.padL} y2={trajectory.padT - 12} stroke="#374151" strokeWidth="1.4" markerEnd="url(#fc-arrow)" />
              <line x1={trajectory.padL} y1={trajectory.padT + trajectory.innerH} x2={trajectory.w - trajectory.padR + 10} y2={trajectory.padT + trajectory.innerH} stroke="#374151" strokeWidth="1.4" markerEnd="url(#fc-arrow)" />
              <text x={trajectory.padL + 5} y={13} fontSize="9.5" fontWeight="700" fill="#374151">Oy: Số lượng ({activeItem?.DonVi || 'SP'})</text>
              <text x={trajectory.padL + trajectory.innerW / 2} y={trajectory.h - 4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#374151">Ox: Chu kỳ ngày dự báo</text>

              {/* Đường điểm đặt lại Reorder Point */}
              <line x1={trajectory.padL} y1={trajectory.reorderY} x2={trajectory.w - trajectory.padR} y2={trajectory.reorderY} stroke="#EF4444" strokeDasharray="4 4" strokeWidth="1.3" />
              <text x={trajectory.w - trajectory.padR} y={trajectory.reorderY - 4} textAnchor="end" fontSize="9" fontWeight="700" fill="#B91C1C">
                Điểm đặt lại: {activeItem?.reorderPoint}
              </text>

              {/* Đường nếu không nhập thêm */}
              <path
                d={trajectory.mapped.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.yBase}`).join(' ')}
                fill="none"
                stroke="#9CA3AF"
                strokeWidth="2"
                strokeDasharray="4 3"
              />

              {/* Đường dự báo sau khi nhập +Q */}
              <path
                d={trajectory.mapped.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.yProj}`).join(' ')}
                fill="none"
                stroke="#D32F2F"
                strokeWidth="2.4"
              />

              {trajectory.mapped.map((pt) => (
                <g key={pt.day}>
                  <circle cx={pt.x} cy={pt.yProj} r={pt.isArrival ? 5 : 2.8} fill={pt.isArrival ? '#16A34A' : '#D32F2F'} stroke="#FFFFFF" strokeWidth="1.2" />
                  {pt.isArrival && (
                    <g transform={`translate(${pt.x - 24}, ${Math.max(14, pt.yProj - 22)})`}>
                      <rect width="52" height="17" rx="8" fill="#16A34A" />
                      <text x="26" y="12" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FFFFFF">+{activeItem?.suggestedQtyQ}</text>
                    </g>
                  )}
                  {(pt.day % 2 === 0 || pt.isArrival) && (
                    <text x={pt.x} y={trajectory.padT + trajectory.innerH + 15} textAnchor="middle" fontSize="9" fontWeight="600" fill="#4B5563">
                      {pt.label}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          )}
        </div>

        {/* Sức mua theo Thứ trong tuần + Chi tiết công thức */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '10px' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <h3 style={{ color: '#D32F2F', margin: 0, fontSize: '15px' }}>Nhu cầu theo Thứ trong tuần</h3>
              {forecast.hasWeekendSpike && <span className="badge-warning">Cuối tuần tăng cao</span>}
            </div>
            <div style={{ fontSize: '12px', color: '#4B5563', marginBottom: '8px' }}>
              Theo dõi biến động từ Thứ 2 → Chủ nhật để tăng lượng nhập trước Thứ 6 / ngày lễ.
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {forecast.orderedWeekdays.map((d) => {
                const wPct = d.soldQty > 0 ? Math.max(10, Math.round((d.soldQty / weekdayMax) * 100)) : 8;
                return (
                  <div key={d.day} style={{ display: 'grid', gridTemplateColumns: '68px 1fr 48px', gap: '8px', alignItems: 'center', fontSize: '12px' }}>
                    <span style={{ fontWeight: d.isWeekend ? 700 : 600, color: d.isWeekend ? '#B91C1C' : '#374151' }}>{d.day}</span>
                    <div style={{ height: '8px', background: '#F3F4F6', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${wPct}%`, background: d.isWeekend ? '#D32F2F' : '#FCA5A5', borderRadius: '999px' }} />
                    </div>
                    <b style={{ textAlign: 'right', color: '#111827' }}>{d.soldQty}</b>
                  </div>
                );
              })}
            </div>
          </div>

          {activeItem && (
            <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', color: '#374151' }}>
              <b style={{ color: '#991B1B', display: 'block', marginBottom: '4px' }}>Tính nhanh cho {activeItem.MaSP}:</b>
              <div>
                Q = max(0, {activeItem.avgDailyD} × ({activeItem.leadTimeL} + {activeItem.safetyDaysS}) − {activeItem.currentStockI}) ={' '}
                <b style={{ color: '#D32F2F' }}>{activeItem.suggestedQtyQ} {activeItem.DonVi}</b>
              </div>
              <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '3px' }}>
                {activeItem.hasRealSales ? 'Tính từ lịch sử bán thực tế trong hóa đơn.' : 'Ước lượng nền theo ngưỡng an toàn danh mục (chưa có GD gần đây).'}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bảng tóm tắt đề xuất nhập hàng (Replenishment Summary) */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          <h3 style={{ color: '#D32F2F', margin: 0 }}>Bảng đề xuất nhập hàng theo nhu cầu</h3>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Tìm mã SP, tên SP, NCC..." style={{ fontSize: '12.5px', padding: '5px 9px', minWidth: '185px' }} />
            {[
              { id: 'ALL', label: `Tất cả (${forecast.items.length})` },
              { id: 'NEED_IMPORT', label: `Cần nhập (${forecast.items.filter((x) => x.suggestedQtyQ > 0).length})` },
              { id: 'URGENT', label: `Khẩn cấp (${forecast.items.filter((x) => x.status === 'KHẨN CẤP').length})` },
            ].map((f) => (
              <button key={f.id} type="button" className={`wm-query-chip ${statusFilter === f.id ? 'active' : ''}`} onClick={() => setStatusFilter(f.id)}>
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Sản phẩm &amp; NCC</th>
                <th>Tồn hiện tại (I)</th>
                <th>Bán TB / ngày (D)</th>
                <th>Điểm đặt lại</th>
                <th>Còn đủ bán</th>
                <th>Đề xuất nhập (+Q)</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.slice(0, 50).map((it) => {
                const isSelected = activeItem?.MaSP === it.MaSP;
                return (
                  <tr
                    key={it.MaSP}
                    onClick={() => setSelectedCode(it.MaSP)}
                    style={{ cursor: 'pointer', background: isSelected ? '#FFF5F5' : undefined }}
                  >
                    <td>
                      <b style={{ color: '#111827' }}>{it.TenSP}</b>
                      <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{it.MaSP} · {it.TenNCC}</div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}><b>{it.currentStockI}</b> {it.DonVi}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{it.avgDailyD} / ngày</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{it.reorderPoint} {it.DonVi}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className={it.status === 'KHẨN CẤP' ? 'badge-danger' : it.status === 'CẦN ĐẶT LẠI' ? 'badge-warning' : 'badge-ok'}>
                        {it.daysRemaining >= 99 ? '>99 ngày' : `${it.daysRemaining} ngày`}
                      </span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <b style={{ color: it.suggestedQtyQ > 0 ? '#16A34A' : '#6B7280' }}>
                        {it.suggestedQtyQ > 0 ? `+${it.suggestedQtyQ} ${it.DonVi}` : 'Đủ tồn'}
                      </b>
                    </td>
                    <td onClick={(e) => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: '5px' }}>
                        {it.suggestedQtyQ > 0 && (
                          <button
                            type="button"
                            className="btn-red"
                            style={{ padding: '4px 9px', fontSize: '11.5px' }}
                            disabled={creatingImportCode === it.MaSP}
                            onClick={() => handleCreateSuggestedImport(it)}
                          >
                            {creatingImportCode === it.MaSP ? 'Đang nhập...' : 'Tạo phiếu nhập'}
                          </button>
                        )}
                        {onOpenWarehouseProduct && (
                          <button type="button" className="btn-outline" style={{ padding: '4px 8px', fontSize: '11.5px' }} onClick={() => onOpenWarehouseProduct(it.MaSP)}>
                            Mở Kho
                          </button>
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

      {activeItem && (
        <div className="card">
          <h3 style={{ color: '#D32F2F', margin: '0 0 8px', fontSize: '15px' }}>
            Tổng hợp bổ sung theo Chi nhánh — {activeItem.TenSP} ({activeItem.MaSP})
          </h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Chi nhánh</th><th>Tồn hiện tại</th><th>Điểm đặt lại</th><th>Tồn an toàn</th><th>Đề xuất bổ sung</th></tr>
              </thead>
              <tbody>
                {WINMART_BRANCHES.slice(0, 4).map((br, bIdx) => {
                  const stockVal = Number(branchStocksMap?.[activeItem.MaSP]?.[br.id] ?? (bIdx === 0 ? activeItem.currentStockI : Math.max(2, activeItem.currentStockI - bIdx * 3)));
                  const recQ = Math.max(0, activeItem.reorderPoint + Math.round(activeItem.avgDailyD * activeItem.safetyDaysS) - stockVal);
                  return (
                    <tr key={br.id}>
                      <td><b>{br.name}</b></td>
                      <td>{stockVal} {activeItem.DonVi}</td>
                      <td>{activeItem.reorderPoint} {activeItem.DonVi}</td>
                      <td>{Math.max(2, Math.round(activeItem.avgDailyD * activeItem.safetyDaysS))} {activeItem.DonVi}</td>
                      <td><b style={{ color: recQ > 0 ? '#D32F2F' : '#16A34A' }}>{recQ > 0 ? `+${recQ} ${activeItem.DonVi}` : 'Đủ hàng'}</b></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}
