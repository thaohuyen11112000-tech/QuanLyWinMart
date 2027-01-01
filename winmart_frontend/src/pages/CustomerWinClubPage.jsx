import { useEffect, useMemo, useState } from 'react';
import {
  getLoyaltyLedgerApi,
  getRecentInvoicesApi,
  registerCustomerApi,
} from '../api';
import { FULL_CATALOG_PRODUCTS } from '../data/fullCatalog.js';
import {
  findOrCreateWinxMember,
  loadWinxMembers,
  saveWinxMembers,
} from '../data/winxMemberStore.js';
import { matchesAccentInsensitive } from '../utils/winmartHelpers.js';
import {
  STAFF_OPS_EVENT,
  SUPPORT_TICKET_STATUSES,
  loadAllSupportTickets,
  replyAndUpdateSupportTicket,
} from '../utils/staffOperationsStore.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const TIERS = [
  { id: 'SILVER', name: 'Bạc', minSpend: 0, discountPct: 3, earnRate: '10.000đ = 1đ', color: '#64748B', bg: '#F1F5F9' },
  { id: 'GOLD', name: 'Vàng', minSpend: 3000000, discountPct: 5, earnRate: '10.000đ = 1đ (x2 MeatDeli/WinEco)', color: '#B45309', bg: '#FEF3C7' },
  { id: 'DIAMOND', name: 'Kim Cương', minSpend: 10000000, discountPct: 8, earnRate: '10.000đ = 1.5đ', color: '#B91C1C', bg: '#FEE2E2' },
];

const resolveTierMeta = (spent, points) => {
  const s = Number(spent || 0);
  const p = Number(points || 0);
  if (s >= 10000000 || p >= 2000) return TIERS[2];
  if (s >= 3000000 || p >= 500) return TIERS[1];
  return TIERS[0];
};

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

