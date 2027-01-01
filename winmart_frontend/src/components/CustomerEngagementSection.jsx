import { useEffect, useMemo, useState } from 'react';
import { DetailModal } from './HierarchyUi.jsx';
import { loadCustomerOrders } from '../utils/customerPortalStore.js';
import {
  DAILY_MISSION_TEMPLATES,
  GOLDEN_HOUR_SLOTS,
  LOYALTY_TIERS,
  REWARD_CATALOG,
  applyFriendReferralCode,
  buildBudgetSmartCart,
  claimDailyMissionReward,
  claimMissionMilestoneVoucher,
  formatCountdownHMS,
  getGoldenHourScheduleStatus,
  getNearExpiryRescueProducts,
  getPersonalizedShelves,
  getSmartCombos,
  loadEngagementState,
  redeemLoyaltyCatalogItem,
  resolveLoyaltyTier,
  scratchCardById,
  spinLuckyWheelDaily,
  switchMissionTheme,
  toggleGoldenWatchProduct,
  updateBirthdayAndClaimGift,
} from '../utils/customerEngagementStore.js';

export default function CustomerEngagementSection({
  products = [],
  wishlistCodes = [],
  winxMember = null,
  isSignedIn = false,
  onAddToCart,
  onAddManyToCart,
  onSelectProduct,
  resolveProductImageSrc,
  handleProductImgError,
  externalModalTab = '',
  onExternalModalClose,
  onToast,
}) {
  const [engState, setEngState] = useState(() => loadEngagementState());
  const [activeShowcaseTab, setActiveShowcaseTab] = useState('GOLDEN_HOUR'); // 'GOLDEN_HOUR' | 'COMBO' | 'PERSONALIZED' | 'EXPIRY'
  const [activePersonalGroup, setActivePersonalGroup] = useState('forYou');
  const [activeSlotId, setActiveSlotId] = useState(() => getGoldenHourScheduleStatus().slot.id);
  const [clockTick, setClockTick] = useState(() => Date.now());
  const [modalTab, setModalTab] = useState(externalModalTab || ''); // '' | 'MISSIONS' | 'REWARDS' | 'BUDGET' | 'SCRATCH' | 'BIRTHDAY_REF'
  const [modalNotice, setModalNotice] = useState({ type: '', text: '' });

  // Budget smart cart state
  const [budgetInput, setBudgetInput] = useState('100000');
  const [budgetPrompt, setBudgetPrompt] = useState('Tôi có 100.000đ, hãy gợi ý thực đơn cho 2 người');
  const [budgetResult, setBudgetResult] = useState(() =>
    buildBudgetSmartCart('Tôi có 100.000đ, hãy gợi ý thực đơn cho 2 người', products, 100000)
  );
  const [budgetChecked, setBudgetChecked] = useState({});

  // Birthday & Referral
  const [birthDateInput, setBirthDateInput] = useState(() => loadEngagementState().birthdayIso || '1999-12-31');
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);

  // Lucky Wheel & Scan & Go state
  const [luckySpinning, setLuckySpinning] = useState(false);
  const [luckyResult, setLuckyResult] = useState(null);
  const [scanInput, setScanInput] = useState('');
  const [scanMatchedProduct, setScanMatchedProduct] = useState(null);
  const [scanSessionItems, setScanSessionItems] = useState([]);

  // Orders snapshot for personalized recommendations
  const orders = useMemo(() => loadCustomerOrders(), [products.length, modalTab]);

  useEffect(() => {
    if (externalModalTab) setModalTab(externalModalTab);
  }, [externalModalTab]);

  useEffect(() => {
    const sync = () => setEngState(loadEngagementState());
    window.addEventListener('winmart:engagement-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('winmart:engagement-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setClockTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const res = buildBudgetSmartCart(budgetPrompt, products, Number(budgetInput || 0));
    setBudgetResult(res);
    const nextChk = {};
    res.items.forEach((p) => {
      nextChk[p.MaSP] = true;
    });
    setBudgetChecked(nextChk);
  }, [products.length]);

  const showNotice = (type, text) => {
    setModalNotice({ type, text });
    onToast?.(text);
    setTimeout(() => setModalNotice({ type: '', text: '' }), 4000);
  };

  const closeModal = () => {
    setModalTab('');
    onExternalModalClose?.();
  };

  const goldenStatus = useMemo(() => getGoldenHourScheduleStatus(new Date(clockTick)), [clockTick]);
  const currentSlot = GOLDEN_HOUR_SLOTS.find((s) => s.id === activeSlotId) || goldenStatus.slot;

  const goldenProducts = useMemo(() => {
    const cats = currentSlot.categories || [];
    const matched = (products || []).filter((p) => p.InStock && p.GiaBan > 0 && cats.includes(p.TenLoai));
    return matched.slice(0, 5);
  }, [products, currentSlot]);

  const combos = useMemo(() => getSmartCombos(products), [products]);
  const nearExpiryProducts = useMemo(() => getNearExpiryRescueProducts(products), [products]);
  const personalShelves = useMemo(
    () => getPersonalizedShelves(products, wishlistCodes, orders, engState),
    [products, wishlistCodes, orders, engState]
  );

  // Missions stats
  const missionList = DAILY_MISSION_TEMPLATES[engState.missionTheme === 'FESTIVAL' ? 'FESTIVAL' : 'STANDARD'];
  const effectiveProgress = {
    ...engState.missionProgress,
    login_today: Math.max(engState.missionProgress?.login_today || 0, isSignedIn || winxMember ? 1 : 0),
    add_favorite: Math.max(engState.missionProgress?.add_favorite || 0, wishlistCodes.length > 0 ? 1 : 0),
  };
  const completedMissionsCount = missionList.filter((m) => (effectiveProgress[m.id] || 0) >= m.target).length;

  // Loyalty stats
  const effectivePoints = Math.max(Number(winxMember?.points || 0), Number(engState.bonusPoints || 0));
  const totalSpent = Number(winxMember?.totalSpent || 0) + orders.reduce((s, o) => s + Number(o.TongTien || 0), 0);
  const currentTier = resolveLoyaltyTier(totalSpent, effectivePoints);

  const unscratchedCount = (engState.scratchCards || []).filter((c) => !c.scratched).length;

  const handleGenerateBudgetCart = (overridePrompt, overrideBudget) => {
    const pText = overridePrompt !== undefined ? overridePrompt : budgetPrompt;
    const pBudget = overrideBudget !== undefined ? overrideBudget : Number(budgetInput || 0);
    const res = buildBudgetSmartCart(pText, products, pBudget);
    setBudgetResult(res);
    const nextChk = {};
    res.items.forEach((p) => {
      nextChk[p.MaSP] = true;
    });
    setBudgetChecked(nextChk);
  };

  const budgetSelectedItems = budgetResult.items.filter((p) => budgetChecked[p.MaSP]);
  const budgetSelectedTotal = budgetSelectedItems.reduce((s, p) => s + Number(p.GiaBan || 0), 0);

  const renderMiniCard = (sp, badgeText, extraNode = null) => {
    const imgUrl = resolveProductImageSrc(sp.raw || sp);
    return (
      <div
        key={sp.MaSP}
        style={{
          background: '#FFFFFF',
          border: '1px solid #E5E7EB',
          borderRadius: '10px',
          padding: '10px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <div onClick={() => onSelectProduct?.(sp)} style={{ cursor: 'pointer' }}>
          <div style={{ position: 'relative', height: '122px', background: '#F9FAFB', borderRadius: '8px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '8px' }}>
            {badgeText && (
              <span style={{ position: 'absolute', top: '6px', left: '6px', background: '#D32F2F', color: '#FFFFFF', fontSize: '10px', fontWeight: 800, padding: '2px 7px', borderRadius: '4px', zIndex: 2 }}>
                {badgeText}
              </span>
            )}
            <img
              src={imgUrl}
              alt={sp.TenSP}
              referrerPolicy="no-referrer"
              onError={(e) => handleProductImgError?.(e, sp.raw || sp)}
              style={{ maxWidth: '88%', maxHeight: '108px', objectFit: 'contain' }}
            />
          </div>
          <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#111827', lineHeight: 1.35, minHeight: '34px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {sp.TenSP}
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '4px', gap: '4px' }}>
            <b style={{ color: '#D32F2F', fontSize: '13.5px' }}>{sp.GiaBan.toLocaleString('vi-VN')}đ</b>
            <span style={{ fontSize: '10.5px', color: '#166534', fontWeight: 600 }}>Còn {sp.MaxQty} {sp.DonVi}</span>
          </div>
        </div>
        {extraNode}
        <button
          type="button"
          className="btn-red"
          style={{ width: '100%', padding: '6px 8px', fontSize: '12px', minHeight: 'auto' }}
          disabled={!sp.InStock || sp.GiaBan <= 0}
          onClick={() => onAddToCart?.(sp, 1)}
        >
          + Thêm vào giỏ
        </button>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '14px', marginBottom: '16px' }}>
      {/* Thanh tiện ích tương tác thu hút khách hàng */}
      <div
        style={{
          background: 'linear-gradient(90deg, #FFF5F5 0%, #FFFFFF 55%, #FFFBEB 100%)',
          border: '1px solid #FECACA',
          borderRadius: '12px',
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ background: '#D32F2F', color: '#FFFFFF', fontSize: '11px', fontWeight: 800, padding: '3px 8px', borderRadius: '6px', letterSpacing: '0.3px' }}>
            WINCLUB ĐẶC QUYỀN
          </span>
          <span style={{ fontSize: '12.5px', color: '#374151' }}>
            Hạng <b style={{ color: '#B71C1C' }}>{currentTier.name}</b> · <b>{effectivePoints.toLocaleString('vi-VN')} điểm</b> · <b>{(engState.claimedVouchers || []).length} voucher</b>
          </span>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button type="button" className="btn-outline" style={{ padding: '5px 11px', fontSize: '12px', minHeight: 'auto', borderColor: '#FCA5A5', color: '#B71C1C', background: '#FFFFFF' }} onClick={() => setModalTab('MISSIONS')}>
            Thử thách hôm nay ({completedMissionsCount}/{missionList.length})
          </button>
          <button type="button" className="btn-outline" style={{ padding: '5px 11px', fontSize: '12px', minHeight: 'auto', borderColor: '#FCA5A5', color: '#B71C1C', background: '#FFFFFF' }} onClick={() => setModalTab('REWARDS')}>
            Tích điểm &amp; Đổi quà
          </button>
          <button type="button" className="btn-outline" style={{ padding: '5px 11px', fontSize: '12px', minHeight: 'auto', borderColor: '#FCA5A5', color: '#B71C1C', background: '#FFFFFF' }} onClick={() => setModalTab('BUDGET')}>
            Giỏ hàng theo ngân sách
          </button>
          <button type="button" className="btn-outline" style={{ padding: '5px 11px', fontSize: '12px', minHeight: 'auto', borderColor: unscratchedCount > 0 ? '#D32F2F' : '#FCA5A5', color: unscratchedCount > 0 ? '#FFFFFF' : '#B71C1C', background: unscratchedCount > 0 ? '#D32F2F' : '#FFFFFF' }} onClick={() => setModalTab('SCRATCH')}>
            Thẻ cào may mắn{unscratchedCount > 0 ? ` (${unscratchedCount})` : ''}
          </button>
          <button type="button" className="btn-outline" style={{ padding: '5px 11px', fontSize: '12px', minHeight: 'auto', borderColor: '#FCA5A5', color: '#B71C1C', background: '#FFFFFF' }} onClick={() => setModalTab('BIRTHDAY_REF')}>
            Quà sinh nhật &amp; Giới thiệu
          </button>
          <button type="button" className="btn-red" style={{ padding: '5px 12px', fontSize: '12px', minHeight: 'auto' }} onClick={() => setModalTab('LUCKY_WHEEL')}>
            Vòng quay may mắn
          </button>
          <button type="button" className="btn-outline" style={{ padding: '5px 11px', fontSize: '12px', minHeight: 'auto', borderColor: '#D32F2F', color: '#D32F2F', background: '#FFFFFF', fontWeight: 800 }} onClick={() => setModalTab('SCAN_GO')}>
            Scan &amp; Go (Quét mã)
          </button>
        </div>
      </div>

      {/* Khu vực Kệ Ưu đãi & Cá nhân hóa */}
      <section style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '14px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'GOLDEN_HOUR', label: 'Săn Deal Giờ Vàng' },
              { id: 'COMBO', label: `Combo Tiết Kiệm (${combos.length})` },
              { id: 'PERSONALIZED', label: 'Gợi Ý Cá Nhân Hóa' },
              { id: 'EXPIRY', label: `Hàng Giảm Giá Cuối Hạn (${nearExpiryProducts.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveShowcaseTab(t.id)}
                style={{
                  padding: '6px 13px',
                  borderRadius: '999px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: activeShowcaseTab === t.id ? '1.5px solid #D32F2F' : '1px solid #E5E7EB',
                  background: activeShowcaseTab === t.id ? '#D32F2F' : '#F9FAFB',
                  color: activeShowcaseTab === t.id ? '#FFFFFF' : '#374151',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeShowcaseTab === 'GOLDEN_HOUR' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '999px', padding: '4px 12px' }}>
              <span style={{ fontWeight: 700, color: '#B71C1C' }}>
                {goldenStatus.isLive ? `Đang diễn ra (${goldenStatus.slot.timeLabel})` : `Sắp mở (${goldenStatus.slot.timeLabel})`}
              </span>
              <b style={{ background: '#D32F2F', color: '#FFFFFF', padding: '2px 8px', borderRadius: '999px', fontVariantNumeric: 'tabular-nums' }}>
                {formatCountdownHMS(goldenStatus.remainingSeconds)}
              </b>
            </div>
          )}
        </div>

        {/* TAB 1: SĂN DEAL GIỜ VÀNG */}
        {activeShowcaseTab === 'GOLDEN_HOUR' && (
          <div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
              {GOLDEN_HOUR_SLOTS.map((slot) => {
                const isSelected = currentSlot.id === slot.id;
                const isCurrentLive = goldenStatus.isLive && goldenStatus.slot.id === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setActiveSlotId(slot.id)}
                    style={{
                      flex: '1 1 200px',
                      textAlign: 'left',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      border: isSelected ? '1.5px solid #D32F2F' : '1px solid #E5E7EB',
                      background: isSelected ? '#FFF5F5' : '#FFFFFF',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 800, color: isSelected ? '#B71C1C' : '#111827' }}>
                      <span>{slot.timeLabel}</span>
                      <span style={{ color: isCurrentLive ? '#166534' : '#6B7280' }}>{isCurrentLive ? 'Đang mở' : `-${slot.discountPct}%`}</span>
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '2px' }}>{slot.title}</div>
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '10px' }}>
              {goldenProducts.map((sp) => {
                const watched = (engState.goldenWatchlist || []).includes(sp.MaSP);
                return renderMiniCard(
                  sp,
                  `Giờ vàng · Tồn thật ${sp.MaxQty}`,
                  <button
                    type="button"
                    onClick={() => {
                      toggleGoldenWatchProduct(sp.MaSP);
                      onToast?.(watched ? `Đã bỏ theo dõi "${sp.TenSP}"` : `Đã lưu quan tâm "${sp.TenSP}" (+10đ nhiệm vụ Giờ vàng)!`);
                    }}
                    style={{
                      width: '100%',
                      padding: '4px 8px',
                      borderRadius: '6px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: watched ? '1px solid #166534' : '1px solid #D1D5DB',
                      background: watched ? '#DCFCE7' : '#F9FAFB',
                      color: watched ? '#166534' : '#374151',
                    }}
                  >
                    {watched ? 'Đã lưu quan tâm' : 'Quan tâm / Nhắc tôi'}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: COMBO TIẾT KIỆM THÔNG MINH */}
        {activeShowcaseTab === 'COMBO' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))', gap: '12px' }}>
            {combos.map((cb) => (
              <div key={cb.id} style={{ border: '1px solid #FECACA', background: '#FFF5F5', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '10px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <b style={{ fontSize: '13.5px', color: '#B71C1C' }}>{cb.title}</b>
                    <span style={{ background: '#D32F2F', color: '#FFFFFF', fontSize: '10.5px', fontWeight: 800, padding: '2px 7px', borderRadius: '999px' }}>Tiết kiệm {cb.savePct}%</span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#4B5563', marginTop: '2px', marginBottom: '8px' }}>{cb.subtitle}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', background: '#FFFFFF', borderRadius: '8px', padding: '8px', border: '1px solid #FEE2E2' }}>
                    {cb.items.map((it) => (
                      <div key={it.MaSP} onClick={() => onSelectProduct?.(it)} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', gap: '8px', cursor: 'pointer' }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#111827', fontWeight: 600 }}>• {it.TenSP}</span>
                        <span style={{ color: '#4B5563', whiteSpace: 'nowrap' }}>{it.GiaBan.toLocaleString('vi-VN')}đ</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '8px', fontSize: '12.5px' }}>
                    <span style={{ color: '#6B7280', textDecoration: 'line-through' }}>{cb.rawTotal.toLocaleString('vi-VN')}đ</span>
                    <b style={{ color: '#D32F2F', fontSize: '15px' }}>Combo: {cb.comboTotal.toLocaleString('vi-VN')}đ</b>
                  </div>
                  <button
                    type="button"
                    className="btn-red"
                    style={{ width: '100%', padding: '7px 10px', fontSize: '12.5px', minHeight: 'auto' }}
                    onClick={() => {
                      onAddManyToCart?.(cb.items.map((product) => ({ product, qty: 1 })));
                      onToast?.(`Đã thêm trọn bộ "${cb.title}" (${cb.items.length} món) vào giỏ hàng!`);
                    }}
                  >
                    + Thêm cả combo vào giỏ
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: GỢI Ý SẢN PHẨM CÁ NHÂN HÓA */}
        {activeShowcaseTab === 'PERSONALIZED' && (
          <div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
              {[
                { id: 'forYou', label: 'Dành riêng cho bạn' },
                { id: 'mayLike', label: 'Có thể bạn sẽ thích' },
                { id: 'buyAgain', label: 'Mua lại sản phẩm quen thuộc' },
                { id: 'boughtTogether', label: 'Sản phẩm thường mua cùng nhau' },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setActivePersonalGroup(g.id)}
                  style={{
                    padding: '4px 11px',
                    borderRadius: '999px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: activePersonalGroup === g.id ? '1px solid #D32F2F' : '1px solid #E5E7EB',
                    background: activePersonalGroup === g.id ? '#FFF5F5' : '#FFFFFF',
                    color: activePersonalGroup === g.id ? '#B71C1C' : '#374151',
                  }}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '10px' }}>
              {(personalShelves[activePersonalGroup] || []).map((sp) =>
                renderMiniCard(sp, sp.DiscountPercent > 0 ? `-${sp.DiscountPercent}%` : 'Gợi ý cho bạn')
              )}
            </div>
          </div>
        )}

        {/* TAB 4: SĂN HÀNG GIẢM GIÁ CUỐI HẠN (0–7 NGÀY) */}
        {activeShowcaseTab === 'EXPIRY' && (
          <div>
            <div style={{ fontSize: '12px', color: '#4B5563', marginBottom: '10px' }}>
              Hiển thị các sản phẩm còn hạn sử dụng ngắn (0–7 ngày) lấy từ dữ liệu tồn kho thật để tiết kiệm chi phí và giảm lãng phí thực phẩm:
            </div>
            {nearExpiryProducts.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#6B7280', background: '#F9FAFB', borderRadius: '8px' }}>
                Hiện tại kho không có sản phẩm cận hạn ngắn ngày nào đang mở bán.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '10px' }}>
                {nearExpiryProducts.map((sp) =>
                  renderMiniCard(sp, `Còn ${sp.SoNgayConLai} ngày${sp.DiscountPercent > 0 ? ` · -${sp.DiscountPercent}%` : ''}`)
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* MODAL TRUNG TÂM NHIỆM VỤ / ĐỔI QUÀ / GIỎ HÀNG NGÂN SÁCH / THẺ CÀO / SINH NHẬT & GIỚI THIỆU */}
      {modalTab && (
        <DetailModal
          title="Ưu đãi & Tương tác Hội viên WinMart"
          subtitle="Săn thưởng mỗi ngày, đổi quà WinClub, giỏ hàng thông minh, thẻ cào may mắn & quà sinh nhật"
          width="760px"
          onClose={closeModal}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', borderBottom: '1px solid #E5E7EB', paddingBottom: '10px' }}>
              {[
                { id: 'MISSIONS', label: 'Thử thách hôm nay' },
                { id: 'REWARDS', label: 'Tích điểm & Đổi quà' },
                { id: 'BUDGET', label: 'Giỏ hàng ngân sách' },
                { id: 'SCRATCH', label: `Thẻ cào may mắn${unscratchedCount > 0 ? ` (${unscratchedCount})` : ''}` },
                { id: 'BIRTHDAY_REF', label: 'Sinh nhật & Giới thiệu' },
                { id: 'LUCKY_WHEEL', label: 'WinMart Lucky' },
                { id: 'SCAN_GO', label: 'Scan & Go' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setModalNotice({ type: '', text: '' }); setModalTab(t.id); }}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '999px',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: modalTab === t.id ? '1.5px solid #D32F2F' : '1px solid #E5E7EB',
                    background: modalTab === t.id ? '#D32F2F' : '#FFFFFF',
                    color: modalTab === t.id ? '#FFFFFF' : '#374151',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {modalNotice.text && (
              <div
                role="status"
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  background: modalNotice.type === 'error' ? '#FEF2F2' : '#F0FDF4',
                  border: `1px solid ${modalNotice.type === 'error' ? '#FECACA' : '#86EFAC'}`,
                  color: modalNotice.type === 'error' ? '#991B1B' : '#166534',
                }}
              >
                {modalNotice.text}
              </div>
            )}

            {/* 1. THỬ THÁCH HÔM NAY */}
            {modalTab === 'MISSIONS' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '10px', padding: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '14px', color: '#B71C1C' }}>
                      Tiến độ hôm nay: {completedMissionsCount}/{missionList.length} nhiệm vụ
                    </div>
                    <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '2px' }}>
                      Hoàn thành 4/5 nhiệm vụ để nhận ngay Voucher <b>20.000đ</b> ({engState.milestoneVoucherClaimed ? 'Đã nhận hôm nay' : 'Sẵn sàng mở khóa'}).
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <select
                      value={engState.missionTheme}
                      onChange={(e) => setEngState(switchMissionTheme(e.target.value))}
                      style={{ fontSize: '12px', padding: '5px 8px', borderRadius: '6px', border: '1px solid #D1D5DB', background: '#FFFFFF' }}
                    >
                      <option value="STANDARD">Bộ nhiệm vụ Ngày thường</option>
                      <option value="FESTIVAL">Bộ nhiệm vụ Lễ / Cuối tuần</option>
                    </select>
                    <button
                      type="button"
                      className="btn-red"
                      disabled={completedMissionsCount < 4 || engState.milestoneVoucherClaimed}
                      onClick={() => {
                        const res = claimMissionMilestoneVoucher();
                        setEngState(res.state);
                        showNotice(res.ok ? 'success' : 'error', res.message);
                      }}
                    >
                      {engState.milestoneVoucherClaimed ? 'Đã nhận Voucher 20k' : 'Nhận Voucher 20.000đ (4/5)'}
                    </button>
                  </div>
                </div>

                {missionList.map((m) => {
                  const prog = effectiveProgress[m.id] || 0;
                  const done = prog >= m.target;
                  const claimed = (engState.claimedMissionIds || []).includes(m.id);
                  return (
                    <div key={m.id} style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', background: '#FFFFFF' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '13px', color: '#111827' }}>{m.title} (+{m.rewardPoints} điểm)</div>
                        <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{m.hint} · Tiến độ: <b>{Math.min(prog, m.target)}/{m.target}</b></div>
                      </div>
                      <button
                        type="button"
                        className={done && !claimed ? 'btn-red' : 'btn-outline'}
                        disabled={!done || claimed}
                        style={{ padding: '5px 12px', fontSize: '12px', minHeight: 'auto' }}
                        onClick={() => {
                          const res = claimDailyMissionReward(m.id, m.rewardPoints);
                          setEngState(res.state);
                          showNotice(res.ok ? 'success' : 'error', res.message);
                        }}
                      >
                        {claimed ? 'Đã nhận' : done ? `Nhận +${m.rewardPoints}đ` : 'Chưa xong'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 2. TÍCH ĐIỂM VÀ ĐỔI QUÀ */}
            {modalTab === 'REWARDS' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px' }}>
                  {LOYALTY_TIERS.map((tier) => {
                    const active = tier.id === currentTier.id;
                    return (
                      <div key={tier.id} style={{ border: active ? '2px solid #D32F2F' : '1px solid #E5E7EB', background: active ? '#FFF5F5' : '#FFFFFF', borderRadius: '10px', padding: '10px' }}>
                        <div style={{ fontWeight: 800, fontSize: '13.5px', color: active ? '#B71C1C' : '#111827' }}>
                          {tier.name} {active ? '(Hiện tại)' : ''}
                        </div>
                        <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#4B5563' }}>{tier.label}</div>
                        <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '4px', lineHeight: 1.4 }}>{tier.perk}</div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ fontSize: '12.5px', color: '#374151', background: '#F9FAFB', padding: '8px 12px', borderRadius: '8px' }}>
                  Quy đổi tích lũy: <b>Chi tiêu 10.000đ = 1 điểm</b>. Điểm khả dụng hiện tại của bạn: <b style={{ color: '#D32F2F' }}>{effectivePoints.toLocaleString('vi-VN')} điểm</b>.
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
                  {REWARD_CATALOG.map((rw) => (
                    <div key={rw.id} style={{ border: '1px solid #FECACA', background: '#FFF5F5', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '8px' }}>
                      <div>
                        <span style={{ background: '#D32F2F', color: '#FFFFFF', fontSize: '10.5px', fontWeight: 800, padding: '2px 7px', borderRadius: '999px' }}>{rw.badge}</span>
                        <div style={{ fontWeight: 700, fontSize: '13px', color: '#111827', marginTop: '6px' }}>{rw.title}</div>
                      </div>
                      <button
                        type="button"
                        className="btn-red"
                        disabled={effectivePoints < rw.costPoints}
                        onClick={() => {
                          const res = redeemLoyaltyCatalogItem({
                            rewardId: rw.id,
                            winxPhone: winxMember?.phone || '',
                            currentPoints: effectivePoints,
                          });
                          if (res.state) setEngState(res.state);
                          showNotice(res.ok ? 'success' : 'error', res.message);
                        }}
                      >
                        Đổi {rw.costPoints} điểm
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 3. GIỎ HÀNG THÔNG MINH THEO NGÂN SÁCH */}
            {modalTab === 'BUDGET' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[
                    { budget: 50000, prompt: 'Gợi ý các món ăn sáng nhanh dưới 50.000đ' },
                    { budget: 100000, prompt: 'Tôi có 100.000đ, hãy gợi ý thực đơn cho 2 người' },
                    { budget: 250000, prompt: 'Tôi muốn mua đồ ăn cho gia đình 4 người trong 3 ngày' },
                  ].map((p) => (
                    <button
                      key={p.budget}
                      type="button"
                      className="btn-outline"
                      style={{ padding: '4px 10px', fontSize: '11.5px', minHeight: 'auto' }}
                      onClick={() => {
                        setBudgetInput(String(p.budget));
                        setBudgetPrompt(p.prompt);
                        handleGenerateBudgetCart(p.prompt, p.budget);
                      }}
                    >
                      {p.budget.toLocaleString('vi-VN')}đ: {p.prompt.slice(0, 28)}...
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    value={budgetPrompt}
                    onChange={(e) => setBudgetPrompt(e.target.value)}
                    placeholder="Nhập nhu cầu & ngân sách của bạn..."
                    style={{ flex: 2, minWidth: '220px', padding: '7px 10px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '12.5px' }}
                  />
                  <input
                    type="number"
                    min={20000}
                    step={10000}
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    placeholder="Ngân sách (VNĐ)"
                    style={{ width: '130px', padding: '7px 10px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '12.5px' }}
                  />
                  <button type="button" className="btn-red" onClick={() => handleGenerateBudgetCart()}>
                    Gợi ý giỏ hàng
                  </button>
                </div>

                <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '10px 12px', background: '#F9FAFB' }}>
                  <div style={{ fontWeight: 700, fontSize: '13px', color: '#B71C1C', marginBottom: '8px' }}>
                    Đề xuất "{budgetResult.themeLabel}" trong ngân sách {budgetResult.budgetVnd.toLocaleString('vi-VN')}đ:
                  </div>
                  {budgetResult.items.map((sp) => (
                    <label key={sp.MaSP} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '6px 0', borderBottom: '1px dashed #E5E7EB', cursor: 'pointer', fontSize: '12.5px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(budgetChecked[sp.MaSP])}
                          onChange={(e) => setBudgetChecked((prev) => ({ ...prev, [sp.MaSP]: e.target.checked }))}
                          style={{ accentColor: '#D32F2F' }}
                        />
                        <b>{sp.TenSP}</b> ({sp.DonVi})
                      </span>
                      <b style={{ color: '#D32F2F', whiteSpace: 'nowrap' }}>{sp.GiaBan.toLocaleString('vi-VN')}đ</b>
                    </label>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontSize: '13px' }}>
                      Tổng dự kiến ({budgetSelectedItems.length} món): <b style={{ color: '#D32F2F', fontSize: '15px' }}>{budgetSelectedTotal.toLocaleString('vi-VN')}đ</b>
                    </div>
                    <button
                      type="button"
                      className="btn-red"
                      disabled={budgetSelectedItems.length === 0}
                      onClick={() => {
                        onAddManyToCart?.(budgetSelectedItems.map((product) => ({ product, qty: 1 })));
                        showNotice('success', `Đã thêm ${budgetSelectedItems.length} sản phẩm gợi ý vào giỏ hàng!`);
                      }}
                    >
                      + Thêm toàn bộ vào giỏ hàng
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 4. THẺ CÀO MAY MẮN */}
            {modalTab === 'SCRATCH' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '12px' }}>
                {(engState.scratchCards || []).map((card) => (
                  <div
                    key={card.id}
                    style={{
                      border: '2px solid #F59E0B',
                      borderRadius: '12px',
                      padding: '14px',
                      background: card.scratched ? '#FFFBEB' : 'linear-gradient(135deg, #D32F2F 0%, #991B1B 100%)',
                      color: card.scratched ? '#111827' : '#FFFFFF',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '10px',
                      minHeight: '155px',
                    }}
                  >
                    <div style={{ fontSize: '11.5px', fontWeight: 700, opacity: 0.9 }}>
                      Thẻ cào đơn #{card.orderCode}
                    </div>
                    {card.scratched ? (
                      <>
                        <div style={{ fontSize: '15px', fontWeight: 900, color: '#B71C1C' }}>{card.prizeLabel}</div>
                        {card.voucherCode && (
                          <div style={{ fontSize: '12px', background: '#FFFFFF', border: '1px dashed #D32F2F', borderRadius: '6px', padding: '4px 8px', fontWeight: 800 }}>
                            Mã: {card.voucherCode} (đã lưu vào ví)
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div style={{ fontSize: '13px', fontWeight: 700, background: 'rgba(255,255,255,0.2)', borderRadius: '8px', padding: '16px 10px', border: '1px dashed rgba(255,255,255,0.65)' }}>
                          Lớp bạc phủ may mắn — Bấm để cào nhận thưởng!
                        </div>
                        <button
                          type="button"
                          style={{ background: '#FBBF24', color: '#78350F', border: 'none', borderRadius: '8px', padding: '7px 12px', fontWeight: 900, fontSize: '12.5px', cursor: 'pointer' }}
                          onClick={() => {
                            const res = scratchCardById(card.id);
                            setEngState(res.state);
                            showNotice('success', `Chúc mừng bạn trúng: ${res.card?.prizeLabel}!`);
                          }}
                        >
                          Cào thẻ ngay
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 5. QUÀ SINH NHẬT & GIỚI THIỆU BẠN BÈ */}
            {modalTab === 'BIRTHDAY_REF' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '12px' }}>
                <div style={{ border: '1px solid #FECACA', background: '#FFF5F5', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <b style={{ color: '#B71C1C', fontSize: '14px' }}>Quà sinh nhật khách hàng</b>
                  <div style={{ fontSize: '12px', color: '#4B5563' }}>
                    Nhập ngày sinh để hệ thống tự động gửi lời chúc &amp; tặng Voucher <b>HAPPYBD50 (50.000đ)</b> trong tháng sinh nhật.
                  </div>
                  <input
                    type="date"
                    value={birthDateInput}
                    onChange={(e) => setBirthDateInput(e.target.value)}
                    style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '12.5px', background: '#FFFFFF' }}
                  />
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => {
                        const res = updateBirthdayAndClaimGift(birthDateInput, { forceClaim: false });
                        setEngState(res.state);
                        showNotice('success', res.message);
                      }}
                    >
                      Lưu ngày sinh
                    </button>
                    <button
                      type="button"
                      className="btn-red"
                      onClick={() => {
                        const res = updateBirthdayAndClaimGift(birthDateInput, { forceClaim: true });
                        setEngState(res.state);
                        showNotice('success', res.message);
                      }}
                    >
                      Nhận quà sinh nhật tháng này
                    </button>
                  </div>
                </div>

                <div style={{ border: '1px solid #E5E7EB', background: '#FFFFFF', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <b style={{ color: '#B71C1C', fontSize: '14px' }}>Giới thiệu bạn bè nhận thưởng</b>
                  <div style={{ fontSize: '12px', color: '#4B5563' }}>
                    Chia sẻ mã giới thiệu của bạn. Khi bạn bè đăng ký và mua đơn đầu tiên, cả hai nhận ngay <b>+30 điểm &amp; Voucher 20.000đ</b>.
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', background: '#F9FAFB', padding: '7px 10px', borderRadius: '8px', border: '1px dashed #D32F2F' }}>
                    <span style={{ flex: 1, fontWeight: 900, fontSize: '14px', color: '#B71C1C' }}>{engState.referralCode}</span>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '4px 10px', fontSize: '11.5px', minHeight: 'auto' }}
                      onClick={() => {
                        navigator?.clipboard?.writeText?.(engState.referralCode).catch(() => {});
                        setCopiedRef(true);
                        setTimeout(() => setCopiedRef(false), 1800);
                      }}
                    >
                      {copiedRef ? 'Đã chép' : 'Sao chép mã'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      value={friendCodeInput}
                      onChange={(e) => setFriendCodeInput(e.target.value.toUpperCase())}
                      placeholder="Nhập mã bạn bè (VD: WIN-2026)"
                      style={{ flex: 1, padding: '7px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '12.5px' }}
                    />
                    <button
                      type="button"
                      className="btn-red"
                      onClick={() => {
                        const res = applyFriendReferralCode(friendCodeInput);
                        setEngState(res.state);
                        showNotice(res.ok ? 'success' : 'error', res.message);
                      }}
                    >
                      Nhận thưởng
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 6. WINMART LUCKY — VÒNG QUAY MAY MẮN MỖI NGÀY */}
            {modalTab === 'LUCKY_WHEEL' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 1fr) minmax(0, 1.3fr)', gap: '14px', alignItems: 'center' }}>
                <div style={{ textAlign: 'center', padding: '14px', borderRadius: '12px', background: 'linear-gradient(135deg, #FFF5F5 0%, #FFFBEB 100%)', border: '1px solid #FECACA' }}>
                  <div
                    style={{
                      width: '170px',
                      height: '170px',
                      margin: '0 auto 12px',
                      borderRadius: '50%',
                      border: '6px solid #D32F2F',
                      background: 'conic-gradient(#DC2626 0 60deg, #F59E0B 60deg 120deg, #16A34A 120deg 180deg, #2563EB 180deg 240deg, #9333EA 240deg 300deg, #EA580C 300deg 360deg)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'transform 1.1s ease-out',
                      transform: luckySpinning ? 'rotate(1080deg)' : 'rotate(0deg)',
                      boxShadow: '0 8px 20px rgba(211,47,47,0.22)',
                    }}
                  >
                    <div style={{ width: '58px', height: '58px', borderRadius: '50%', background: '#FFFFFF', color: '#D32F2F', fontWeight: 900, fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 6px rgba(0,0,0,0.2)' }}>
                      WIN+
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-red"
                    disabled={luckySpinning}
                    onClick={() => {
                      setLuckySpinning(true);
                      setTimeout(() => {
                        const isWeekend = [0, 6].includes(new Date().getDay());
                        const res = spinLuckyWheelDaily({ memberPhone: winxMember?.phone || '', isWeekendOrHoliday: isWeekend });
                        setEngState(res.state);
                        setLuckyResult(res);
                        setLuckySpinning(false);
                        showNotice(res.ok ? 'success' : 'error', res.message);
                      }, 700);
                    }}
                    style={{ width: '100%', padding: '9px 14px', fontSize: '13.5px', fontWeight: 800 }}
                  >
                    {luckySpinning ? 'Đang quay thưởng...' : 'Quay miễn phí hôm nay'}
                  </button>
                  <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '6px' }}>
                    Mỗi ngày 1 lượt miễn phí (2 lượt cuối tuần) — Không yêu cầu mua hàng.
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {luckyResult?.prize && (
                    <div style={{ background: '#F0FDF4', border: '1px solid #86EFAC', borderRadius: '8px', padding: '10px 12px', fontSize: '13px', color: '#166534' }}>
                      <b>Kết quả vừa quay:</b> {luckyResult.prize.label}
                    </div>
                  )}
                  <b style={{ fontSize: '13px', color: '#111827' }}>Lịch sử nhận thưởng WinMart Lucky</b>
                  {(engState.luckyHistory || []).length === 0 ? (
                    <div style={{ fontSize: '12px', color: '#6B7280' }}>Bạn chưa quay hôm nay — bấm nút Quay để nhận quà ngay!</div>
                  ) : (
                    (engState.luckyHistory || []).slice(0, 6).map((h) => (
                      <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '6px 9px', border: '1px solid #E5E7EB', borderRadius: '6px' }}>
                        <b style={{ color: '#B71C1C' }}>{h.label}</b>
                        <span style={{ color: '#6B7280' }}>{String(h.spunAt || '').slice(0, 10)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* 7. WINMART SCAN & GO — QUÉT MÃ MUA SẮM */}
            {modalTab === 'SCAN_GO' && (() => {
              const handleLookupBarcode = (rawCode) => {
                const q = String(rawCode || scanInput || '').trim().toLowerCase();
                if (!q) return;
                const found = (products || []).find(
                  (p) =>
                    String(p.MaSP || '').toLowerCase() === q ||
                    String(p.Barcode || '').toLowerCase() === q ||
                    String(p.TenSP || '').toLowerCase().includes(q)
                );
                if (!found) {
                  showNotice('error', `Không tìm thấy sản phẩm khớp mã "${rawCode || scanInput}".`);
                  return;
                }
                setScanMatchedProduct(found);
              };
              const scanTotal = scanSessionItems.reduce((s, x) => s + Number(x.product.GiaBan || 0) * x.qty, 0);
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <input
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleLookupBarcode(scanInput); } }}
                      placeholder="Quét hoặc nhập mã vạch / mã SP (VD: WM0001, 893...)"
                      style={{ flex: 1, minWidth: '220px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}
                    />
                    <button type="button" className="btn-red" onClick={() => handleLookupBarcode(scanInput)}>Tra cứu mã</button>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ fontSize: '11.5px', color: '#6B7280', fontWeight: 700 }}>Quét thử nhanh sản phẩm kệ:</span>
                    {(products || []).slice(0, 4).map((p) => (
                      <button
                        key={p.MaSP}
                        type="button"
                        className="btn-outline"
                        style={{ padding: '3px 8px', fontSize: '11.5px' }}
                        onClick={() => { setScanInput(p.Barcode || p.MaSP); handleLookupBarcode(p.MaSP); }}
                      >
                        {p.MaSP} · {p.TenSP.slice(0, 18)}
                      </button>
                    ))}
                  </div>

                  {scanMatchedProduct && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', padding: '12px', background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '10px' }}>
                      <div>
                        <b style={{ fontSize: '14.5px', color: '#111827' }}>{scanMatchedProduct.TenSP}</b>
                        <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '2px' }}>
                          Mã: <b>{scanMatchedProduct.MaSP}</b> · ĐVT: <b>{scanMatchedProduct.DonVi}</b> · Tồn kho: <b>{scanMatchedProduct.MaxQty}</b>
                        </div>
                        <div style={{ marginTop: '4px' }}>
                          <b style={{ fontSize: '16px', color: '#D32F2F' }}>{Number(scanMatchedProduct.GiaBan || 0).toLocaleString('vi-VN')}đ</b>
                          {scanMatchedProduct.HasPromo && <span className="badge-warning" style={{ marginLeft: '8px' }}>Đang có khuyến mãi</span>}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn-red"
                        onClick={() => {
                          onAddToCart?.(scanMatchedProduct, 1);
                          setScanSessionItems((prev) => {
                            const hit = prev.find((x) => x.product.MaSP === scanMatchedProduct.MaSP);
                            return hit
                              ? prev.map((x) => (x.product.MaSP === scanMatchedProduct.MaSP ? { ...x, qty: x.qty + 1 } : x))
                              : [...prev, { product: scanMatchedProduct, qty: 1 }];
                          });
                          showNotice('success', `Đã thêm "${scanMatchedProduct.TenSP}" từ Scan & Go vào giỏ hàng!`);
                        }}
                      >
                        + Thêm vào giỏ mua sắm
                      </button>
                    </div>
                  )}

                  {scanSessionItems.length > 0 && (
                    <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <b>Danh sách đã quét phiên này ({scanSessionItems.length} món)</b>
                        <b style={{ color: '#D32F2F' }}>Tạm tính: {scanTotal.toLocaleString('vi-VN')}đ</b>
                      </div>
                      {scanSessionItems.map((it) => (
                        <div key={it.product.MaSP} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '3px 0' }}>
                          <span>{it.product.TenSP} × {it.qty}</span>
                          <b>{(Number(it.product.GiaBan || 0) * it.qty).toLocaleString('vi-VN')}đ</b>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </DetailModal>
      )}
    </div>
  );
}
