import { commitWinxOrderTransaction, loadWinxMembers } from '../data/winxMemberStore.js';
import { matchesAccentInsensitive } from './winmartHelpers.js';

export const ENGAGEMENT_STORAGE_KEY = 'winmart_customer_engagement_v1';
export const ENGAGEMENT_EVENT = 'winmart:engagement-updated';

const getTodayIso = () => new Date().toISOString().slice(0, 10);

export const LOYALTY_TIERS = [
  { id: 'MEMBER', name: 'Member', label: 'Thành viên mới', minSpend: 0, minPoints: 0, discountPct: 0, color: '#475569', bg: '#F1F5F9', perk: 'Tích 10.000đ = 1 điểm · Tham gia nhiệm vụ mỗi ngày' },
  { id: 'SILVER', name: 'Silver', label: 'Thành viên bạc', minSpend: 1000000, minPoints: 100, discountPct: 3, color: '#475569', bg: '#E2E8F0', perk: 'Quà sinh nhật · Voucher bạc độc quyền mỗi tháng' },
  { id: 'GOLD', name: 'Gold', label: 'Thành viên vàng', minSpend: 3000000, minPoints: 300, discountPct: 5, color: '#B45309', bg: '#FEF3C7', perk: 'Giảm 5% MeatDeli & WinEco · Ưu tiên săn deal giờ vàng' },
  { id: 'DIAMOND', name: 'Diamond', label: 'Thành viên kim cương', minSpend: 10000000, minPoints: 1000, discountPct: 8, color: '#B91C1C', bg: '#FEE2E2', perk: 'Giảm 8% đặc quyền · Freeship VIP · Quà tặng lễ Tết' },
];

export const REWARD_CATALOG = [
  { id: 'RW-100', costPoints: 100, code: 'WM-DOI10K', title: 'Voucher 10.000đ cho đơn từ 80.000đ', type: 'amount', value: 10000, minOrder: 80000, badge: '100 điểm' },
  { id: 'RW-200', costPoints: 200, code: 'WM-DOI25K', title: 'Voucher 25.000đ cho đơn từ 180.000đ', type: 'amount', value: 25000, minOrder: 180000, badge: '200 điểm' },
  { id: 'RW-500', costPoints: 500, code: 'WM-QUATANG50K', title: 'Quà tặng đặc biệt WinMart (Voucher 60.000đ)', type: 'amount', value: 60000, minOrder: 200000, badge: '500 điểm' },
];

export const GOLDEN_HOUR_SLOTS = [
  {
    id: 'MORNING_FRESH',
    startHour: 9,
    endHour: 11,
    timeLabel: '09:00 – 11:00',
    title: 'Giảm giá thực phẩm tươi sống',
    categories: ['Thịt - Cá - Hải Sản', 'Rau - Củ - Trái Cây'],
    discountPct: 20,
  },
  {
    id: 'AFTERNOON_DRINKS',
    startHour: 14,
    endHour: 16,
    timeLabel: '14:00 – 16:00',
    title: 'Giảm giá đồ uống giải khát',
    categories: ['Đồ Uống - Giải Khát', 'Sữa & Chế Phẩm Sữa'],
    discountPct: 18,
  },
  {
    id: 'EVENING_HOME',
    startHour: 19,
    endHour: 21,
    timeLabel: '19:00 – 21:00',
    title: 'Ưu đãi hàng tiêu dùng buổi tối',
    categories: ['Hóa Phẩm - Tẩy Rửa', 'Đồ Dùng Gia Đình', 'Chăm Sóc Cá Nhân'],
    discountPct: 15,
  },
];

export const DAILY_MISSION_TEMPLATES = {
  STANDARD: [
    { id: 'login_today', title: 'Đăng nhập hôm nay', rewardPoints: 5, target: 1, hint: 'Điểm danh hoặc đăng nhập tài khoản WinMart' },
    { id: 'view_5', title: 'Xem 5 sản phẩm', rewardPoints: 5, target: 5, hint: 'Mở xem chi tiết 5 mặt hàng trên kệ' },
    { id: 'add_favorite', title: 'Thêm sản phẩm vào yêu thích', rewardPoints: 5, target: 1, hint: 'Bấm lưu Yêu thích 1 sản phẩm bất kỳ' },
    { id: 'place_order', title: 'Đặt đơn hàng thành công', rewardPoints: 30, target: 1, hint: 'Hoàn tất 1 đơn Online hoặc nhận hàng' },
    { id: 'explore_deal', title: 'Quan tâm Deal giờ vàng', rewardPoints: 10, target: 1, hint: 'Lưu nhắc nhở 1 sản phẩm trong khung Giờ vàng' },
  ],
  FESTIVAL: [
    { id: 'login_today', title: 'Điểm danh săn quà lễ', rewardPoints: 10, target: 1, hint: 'Nhận điểm danh lễ hội mỗi ngày' },
    { id: 'view_5', title: 'Khám phá 5 món đặc sản / đồ uống', rewardPoints: 10, target: 5, hint: 'Mở xem 5 sản phẩm bất kỳ' },
    { id: 'add_favorite', title: 'Lưu giỏ quà yêu thích', rewardPoints: 10, target: 1, hint: 'Thêm 1 sản phẩm vào danh sách yêu thích' },
    { id: 'place_order', title: 'Đặt đơn combo tiết kiệm', rewardPoints: 40, target: 1, hint: 'Đặt thành công 1 đơn hàng' },
    { id: 'explore_deal', title: 'Săn hàng giờ vàng / cận date', rewardPoints: 15, target: 1, hint: 'Lưu nhắc 1 deal giờ vàng' },
  ],
};