export default function CustomerWinClubPage({ quickData = {}, user = null, isManager = false, canUsePos = true, onOpenPos }) {
  const [viewTab, setViewTab] = useState('MEMBERS'); // 'MEMBERS' | 'SUPPORT'
  const [opsTick, setOpsTick] = useState(0);
  const [ticketFilter, setTicketFilter] = useState('ALL');
  const [selectedTicketId, setSelectedTicketId] = useState('');
  const [replyStatus, setReplyStatus] = useState('Đang xử lý');
  const [replyText, setReplyText] = useState('');
  const [members, setMembers] = useState(() => loadWinxMembers());
  const [invoices, setInvoices] = useState(() =>
    Array.isArray(quickData?.quickInvoices) && quickData.quickInvoices.length > 0
      ? quickData.quickInvoices
      : readLocalInvoicesSafe()
  );
  const [ledgerRows, setLedgerRows] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [tierFilter, setTierFilter] = useState('ALL');
  const [selectedMemberCode, setSelectedMemberCode] = useState(() => loadWinxMembers()[0]?.memberCode || '');
  const [detailTab, setDetailTab] = useState('POINTS'); // 'POINTS' | 'PURCHASES' | 'VOUCHERS' | 'FEEDBACK' | 'RECOMMEND'
  const [quickActionLog, setQuickActionLog] = useState([]);
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regBirthday, setRegBirthday] = useState('1998-01-01');
  const [regInitPoints, setRegInitPoints] = useState('100');
  const [savingReg, setSavingReg] = useState(false);
  const [notice, setNotice] = useState({ type: '', text: '' });

  useEffect(() => {
    const onOps = () => setOpsTick((t) => t + 1);
    window.addEventListener(STAFF_OPS_EVENT, onOps);
    window.addEventListener('storage', onOps);
    return () => {
      window.removeEventListener(STAFF_OPS_EVENT, onOps);
      window.removeEventListener('storage', onOps);
    };
  }, []);

  const supportTickets = useMemo(() => loadAllSupportTickets(), [opsTick]);
  const openTicketsCount = supportTickets.filter((t) => t.status !== 'Đã giải quyết').length;
  const filteredTickets = useMemo(
    () => supportTickets.filter((t) => ticketFilter === 'ALL' || t.status === ticketFilter),
    [supportTickets, ticketFilter]
  );
  const activeTicket =
    filteredTickets.find((t) => t.id === selectedTicketId) || filteredTickets[0] || null;

  useEffect(() => {
    Promise.all([
      getRecentInvoicesApi().catch(() => []),
      getLoyaltyLedgerApi('', 100).catch(() => null),
    ]).then(([invs, ledger]) => {
      const local = readLocalInvoicesSafe();
      const seen = new Set();
      const merged = [];
      [...local, ...(Array.isArray(invs) ? invs : [])].forEach((row) => {
        const id = String(pick(row, 'MaHD', 'mahd') || '').trim();
        if (id && seen.has(id)) return;
        if (id) seen.add(id);
        merged.push(row);
      });
      setInvoices(merged);
      if (ledger && Array.isArray(ledger.items)) {
        setLedgerRows(ledger.items);
      }
    });
  }, []);

  const enrichedMembers = useMemo(() => {
    const map = new Map();
    members.forEach((m) => {
      const phone = String(m.phone || '').trim();
      const code = String(m.memberCode || phone || '').trim();
      if (!code) return;
      map.set(code, {
        MaKH: code,
        HoTen: m.fullName || 'Hội viên WinClub',
        SDT: phone,
        Email: m.email || `${phone || 'member'}@winmart.vn`,
        NgaySinh: m.birthday || '1996-05-15',
        NgayDangKy: m.createdAt ? String(m.createdAt).slice(0, 10) : '2026-10-01',
        DiemTichLuy: Number(m.points || 0),
        TongChiTieu: Number(m.totalSpent || 0),
        history: Array.isArray(m.history) ? m.history : [],
      });
    });

    invoices.forEach((hd) => {
      const maKH = String(pick(hd, 'MaKH', 'makh') ?? '').trim();
      if (!maKH) return;
      const existing = map.get(maKH);
      const amt = Number(pick(hd, 'TongTien', 'tongtien') ?? 0);
      if (existing) {
        if (existing.TongChiTieu === 0) existing.TongChiTieu += amt;
      } else {
        map.set(maKH, {
          MaKH: maKH,
          HoTen: String(pick(hd, 'TenKH', 'tenkh') || `Hội viên ${maKH}`),
          SDT: String(pick(hd, 'SDT', 'sdt') || maKH),
          Email: 'winclub@winmart.vn',
          NgaySinh: '1995-08-20',
          NgayDangKy: String(pick(hd, 'NgayTao', 'ngaytao') || '2026-11-01').slice(0, 10),
          DiemTichLuy: Math.max(0, Math.round(amt / 10000)),
          TongChiTieu: amt,
          history: [],
        });
      }
    });

    return [...map.values()].map((m) => {
      const tier = resolveTierMeta(m.TongChiTieu, m.DiemTichLuy);
      const memberOrders = invoices.filter(
        (hd) => String(pick(hd, 'MaKH', 'makh') ?? '').trim() === m.MaKH || String(pick(hd, 'SDTNhanHang') ?? '').trim() === m.SDT
      );
      return {
        ...m,
        tier,
        orderCount: memberOrders.length,
        orders: memberOrders,
      };
    });
  }, [members, invoices]);

  const filteredMembers = useMemo(() => {
    return enrichedMembers.filter((m) => {
      if (tierFilter !== 'ALL' && m.tier.id !== tierFilter) return false;
      if (!searchText.trim()) return true;
      return matchesAccentInsensitive(`${m.MaKH} ${m.HoTen} ${m.SDT} ${m.Email} ${m.tier.name}`, searchText);
    });
  }, [enrichedMembers, tierFilter, searchText]);

  const activeMember = useMemo(() => {
    return (
      enrichedMembers.find((m) => m.MaKH === selectedMemberCode) ||
      filteredMembers[0] ||
      enrichedMembers[0] ||
      null
    );
  }, [enrichedMembers, filteredMembers, selectedMemberCode]);

  const smartSuggestions = useMemo(() => {
    if (!activeMember) return [];
    const productsPool =
      Array.isArray(quickData?.quickProducts) && quickData.quickProducts.length > 0
        ? quickData.quickProducts
        : FULL_CATALOG_PRODUCTS;
    const freqMap = new Map();
    const catCount = new Map();
    activeMember.orders.forEach((hd) => {
      const items = Array.isArray(hd?.items) ? hd.items : [];
      items.forEach((it) => {
        const code = String(pick(it, 'MaSP', 'masp') ?? '').trim().toUpperCase();
        if (!code) return;
        freqMap.set(code, (freqMap.get(code) || 0) + Number(pick(it, 'SoLuong', 'soluong') || 1));
      });
    });

    const boughtFirst = [...freqMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([code]) => {
        const p = productsPool.find((x) => String(pick(x, 'MaSP', 'masp') || '').toUpperCase() === code);
        if (p) {
          const cat = String(pick(p, 'TenLoai', 'tenloai') || '');
          if (cat) catCount.set(cat, (catCount.get(cat) || 0) + 1);
        }
        return p ? { ...p, reason: 'Khách đã mua nhiều lần' } : null;
      })
      .filter(Boolean);

    const topCats = [...catCount.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
    const related = productsPool
      .filter((p) => {
        const code = String(pick(p, 'MaSP', 'masp') || '').toUpperCase();
        if (freqMap.has(code)) return false;
        const cat = String(pick(p, 'TenLoai', 'tenloai') || '');
        return topCats.length > 0
          ? topCats.includes(cat)
          : /wineco|meatdeli|vinamilk|omachi/i.test(String(pick(p, 'TenSP', 'tensp') || ''));
      })
      .slice(0, 5)
      .map((p) => ({
        ...p,
        reason: topCats.length > 0 ? `Cùng nhóm ${pick(p, 'TenLoai', 'tenloai')}` : 'Hàng thiết yếu WinMart',
      }));

    return [...boughtFirst, ...related].slice(0, 6);
  }, [activeMember, quickData]);

  const totalPointsPool = enrichedMembers.reduce((s, m) => s + m.DiemTichLuy, 0);
  const memberPointsHistory = useMemo(() => {
    if (!activeMember) return [];
    const serverEntries = ledgerRows
      .filter((r) => String(r.customer_code || '').trim() === activeMember.MaKH)
      .map((r) => ({
        id: r.id || r.idempotency_key || Math.random(),
        createdAt: r.created_at || '',
        type: r.tx_type || (Number(r.points_delta) >= 0 ? 'EARN' : 'REDEEM'),
        pointsDelta: Number(r.points_delta || 0),
        note: r.note || `Hóa đơn ${r.invoice_code || ''}`,
      }));
    return [...serverEntries, ...(activeMember.history || [])].slice(0, 20);
  }, [activeMember, ledgerRows]);

  const memberCustomer360 = useMemo(() => {
    if (!activeMember) return null;
    const productsPool =
      Array.isArray(quickData?.quickProducts) && quickData.quickProducts.length > 0
        ? quickData.quickProducts
        : FULL_CATALOG_PRODUCTS;
    const prodMap = new Map(productsPool.map((p) => [String(pick(p, 'MaSP', 'masp') || '').toUpperCase(), p]));
    const catStats = {};
    activeMember.orders.forEach((hd) => {
      (Array.isArray(hd?.items) ? hd.items : []).forEach((it) => {
        const p = prodMap.get(String(pick(it, 'MaSP', 'masp') || '').toUpperCase());
        const cat = String(pick(p, 'TenLoai', 'tenloai') || 'Hàng tiêu dùng');
        catStats[cat] = (catStats[cat] || 0) + Number(pick(it, 'SoLuong', 'soluong') || 1);
      });
    });
    const favCategories = Object.entries(catStats)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, qty]) => ({ name, qty }));
    if (favCategories.length === 0) {
      favCategories.push({ name: 'Rau củ WinEco', qty: 3 }, { name: 'Sữa & Đồ uống', qty: 2 });
    }
    const orderCount = Math.max(0, Number(activeMember.orderCount || activeMember.orders.length));
    const aov = orderCount > 0 ? Math.round(activeMember.TongChiTieu / orderCount) : 0;
    const nextTier = activeMember.tier.id === 'SILVER' ? TIERS[1] : activeMember.tier.id === 'GOLD' ? TIERS[2] : null;
    const nextProgress = nextTier ? Math.min(100, Math.round((activeMember.TongChiTieu / Math.max(1, nextTier.minSpend)) * 100)) : 100;
    const cleanPhone = String(activeMember.SDT || '').replace(/\D/g, '');
    const feedbackList = supportTickets.filter(
      (tk) =>
        (cleanPhone && String(tk.customerPhone || '').replace(/\D/g, '') === cleanPhone) ||
        String(tk.customerName || '').toLowerCase() === String(activeMember.HoTen || '').toLowerCase()
    );
    const vouchers = [
      { code: 'WINX20K', label: 'Giảm 20.000đ đơn từ 199K', status: 'Đang khả dụng', expiry: '31/01/2027' },
      { code: `VIP-${activeMember.tier.id}`, label: `Ưu đãi hạng ${activeMember.tier.name} (-${activeMember.tier.discountPct}%)`, status: 'Áp dụng tự động', expiry: 'Không giới hạn' },
      ...quickActionLog.filter((q) => q.memberCode === activeMember.MaKH && q.type === 'VOUCHER'),
    ];
    return { favCategories, aov, nextTier, nextProgress, feedbackList, vouchers };
  }, [activeMember, quickData, supportTickets, quickActionLog]);

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!regName.trim() || !regPhone.trim()) {
      setNotice({ type: 'error', text: 'Vui lòng nhập đầy đủ Họ tên và Số điện thoại.' });
      return;
    }
    setSavingReg(true);
    setNotice({ type: '', text: '' });
    const pts = Math.max(0, Math.floor(Number(regInitPoints) || 0));
    try {
      await registerCustomerApi({
        TenKH: regName.trim(),
        SDT: regPhone.trim(),
        DiemTichLuy: pts,
      }).catch(() => null);

      const created = findOrCreateWinxMember(regPhone.trim(), regName.trim());
      const all = loadWinxMembers().map((m) =>
        m.phone === created.phone
          ? {
              ...m,
              email: regEmail.trim() || m.email,
              birthday: regBirthday || m.birthday,
              createdAt: new Date().toISOString(),
              points: Math.max(m.points || 0, pts),
            }
          : m
      );
      saveWinxMembers(all);
      setMembers(all);
      setSelectedMemberCode(created.memberCode);
      setShowRegisterModal(false);
      setRegName('');
      setRegPhone('');
      setRegEmail('');
      setNotice({ type: 'success', text: `Đã đăng ký thành công hội viên WinClub: ${created.fullName} (${created.memberCode}).` });
    } finally {
      setSavingReg(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <style>{`
        .wc-kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
        .wc-kpi-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; padding: 14px 16px; }
        .wc-main-grid { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(320px, 1fr); gap: 14px; align-items: start; }
        .wc-tier-ladder { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
        @media (max-width: 1040px) { .wc-main-grid { grid-template-columns: 1fr; } .wc-kpi-grid { grid-template-columns: repeat(2, 1fr); } }
        @media (max-width: 640px) { .wc-kpi-grid, .wc-tier-ladder { grid-template-columns: 1fr; } }
      `}</style>

      {notice.text && (
        <div
          role="status"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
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
          <button type="button" className="btn-outline" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => setNotice({ type: '', text: '' })}>Đóng</button>
        </div>
      )}

      {/* Thanh chuyển đổi Hội viên WinClub vs Hỗ trợ & Khiếu nại KH */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          className={viewTab === 'MEMBERS' ? 'btn-red' : 'btn-outline'}
          style={{ padding: '7px 14px', fontSize: '13px', minHeight: 'auto', borderRadius: '999px' }}
          onClick={() => setViewTab('MEMBERS')}
        >
          Hội viên WinClub ({enrichedMembers.length})
        </button>
        <button
          type="button"
          className={viewTab === 'SUPPORT' ? 'btn-red' : 'btn-outline'}
          style={{ padding: '7px 14px', fontSize: '13px', minHeight: 'auto', borderRadius: '999px' }}
          onClick={() => setViewTab('SUPPORT')}
        >
          Hỗ trợ &amp; Khiếu nại KH ({openTicketsCount} mở / {supportTickets.length})
        </button>
      </div>

      {viewTab === 'SUPPORT' ? (
        <div className="wc-main-grid">
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
              <h3 style={{ color: '#D32F2F', margin: 0 }}>Tiếp nhận Hỗ trợ &amp; Khiếu nại khách hàng</h3>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {['ALL', ...SUPPORT_TICKET_STATUSES].map((st) => (
                  <button key={st} type="button" className={`wm-query-chip ${ticketFilter === st ? 'active' : ''}`} onClick={() => setTicketFilter(st)}>
                    {st === 'ALL' ? `Tất cả (${supportTickets.length})` : st}
                  </button>
                ))}
              </div>
            </div>

            {filteredTickets.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: '#6B7280', background: '#F9FAFB', borderRadius: '8px' }}>
                Chưa có yêu cầu hỗ trợ hoặc khiếu nại nào khớp bộ lọc.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Mã phiếu</th>
                      <th>Phân loại &amp; Đơn hàng</th>
                      <th>Khách hàng</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTickets.map((tk) => (
                      <tr
                        key={tk.id}
                        onClick={() => {
                          setSelectedTicketId(tk.id);
                          setReplyStatus(tk.status === 'Đang tiếp nhận' ? 'Đang xử lý' : tk.status);
                        }}
                        style={{ cursor: 'pointer', background: activeTicket?.id === tk.id ? '#FFF5F5' : undefined }}
                      >
                        <td><b>#{tk.id}</b></td>
                        <td>
                          <div style={{ fontWeight: 700, color: '#111827' }}>{tk.category}</div>
                          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{tk.orderCode ? `Đơn #${tk.orderCode}` : 'Không gắn mã đơn'}</div>
                        </td>
                        <td>
                          <div>{tk.customerName}</div>
                          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{tk.customerPhone || '-'}</div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span className={tk.status === 'Đã giải quyết' ? 'badge-ok' : tk.status === 'Chuyển Cửa hàng trưởng' ? 'badge-danger' : 'badge-warning'}>
                            {tk.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            {!activeTicket ? (
              <div style={{ padding: '24px', textAlign: 'center', color: '#6B7280' }}>Chọn một phiếu hỗ trợ để xử lý và phản hồi cho khách hàng.</div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  replyAndUpdateSupportTicket({
                    ticketId: activeTicket.id,
                    status: replyStatus,
                    staffReply: replyText,
                    staffUser: user,
                  });
                  setReplyText('');
                  setOpsTick((t) => t + 1);
                  setNotice({ type: 'success', text: `Đã cập nhật & gửi phản hồi phiếu #${activeTicket.id} sang mục Thông báo của khách hàng.` });
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
              >
                <div style={{ borderBottom: '1px solid #F3F4F6', paddingBottom: '8px' }}>
                  <b style={{ color: '#D32F2F', fontSize: '15px' }}>Phiếu #{activeTicket.id} · {activeTicket.category}</b>
                  <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '2px' }}>
                    Khách hàng: <b>{activeTicket.customerName}</b> {activeTicket.customerPhone ? `(${activeTicket.customerPhone})` : ''}
                  </div>
                </div>
                <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px', fontSize: '13px', color: '#1F2937' }}>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6B7280', marginBottom: '4px' }}>Nội dung phản ánh của khách:</div>
                  {activeTicket.detail}
                </div>
                <div style={{ fontSize: '12px', color: '#166534', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '8px', padding: '8px 10px' }}>
                  <b>Phản hồi hiện tại:</b> {activeTicket.staffReply || 'Chưa có phản hồi'}
                </div>
                <div>
                  <label htmlFor="tk-next-status" style={{ fontSize: '12px', fontWeight: 700 }}>Cập nhật trạng thái xử lý</label>
                  <select id="tk-next-status" value={replyStatus} onChange={(e) => setReplyStatus(e.target.value)} style={{ width: '100%', fontSize: '13px', padding: '6px 8px' }}>
                    {SUPPORT_TICKET_STATUSES.map((st) => (
                      <option key={st} value={st} disabled={!isManager && st === 'Đã giải quyết' && activeTicket.category.includes('Thanh toán')}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="tk-reply-input" style={{ fontSize: '12px', fontWeight: 700 }}>Nội dung phản hồi gửi khách *</label>
                  <textarea id="tk-reply-input" rows={3} required value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="VD: Cửa hàng đã kiểm tra hóa đơn & sẽ bù sản phẩm thiếu trong 60 phút tới..." style={{ width: '100%', fontSize: '13px', padding: '7px 9px' }} />
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="submit" className="btn-red" style={{ flex: 1, padding: '8px 12px', fontSize: '13px' }}>
                    Gửi phản hồi &amp; Đồng bộ khách
                  </button>
                  {!isManager && (
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '8px 12px', fontSize: '12.5px' }}
                      onClick={() => {
                        replyAndUpdateSupportTicket({
                          ticketId: activeTicket.id,
                          status: 'Chuyển Cửa hàng trưởng',
                          staffReply: replyText || 'Đã chuyển Cửa hàng trưởng kiểm tra và phê duyệt xử lý.',
                          staffUser: user,
                        });
                        setReplyText('');
                        setOpsTick((t) => t + 1);
                        setNotice({ type: 'success', text: `Đã chuyển phiếu #${activeTicket.id} lên Cửa hàng trưởng.` });
                      }}
                    >
                      Chuyển quản lý
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* KPI tổng quan WinClub */}
      <div className="wc-kpi-grid">
        <div className="wc-kpi-card">
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Tổng hội viên WinClub</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#D32F2F', marginTop: '4px' }}>{enrichedMembers.length}</div>
          <div style={{ fontSize: '11.5px', color: '#16A34A', fontWeight: 600, marginTop: '2px' }}>Đang kích hoạt thẻ thành viên</div>
        </div>
        <div className="wc-kpi-card">
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Tổng điểm lưu hành</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#111827', marginTop: '4px' }}>{totalPointsPool.toLocaleString()} điểm</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '2px' }}>Giá trị quy đổi ~{(totalPointsPool * 100).toLocaleString()}đ</div>
        </div>
        <div className="wc-kpi-card">
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Quy tắc tích điểm</div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: '#B91C1C', marginTop: '6px' }}>10.000đ = 1 điểm</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '3px' }}>x2 với rau WinEco &amp; thịt MeatDeli</div>
        </div>
        <div className="wc-kpi-card">
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280' }}>Quy tắc đổi điểm</div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: '#15803D', marginTop: '6px' }}>100 điểm = 10.000đ</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '3px' }}>Trừ trực tiếp trên hóa đơn POS &amp; Online</div>
        </div>
      </div>

      {/* Bậc thang xếp hạng thành viên */}
      <div className="card" style={{ padding: '14px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
          <b style={{ fontSize: '14px', color: '#111827' }}>Xếp hạng thành viên WinClub (Bạc · Vàng · Kim Cương)</b>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button type="button" className={`wm-query-chip ${tierFilter === 'ALL' ? 'active' : ''}`} onClick={() => setTierFilter('ALL')}>Tất cả ({enrichedMembers.length})</button>
            {TIERS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`wm-query-chip ${tierFilter === t.id ? 'active' : ''}`}
                onClick={() => setTierFilter(tierFilter === t.id ? 'ALL' : t.id)}
              >
                Hạng {t.name} ({enrichedMembers.filter((m) => m.tier.id === t.id).length})
              </button>
            ))}
          </div>
        </div>

        <div className="wc-tier-ladder">
          {TIERS.map((t) => (
            <div key={t.id} style={{ background: t.bg, border: '1px solid #E5E7EB', borderRadius: '10px', padding: '10px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b style={{ color: t.color, fontSize: '14px' }}>Hạng {t.name}</b>
                <span style={{ fontSize: '11.5px', fontWeight: 700, color: t.color }}>Giảm {t.discountPct}%</span>
              </div>
              <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '4px' }}>
                Ngưỡng chi tiêu: <b>{t.minSpend === 0 ? 'Từ 0đ' : `${t.minSpend.toLocaleString()}đ+`}</b> · Tích: {t.earnRate}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="wc-main-grid">
        {/* Danh sách hội viên */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
            <h3 style={{ color: '#D32F2F', margin: 0 }}>Danh sách Khách hàng &amp; WinClub</h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm mã KH, tên, SĐT, email..."
                style={{ minWidth: '185px', fontSize: '13px', padding: '6px 9px' }}
              />
              <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={() => setShowRegisterModal(true)}>
                + Đăng ký hội viên
              </button>
              {canUsePos && (
                <button type="button" className="btn-outline" style={{ padding: '6px 12px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={() => onOpenPos && onOpenPos()}>
                  Mở POS quầy
                </button>
              )}
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mã KH / Hội viên</th>
                  <th>Số điện thoại</th>
                  <th>Hạng</th>
                  <th>Điểm tích lũy</th>
                  <th>Đơn hàng</th>
                  <th>Tổng chi tiêu</th>
                </tr>
              </thead>
              <tbody>
                {filteredMembers.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: '#6B7280' }}>Không tìm thấy khách hàng phù hợp.</td></tr>
                ) : (
                  filteredMembers.map((m) => {
                    const isSel = activeMember?.MaKH === m.MaKH;
                    return (
                      <tr
                        key={m.MaKH}
                        onClick={() => setSelectedMemberCode(m.MaKH)}
                        style={{ cursor: 'pointer', background: isSel ? '#FFF5F5' : undefined }}
                      >
                        <td>
                          <b style={{ color: '#111827' }}>{m.HoTen}</b>
                          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{m.MaKH} · {m.Email}</div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{m.SDT}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span style={{ background: m.tier.bg, color: m.tier.color, padding: '3px 8px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700 }}>
                            {m.tier.name}
                          </span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}><b style={{ color: '#D32F2F' }}>{m.DiemTichLuy.toLocaleString()} điểm</b></td>
                        <td style={{ textAlign: 'center' }}>{m.orderCount}</td>
                        <td style={{ whiteSpace: 'nowrap' }}><b>{m.TongChiTieu.toLocaleString()}đ</b></td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Hồ sơ chi tiết + Lịch sử điểm + Lịch sử mua + Gợi ý thông minh */}
        <div className="card">
          {!activeMember ? (
            <div style={{ textAlign: 'center', padding: '24px', color: '#6B7280' }}>Chọn một khách hàng để xem hồ sơ WinClub.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #F3F4F6', paddingBottom: '10px' }}>
                <div>
                  <div style={{ fontSize: '16px', fontWeight: 800, color: '#111827' }}>{activeMember.HoTen}</div>
                  <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '2px' }}>
                    Mã: <b>{activeMember.MaKH}</b> · SĐT: <b>{activeMember.SDT}</b>
                  </div>
                </div>
                <span style={{ background: activeMember.tier.bg, color: activeMember.tier.color, padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 800 }}>
                  Hạng {activeMember.tier.name}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 10px', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '9px 11px', fontSize: '12px', color: '#374151' }}>
                <div>Email: <b>{activeMember.Email}</b></div>
                <div>Tần suất mua: <b>{activeMember.orderCount} đơn</b> · AOV: <b>{(memberCustomer360?.aov || 0).toLocaleString()}đ</b></div>
                <div>Nhóm hàng thích: <b>{memberCustomer360?.favCategories?.map((c) => c.name).join(', ')}</b></div>
                <div>Điểm tích lũy: <b style={{ color: '#D32F2F' }}>{activeMember.DiemTichLuy.toLocaleString()} điểm</b></div>
              </div>

              {memberCustomer360 && (
                <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 11px', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <b style={{ color: '#991B1B' }}>
                      {memberCustomer360.nextTier
                        ? `Tiến độ lên hạng ${memberCustomer360.nextTier.name} (${memberCustomer360.nextProgress}%)`
                        : 'Đã đạt hạng cao nhất (Kim Cương)'}
                    </b>
                    <div style={{ display: 'flex', gap: '5px' }}>
                      <button
                        type="button"
                        className="btn-outline"
                        style={{ padding: '2px 7px', fontSize: '11px' }}
                        onClick={() => {
                          setQuickActionLog((prev) => [{ id: Date.now(), memberCode: activeMember.MaKH, type: 'SMS', label: 'SMS ưu đãi cuối tuần' }, ...prev]);
                          setNotice({ type: 'success', text: `Đã gửi tin nhắn SMS ưu đãi tới SĐT ${activeMember.SDT}.` });
                        }}
                      >
                        Gửi SMS
                      </button>
                      <button
                        type="button"
                        className="btn-red"
                        style={{ padding: '2px 8px', fontSize: '11px' }}
                        onClick={() => {
                          setQuickActionLog((prev) => [{ id: Date.now(), memberCode: activeMember.MaKH, type: 'VOUCHER', code: `GIFT${String(Date.now()).slice(-4)}`, label: 'Voucher tri ân 25.000đ', status: 'Đã cấp mới', expiry: '31/03/2027' }, ...prev]);
                          setDetailTab('VOUCHERS');
                          setNotice({ type: 'success', text: `Đã cấp Voucher tri ân 25.000đ vào hồ sơ ${activeMember.HoTen}.` });
                        }}
                      >
                        + Tặng Voucher
                      </button>
                    </div>
                  </div>
                  <div style={{ height: '6px', background: '#FEE2E2', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ width: `${memberCustomer360.nextProgress}%`, height: '100%', background: '#D32F2F' }} />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button type="button" className={`wm-query-chip ${detailTab === 'POINTS' ? 'active' : ''}`} onClick={() => setDetailTab('POINTS')}>
                  Lịch sử điểm ({memberPointsHistory.length})
                </button>
                <button type="button" className={`wm-query-chip ${detailTab === 'PURCHASES' ? 'active' : ''}`} onClick={() => setDetailTab('PURCHASES')}>
                  Lịch sử mua ({activeMember.orders.length})
                </button>
                <button type="button" className={`wm-query-chip ${detailTab === 'VOUCHERS' ? 'active' : ''}`} onClick={() => setDetailTab('VOUCHERS')}>
                  Voucher ({memberCustomer360?.vouchers?.length || 0})
                </button>
                <button type="button" className={`wm-query-chip ${detailTab === 'FEEDBACK' ? 'active' : ''}`} onClick={() => setDetailTab('FEEDBACK')}>
                  Khiếu nại ({memberCustomer360?.feedbackList?.length || 0})
                </button>
                <button type="button" className={`wm-query-chip ${detailTab === 'RECOMMEND' ? 'active' : ''}`} onClick={() => setDetailTab('RECOMMEND')}>
                  Gợi ý ({smartSuggestions.length})
                </button>
              </div>

              {detailTab === 'POINTS' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '280px', overflowY: 'auto' }}>
                  {memberPointsHistory.length === 0 ? (
                    <div style={{ fontSize: '12.5px', color: '#6B7280', padding: '12px', textAlign: 'center' }}>Chưa phát sinh giao dịch cộng/trừ điểm.</div>
                  ) : (
                    memberPointsHistory.map((tx, idx) => (
                      <div key={`${tx.id}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', border: '1px solid #F3F4F6', borderRadius: '8px', padding: '8px 10px', fontSize: '12px' }}>
                        <div>
                          <div style={{ fontWeight: 700, color: '#111827' }}>{tx.note}</div>
                          <div style={{ fontSize: '11px', color: '#6B7280' }}>{tx.createdAt ? new Date(tx.createdAt).toLocaleString('vi-VN') : 'Gần đây'}</div>
                        </div>
                        <b style={{ color: tx.pointsDelta >= 0 ? '#16A34A' : '#B91C1C', whiteSpace: 'nowrap' }}>
                          {tx.pointsDelta >= 0 ? `+${tx.pointsDelta}` : tx.pointsDelta} điểm
                        </b>
                      </div>
                    ))
                  )}
                </div>
              )}

              {detailTab === 'PURCHASES' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '280px', overflowY: 'auto' }}>
                  {activeMember.orders.length === 0 ? (
                    <div style={{ fontSize: '12.5px', color: '#6B7280', padding: '12px', textAlign: 'center' }}>Khách hàng chưa có hóa đơn ghi nhận trên hệ thống.</div>
                  ) : (
                    activeMember.orders.map((hd, idx) => (
                      <div key={`${pick(hd, 'MaHD', 'mahd')}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid #F3F4F6', borderRadius: '8px', padding: '8px 10px', fontSize: '12px' }}>
                        <div>
                          <b>#{pick(hd, 'MaHD', 'mahd')}</b> · {pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') || 'Tiền mặt'}
                          <div style={{ fontSize: '11px', color: '#6B7280' }}>{String(pick(hd, 'NgayTao', 'ngaytao') || '').replace('T', ' ').slice(0, 16)}</div>
                        </div>
                        <b style={{ color: '#D32F2F' }}>{Number(pick(hd, 'TongTien', 'tongtien') || 0).toLocaleString()}đ</b>
                      </div>
                    ))
                  )}
                </div>
              )}

              {detailTab === 'VOUCHERS' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '260px', overflowY: 'auto' }}>
                  {(memberCustomer360?.vouchers || []).map((v) => (
                    <div key={v.code} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid #FECACA', background: '#FFFDFD', borderRadius: '8px', padding: '8px 10px', fontSize: '12px' }}>
                      <div>
                        <b style={{ color: '#D32F2F' }}>{v.code}</b> — {v.label}
                        <div style={{ fontSize: '11px', color: '#6B7280' }}>HSD: {v.expiry}</div>
                      </div>
                      <span className="badge-ok">{v.status}</span>
                    </div>
                  ))}
                </div>
              )}

              {detailTab === 'FEEDBACK' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '260px', overflowY: 'auto' }}>
                  {!memberCustomer360?.feedbackList?.length ? (
                    <div style={{ fontSize: '12.5px', color: '#6B7280', padding: '14px', textAlign: 'center' }}>
                      Khách hàng chưa có phản hồi hoặc khiếu nại nào — Mức độ hài lòng tốt.
                    </div>
                  ) : (
                    memberCustomer360.feedbackList.map((fb) => (
                      <div key={fb.id} style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '8px 10px', fontSize: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <b>#{fb.id} · {fb.category}</b>
                          <span className={fb.status === 'Đã giải quyết' ? 'badge-ok' : 'badge-warning'}>{fb.status}</span>
                        </div>
                        <div style={{ color: '#374151', marginTop: '3px' }}>{fb.detail}</div>
                        {fb.staffReply && <div style={{ color: '#166534', marginTop: '3px', fontSize: '11.5px' }}>Phản hồi: {fb.staffReply}</div>}
                      </div>
                    ))
                  )}
                </div>
              )}

              {detailTab === 'RECOMMEND' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '11.5px', color: '#4B5563', background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 10px' }}>
                    <b>Gợi ý thông minh WinClub:</b> Dựa trên lịch sử hóa đơn và nhóm hàng hay mua của hội viên (chỉ phục vụ tư vấn bán hàng &amp; bảo mật thông tin cá nhân).
                  </div>
                  {smartSuggestions.map((sp) => (
                    <div key={String(pick(sp, 'MaSP', 'masp'))} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', border: '1px solid #F3F4F6', borderRadius: '8px', padding: '7px 10px', fontSize: '12px' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {pick(sp, 'TenSP', 'tensp')}
                        </div>
                        <div style={{ fontSize: '11px', color: '#6B7280' }}>{sp.reason}</div>
                      </div>
                      <b style={{ color: '#D32F2F', whiteSpace: 'nowrap' }}>{Number(pick(sp, 'GiaBan', 'giaban') || 0).toLocaleString()}đ</b>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showRegisterModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
          onClick={() => setShowRegisterModal(false)}
        >
          <form className="card" style={{ maxWidth: '420px', width: '100%' }} onClick={(e) => e.stopPropagation()} onSubmit={handleRegisterSubmit}>
            <h3 style={{ color: '#D32F2F', margin: '0 0 10px' }}>Đăng ký hội viên WinClub mới</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
              <div><label htmlFor="wc-reg-name">Họ và tên *</label><input id="wc-reg-name" value={regName} onChange={(e) => setRegName(e.target.value)} required style={{ width: '100%' }} /></div>
              <div><label htmlFor="wc-reg-phone">Số điện thoại *</label><input id="wc-reg-phone" value={regPhone} onChange={(e) => setRegPhone(e.target.value)} required style={{ width: '100%' }} /></div>
              <div><label htmlFor="wc-reg-email">Email</label><input id="wc-reg-email" type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="khachhang@gmail.com" style={{ width: '100%' }} /></div>
              <div><label htmlFor="wc-reg-dob">Ngày sinh</label><input id="wc-reg-dob" type="date" value={regBirthday} onChange={(e) => setRegBirthday(e.target.value)} style={{ width: '100%' }} /></div>
              <div><label htmlFor="wc-reg-pts">Điểm tặng mở thẻ</label><input id="wc-reg-pts" type="number" min="0" value={regInitPoints} onChange={(e) => setRegInitPoints(e.target.value)} style={{ width: '100%' }} /></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowRegisterModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={savingReg}>{savingReg ? 'Đang lưu...' : 'Xác nhận đăng ký'}</button>
            </div>
          </form>
        </div>
      )}
        </>
      )}
    </div>
  );
}
