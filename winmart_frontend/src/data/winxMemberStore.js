export const WINX_STORAGE_KEY = 'winmart_winx_members_v1';
export const WINX_ACTIVE_PHONE_KEY = 'winmart_winx_active_phone_v1';
export const WINX_UPDATED_EVENT = 'winmart:winx-updated';

// Quy đổi: 1 điểm = 10 VNĐ; tích cơ bản 1 điểm / 1.000đ (x2 với hàng độc quyền WinMart/MeatDeli/WinEco)
export const WINX_POINT_VALUE_VND = 10;
export const WINX_BASE_EARN_UNIT_VND = 1000;
export const WINX_MAX_REDEEM_RATIO = 0.5; // Tối đa dùng điểm trừ 50% giá trị đơn

const DEFAULT_MEMBERS = [
  {
    phone: '0901234567',
    memberCode: 'WINX-880123',
    fullName: 'Nguyễn Minh Anh',
    tier: 'WinX Gold',
    points: 2500,
    totalSpent: 4850000,
    history: [
      {
        id: 'TX-INIT-01',
        createdAt: '2026-12-20T09:30:00.000Z',
        type: 'EARN',
        pointsDelta: 450,
        orderTotal: 380000,
        note: 'Tích điểm đơn mua thực phẩm tươi sống WinMart',
      },
    ],
  },
  {
    phone: '0912345678',
    memberCode: 'WINX-880245',
    fullName: 'Trần Thị Bảo Ngọc',
    tier: 'WinX Platinum',
    points: 5400,
    totalSpent: 9650000,
    history: [
      {
        id: 'TX-INIT-02',
        createdAt: '2026-12-24T14:15:00.000Z',
        type: 'EARN',
        pointsDelta: 620,
        orderTotal: 520000,
        note: 'Đơn hàng giao nhanh GrabExpress WinMart',
      },
    ],
  },
  {
    phone: '0935112233',
    memberCode: 'WINX-880312',
    fullName: 'Lê Văn Hoàng',
    tier: 'WinX Silver',
    points: 1180,
    totalSpent: 2150000,
    history: [
      {
        id: 'TX-INIT-03',
        createdAt: '2026-12-26T10:05:00.000Z',
        type: 'EARN',
        pointsDelta: 210,
        orderTotal: 210000,
        note: 'Mua tại quầy WinMart',
      },
    ],
  },
  {
    phone: '0978456123',
    memberCode: 'WINX-880419',
    fullName: 'Phạm Thu Hà',
    tier: 'WinX Gold',
    points: 3120,
    totalSpent: 6120000,
    history: [
      {
        id: 'TX-INIT-04',
        createdAt: '2026-12-27T17:40:00.000Z',
        type: 'EARN',
        pointsDelta: 340,
        orderTotal: 340000,
        note: 'Ưu đãi đặc quyền Hội viên WiN MeatDeli',
      },
    ],
  },
  {
    phone: '0989654321',
    memberCode: 'WINX-880506',
    fullName: 'Đỗ Quang Minh',
    tier: 'WinX Member',
    points: 680,
    totalSpent: 1240000,
    history: [],
  },
  {
    phone: '0905223344',
    memberCode: 'WINX-880688',
    fullName: 'Võ Thị Thanh Tâm',
    tier: 'WinX Silver',
    points: 1640,
    totalSpent: 3180000,
    history: [],
  },
];

const pickNum = (obj, keys, fallback = 0) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') {
      const n = Number(obj[k]);
      if (!Number.isNaN(n)) return n;
    }
  }
  return fallback;
};

const pickStr = (obj, keys, fallback = '') => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) {
      const s = String(obj[k]).trim();
      if (s) return s;
    }
  }
  return fallback;
};

const foldText = (raw) =>
  String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

export const normalizePhone = (raw) => String(raw || '').replace(/\D/g, '').trim();

/**
 * Chuẩn hóa 1 item giỏ hàng từ CustomerStoreView hoặc StaffStoreView (POS)
 */
export const normalizeCartItemForWinx = (item) => {
  const base = item?.raw && typeof item.raw === 'object' ? { ...item.raw, ...item } : item || {};
  const maSP = pickStr(base, ['MaSP', 'masp'], '');
  const tenSP = pickStr(base, ['TenSP', 'tensp'], maSP || 'Sản phẩm');
  const tenLoai = pickStr(base, ['TenLoai', 'tenloai', 'RawTenLoai', 'NhomBaoQuan'], '');
  const qty = Math.max(0, Math.floor(pickNum(base, ['qty', 'SoLuong', 'soluong'], 0)));
  const giaBan = Math.max(0, pickNum(base, ['GiaBan', 'giaban', 'DonGia', 'dongia'], 0));
  const rawMemberPrice = pickNum(base, ['GiaHoiVien', 'giahoivien'], 0);
  const giaHoiVien = rawMemberPrice > 0 ? rawMemberPrice : giaBan;

  const isExclusive =
    Boolean(base.IsWinExclusive) ||
    /wineco|meatdeli|winmart/i.test(foldText(`${tenSP} ${tenLoai}`));

  const isPromo =
    Boolean(base.IsPromo) ||
    Boolean(base.HasMemberPromo) ||
    pickNum(base, ['DiscountPercent'], 0) > 0;

  return {
    MaSP: maSP,
    TenSP: tenSP,
    TenLoai: tenLoai,
    qty,
    GiaBan: giaBan,
    GiaHoiVien: giaHoiVien,
    IsWinExclusive: isExclusive,
    IsPromo: isPromo,
  };
};

