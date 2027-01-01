import { useEffect, useMemo, useState } from 'react';
import { getRecentInvoicesApi, getWarehouseProductsApi } from '../api';
import { FULL_CATALOG_PRODUCTS, syncUnifiedCatalog } from '../data/fullCatalog.js';
import { loadSharedCatalog } from '../utils/catalogSync.js';
import { getAllMovements } from '../utils/inventoryLedger.js';
import { loadLowStockConfig } from '../utils/lowStockConfig.js';
import {
  ALERT_TYPE_META,
  evaluateStoreAlerts,
  loadAlertRules,
  loadAlertsState,
  saveAlertRules,
  saveAlertsState,
} from '../utils/winmartIntelligenceEngine.js';
import {
  buildUnifiedInboxNotifications,
  loadNotifInboxState,
  saveNotifInboxState,
} from '../utils/enterpriseOpsStore.js';

const readLocalInvoicesSafe = () => {
  const seen = new Set();
  const out = [];
  ['winmart_local_synced_invoices_v1', 'winmart_pos_invoices_sync_v1'].forEach((k) => {
    try {
      const raw = localStorage.getItem(k);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return;
      parsed.forEach((row) => {
        const id = String(row?.MaHD || row?.mahd || '').trim();
        if (id && seen.has(id)) return;
        if (id) seen.add(id);
        out.push(row);
      });
    } catch {}
  });
  return out;
};