const createDefaultState = () => {
  const today = getTodayIso();
  return {
    missionDate: today,
    missionTheme: 'STANDARD',
    missionProgress: {
      login_today: 0,
      view_5: 0,
      add_favorite: 0,
      place_order: 0,
      explore_deal: 0,
    },
    viewedCodesToday: [],
    claimedMissionIds: [],
    milestoneVoucherClaimed: false,
    bonusPoints: 120,
    claimedVouchers: [],
    goldenWatchlist: [],
    viewedProductHistory: [],
    scratchCards: [
      {
        id: 'SCRATCH-WELCOME',
        orderCode: 'QUÀ CHÀO MỪNG',
        scratched: false,
        prizeLabel: 'Voucher 15.000đ cho đơn từ 100.000đ',
        prizeType: 'VOUCHER',
        voucherCode: 'WM-CAOMAY15K',
        voucherValue: 15000,
        voucherMinOrder: 100000,
        createdAt: new Date().toISOString(),
      },
    ],
    birthdayIso: '1999-12-31',
    birthdayGiftClaimedYear: null,
    referralCode: 'WIN-8392',
    referredFriendsCount: 0,
    appliedReferralCode: '',
    luckyLastSpinDate: '',
    luckySpinsUsedToday: 0,
    luckyHistory: [],
  };
};

export function loadEngagementState() {
  const def = createDefaultState();
  try {
    const raw = localStorage.getItem(ENGAGEMENT_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(ENGAGEMENT_STORAGE_KEY, JSON.stringify(def));
      return def;
    }
    const parsed = JSON.parse(raw) || {};
    const today = getTodayIso();
    const isNewDay = parsed.missionDate !== today;
    return {
      ...def,
      ...parsed,
      missionDate: today,
      missionProgress: isNewDay
        ? { login_today: 0, view_5: 0, add_favorite: 0, place_order: 0, explore_deal: 0 }
        : { ...def.missionProgress, ...(parsed.missionProgress || {}) },
      viewedCodesToday: isNewDay ? [] : Array.isArray(parsed.viewedCodesToday) ? parsed.viewedCodesToday : [],
      claimedMissionIds: isNewDay ? [] : Array.isArray(parsed.claimedMissionIds) ? parsed.claimedMissionIds : [],
      milestoneVoucherClaimed: isNewDay ? false : Boolean(parsed.milestoneVoucherClaimed),
      claimedVouchers: Array.isArray(parsed.claimedVouchers) ? parsed.claimedVouchers : [],
      goldenWatchlist: Array.isArray(parsed.goldenWatchlist) ? parsed.goldenWatchlist : [],
      viewedProductHistory: Array.isArray(parsed.viewedProductHistory) ? parsed.viewedProductHistory : [],
      scratchCards: Array.isArray(parsed.scratchCards) ? parsed.scratchCards : def.scratchCards,
    };
  } catch {
    return def;
  }
}

export function saveEngagementState(nextState) {
  try {
    localStorage.setItem(ENGAGEMENT_STORAGE_KEY, JSON.stringify(nextState));
    window.dispatchEvent(new Event(ENGAGEMENT_EVENT));
  } catch {
    // ignore
  }
  return nextState;
}

export function loadClaimedRewardVouchers() {
  return loadEngagementState().claimedVouchers || [];
}

export function resolveLoyaltyTier(totalSpent = 0, totalPoints = 0) {
  const spent = Number(totalSpent || 0);
  const pts = Number(totalPoints || 0);
  if (spent >= 10000000 || pts >= 1000) return LOYALTY_TIERS[3];
  if (spent >= 3000000 || pts >= 300) return LOYALTY_TIERS[2];
  if (spent >= 1000000 || pts >= 100) return LOYALTY_TIERS[1];
  return LOYALTY_TIERS[0];
}