export const loadWinxMembers = () => {
  try {
    const raw = localStorage.getItem(WINX_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(WINX_STORAGE_KEY, JSON.stringify(DEFAULT_MEMBERS));
      return DEFAULT_MEMBERS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_MEMBERS;
    const seen = new Set(parsed.map((m) => normalizePhone(m?.phone)));
    let changed = false;
    const merged = [...parsed];
    DEFAULT_MEMBERS.forEach((def) => {
      if (!seen.has(normalizePhone(def.phone))) {
        merged.push(def);
        seen.add(normalizePhone(def.phone));
        changed = true;
      }
    });
    if (changed) {
      localStorage.setItem(WINX_STORAGE_KEY, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return DEFAULT_MEMBERS;
  }
};

export const saveWinxMembers = (members) => {
  try {
    localStorage.setItem(WINX_STORAGE_KEY, JSON.stringify(members));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(WINX_UPDATED_EVENT));
    }
  } catch {
    // ignore storage quota error
  }
};

export const getActiveWinxPhone = () => {
  try {
    return normalizePhone(localStorage.getItem(WINX_ACTIVE_PHONE_KEY) || '');
  } catch {
    return '';
  }
};

export const setActiveWinxPhone = (phone) => {
  try {
    const clean = normalizePhone(phone);
    if (clean) localStorage.setItem(WINX_ACTIVE_PHONE_KEY, clean);
    else localStorage.removeItem(WINX_ACTIVE_PHONE_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(WINX_UPDATED_EVENT));
    }
  } catch {
    // ignore storage error
  }
};

export const findWinxMemberByPhone = (phoneInput) => {
  const clean = normalizePhone(phoneInput);
  if (clean.length < 9) return null;
  return loadWinxMembers().find((m) => normalizePhone(m.phone) === clean) || null;
};

export const getActiveWinxMember = () => findWinxMemberByPhone(getActiveWinxPhone());

export const findOrCreateWinxMember = (phoneInput, fullNameInput = '') => {
  const phone = normalizePhone(phoneInput);
  if (phone.length < 9) return null;

  const members = loadWinxMembers();
  const existing = members.find((m) => normalizePhone(m.phone) === phone);
  if (existing) return existing;

  const newMember = {
    phone,
    memberCode: `WINX-${phone.slice(-6)}`,
    fullName: String(fullNameInput || '').trim() || `Hội viên ${phone.slice(-4)}`,
    tier: 'WinX Member',
    points: 200, // Tặng 200 điểm chào mừng hội viên mới (2.000đ)
    totalSpent: 0,
    history: [
      {
        id: `TX-NEW-${Date.now()}`,
        createdAt: new Date().toISOString(),
        type: 'BONUS',
        pointsDelta: 200,
        orderTotal: 0,
        note: 'Tặng điểm chào mừng đăng ký hội viên WinX',
      },
    ],
  };

  saveWinxMembers([newMember, ...members]);
  return newMember;
};

/**
 * Tính toàn bộ ưu đãi giá WinX, tiền quy đổi điểm và điểm tích lũy dự kiến cho giỏ hàng
 */