export default function AlertsCenterPage({ quickData = {}, onNavigateTab, onInspectProduct }) {
  const [products, setProducts] = useState(() =>
    Array.isArray(quickData?.quickProducts) && quickData.quickProducts.length > 0
      ? quickData.quickProducts
      : loadSharedCatalog(FULL_CATALOG_PRODUCTS)
  );
  const [invoices, setInvoices] = useState(() =>
    Array.isArray(quickData?.quickInvoices) && quickData.quickInvoices.length > 0
      ? quickData.quickInvoices
      : readLocalInvoicesSafe()
  );
  const [alertsState, setAlertsState] = useState(() => loadAlertsState());
  const [inboxState, setInboxState] = useState(() => loadNotifInboxState());
  const [inboxTab, setInboxTab] = useState('INBOX'); // 'INBOX' | 'ALERTS_RULES'
  const [inboxCatFilter, setInboxCatFilter] = useState('ALL');
  const [inboxReadFilter, setInboxReadFilter] = useState('ALL');
  const [inboxSelectedIds, setInboxSelectedIds] = useState({});
  const [rules, setRules] = useState(() => loadAlertRules());
  const [rulesDraft, setRulesDraft] = useState(() => loadAlertRules());
  const [filterType, setFilterType] = useState('ALL');
  const [statusView, setStatusView] = useState('ACTIVE'); // 'ACTIVE' | 'RESOLVED' | 'ALL'
  const [searchText, setSearchText] = useState('');
  const [notice, setNotice] = useState('');

  const inboxItems = useMemo(
    () =>
      buildUnifiedInboxNotifications({
        baseAlerts: evaluateStoreAlerts({
          products,
          invoices,
          movements: getAllMovements(),
          lowStockConfig: loadLowStockConfig(),
          rules,
          alertsState,
        }),
        invoices,
        products,
      }),
    [products, invoices, rules, alertsState, inboxState]
  );

  const filteredInboxItems = useMemo(
    () =>
      inboxItems.filter((it) => {
        if (inboxCatFilter !== 'ALL' && it.category !== inboxCatFilter) return false;
        if (inboxReadFilter === 'UNREAD' && it.isRead) return false;
        if (inboxReadFilter === 'READ' && !it.isRead) return false;
        return true;
      }),
    [inboxItems, inboxCatFilter, inboxReadFilter]
  );

  const handleBulkInboxAction = (mode) => {
    const picked = Object.keys(inboxSelectedIds).filter((k) => inboxSelectedIds[k]);
    if (picked.length === 0) return;
    const readSet = new Set(inboxState.readIds || []);
    const dismissedSet = new Set(inboxState.dismissedIds || []);
    picked.forEach((id) => {
      if (mode === 'READ') readSet.add(id);
      if (mode === 'UNREAD') readSet.delete(id);
      if (mode === 'DISMISS') dismissedSet.add(id);
    });
    const next = saveNotifInboxState({ readIds: [...readSet], dismissedIds: [...dismissedSet] });
    setInboxState(next);
    setInboxSelectedIds({});
  };

  useEffect(() => {
    Promise.all([
      getWarehouseProductsApi().catch(() => null),
      getRecentInvoicesApi().catch(() => null),
    ]).then(([prods, invs]) => {
      if (Array.isArray(prods) && prods.length > 0) setProducts(syncUnifiedCatalog(prods, {}, 'alerts-sync'));
      if (Array.isArray(invs) && invs.length > 0) {
        const local = readLocalInvoicesSafe();
        const seen = new Set();
        const merged = [];
        [...local, ...invs].forEach((r) => {
          const id = String(r?.MaHD || r?.mahd || '').trim();
          if (id && seen.has(id)) return;
          if (id) seen.add(id);
          merged.push(r);
        });
        setInvoices(merged);
      }
    });
  }, []);

  const alerts = useMemo(
    () =>
      evaluateStoreAlerts({
        products,
        invoices,
        movements: getAllMovements(),
        lowStockConfig: loadLowStockConfig(),
        rules,
        alertsState,
      }),
    [products, invoices, rules, alertsState]
  );

  const unresolvedAlerts = useMemo(() => alerts.filter((a) => !a.isResolved), [alerts]);
  const belowMinCount = unresolvedAlerts.filter((a) => a.type === 'LOW_STOCK').length;
  const outStockCount = unresolvedAlerts.filter((a) => a.type === 'OUT_OF_STOCK').length;
  const expiryAndTxCount = unresolvedAlerts.filter((a) =>
    ['NEAR_DATE', 'EXPIRED', 'UNPAID_TX', 'ABNORMAL_INVOICE'].includes(a.type)
  ).length;
  const resolvedCount = alerts.filter((a) => a.isResolved).length;

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (statusView === 'ACTIVE' && a.isResolved) return false;
      if (statusView === 'RESOLVED' && !a.isResolved) return false;
      if (filterType !== 'ALL' && a.type !== filterType) return false;
      if (searchText.trim()) {
        const hay = `${a.title} ${a.detail} ${a.productCode || ''} ${a.refCode || ''}`.toLowerCase();
        if (!hay.includes(searchText.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [alerts, statusView, filterType, searchText]);

  const toggleResolved = (alertId) => {
    const resolvedSet = new Set(alertsState.resolvedIds || []);
    const readSet = new Set(alertsState.readIds || []);
    readSet.add(alertId);
    if (resolvedSet.has(alertId)) resolvedSet.delete(alertId);
    else resolvedSet.add(alertId);
    const next = saveAlertsState({
      ...alertsState,
      readIds: [...readSet],
      resolvedIds: [...resolvedSet],
    });
    setAlertsState(next);
  };

  const toggleMuted = (alertId) => {
    const mutedSet = new Set(alertsState.mutedIds || []);
    if (mutedSet.has(alertId)) mutedSet.delete(alertId);
    else mutedSet.add(alertId);
    const next = saveAlertsState({
      ...alertsState,
      mutedIds: [...mutedSet],
    });
    setAlertsState(next);
  };

  const handleSaveRules = (e) => {
    e.preventDefault();
    const saved = saveAlertRules(rulesDraft);
    setRules(saved);
    setNotice('Đã lưu quy tắc cảnh báo tự động cho cửa hàng WinMart.');
    setTimeout(() => setNotice(''), 3000);
  };

  const featuredLowCards = unresolvedAlerts
    .filter((a) => (a.type === 'LOW_STOCK' || a.type === 'OUT_OF_STOCK') && typeof a.stock === 'number' && a.minStock > 0)
    .slice(0, 3);

  const handleQuickInspect = (a) => {
    if (a.type === 'UNDERSTAFFED_SHIFT') {
      onNavigateTab?.('staff');
    } else if (a.type === 'UNPAID_TX' || a.type === 'ABNORMAL_INVOICE') {
      onNavigateTab?.('pos');
    } else if (onInspectProduct && a.productCode) {
      onInspectProduct(a.productCode);
    } else {
      onNavigateTab?.('warehouse');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <style>{`
        .al-kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
        .al-kpi-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; padding: 13px 15px; text-align: left; cursor: pointer; }
        .al-main-grid { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(280px, 0.72fr); gap: 14px; align-items: start; }
        .al-featured-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
        @media (max-width: 1080px) { .al-main-grid { grid-template-columns: 1fr; } .al-kpi-grid { grid-template-columns: repeat(2, 1fr); } }
        @media (max-width: 560px) { .al-kpi-grid { grid-template-columns: 1fr; } }
      `}</style>

      {notice && (
        <div role="status" style={{ background: '#F0FDF4', border: '1px solid #86EFAC', color: '#166534', borderRadius: '8px', padding: '9px 14px', fontSize: '13px', fontWeight: 600 }}>
          {notice}
        </div>
      )}

      {/* 4 KPI Cards (giống ảnh 6) */}
      <div className="al-kpi-grid">
        <button type="button" className="al-kpi-card" onClick={() => { setStatusView('ACTIVE'); setFilterType('LOW_STOCK'); }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Dưới ngưỡng tối thiểu</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#D32F2F', marginTop: '4px' }}>{belowMinCount}</div>
          <div style={{ fontSize: '11.5px', color: '#991B1B', fontWeight: 600, marginTop: '2px' }}>Cần đề xuất nhập thêm</div>
        </button>

        <button type="button" className="al-kpi-card" onClick={() => { setStatusView('ACTIVE'); setFilterType('OUT_OF_STOCK'); }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Hết hàng (Tồn = 0)</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#B91C1C', marginTop: '4px' }}>{outStockCount}</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '2px' }}>Tạm ngưng bán trên POS</div>
        </button>

        <button type="button" className="al-kpi-card" onClick={() => { setStatusView('ACTIVE'); setFilterType('NEAR_DATE'); }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Cận hạn &amp; Giao dịch</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#D97706', marginTop: '4px' }}>{expiryAndTxCount}</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '2px' }}>HSD &le; {rules.nearDateDays}n / Chờ đối soát</div>
        </button>

        <button type="button" className="al-kpi-card" onClick={() => { setStatusView('RESOLVED'); setFilterType('ALL'); }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Đã xử lý</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#16A34A', marginTop: '4px' }}>{resolvedCount}</div>
          <div style={{ fontSize: '11.5px', color: '#166534', fontWeight: 600, marginTop: '2px' }}>Lưu lịch sử vận hành</div>
        </button>
      </div>

      {/* Thẻ cảnh báo tồn kho thấp nổi bật (giống ảnh 8: thanh đỏ Tồn hiện tại / Tối thiểu) */}
      {featuredLowCards.length > 0 && (
        <div className="al-featured-grid">
          {featuredLowCards.map((fc) => {
            const pct = Math.min(100, Math.round((fc.stock / Math.max(1, fc.minStock)) * 100));
            const missing = Math.max(1, fc.minStock - fc.stock);
            return (
              <div key={fc.id} className="card" style={{ borderColor: '#FCA5A5', padding: '14px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <b style={{ fontSize: '12.5px', color: '#991B1B' }}>Cảnh báo tồn kho thấp</b>
                  <span className="badge-danger">{fc.stock <= 0 ? 'Hết hàng' : 'Khẩn cấp'}</span>
                </div>
                <div style={{ fontWeight: 800, fontSize: '14.5px', color: '#111827', marginBottom: '8px' }}>
                  {fc.productName}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#4B5563', marginBottom: '3px' }}>
                  <span>Tồn kho hiện tại</span>
                  <b style={{ color: '#111827' }}>{fc.stock} {fc.unit}</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#4B5563', marginBottom: '7px' }}>
                  <span>Mức tồn kho tối thiểu</span>
                  <b style={{ color: '#111827' }}>{fc.minStock} {fc.unit}</b>
                </div>
                <div style={{ height: '7px', background: '#F3F4F6', borderRadius: '999px', overflow: 'hidden', marginBottom: '7px' }}>
                  <div style={{ height: '100%', width: `${Math.max(4, pct)}%`, background: '#D32F2F', borderRadius: '999px' }} />
                </div>
                <div style={{ fontSize: '11.5px', color: '#B91C1C', fontWeight: 600, marginBottom: '10px' }}>
                  Cần xem xét nhập thêm {missing} {fc.unit} hoặc nhiều hơn.
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" className="btn-outline" style={{ flex: 1, padding: '6px 10px', fontSize: '12px', borderColor: '#D32F2F', color: '#D32F2F' }} onClick={() => handleQuickInspect(fc)}>
                    Xem sản phẩm
                  </button>
                  <button type="button" className="btn-red" style={{ padding: '6px 10px', fontSize: '12px' }} onClick={() => toggleResolved(fc.id)}>
                    Đã xử lý
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {notice.text || notice ? (
        <div role="status" style={{ padding: '10px 14px', borderRadius: '8px', background: '#F0FDF4', border: '1px solid #86EFAC', color: '#166534', fontSize: '13px', fontWeight: 600 }}>
          {typeof notice === 'string' ? notice : notice.text}
        </div>
      ) : null}

      <div className="wm-query-chips">
        <button type="button" className={`wm-query-chip ${inboxTab === 'INBOX' ? 'active' : ''}`} onClick={() => setInboxTab('INBOX')}>
          Hộp thư Thông báo Thông minh ({inboxItems.filter((x) => !x.isRead).length} chưa đọc)
        </button>
        <button type="button" className={`wm-query-chip ${inboxTab === 'ALERTS_RULES' ? 'active' : ''}`} onClick={() => setInboxTab('ALERTS_RULES')}>
          Cảnh báo Kho &amp; Quy tắc tự động ({unresolvedAlerts.length})
        </button>
      </div>

      {inboxTab === 'INBOX' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ color: '#D32F2F', margin: 0 }}>Trung tâm Thông báo Thông minh (6 nhóm nghiệp vụ)</h3>
              <div style={{ fontSize: '12.5px', color: '#6B7280', marginTop: '2px' }}>
                Hợp nhất cảnh báo tồn kho, thông báo đơn hàng, yêu cầu phê duyệt, nhà cung cấp, doanh thu và nhắc lịch kiểm kê vào một hộp thư duy nhất.
              </div>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" className="btn-outline" style={{ padding: '5px 10px', fontSize: '12px' }} onClick={() => handleBulkInboxAction('READ')}>Đánh dấu đã đọc</button>
              <button type="button" className="btn-outline" style={{ padding: '5px 10px', fontSize: '12px' }} onClick={() => handleBulkInboxAction('UNREAD')}>Đánh dấu chưa đọc</button>
              <button type="button" className="btn-outline" style={{ padding: '5px 10px', fontSize: '12px', color: '#B91C1C', borderColor: '#FCA5A5' }} onClick={() => handleBulkInboxAction('DISMISS')}>Ẩn đã chọn</button>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {['ALL', 'Cảnh báo tồn kho', 'Thông báo đơn hàng', 'Yêu cầu phê duyệt', 'Thông báo nhà cung cấp', 'Cảnh báo doanh thu', 'Nhắc lịch kiểm kê'].map((cat) => (
                <button key={cat} type="button" className={`wm-query-chip ${inboxCatFilter === cat ? 'active' : ''}`} onClick={() => setInboxCatFilter(cat)}>
                  {cat === 'ALL' ? `Tất cả (${inboxItems.length})` : `${cat} (${inboxItems.filter((x) => x.category === cat).length})`}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[{ id: 'ALL', label: 'Tất cả' }, { id: 'UNREAD', label: `Chưa đọc (${inboxItems.filter((x) => !x.isRead).length})` }, { id: 'READ', label: 'Đã đọc' }].map((rf) => (
                <button key={rf.id} type="button" className={`wm-query-chip ${inboxReadFilter === rf.id ? 'active' : ''}`} onClick={() => setInboxReadFilter(rf.id)}>
                  {rf.label}
                </button>
              ))}
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: '36px' }}>
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả thông báo"
                      checked={filteredInboxItems.length > 0 && filteredInboxItems.every((x) => inboxSelectedIds[x.id])}
                      onChange={(e) => {
                        if (!e.target.checked) { setInboxSelectedIds({}); return; }
                        const next = {};
                        filteredInboxItems.forEach((x) => { next[x.id] = true; });
                        setInboxSelectedIds(next);
                      }}
                    />
                  </th>
                  <th>Phân loại</th>
                  <th>Nội dung thông báo</th>
                  <th>Trạng thái</th>
                  <th>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {filteredInboxItems.length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: 'center', color: '#6B7280', padding: '24px' }}>Hộp thư đang sạch, không có thông báo nào phù hợp.</td></tr>
                ) : (
                  filteredInboxItems.slice(0, 60).map((it) => (
                    <tr key={it.id} style={{ background: it.isRead ? '#FAFAFA' : '#FFFDFD', opacity: it.isRead ? 0.78 : 1 }}>
                      <td>
                        <input
                          type="checkbox"
                          checked={Boolean(inboxSelectedIds[it.id])}
                          onChange={(e) => setInboxSelectedIds((m) => ({ ...m, [it.id]: e.target.checked }))}
                        />
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className={it.severity === 'Khẩn cấp' ? 'badge-danger' : it.severity === 'Cần duyệt' ? 'badge-warning' : 'badge-ok'}>
                          {it.category}
                        </span>
                      </td>
                      <td>
                        <b style={{ color: '#111827' }}>{it.title}</b>
                        <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '2px' }}>{it.detail}</div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '12px', fontWeight: 700, color: it.isRead ? '#6B7280' : '#D32F2F' }}>
                        {it.isRead ? 'Đã đọc' : 'Chưa đọc'}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn-red"
                          style={{ padding: '4px 10px', fontSize: '12px' }}
                          onClick={() => {
                            const next = saveNotifInboxState({
                              ...inboxState,
                              readIds: [...new Set([...(inboxState.readIds || []), it.id])],
                            });
                            setInboxState(next);
                            if (it.productCode && onInspectProduct) onInspectProduct(it.productCode);
                            else if (onNavigateTab && it.targetTab) onNavigateTab(it.targetTab);
                          }}
                        >
                          Xem chi tiết
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      <>
      <div className="al-main-grid">
        {/* Danh sách cảnh báo chi tiết */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            <h3 style={{ color: '#D32F2F', margin: 0 }}>Danh sách cảnh báo tự động ({filteredAlerts.length})</h3>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Tìm sản phẩm, mã HĐ, ca..." style={{ fontSize: '12.5px', padding: '5px 9px', minWidth: '175px' }} />
              {['ACTIVE', 'RESOLVED', 'ALL'].map((sv) => (
                <button
                  key={sv}
                  type="button"
                  className={`wm-query-chip ${statusView === sv ? 'active' : ''}`}
                  onClick={() => setStatusView(sv)}
                >
                  {sv === 'ACTIVE' ? `Chưa xử lý (${unresolvedAlerts.length})` : sv === 'RESOLVED' ? `Đã xử lý (${resolvedCount})` : `Tất cả (${alerts.length})`}
                </button>
              ))}
            </div>
          </div>

          <div className="wm-query-chips" style={{ marginBottom: '10px' }}>
            <button type="button" className={`wm-query-chip ${filterType === 'ALL' ? 'active' : ''}`} onClick={() => setFilterType('ALL')}>
              Tất cả loại
            </button>
            {Object.entries(ALERT_TYPE_META).map(([typeKey, meta]) => {
              const cnt = alerts.filter((a) => a.type === typeKey && (statusView === 'ALL' ? true : statusView === 'RESOLVED' ? a.isResolved : !a.isResolved)).length;
              return (
                <button
                  key={typeKey}
                  type="button"
                  className={`wm-query-chip ${filterType === typeKey ? 'active' : ''}`}
                  onClick={() => setFilterType(filterType === typeKey ? 'ALL' : typeKey)}
                >
                  {meta.label} ({cnt})
                </button>
              );
            })}
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Cảnh báo</th>
                  <th>Loại / Điều kiện</th>
                  <th>Mức hiện tại</th>
                  <th>Thông báo</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredAlerts.length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: 'center', color: '#6B7280', padding: '24px' }}>Không có cảnh báo nào ở mục này.</td></tr>
                ) : (
                  filteredAlerts.slice(0, 60).map((a) => {
                    const meta = ALERT_TYPE_META[a.type] || { label: a.type, badgeClass: 'badge-warning' };
                    return (
                      <tr key={a.id} style={{ opacity: a.isResolved ? 0.68 : 1 }}>
                        <td>
                          <b style={{ color: '#111827', fontSize: '13px' }}>{a.title}</b>
                          <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '2px', maxWidth: '380px' }}>{a.detail}</div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span className={meta.badgeClass}>{meta.label}</span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '12.5px' }}>
                          {typeof a.stock === 'number' ? (
                            <span><b>{a.stock}</b> / Min {a.minStock} {a.unit}</span>
                          ) : (
                            <span>{a.refCode || 'Hệ thống'}</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ padding: '3px 8px', fontSize: '11.5px' }}
                            onClick={() => toggleMuted(a.id)}
                          >
                            {a.isMuted ? 'Đang tắt' : 'Đang bật'}
                          </button>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: '5px' }}>
                            <button type="button" className="btn-outline" style={{ padding: '4px 8px', fontSize: '11.5px' }} onClick={() => handleQuickInspect(a)}>
                              Kiểm tra
                            </button>
                            <button type="button" className={a.isResolved ? 'btn-outline' : 'btn-red'} style={{ padding: '4px 8px', fontSize: '11.5px' }} onClick={() => toggleResolved(a.id)}>
                              {a.isResolved ? 'Mở lại' : 'Đã xử lý'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cấu hình Quy tắc cảnh báo (giống ảnh 6 cột phải) */}
        <form className="card" onSubmit={handleSaveRules} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <h3 style={{ color: '#D32F2F', margin: 0, fontSize: '15px' }}>Quy tắc cảnh báo</h3>
          <div style={{ fontSize: '12px', color: '#6B7280' }}>
            Thiết lập ngưỡng kích hoạt và đối tượng nhận thông báo theo chuẩn cửa hàng WinMart
          </div>

          <div>
            <label htmlFor="rule-trigger" style={{ fontSize: '12px' }}>Điều kiện kích hoạt tồn kho</label>
            <select id="rule-trigger" value={rulesDraft.triggerMode} onChange={(e) => setRulesDraft((r) => ({ ...r, triggerMode: e.target.value }))} style={{ width: '100%', fontSize: '12.5px' }}>
              <option value="AT_OR_BELOW_MIN">Khi tồn &le; ngưỡng tối thiểu</option>
              <option value="NEAR_THRESHOLD_120">Cảnh báo sớm (&le; 120% ngưỡng tối thiểu)</option>
            </select>
          </div>

          <div>
            <label htmlFor="rule-hsd" style={{ fontSize: '12px' }}>Cảnh báo cận date trước (ngày)</label>
            <input id="rule-hsd" type="number" min="1" max="30" value={rulesDraft.nearDateDays} onChange={(e) => setRulesDraft((r) => ({ ...r, nearDateDays: Math.max(1, Number(e.target.value) || 3) }))} style={{ width: '100%', fontSize: '12.5px' }} />
          </div>

          <div>
            <label htmlFor="rule-inv" style={{ fontSize: '12px' }}>Ngưỡng rà soát hóa đơn giá trị cao (đ)</label>
            <input id="rule-inv" type="number" min="100000" step="100000" value={rulesDraft.highValueInvoiceVnd} onChange={(e) => setRulesDraft((r) => ({ ...r, highValueInvoiceVnd: Math.max(100000, Number(e.target.value) || 1500000) }))} style={{ width: '100%', fontSize: '12.5px' }} />
          </div>

          <div>
            <label htmlFor="rule-shift" style={{ fontSize: '12px' }}>Định biên tối thiểu mỗi ca (NV)</label>
            <input id="rule-shift" type="number" min="1" max="10" value={rulesDraft.minStaffPerShift} onChange={(e) => setRulesDraft((r) => ({ ...r, minStaffPerShift: Math.max(1, Number(e.target.value) || 2) }))} style={{ width: '100%', fontSize: '12.5px' }} />
          </div>

          <div>
            <label htmlFor="rule-interval" style={{ fontSize: '12px' }}>Tần suất quét tự động</label>
            <select id="rule-interval" value={rulesDraft.checkIntervalLabel} onChange={(e) => setRulesDraft((r) => ({ ...r, checkIntervalLabel: e.target.value }))} style={{ width: '100%', fontSize: '12.5px' }}>
              <option value="Theo thời gian thực (Mỗi giao dịch)">Theo thời gian thực (Mỗi giao dịch)</option>
              <option value="Mỗi 1 giờ (Tự động)">Mỗi 1 giờ (Tự động)</option>
              <option value="Đầu mỗi ca làm việc">Đầu mỗi ca làm việc</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px', padding: '8px', background: '#F9FAFB', borderRadius: '8px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: 0, cursor: 'pointer' }}>
              <input type="checkbox" checked={rulesDraft.notifyManager} onChange={(e) => setRulesDraft((r) => ({ ...r, notifyManager: e.target.checked }))} />
              <span>Gửi thông báo cho Cửa hàng trưởng</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: 0, cursor: 'pointer' }}>
              <input type="checkbox" checked={rulesDraft.notifyStaff} onChange={(e) => setRulesDraft((r) => ({ ...r, notifyStaff: e.target.checked }))} />
              <span>Hiển thị nhắc việc tại quầy &amp; kho</span>
            </label>
          </div>

          <button type="submit" className="btn-red" style={{ width: '100%', padding: '8px 12px', fontSize: '13px' }}>
            Lưu quy tắc cảnh báo
          </button>
        </form>
      </div>
      </>
      )}
    </div>
  );
}