export function recordMissionProgress(eventType, code = '') {
  const state = loadEngagementState();
  const cleanCode = String(code || '').trim().toUpperCase();
  const next = {
    ...state,
    missionProgress: { ...state.missionProgress },
    viewedCodesToday: [...(state.viewedCodesToday || [])],
    viewedProductHistory: [...(state.viewedProductHistory || [])],
  };

  if (eventType === 'login_today') {
    next.missionProgress.login_today = 1;
  } else if (eventType === 'view_product') {
    if (cleanCode) {
      next.viewedProductHistory = [cleanCode, ...next.viewedProductHistory.filter((c) => c !== cleanCode)].slice(0, 24);
      if (!next.viewedCodesToday.includes(cleanCode)) {
        next.viewedCodesToday.push(cleanCode);
      }
      next.missionProgress.view_5 = Math.min(5, next.viewedCodesToday.length);
    } else {
      next.missionProgress.view_5 = Math.min(5, Number(next.missionProgress.view_5 || 0) + 1);
    }
  } else if (eventType === 'add_favorite') {
    next.missionProgress.add_favorite = 1;
  } else if (eventType === 'place_order') {
    next.missionProgress.place_order = Number(next.missionProgress.place_order || 0) + 1;
  } else if (eventType === 'explore_deal') {
    next.missionProgress.explore_deal = 1;
  }

  return saveEngagementState(next);
}

export function claimDailyMissionReward(missionId, rewardPoints) {
  const state = loadEngagementState();
  if ((state.claimedMissionIds || []).includes(missionId)) return { ok: false, state, message: 'Bạn đã nhận thưởng nhiệm vụ này hôm nay.' };
  const next = {
    ...state,
    claimedMissionIds: [...(state.claimedMissionIds || []), missionId],
    bonusPoints: Number(state.bonusPoints || 0) + Number(rewardPoints || 0),
  };
  saveEngagementState(next);
  return { ok: true, state: next, message: `Đã cộng +${rewardPoints} điểm thử thách hôm nay!` };
}

export function claimMissionMilestoneVoucher() {
  const state = loadEngagementState();
  if (state.milestoneVoucherClaimed) return { ok: false, state, message: 'Voucher mốc 4/5 đã được nhận hôm nay.' };
  const voucher = {
    code: 'WM-NHIEMVU20K',
    title: 'Thử thách 4/5 nhiệm vụ — Giảm 20.000đ (đơn từ 100.000đ)',
    type: 'amount',
    value: 20000,
    minOrder: 100000,
    source: 'Thử thách hôm nay',
  };
  const mergedVouchers = [voucher, ...(state.claimedVouchers || []).filter((v) => v.code !== voucher.code)];
  const next = { ...state, milestoneVoucherClaimed: true, claimedVouchers: mergedVouchers };
  saveEngagementState(next);
  return { ok: true, voucher, state: next, message: `Chúc mừng! Đã mở khóa voucher ${voucher.code} (20.000đ).` };
}

export function switchMissionTheme(theme) {
  const state = loadEngagementState();
  return saveEngagementState({ ...state, missionTheme: theme === 'FESTIVAL' ? 'FESTIVAL' : 'STANDARD' });
}

export function toggleGoldenWatchProduct(maSP) {
  const code = String(maSP || '').trim().toUpperCase();
  if (!code) return loadEngagementState();
  const state = loadEngagementState();
  const exists = (state.goldenWatchlist || []).includes(code);
  const nextList = exists
    ? state.goldenWatchlist.filter((c) => c !== code)
    : [code, ...(state.goldenWatchlist || [])].slice(0, 30);
  const next = {
    ...state,
    goldenWatchlist: nextList,
    missionProgress: { ...state.missionProgress, explore_deal: 1 },
  };
  return saveEngagementState(next);
}

export function redeemLoyaltyCatalogItem({ rewardId, winxPhone = '', currentPoints = 0 }) {
  const reward = REWARD_CATALOG.find((r) => r.id === rewardId);
  if (!reward) return { ok: false, message: 'Phần quà không tồn tại.' };
  const state = loadEngagementState();
  const effectivePts = Math.max(Number(currentPoints || 0), Number(state.bonusPoints || 0));
  if (effectivePts < reward.costPoints) {
    return { ok: false, message: `Bạn cần tối thiểu ${reward.costPoints} điểm để đổi "${reward.title}".` };
  }

  if (winxPhone) {
    const members = loadWinxMembers();
    if (members.some((m) => m.phone === winxPhone)) {
      commitWinxOrderTransaction({
        phone: winxPhone,
        usedPoints: reward.costPoints,
        earnedPoints: 0,
        finalPayable: 0,
        itemCount: 1,
        orderCode: `DOIQUA-${reward.code}`,
      });
    }
  }

  const nextBonus = Math.max(0, Number(state.bonusPoints || 0) - reward.costPoints);
  const voucher = {
    code: reward.code,
    title: reward.title,
    type: reward.type,
    value: reward.value,
    minOrder: reward.minOrder,
    source: 'Đổi điểm WinMart',
  };
  const next = {
    ...state,
    bonusPoints: nextBonus,
    claimedVouchers: [voucher, ...(state.claimedVouchers || []).filter((v) => v.code !== voucher.code)],
  };
  saveEngagementState(next);
  return { ok: true, voucher, state: next, message: `Đổi quà thành công! Mã ${voucher.code} đã vào ví voucher của bạn.` };
}