export const calculateWinxCheckout = ({
  cart,
  cartItems,
  member = null,
  useMemberPricing,
  useMemberDiscount,
  pointsToRedeem,
  redeemPointsInput,
  voucherDiscount = 0,
}) => {
  const rawCart = Array.isArray(cart) ? cart : Array.isArray(cartItems) ? cartItems : [];
  const resolveUseMemberPricing =
    useMemberPricing !== undefined
      ? Boolean(useMemberPricing)
      : useMemberDiscount !== undefined
      ? Boolean(useMemberDiscount)
      : true;
  const rawPointsInput = pointsToRedeem !== undefined ? pointsToRedeem : redeemPointsInput ?? 0;

  const items = rawCart
    .map(normalizeCartItemForWinx)
    .filter((x) => x.qty > 0);

  const retailSubtotal = items.reduce((sum, item) => sum + item.GiaBan * item.qty, 0);
  const canApplyMember = Boolean(member) && resolveUseMemberPricing;

  const memberSubtotal = items.reduce((sum, item) => {
    const unitPrice =
      canApplyMember && item.GiaHoiVien > 0 && item.GiaHoiVien < item.GiaBan
        ? item.GiaHoiVien
        : item.GiaBan;
    return sum + unitPrice * item.qty;
  }, 0);

  const memberDiscount = Math.max(0, retailSubtotal - memberSubtotal);
  const safeVoucher = Math.max(0, Number(voucherDiscount) || 0);
  const baseAfterMemberAndVoucher = Math.max(0, (canApplyMember ? memberSubtotal : retailSubtotal) - safeVoucher);

  // Giới hạn điểm được phép đổi: không vượt quá điểm hiện có và tối đa 50% giá trị thực sau KM/voucher
  const availablePoints = member ? Math.max(0, Math.floor(Number(member.points) || 0)) : 0;
  const maxRedeemByOrder = Math.floor(
    (baseAfterMemberAndVoucher * WINX_MAX_REDEEM_RATIO) / WINX_POINT_VALUE_VND
  );
  const maxRedeemablePoints = member ? Math.min(availablePoints, maxRedeemByOrder) : 0;

  const validRedeemPoints = member
    ? Math.max(0, Math.min(Math.floor(Number(rawPointsInput) || 0), maxRedeemablePoints))
    : 0;

  const redeemDiscount = Math.min(baseAfterMemberAndVoucher, validRedeemPoints * WINX_POINT_VALUE_VND);
  const finalPayable = Math.max(0, baseAfterMemberAndVoucher - redeemDiscount);

  // Tính điểm tích lũy theo từng sản phẩm (tỷ lệ trên số tiền thực trả sau voucher + đổi điểm)
  const payRatio = memberSubtotal > 0 ? finalPayable / memberSubtotal : 0;
  let earnedPoints = 0;
  const itemEarnBreakdown = [];

  if (member && finalPayable > 0) {
    items.forEach((item) => {
      const effectiveUnit =
        canApplyMember && item.GiaHoiVien > 0 && item.GiaHoiVien < item.GiaBan
          ? item.GiaHoiVien
          : item.GiaBan;
      const lineNetPaid = effectiveUnit * item.qty * payRatio;
      const multiplier = item.IsWinExclusive ? 2 : 1; // x2 điểm cho MeatDeli & WinEco
      const linePoints = Math.floor((lineNetPaid / WINX_BASE_EARN_UNIT_VND) * multiplier);
      earnedPoints += linePoints;
      itemEarnBreakdown.push({
        MaSP: item.MaSP,
        TenSP: item.TenSP,
        multiplier,
        points: linePoints,
      });
    });
  }

  return {
    retailSubtotal,
    memberSubtotal,
    memberDiscount,
    availablePoints,
    maxRedeemablePoints,
    validRedeemPoints,
    redeemDiscount,
    finalPayable,
    earnedPoints,
    itemEarnBreakdown,
  };
};

/**
 * Ghi nhận giao dịch hoàn tất đơn hàng: trừ điểm đổi, cộng điểm tích, cập nhật lịch sử
 */
export const commitWinxOrderTransaction = ({
  phone,
  usedPoints = 0,
  earnedPoints = 0,
  finalPayable = 0,
  itemCount = 0,
}) => {
  const norm = normalizePhone(phone);
  if (!norm) return null;

  const members = loadWinxMembers();
  const idx = members.findIndex((m) => normalizePhone(m.phone) === norm);
  if (idx < 0) return null;

  const current = members[idx];
  const safeUsed = Math.max(0, Math.min(current.points, Math.floor(Number(usedPoints) || 0)));
  const safeEarned = Math.max(0, Math.floor(Number(earnedPoints) || 0));
  const safePayable = Math.max(0, Math.round(Number(finalPayable) || 0));
  const nextPoints = Math.max(0, current.points - safeUsed + safeEarned);
  const nextTotalSpent = (current.totalSpent || 0) + safePayable;
  const nextTier =
    nextTotalSpent >= 10000000
      ? 'WinX Diamond'
      : nextTotalSpent >= 3000000
      ? 'WinX Gold'
      : 'WinX Member';

  const newEntries = [];
  const now = new Date().toISOString();

  if (safeUsed > 0) {
    newEntries.push({
      id: `TX-USE-${Date.now()}`,
      createdAt: now,
      type: 'REDEEM',
      pointsDelta: -safeUsed,
      orderTotal: safePayable,
      note: `Đổi ${safeUsed.toLocaleString()} điểm giảm ${(safeUsed * WINX_POINT_VALUE_VND).toLocaleString()}đ`,
    });
  }

  if (safeEarned > 0) {
    newEntries.push({
      id: `TX-EARN-${Date.now() + 1}`,
      createdAt: now,
      type: 'EARN',
      pointsDelta: safeEarned,
      orderTotal: safePayable,
      note: `Tích điểm đơn ${itemCount} sản phẩm (${safePayable.toLocaleString()}đ)`,
    });
  }

  const updatedMember = {
    ...current,
    points: nextPoints,
    totalSpent: nextTotalSpent,
    tier: nextTier,
    history: [...newEntries, ...(current.history || [])].slice(0, 30),
  };

  const nextMembers = [...members];
  nextMembers[idx] = updatedMember;
  saveWinxMembers(nextMembers);
  return updatedMember;
};