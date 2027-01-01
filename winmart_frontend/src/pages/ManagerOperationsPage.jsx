import { useEffect, useMemo, useState } from 'react';
import { getAllMovements } from '../utils/inventoryLedger.js';
import {
  APPROVAL_TYPES,
  MANAGER_APPROVAL_LIMIT_VND,
  STAFF_OPS_EVENT,
  claimMarketplaceTask,
  createStoreIncident,
  createStoreTask,
  decideApprovalRequest,
  loadApprovalQueue,
  loadStoreIncidents,
  loadStoreTarget,
  loadStoreTasks,
  saveStoreTarget,
  updateStoreIncidentStatus,
  updateStoreTaskStatus,
} from '../utils/staffOperationsStore.js';
import { FULL_CATALOG_PRODUCTS } from '../data/fullCatalog.js';
import { SectionHeader } from '../components/HierarchyUi.jsx';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

export default function ManagerOperationsPage({
  user = null,
  quickData = {},
  onNavigateTab,
}) {
  const [opsTick, setOpsTick] = useState(0);
  const [activeTab, setActiveTab] = useState('APPROVALS'); // 'APPROVALS' | 'TARGET_PROFIT' | 'TASKS' | 'INCIDENTS'
  const [notice, setNotice] = useState({ type: '', text: '' });

  // Approvals state
  const [approvalFilter, setApprovalFilter] = useState('ALL');
  const [decisionNote, setDecisionNote] = useState('');

  // Targets state
  const [storeTarget, setStoreTarget] = useState(() => loadStoreTarget());
  const [monthlyTargetDraft, setMonthlyTargetDraft] = useState(() => String(loadStoreTarget().monthlyTarget));
  const [dailyTargetDraft, setDailyTargetDraft] = useState(() => String(loadStoreTarget().dailyTarget));

  // Tasks state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskArea, setTaskArea] = useState('Quầy thu ngân & POS');
  const [taskAssigneeMaNV, setTaskAssigneeMaNV] = useState('');
  const [taskPriority, setTaskPriority] = useState('Trung bình');
  const [taskDeadline, setTaskDeadline] = useState(() => new Date().toISOString().slice(0, 10));

  // Incidents state
  const [incCategory, setIncCategory] = useState('Sự cố thanh toán');
  const [incSeverity, setIncSeverity] = useState('Trung bình');
  const [incTitle, setIncTitle] = useState('');
  const [incDetail, setIncDetail] = useState('');
  const [incResolutionMap, setIncResolutionMap] = useState({});

  useEffect(() => {
    const onOps = () => {
      setOpsTick((t) => t + 1);
      setStoreTarget(loadStoreTarget());
    };
    window.addEventListener(STAFF_OPS_EVENT, onOps);
    window.addEventListener('storage', onOps);
    return () => {
      window.removeEventListener(STAFF_OPS_EVENT, onOps);
      window.removeEventListener('storage', onOps);
    };
  }, []);

  const approvals = useMemo(() => loadApprovalQueue(), [opsTick]);
  const pendingApprovals = approvals.filter((a) => a.status === 'Chờ duyệt');
  const filteredApprovals = approvals.filter((a) => approvalFilter === 'ALL' || a.status === approvalFilter || a.type === approvalFilter);

  const tasks = useMemo(() => loadStoreTasks(), [opsTick]);
  const incidents = useMemo(() => loadStoreIncidents(), [opsTick]);
  const movements = useMemo(() => getAllMovements(), [opsTick]);

  const staffList = Array.isArray(quickData?.quickStaff) ? quickData.quickStaff : [];
  const products = Array.isArray(quickData?.quickProducts) && quickData.quickProducts.length > 0
    ? quickData.quickProducts
    : FULL_CATALOG_PRODUCTS;
  const invoices = Array.isArray(quickData?.quickInvoices) ? quickData.quickInvoices : [];

  const businessMetrics = useMemo(() => {
    const validInvoices = invoices.filter((hd) => !/hủy/i.test(String(pick(hd, 'TrangThaiThanhToan', 'OrderStatus') || '')));
    const totalRevenue = validInvoices.reduce((s, hd) => s + Number(pick(hd, 'TongTien', 'tongtien') || 0), 0);

    const prodMap = new Map();
    products.forEach((p) => {
      const code = String(pick(p, 'MaSP', 'masp') || '').trim().toUpperCase();
      if (code) prodMap.set(code, p);
    });

    let cogsTrackedRevenue = 0;
    let totalCogs = 0;
    products.forEach((p) => {
      const giaBan = Number(pick(p, 'GiaBan', 'giaban') || 0);
      const giaNhap = Number(pick(p, 'GiaNhap', 'gianhap') || 0);
      const qty = Number(pick(p, 'SoLuongTonKho', 'soluongtonkho') || 0);
      if (giaBan > 0 && giaNhap > 0 && qty > 0) {
        cogsTrackedRevenue += giaBan * qty;
        totalCogs += giaNhap * qty;
      }
    });
    const estGrossMarginPct =
      cogsTrackedRevenue > 0 ? Math.round(((cogsTrackedRevenue - totalCogs) / cogsTrackedRevenue) * 1000) / 10 : 0;
    const estGrossProfit = Math.round(totalRevenue * (estGrossMarginPct / 100));
    const completionPct = storeTarget.monthlyTarget > 0
      ? Math.round((totalRevenue / storeTarget.monthlyTarget) * 1000) / 10
      : 0;

    return {
      validOrdersCount: validInvoices.length,
      totalRevenue,
      estGrossMarginPct,
      estGrossProfit,
      completionPct,
      costCoveragePct: products.length > 0
        ? Math.round((products.filter((p) => Number(pick(p, 'GiaNhap', 'gianhap') || 0) > 0).length / products.length) * 100)
        : 0,
    };
  }, [invoices, products, storeTarget]);

  const shrinkageSummary = useMemo(() => {
    const disps = movements.filter((m) => m.type === 'DISPOSAL' || m.type === 'ADJUST' || Number(m.deltaQty || 0) < 0);
    const totalLossUnits = disps.reduce((s, m) => s + Math.abs(Number(m.deltaQty || 0)), 0);
    return {
      disps: disps.slice(0, 12),
      totalEvents: disps.length,
      totalLossUnits,
    };
  }, [movements]);

  const showToast = (type, text) => {
    setNotice({ type, text });
    setTimeout(() => setNotice({ type: '', text: '' }), 3500);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <style>{`
        .mgr-kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
        .mgr-kpi-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; padding: 14px 16px; }
        .mgr-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
        .mgr-tab { padding: 7px 14px; border-radius: 999px; font-size: 13px; font-weight: 700; cursor: pointer; border: 1px solid #E5E7EB; background: #FFFFFF; color: #374151; }
        .mgr-tab.active { background: #D32F2F; border-color: #B71C1C; color: #FFFFFF; }
        .mgr-grid-2 { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(300px, 1fr); gap: 14px; align-items: start; }
        @media (max-width: 1000px) { .mgr-kpi-grid { grid-template-columns: repeat(2, 1fr); } .mgr-grid-2 { grid-template-columns: 1fr; } }
        @media (max-width: 600px) { .mgr-kpi-grid { grid-template-columns: 1fr; } }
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

      {/* KPI Cửa hàng trưởng */}
      <div className="mgr-kpi-grid">
        <div className="mgr-kpi-card">
          <div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 700 }}>Chờ Cửa hàng trưởng duyệt</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#D32F2F', marginTop: '4px' }}>{pendingApprovals.length}</div>
          <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '2px' }}>Nhập hàng, đổi ca, kiểm kê, chi phí</div>
        </div>
        <div className="mgr-kpi-card">
          <div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 700 }}>Hoàn thành chỉ tiêu tháng</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#15803D', marginTop: '4px' }}>{businessMetrics.completionPct}%</div>
          <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '2px' }}>
            {businessMetrics.totalRevenue.toLocaleString()}đ / {storeTarget.monthlyTarget.toLocaleString()}đ
          </div>
        </div>
        <div className="mgr-kpi-card">
          <div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 700 }}>Nhiệm vụ ca đang mở</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#111827', marginTop: '4px' }}>
            {tasks.filter((t) => t.status !== 'Hoàn thành').length} / {tasks.length}
          </div>
          <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '2px' }}>Phân công nhân viên theo khu vực</div>
        </div>
        <div className="mgr-kpi-card">
          <div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 700 }}>Sự cố &amp; Biến động hao hụt</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#B45309', marginTop: '4px' }}>
            {incidents.filter((i) => i.status !== 'Đã khắc phục').length} sự cố
          </div>
          <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '2px' }}>{shrinkageSummary.totalLossUnits} ĐVT xuất hủy / điều chỉnh</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mgr-tabs" role="tablist" aria-label="Điều hành Cửa hàng trưởng WinMart">
        {[
          { id: 'APPROVALS', label: `Phê duyệt nghiệp vụ (${pendingApprovals.length} chờ)` },
          { id: 'TARGET_PROFIT', label: 'Chỉ tiêu & Lợi nhuận gộp' },
          { id: 'TASKS', label: `Nhiệm vụ cửa hàng (${tasks.filter((t) => t.status !== 'Hoàn thành').length})` },
          { id: 'INCIDENTS', label: `Sự cố & Thất thoát kho (${incidents.filter((i) => i.status !== 'Đã khắc phục').length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            className={`mgr-tab ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PHÊ DUYỆT NGHIỆP VỤ */}
      {activeTab === 'APPROVALS' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <SectionHeader
            title="Trung tâm Phê duyệt Nghiệp vụ Cửa hàng trưởng"
            description={`Hạn mức phê duyệt tại chi nhánh: tối đa ${MANAGER_APPROVAL_LIMIT_VND.toLocaleString()}đ · Yêu cầu vượt hạn mức sẽ chuyển cấp Công ty`}
            badge={`${pendingApprovals.length} chờ duyệt`}
          />

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {['ALL', 'Chờ duyệt', 'Đã duyệt', 'Từ chối', 'Chuyển cấp Công ty', ...APPROVAL_TYPES.slice(0, 3)].map((f) => (
                <button
                  key={f}
                  type="button"
                  className={approvalFilter === f ? 'btn-red' : 'btn-outline'}
                  style={{ padding: '4px 10px', fontSize: '12px' }}
                  onClick={() => setApprovalFilter(f)}
                >
                  {f === 'ALL' ? `Tất cả (${approvals.length})` : f}
                </button>
              ))}
            </div>
            <input
              value={decisionNote}
              onChange={(e) => setDecisionNote(e.target.value)}
              placeholder="Ghi chú phê duyệt / lý do từ chối..."
              style={{ minWidth: '240px', fontSize: '12.5px', padding: '6px 9px' }}
            />
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mã yêu cầu</th>
                  <th>Loại &amp; Nội dung</th>
                  <th>Người gửi</th>
                  <th>Giá trị / Hạn mức</th>
                  <th>Trạng thái</th>
                  <th>Quyết định</th>
                </tr>
              </thead>
              <tbody>
                {filteredApprovals.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: '#6B7280' }}>Không có yêu cầu phê duyệt nào phù hợp.</td></tr>
                ) : (
                  filteredApprovals.map((ap) => {
                    const overLimit = Number(ap.amount || 0) > MANAGER_APPROVAL_LIMIT_VND;
                    return (
                      <tr key={ap.id}>
                        <td>
                          <b>#{ap.id}</b>
                          <div style={{ fontSize: '11px', color: '#6B7280' }}>{ap.createdAt ? new Date(ap.createdAt).toLocaleString('vi-VN') : '-'}</div>
                        </td>
                        <td>
                          <span className="badge-warning" style={{ marginBottom: '3px', display: 'inline-block' }}>{ap.type}</span>
                          <div style={{ fontWeight: 700, color: '#111827' }}>{ap.title}</div>
                          <div style={{ fontSize: '12px', color: '#4B5563' }}>{ap.detail}</div>
                          {ap.decisionNote && <div style={{ fontSize: '11.5px', color: '#166534', marginTop: '2px' }}>Ghi chú duyệt: {ap.decisionNote}</div>}
                        </td>
                        <td>
                          <b>{ap.requesterName}</b>
                          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{ap.requesterRole}</div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {Number(ap.amount || 0) > 0 ? (
                            <>
                              <b>{Number(ap.amount).toLocaleString()}đ</b>
                              {overLimit && <div style={{ fontSize: '11px', color: '#B91C1C', fontWeight: 700 }}>Vượt hạn mức chi nhánh</div>}
                            </>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span className={ap.status === 'Đã duyệt' ? 'badge-ok' : ap.status === 'Từ chối' ? 'badge-danger' : 'badge-warning'}>
                            {ap.status}
                          </span>
                          {ap.decidedBy && <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '2px' }}>{ap.decidedBy}</div>}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {ap.status === 'Chờ duyệt' ? (
                            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                              {!overLimit ? (
                                <button
                                  type="button"
                                  className="btn-red"
                                  style={{ padding: '4px 9px', fontSize: '11.5px' }}
                                  onClick={() => {
                                    decideApprovalRequest({ id: ap.id, decision: 'Đã duyệt', note: decisionNote || 'Đồng ý theo quy trình WinMart', managerUser: user });
                                    setDecisionNote('');
                                    setOpsTick((t) => t + 1);
                                    showToast('success', `Đã phê duyệt yêu cầu #${ap.id}.`);
                                  }}
                                >
                                  Phê duyệt
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn-outline"
                                  style={{ padding: '4px 9px', fontSize: '11.5px', borderColor: '#B45309', color: '#B45309' }}
                                  onClick={() => {
                                    decideApprovalRequest({ id: ap.id, decision: 'Chuyển cấp Công ty', note: decisionNote || 'Vượt hạn mức 10trđ chi nhánh', managerUser: user });
                                    setDecisionNote('');
                                    setOpsTick((t) => t + 1);
                                    showToast('success', `Đã chuyển yêu cầu #${ap.id} lên cấp Công ty phê duyệt.`);
                                  }}
                                >
                                  Chuyển cấp trên
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn-outline"
                                style={{ padding: '4px 9px', fontSize: '11.5px', color: '#B91C1C', borderColor: '#FCA5A5' }}
                                onClick={() => {
                                  decideApprovalRequest({ id: ap.id, decision: 'Từ chối', note: decisionNote || 'Chưa đạt điều kiện nghiệp vụ', managerUser: user });
                                  setDecisionNote('');
                                  setOpsTick((t) => t + 1);
                                  showToast('success', `Đã từ chối yêu cầu #${ap.id}.`);
                                }}
                              >
                                Từ chối
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: '#6B7280' }}>Đã lưu lịch sử</span>
                          )}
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

      {/* TAB 2: CHỈ TIÊU DOANH THU & PHÂN TÍCH LỢI NHUẬN GỘP */}
      {activeTab === 'TARGET_PROFIT' && (
        <div className="mgr-grid-2">
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <SectionHeader
              title="Theo dõi Chỉ tiêu Doanh thu & Biên lợi nhuận gộp"
              description="Công thức WinMart: Tỷ lệ hoàn thành = (Doanh thu thực tế / Chỉ tiêu) × 100%"
              badge={`${businessMetrics.completionPct}% chỉ tiêu`}
            />
            <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                <span>Doanh thu thực tế ({businessMetrics.validOrdersCount} đơn hợp lệ): <b>{businessMetrics.totalRevenue.toLocaleString()}đ</b></span>
                <span>Chỉ tiêu tháng: <b style={{ color: '#D32F2F' }}>{storeTarget.monthlyTarget.toLocaleString()}đ</b></span>
              </div>
              <div style={{ height: '10px', background: '#FEE2E2', borderRadius: '999px', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, businessMetrics.completionPct)}%`, height: '100%', background: '#D32F2F', borderRadius: '999px' }} />
              </div>
              {businessMetrics.completionPct < 100 && (
                <div style={{ fontSize: '12px', color: '#B71C1C', marginTop: '6px', fontWeight: 600 }}>
                  Cảnh báo quản lý: Còn thiếu {Math.max(0, storeTarget.monthlyTarget - businessMetrics.totalRevenue).toLocaleString()}đ để đạt 100% chỉ tiêu tháng.
                </div>
              )}
            </div>

            <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px 14px', fontSize: '13px', lineHeight: 1.7 }}>
              <div><b>Phân tích giá vốn &amp; Lợi nhuận gộp (theo dữ liệu GiaNhap thực tế):</b></div>
              <div>Tỷ lệ sản phẩm đã khai báo giá vốn (GiaNhap): <b>{businessMetrics.costCoveragePct}%</b> ({products.length} mặt hàng)</div>
              <div>Biên lợi nhuận gộp bình quân danh mục: <b style={{ color: '#15803D' }}>{businessMetrics.estGrossMarginPct}%</b></div>
              <div>Lợi nhuận gộp ước tính trên doanh thu đã ghi nhận: <b style={{ color: '#D32F2F' }}>{businessMetrics.estGrossProfit.toLocaleString()}đ</b></div>
              <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>
                * Lưu ý nghiệp vụ WinMart: Doanh thu không đồng nghĩa với lợi nhuận ròng; con số trên chỉ phản ánh lợi nhuận gộp tạm tính dựa trên dữ liệu giá nhập hiện có trong kho.
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="btn-red" style={{ padding: '7px 14px', fontSize: '12.5px' }} onClick={() => onNavigateTab && onNavigateTab('report')}>
                Mở biểu đồ Báo cáo đầy đủ
              </button>
            </div>
          </div>

          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault();
              const next = saveStoreTarget({
                monthlyTarget: Number(monthlyTargetDraft || 150000000),
                dailyTarget: Number(dailyTargetDraft || 5000000),
                managerUser: user,
              });
              setStoreTarget(next);
              showToast('success', 'Đã cập nhật chỉ tiêu doanh thu chi nhánh.');
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
          >
            <b style={{ color: '#D32F2F', fontSize: '14.5px' }}>Thiết lập chỉ tiêu kinh doanh chi nhánh</b>
            <div>
              <label htmlFor="mgr-monthly-target" style={{ fontSize: '12.5px', fontWeight: 700 }}>Chỉ tiêu doanh thu tháng (đ)</label>
              <input id="mgr-monthly-target" type="number" min="1000000" step="500000" value={monthlyTargetDraft} onChange={(e) => setMonthlyTargetDraft(e.target.value)} required style={{ width: '100%' }} />
            </div>
            <div>
              <label htmlFor="mgr-daily-target" style={{ fontSize: '12.5px', fontWeight: 700 }}>Chỉ tiêu doanh thu ngày (đ)</label>
              <input id="mgr-daily-target" type="number" min="100000" step="100000" value={dailyTargetDraft} onChange={(e) => setDailyTargetDraft(e.target.value)} required style={{ width: '100%' }} />
            </div>
            <div style={{ fontSize: '11.5px', color: '#6B7280' }}>
              Cập nhật gần nhất bởi: <b>{storeTarget.updatedBy}</b>
            </div>
            <button type="submit" className="btn-red" style={{ padding: '8px 14px', fontSize: '13px' }}>Lưu chỉ tiêu mới</button>
          </form>
        </div>
      )}

      {/* TAB 3: CHỢ NHIỆM VỤ NỘI BỘ — TASK MARKETPLACE */}
      {activeTab === 'TASKS' && (
        <div className="mgr-grid-2">
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <SectionHeader
              title="Chợ nhiệm vụ nội bộ — Task Marketplace"
              description="Hệ thống & Cửa hàng trưởng đăng việc tự điều phối theo kỹ năng/ca; nhân viên tự nhận và xác nhận hoàn thành"
              badge={`${tasks.length} nhiệm vụ`}
            />
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Nhiệm vụ</th>
                    <th>Độ ưu tiên</th>
                    <th>Người nhận</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((tk) => {
                    const isOpenMarket = !tk.assigneeName || tk.assigneeName === 'Chưa nhận' || tk.status === 'Chợ nhiệm vụ';
                    return (
                      <tr key={tk.id}>
                        <td>
                          <b>#{tk.id} · {tk.title}</b>
                          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>Khu vực: {tk.area} · Kỹ năng: {tk.skillTag || 'Chung'} · Hạn: {tk.deadline}</div>
                        </td>
                        <td><span className={tk.priority === 'Cao' ? 'badge-danger' : 'badge-warning'}>{tk.priority}</span></td>
                        <td><b>{tk.assigneeName || 'Chưa nhận'}</b></td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span className={tk.status === 'Hoàn thành' ? 'badge-ok' : isOpenMarket ? 'badge-danger' : 'badge-warning'}>{tk.status}</span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: '4px' }}>
                            {isOpenMarket && (
                              <button
                                type="button"
                                className="btn-outline"
                                style={{ padding: '4px 8px', fontSize: '11.5px' }}
                                onClick={() => {
                                  claimMarketplaceTask({ taskId: tk.id, actorUser: user });
                                  setOpsTick((t) => t + 1);
                                  showToast('success', `Đã nhận xử lý nhiệm vụ #${tk.id}.`);
                                }}
                              >
                                Nhận việc
                              </button>
                            )}
                            {tk.status !== 'Hoàn thành' && (
                              <button
                                type="button"
                                className="btn-red"
                                style={{ padding: '4px 9px', fontSize: '11.5px' }}
                                onClick={() => {
                                  updateStoreTaskStatus({ taskId: tk.id, status: 'Hoàn thành', actorUser: user });
                                  setOpsTick((t) => t + 1);
                                  showToast('success', `Đã xác nhận hoàn thành nhiệm vụ #${tk.id}.`);
                                }}
                              >
                                Xác nhận xong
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

          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault();
              if (!taskTitle.trim()) return;
              const matched = staffList.find((nv) => String(nv.MaNV || nv.manv) === taskAssigneeMaNV);
              createStoreTask({
                title: taskTitle,
                area: taskArea,
                assigneeMaNV: taskAssigneeMaNV,
                assigneeName: matched ? `${matched.HoTen || matched.hoten}` : 'Chưa nhận',
                deadline: taskDeadline,
                priority: taskPriority,
                managerUser: user,
              });
              setTaskTitle('');
              setOpsTick((t) => t + 1);
              showToast('success', 'Đã đăng nhiệm vụ lên Chợ nhiệm vụ nội bộ.');
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}
          >
            <b style={{ color: '#D32F2F', fontSize: '14.5px' }}>+ Đăng nhiệm vụ lên Chợ nội bộ</b>
            <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} required placeholder="Tên nhiệm vụ (VD: Kiểm kê kệ đồ uống, Châm sữa tươi)..." style={{ fontSize: '13px', padding: '7px 9px' }} />
            <select value={taskArea} onChange={(e) => setTaskArea(e.target.value)} style={{ fontSize: '13px', padding: '7px 9px' }}>
              <option value="Quầy thu ngân & POS">Quầy thu ngân &amp; POS</option>
              <option value="Quầy hàng tươi sống">Quầy hàng tươi sống (MeatDeli/WinEco)</option>
              <option value="Kho bảo quản & HSD FEFO">Kho bảo quản &amp; HSD FEFO</option>
              <option value="Khu soạn đơn Online">Khu soạn đơn Online</option>
            </select>
            <select value={taskAssigneeMaNV} onChange={(e) => setTaskAssigneeMaNV(e.target.value)} style={{ fontSize: '13px', padding: '7px 9px' }}>
              <option value="">Mở tự nhận trên Chợ nhiệm vụ (Chưa nhận)</option>
              {staffList.map((nv) => (
                <option key={nv.MaNV || nv.manv} value={nv.MaNV || nv.manv}>
                  {nv.HoTen || nv.hoten} ({nv.ChucVu || nv.chucvu})
                </option>
              ))}
            </select>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input type="date" value={taskDeadline} onChange={(e) => setTaskDeadline(e.target.value)} style={{ flex: 1, fontSize: '12.5px' }} />
              <select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value)} style={{ flex: 1, fontSize: '12.5px' }}>
                <option value="Cao">Ưu tiên Cao</option>
                <option value="Trung bình">Trung bình</option>
                <option value="Thấp">Thấp</option>
              </select>
            </div>
            <button type="submit" className="btn-red" style={{ padding: '8px 14px', fontSize: '13px' }}>Đăng nhiệm vụ ngay</button>
          </form>
        </div>
      )}

      {/* TAB 4: SỰ CỐ & KIỂM SOÁT THẤT THOÁT KHO */}
      {activeTab === 'INCIDENTS' && (
        <div className="mgr-grid-2">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="card">
              <SectionHeader
                title="Biên bản Sự cố vận hành cửa hàng"
                description="Ghi nhận sự cố POS, hàng hỏng/cận hạn, giao sai đơn hoặc khiếu nại nâng cấp và phân công xử lý"
                badge={`${incidents.length} sự cố`}
              />
              {incidents.length === 0 ? (
                <div style={{ padding: '20px', textAlign: 'center', color: '#6B7280', fontSize: '13px' }}>Chưa ghi nhận sự cố phát sinh nào.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {incidents.map((sc) => (
                    <div key={sc.id} style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px 12px', fontSize: '12.5px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <b>#{sc.id} · [{sc.category}] {sc.title}</b>
                        <span className={sc.status === 'Đã khắc phục' ? 'badge-ok' : 'badge-danger'}>{sc.status} · {sc.severity}</span>
                      </div>
                      <div style={{ color: '#4B5563', marginTop: '3px' }}>{sc.detail}</div>
                      {sc.resolution && <div style={{ color: '#166534', marginTop: '3px' }}>Hướng khắc phục: {sc.resolution}</div>}
                      {sc.status !== 'Đã khắc phục' && (
                        <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                          <input
                            value={incResolutionMap[sc.id] || ''}
                            onChange={(e) => setIncResolutionMap((m) => ({ ...m, [sc.id]: e.target.value }))}
                            placeholder="Nhập biện pháp đã xử lý..."
                            style={{ flex: 1, fontSize: '12px', padding: '5px 8px' }}
                          />
                          <button
                            type="button"
                            className="btn-red"
                            style={{ padding: '5px 10px', fontSize: '12px' }}
                            onClick={() => {
                              updateStoreIncidentStatus({
                                incidentId: sc.id,
                                status: 'Đã khắc phục',
                                resolution: incResolutionMap[sc.id] || 'Cửa hàng trưởng đã xử lý & đóng sự cố',
                                actorUser: user,
                              });
                              setOpsTick((t) => t + 1);
                              showToast('success', `Đã đóng sự cố #${sc.id}.`);
                            }}
                          >
                            Đóng sự cố
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card">
              <SectionHeader
                title="Kiểm soát thất thoát & lịch sử xuất hủy / điều chỉnh kho"
                description="Truy vết biến động âm từ sổ kho để phân tích nguyên nhân khách quan trước khi kết luận"
                badge={`${shrinkageSummary.totalEvents} phiếu`}
              />
              {shrinkageSummary.disps.length === 0 ? (
                <div style={{ fontSize: '12.5px', color: '#6B7280' }}>Chưa ghi nhận chênh lệch xuất hủy hoặc điều chỉnh âm trong sổ kho.</div>
              ) : (
                shrinkageSummary.disps.map((mv, idx) => (
                  <div key={`${mv.id}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '6px 0', borderTop: '1px solid #F3F4F6' }}>
                    <span><b>{mv.maSP}</b> · {mv.reason || mv.type} <span style={{ color: '#6B7280' }}>({mv.actor || 'Kho'})</span></span>
                    <b style={{ color: '#B91C1C' }}>{mv.deltaQty}</b>
                  </div>
                ))
              )}
            </div>
          </div>

          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault();
              if (!incTitle.trim() || !incDetail.trim()) return;
              createStoreIncident({
                category: incCategory,
                severity: incSeverity,
                title: incTitle,
                detail: incDetail,
                reporterUser: user,
              });
              setIncTitle('');
              setIncDetail('');
              setOpsTick((t) => t + 1);
              showToast('success', 'Đã ghi nhận biên bản sự cố mới.');
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}
          >
            <b style={{ color: '#D32F2F', fontSize: '14.5px' }}>+ Ghi nhận sự cố cửa hàng</b>
            <select value={incCategory} onChange={(e) => setIncCategory(e.target.value)} style={{ fontSize: '13px', padding: '7px 9px' }}>
              <option value="Sự cố thanh toán">Sự cố thanh toán / POS</option>
              <option value="Hàng hóa hư hỏng">Hàng hóa hư hỏng / hết hạn</option>
              <option value="Đơn hàng giao sai">Đơn hàng giao sai / chậm</option>
              <option value="Thiết bị bán hàng lỗi">Thiết bị bán hàng lỗi</option>
              <option value="Khách hàng khiếu nại">Khách hàng khiếu nại</option>
            </select>
            <select value={incSeverity} onChange={(e) => setIncSeverity(e.target.value)} style={{ fontSize: '13px', padding: '7px 9px' }}>
              <option value="Thấp">Mức độ: Thấp</option>
              <option value="Trung bình">Mức độ: Trung bình</option>
              <option value="Khẩn cấp">Mức độ: Khẩn cấp</option>
            </select>
            <input value={incTitle} onChange={(e) => setIncTitle(e.target.value)} required placeholder="Tiêu đề ngắn gọn của sự cố..." style={{ fontSize: '13px', padding: '7px 9px' }} />
            <textarea rows={3} value={incDetail} onChange={(e) => setIncDetail(e.target.value)} required placeholder="Mô tả chi tiết hiện trạng & nguyên nhân ban đầu..." style={{ fontSize: '13px', padding: '7px 9px' }} />
            <button type="submit" className="btn-red" style={{ padding: '8px 14px', fontSize: '13px' }}>Lưu biên bản sự cố</button>
          </form>
        </div>
      )}
    </div>
  );
}