export function unlockOrderScratchCard(orderCode, orderTotal) {
  const state = loadEngagementState();
  const prizes = [
    { prizeLabel: 'Voucher giảm 20.000đ đơn từ 120.000đ', prizeType: 'VOUCHER', voucherCode: 'WM-CAOMAY20K', voucherValue: 20000, voucherMinOrder: 120000 },
    { prizeLabel: 'Voucher giảm 10.000đ đơn từ 50.000đ', prizeType: 'VOUCHER', voucherCode: 'WM-CAOMAY10K', voucherValue: 10000, voucherMinOrder: 50000 },
    { prizeLabel: '+35 điểm thưởng WinClub', prizeType: 'POINTS', points: 35 },
    { prizeLabel: 'Voucher Freeship 25.000đ', prizeType: 'VOUCHER', voucherCode: 'WM-FREESHIP25K', voucherValue: 25000, voucherMinOrder: 100000 },
  ];
  const picked = prizes[(Math.floor(Number(orderTotal || 0)) + (state.scratchCards?.length || 0)) % prizes.length];
  const card = {
    id: `SCRATCH-${orderCode || Date.now()}`,
    orderCode: orderCode || 'Đơn mới',
    scratched: false,
    ...picked,
    createdAt: new Date().toISOString(),
  };
  const next = {
    ...state,
    scratchCards: [card, ...(state.scratchCards || []).filter((c) => c.id !== card.id)].slice(0, 12),
  };
  return saveEngagementState(next);
}

export function scratchCardById(cardId) {
  const state = loadEngagementState();
  let revealed = null;
  let nextVouchers = [...(state.claimedVouchers || [])];
  let nextBonus = Number(state.bonusPoints || 0);

  const nextCards = (state.scratchCards || []).map((c) => {
    if (c.id !== cardId) return c;
    revealed = { ...c, scratched: true };
    if (!c.scratched) {
      if (c.prizeType === 'VOUCHER' && c.voucherCode) {
        const v = {
          code: c.voucherCode,
          title: c.prizeLabel,
          type: 'amount',
          value: c.voucherValue || 15000,
          minOrder: c.voucherMinOrder || 80000,
          source: 'Thẻ cào may mắn',
        };
        nextVouchers = [v, ...nextVouchers.filter((x) => x.code !== v.code)];
      } else if (c.prizeType === 'POINTS') {
        nextBonus += Number(c.points || 25);
      }
    }
    return revealed;
  });

  const next = {
    ...state,
    scratchCards: nextCards,
    claimedVouchers: nextVouchers,
    bonusPoints: nextBonus,
  };
  saveEngagementState(next);
  return { card: revealed, state: next };
}

export function updateBirthdayAndClaimGift(birthdayIso, { forceClaim = false } = {}) {
  const state = loadEngagementState();
  const cleanDate = String(birthdayIso || state.birthdayIso || '').trim();
  const curYear = new Date().getFullYear();
  const curMonthDay = new Date().toISOString().slice(5, 10);
  const birthMonthDay = cleanDate.slice(5, 10);
  const birthMonth = cleanDate.slice(5, 7);
  const curMonth = curMonthDay.slice(0, 2);
  const isBirthdayWindow = forceClaim || birthMonth === curMonth || birthMonthDay === curMonthDay;

  let nextVouchers = [...(state.claimedVouchers || [])];
  let claimedYear = state.birthdayGiftClaimedYear;
  let message = 'Đã lưu ngày sinh nhật của bạn.';

  if (isBirthdayWindow && claimedYear !== curYear) {
    const bdVoucher = {
      code: 'HAPPYBD50',
      title: 'Quà sinh nhật WinMart — Giảm 50.000đ (đơn từ 200.000đ)',
      type: 'amount',
      value: 50000,
      minOrder: 200000,
      source: 'Quà sinh nhật',
    };
    nextVouchers = [bdVoucher, ...nextVouchers.filter((v) => v.code !== bdVoucher.code)];
    claimedYear = curYear;
    message = `Chúc mừng sinh nhật! Đã tặng bạn voucher HAPPYBD50 (50.000đ).`;
  } else if (claimedYear === curYear) {
    message = `Bạn đã nhận quà sinh nhật năm ${curYear} (voucher HAPPYBD50).`;
  }

  const next = saveEngagementState({
    ...state,
    birthdayIso: cleanDate,
    birthdayGiftClaimedYear: claimedYear,
    claimedVouchers: nextVouchers,
  });
  return { state: next, message, claimed: claimedYear === curYear };
}

export function applyFriendReferralCode(friendCodeInput) {
  const clean = String(friendCodeInput || '').trim().toUpperCase();
  const state = loadEngagementState();
  if (!clean || clean.length < 5) {
    return { ok: false, state, message: 'Vui lòng nhập mã giới thiệu hợp lệ (VD: WIN-2026).' };
  }
  if (clean === state.referralCode) {
    return { ok: false, state, message: 'Không thể tự nhập mã giới thiệu của chính bạn.' };
  }
  if (state.appliedReferralCode) {
    return { ok: false, state, message: `Bạn đã áp dụng mã giới thiệu ${state.appliedReferralCode} trước đó.` };
  }
  const refVoucher = {
    code: 'WM-BANMOI20K',
    title: `Quà giới thiệu bạn bè (${clean}) — Giảm 20.000đ đơn từ 100.000đ`,
    type: 'amount',
    value: 20000,
    minOrder: 100000,
    source: 'Giới thiệu bạn bè',
  };
  const next = saveEngagementState({
    ...state,
    appliedReferralCode: clean,
    referredFriendsCount: Number(state.referredFriendsCount || 0) + 1,
    bonusPoints: Number(state.bonusPoints || 0) + 30,
    claimedVouchers: [refVoucher, ...(state.claimedVouchers || []).filter((v) => v.code !== refVoucher.code)],
  });
  return { ok: true, state: next, message: `Áp dụng mã ${clean} thành công! Bạn được +30 điểm & Voucher ${refVoucher.code} (20.000đ).` };
}

export function getGoldenHourScheduleStatus(now = new Date()) {
  const curSecs = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  for (const slot of GOLDEN_HOUR_SLOTS) {
    const startSecs = slot.startHour * 3600;
    const endSecs = slot.endHour * 3600;
    if (curSecs >= startSecs && curSecs < endSecs) {
      const rem = endSecs - curSecs;
      return { isLive: true, slot, remainingSeconds: rem };
    }
  }
  const upcoming = GOLDEN_HOUR_SLOTS.find((s) => curSecs < s.startHour * 3600) || GOLDEN_HOUR_SLOTS[0];
  const targetSecs = upcoming.startHour * 3600;
  const diff = curSecs < targetSecs ? targetSecs - curSecs : 24 * 3600 - curSecs + targetSecs;
  return { isLive: false, slot: upcoming, remainingSeconds: diff };
}

export function formatCountdownHMS(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds || 0));
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function getNearExpiryRescueProducts(products = []) {
  return (products || [])
    .filter((p) => {
      if (!p.InStock || p.GiaBan <= 0) return false;
      const days = typeof p.SoNgayConLai === 'number' ? p.SoNgayConLai : Number(p.SoNgayConLai);
      return Number.isFinite(days) && days >= 0 && days <= 14;
    })
    .sort((a, b) => a.SoNgayConLai - b.SoNgayConLai || b.DiscountPercent - a.DiscountPercent)
    .slice(0, 10);
}

const NON_FOOD_OR_ALCOHOL_CATS = new Set([
  'Hóa Phẩm - Tẩy Rửa',
  'Chăm Sóc Cá Nhân',
  'Chăm Sóc Bé',
  'Đồ Dùng Gia Đình',
  'Điện Gia Dụng',
  'Văn Phòng Phẩm & Đồ Chơi',
  'Đồ Uống Có Cồn',
]);

const isEdibleNonAlcohol = (p) => {
  if (!p || !p.InStock || p.GiaBan <= 0) return false;
  if (NON_FOOD_OR_ALCOHOL_CATS.has(p.TenLoai)) return false;
  const n = String(p.TenSP || '').toLowerCase();
  if (/rửa tay|nước giặt|nước xả|dầu gội|sữa tắm|kem đánh răng|bia |rượu |xà phòng|lau sàn|tẩy rửa/.test(n)) {
    return false;
  }
  return true;
};

export function getSmartCombos(products = []) {
  const pool = (products || []).filter(isEdibleNonAlcohol);
  const findBySlot = (used, slotDef) => {
    const kws = Array.isArray(slotDef) ? slotDef : slotDef.kws || [];
    const prefCats = !Array.isArray(slotDef) && slotDef.cats ? slotDef.cats : [];
    const excludeKw = !Array.isArray(slotDef) && slotDef.exclude ? slotDef.exclude : [];
    for (const kw of kws) {
      const catMatches = pool.filter((p) => {
        if (used.has(p.MaSP)) return false;
        if (excludeKw.some((ex) => matchesAccentInsensitive(p.TenSP, ex))) return false;
        if (prefCats.length > 0 && !prefCats.includes(p.TenLoai)) return false;
        return matchesAccentInsensitive(`${p.TenSP} ${p.TenLoai}`, kw);
      });
      if (catMatches.length > 0) return catMatches[0];
      const anyMatches = pool.filter((p) => {
        if (used.has(p.MaSP)) return false;
        if (excludeKw.some((ex) => matchesAccentInsensitive(p.TenSP, ex))) return false;
        return matchesAccentInsensitive(`${p.TenSP} ${p.TenLoai}`, kw);
      });
      if (anyMatches.length > 0) return anyMatches[0];
    }
    return null;
  };

  const specs = [
    {
      id: 'COMBO-BREAKFAST',
      title: 'Combo Bữa Sáng Nhanh Gọn',
      subtitle: 'Bánh mì / Bánh quy + Sữa tươi + Trứng',
      savePct: 10,
      slots: [
        { kws: ['bánh mì', 'bánh bông lan', 'bánh cracker', 'bánh quy'], exclude: ['snack', 'kẹo'] },
        { kws: ['sữa tươi', 'sữa đậu nành', 'sữa chua uống'], cats: ['Sữa & Chế Phẩm Sữa'], exclude: ['kẹo', 'socola'] },
        { kws: ['trứng gà', 'trứng vịt', 'trứng'] },
      ],
    },
    {
      id: 'COMBO-HOTPOT',
      title: 'Combo Nấu Lẩu Sum Vầy',
      subtitle: 'Thịt sạch MeatDeli + Rau xanh WinEco + Nấm + Mì',
      savePct: 12,
      slots: [
        { kws: ['thịt ba rọi', 'thịt heo', 'thịt bò', 'meatdeli'], cats: ['Thịt - Cá - Hải Sản'] },
        { kws: ['rau', 'cải', 'xà lách'], cats: ['Rau - Củ - Trái Cây'] },
        { kws: ['nấm', 'đậu hũ', 'cá viên', 'bò viên'] },
        { kws: ['mì ăn liền', 'mì gói', 'mì'], cats: ['Mì - Thực Phẩm Ăn Liền', 'Thực Phẩm Khô'] },
      ],
    },
    {
      id: 'COMBO-FAMILY',
      title: 'Combo Gian Bếp Gia Đình',
      subtitle: 'Gạo ngon + Dầu ăn + Nước mắm + Gia vị',
      savePct: 8,
      slots: [
        { kws: ['gạo thơm', 'gạo ST', 'gạo'], cats: ['Thực Phẩm Khô'] },
        { kws: ['dầu ăn', 'dầu thực vật', 'dầu đậu nành'], cats: ['Gia vị'] },
        { kws: ['nước mắm'], cats: ['Gia vị'] },
        { kws: ['hạt nêm', 'bột ngọt', 'đường', 'muối'], cats: ['Gia vị'] },
      ],
    },
    {
      id: 'COMBO-STUDENT',
      title: 'Combo Sinh Viên Tiết Kiệm',
      subtitle: 'Mì ăn liền + Xúc xích + Trứng + Nước uống',
      savePct: 10,
      slots: [
        { kws: ['mì'], cats: ['Mì - Thực Phẩm Ăn Liền'] },
        { kws: ['xúc xích', 'lạp xưởng', 'chả lụa'] },
        { kws: ['trứng'] },
        { kws: ['trà', 'pepsi', 'coca', 'nước suối', 'nước tăng lực'], cats: ['Đồ Uống - Giải Khát'] },
      ],
    },
  ];

  return specs
    .map((spec) => {
      const used = new Set();
      const items = [];
      spec.slots.forEach((slotDef) => {
        const candidate = findBySlot(used, slotDef);
        if (candidate && !used.has(candidate.MaSP)) {
          used.add(candidate.MaSP);
          items.push(candidate);
        }
      });
      const rawTotal = items.reduce((s, p) => s + Number(p.GiaBan || 0), 0);
      const comboTotal = Math.round((rawTotal * (100 - spec.savePct)) / 100 / 100) * 100;
      return {
        ...spec,
        items,
        rawTotal,
        comboTotal,
        savingAmount: Math.max(0, rawTotal - comboTotal),
      };
    })
    .filter((c) => c.items.length >= 2);
}

export function getPersonalizedShelves(products = [], wishlistCodes = [], orders = [], engagementState = null) {
  const state = engagementState || loadEngagementState();
  const pool = (products || []).filter((p) => p.InStock && p.GiaBan > 0);
  const byCode = new Map(pool.map((p) => [p.MaSP.toUpperCase(), p]));

  const pastOrderCodes = [];
  (orders || []).forEach((ord) => {
    (ord.items || []).forEach((it) => {
      const code = String(it.MaSP || '').trim().toUpperCase();
      if (code && !pastOrderCodes.includes(code)) pastOrderCodes.push(code);
    });
  });

  const viewedList = (state.viewedProductHistory || []).map((c) => byCode.get(c)).filter(Boolean);
  const favList = (wishlistCodes || []).map((c) => byCode.get(String(c).toUpperCase())).filter(Boolean);
  const boughtList = pastOrderCodes.map((c) => byCode.get(c)).filter(Boolean);

  const seedItems = [...boughtList, ...favList, ...viewedList];
  const seedCats = [...new Set(seedItems.map((p) => p.TenLoai).filter(Boolean))];
  const hasSeedDairy = seedItems.some((p) => matchesAccentInsensitive(`${p.TenSP} ${p.TenLoai}`, 'sữa'));
  const hasSeedNoodle = seedItems.some((p) => matchesAccentInsensitive(`${p.TenSP} ${p.TenLoai}`, 'mì'));

  // Dành riêng cho bạn
  let forYou = [];
  if (seedCats.length > 0) {
    forYou = pool.filter((p) => seedCats.includes(p.TenLoai));
  }
  if (hasSeedDairy) {
    const dairyNew = pool.filter((p) => matchesAccentInsensitive(p.TenSP, 'sữa'));
    forYou = [...dairyNew.slice(0, 4), ...forYou];
  }
  if (forYou.length < 5) {
    forYou = [...forYou, ...pool.filter((p) => p.IsWinExclusive || p.DiscountPercent > 0)];
  }
  const uniqueByCode = (arr) => {
    const seen = new Set();
    return arr.filter((p) => {
      if (seen.has(p.MaSP)) return false;
      seen.add(p.MaSP);
      return true;
    });
  };

  // Có thể bạn sẽ thích (ưu đãi + thực phẩm thiết yếu)
  const mayLike = uniqueByCode([
    ...pool.filter((p) => p.DiscountPercent > 0),
    ...pool.filter((p) => matchesAccentInsensitive(p.TenLoai, 'trái cây') || matchesAccentInsensitive(p.TenLoai, 'đồ uống')),
  ]).slice(0, 5);

  // Mua lại sản phẩm quen thuộc
  const buyAgain = uniqueByCode([
    ...boughtList,
    ...favList,
    ...pool.filter((p) => p.IsWinExclusive),
  ]).slice(0, 5);

  // Sản phẩm thường mua cùng nhau
  const pairKeywords = hasSeedNoodle ? ['xúc xích', 'trứng', 'rau'] : ['trứng', 'bánh mì', 'dầu ăn', 'nước mắm', 'cà phê'];
  const boughtTogether = uniqueByCode(
    pool.filter((p) => pairKeywords.some((kw) => matchesAccentInsensitive(`${p.TenSP} ${p.TenLoai}`, kw)))
  ).slice(0, 5);

  return {
    forYou: uniqueByCode(forYou).slice(0, 5),
    mayLike,
    buyAgain,
    boughtTogether,
  };
}

export function buildBudgetSmartCart(rawQuery, products = [], explicitBudgetVnd = 0) {
  const q = String(rawQuery || '').trim();
  const qLower = q.toLowerCase();
  const isFoodMenuQuery =
    !qLower.includes('giặt') && !qLower.includes('tẩy') && !qLower.includes('dầu gội');
  const pool = (products || []).filter((p) =>
    isFoodMenuQuery ? isEdibleNonAlcohol(p) : p.InStock && p.GiaBan > 0
  );

  // Parse budget from Vietnamese prompt e.g. "100.000đ", "100k", "50.000", "200k"
  let parsedBudget = Number(explicitBudgetVnd || 0);
  if (!parsedBudget && q) {
    const kMatch = qLower.match(/(\d+)\s*k\b/);
    const vndMatch = qLower.match(/(\d[\d.,]{3,})\s*(?:đ|vnd|d)?/);
    if (kMatch) parsedBudget = Number(kMatch[1]) * 1000;
    else if (vndMatch) parsedBudget = Number(vndMatch[1].replace(/[.,]/g, ''));
  }
  if (!parsedBudget || parsedBudget < 20000) parsedBudget = 100000;

  // Determine theme keywords from prompt
  let themeLabel = 'thực đơn tiết kiệm hằng ngày';
  let kwBuckets = [['thịt', 'trứng', 'cá', 'đậu hũ'], ['rau', 'cải', 'cà chua'], ['gạo', 'mì'], ['sữa tươi', 'trà', 'nước suối']];
  if (qLower.includes('ăn sáng') || qLower.includes('sáng')) {
    themeLabel = 'bữa sáng nhanh gọn';
    kwBuckets = [['bánh mì', 'bánh bông lan', 'bánh quy'], ['sữa tươi', 'sữa'], ['trứng'], ['xúc xích', 'cà phê']];
  } else if (qLower.includes('3 ngày') || qLower.includes('gia đình') || qLower.includes('lẩu')) {
    themeLabel = 'thực đơn gia đình nhiều ngày';
    kwBuckets = [['thịt', 'ba rọi', 'gà'], ['rau', 'cải'], ['gạo', 'mì'], ['dầu ăn', 'nước mắm', 'trứng'], ['sữa tươi', 'trái cây']];
  } else if (qLower.includes('giảm giá') || qLower.includes('khuyến mãi')) {
    themeLabel = 'sản phẩm đang giảm giá sâu';
    kwBuckets = [];
  }

  const picked = [];
  const used = new Set();
  let running = 0;

  if (kwBuckets.length > 0) {
    kwBuckets.forEach((kws) => {
      const candidate = pool
        .filter((p) => !used.has(p.MaSP) && p.GiaBan + running <= parsedBudget && kws.some((kw) => matchesAccentInsensitive(`${p.TenSP} ${p.TenLoai}`, kw)))
        .sort((a, b) => b.DiscountPercent - a.DiscountPercent || a.GiaBan - b.GiaBan)[0];
      if (candidate) {
        used.add(candidate.MaSP);
        picked.push(candidate);
        running += candidate.GiaBan;
      }
    });
  }

  // Fill remaining budget sensibly with edible meal essentials up to 5 items
  const foodFillerCats = new Set(['Thịt - Cá - Hải Sản', 'Rau - Củ - Trái Cây', 'Sữa & Chế Phẩm Sữa', 'Mì - Thực Phẩm Ăn Liền', 'Thực Phẩm Khô', 'Thực Phẩm Chế Biến']);
  const fillers = pool
    .filter((p) => !used.has(p.MaSP) && (kwBuckets.length === 0 ? p.DiscountPercent > 0 : foodFillerCats.has(p.TenLoai)))
    .sort((a, b) => b.DiscountPercent - a.DiscountPercent || a.GiaBan - b.GiaBan);
  for (const cand of fillers) {
    if (picked.length >= 5) break;
    if (running + cand.GiaBan <= parsedBudget) {
      used.add(cand.MaSP);
      picked.push(cand);
      running += cand.GiaBan;
    }
  }

  return {
    budgetVnd: parsedBudget,
    themeLabel,
    items: picked,
    totalCost: running,
    remainingBudget: Math.max(0, parsedBudget - running),
  };
}

export const LUCKY_WHEEL_PRIZES = [
  { id: 'PTS-20', label: '+20 điểm WinMart+', shortLabel: '+20 Điểm', type: 'POINTS', points: 20, weight: 25, color: '#DC2626' },
  { id: 'VC-15K', label: 'Voucher giảm 15.000đ (đơn từ 100K)', shortLabel: 'Giảm 15K', type: 'VOUCHER', code: 'LUCKY15K', value: 15000, minOrder: 100000, weight: 18, color: '#F59E0B' },
  { id: 'FREESHIP', label: 'Mã miễn phí giao hàng WinMart', shortLabel: 'FreeShip', type: 'VOUCHER', code: 'LUCKYSHIP', value: 25000, minOrder: 50000, weight: 20, color: '#16A34A' },
  { id: 'PTS-50', label: '+50 điểm WinMart+ đặc biệt', shortLabel: '+50 Điểm', type: 'POINTS', points: 50, weight: 12, color: '#2563EB' },
  { id: 'DEAL-MEAT', label: 'Ưu đãi 10% thịt MeatDeli & rau WinEco', shortLabel: 'Ưu đãi 10%', type: 'VOUCHER', code: 'LUCKYFRESH10', value: 10, minOrder: 0, weight: 15, color: '#9333EA' },
  { id: 'GIFT-MILK', label: 'Quà tặng 1 hộp Sữa tươi 180ml (đơn >= 99K)', shortLabel: 'Quà Sữa', type: 'VOUCHER', code: 'LUCKYGIFT', value: 12000, minOrder: 99000, weight: 10, color: '#EA580C' },
];

export function spinLuckyWheelDaily({ memberPhone = '', isWeekendOrHoliday = false } = {}) {
  const cur = loadEngagementState();
  const today = getTodayIso();
  const maxSpins = isWeekendOrHoliday ? 2 : 1;
  const usedToday = cur.luckyLastSpinDate === today ? Number(cur.luckySpinsUsedToday || 0) : 0;
  if (usedToday >= maxSpins) {
    return {
      ok: false,
      state: cur,
      prize: null,
      message: `Hôm nay bạn đã dùng hết ${maxSpins} lượt quay may mắn. Hẹn gặp lại ngày mai!`,
    };
  }

  const totalWeight = LUCKY_WHEEL_PRIZES.reduce((s, p) => s + p.weight, 0);
  let r = Math.random() * totalWeight;
  let picked = LUCKY_WHEEL_PRIZES[0];
  for (const item of LUCKY_WHEEL_PRIZES) {
    r -= item.weight;
    if (r <= 0) {
      picked = item;
      break;
    }
  }

  let nextBonus = Number(cur.bonusPoints || 0);
  let nextVouchers = [...(cur.claimedVouchers || [])];
  if (picked.type === 'POINTS') {
    nextBonus += Number(picked.points || 0);
    if (memberPhone) {
      commitWinxOrderTransaction({
        phone: memberPhone,
        usedPoints: 0,
        earnedPoints: Number(picked.points || 0),
        finalPayable: 0,
        itemCount: 0,
        orderCode: `LUCKY-${today}`,
      });
    }
  } else if (picked.type === 'VOUCHER') {
    nextVouchers = [
      {
        code: `${picked.code}-${String(Date.now()).slice(-3)}`,
        title: picked.label,
        value: picked.value,
        minOrder: picked.minOrder,
        claimedAt: new Date().toISOString(),
        source: 'WinMart Lucky Wheel',
      },
      ...nextVouchers,
    ].slice(0, 30);
  }

  const historyItem = {
    id: `LKY-${Date.now()}`,
    prizeId: picked.id,
    label: picked.label,
    spunAt: new Date().toISOString(),
  };

  const nextState = {
    ...cur,
    bonusPoints: nextBonus,
    claimedVouchers: nextVouchers,
    luckyLastSpinDate: today,
    luckySpinsUsedToday: usedToday + 1,
    luckyHistory: [historyItem, ...(cur.luckyHistory || [])].slice(0, 20),
  };

  try {
    localStorage.setItem(ENGAGEMENT_STORAGE_KEY, JSON.stringify(nextState));
    window.dispatchEvent(new Event(ENGAGEMENT_EVENT));
  } catch {
    // ignore
  }
  return {
    ok: true,
    state: nextState,
    prize: picked,
    message: `Chúc mừng! Bạn trúng "${picked.label}" từ WinMart Lucky!`,
  };
}
