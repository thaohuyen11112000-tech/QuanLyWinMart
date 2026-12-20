import { useEffect, useMemo, useRef, useState } from 'react';
import { getWarehouseProductsApi, getPromotionsApi } from '../api';
import { CATALOG_IMAGE_PRODUCTS } from '../data/catalogImages.js';
import {
  applyStoredPricingFallback,
  PRICING_STORAGE_KEY,
  PRICING_UPDATED_EVENT,
} from '../data/catalogPricingStore.js';
import { DetailModal } from '../components/HierarchyUi.jsx';
import { formatDateVN, matchesAccentInsensitive } from '../utils/winmartHelpers.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const normalizeCode = (value) => String(value ?? '').trim().toUpperCase();

const DEFAULT_PRODUCT_IMAGE = '/images/products/default-product.png';

const PRODUCT_SVG_FALLBACK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" viewBox="0 0 240 180"><rect width="240" height="180" fill="#F3F4F6"/><text x="120" y="96" text-anchor="middle" fill="#6B7280" font-family="Arial,sans-serif" font-size="13">WinMart</text></svg>'
  );

const resolveProductImageSrc = (rawImage) => {
  if (!rawImage) return DEFAULT_PRODUCT_IMAGE;
  const trimmed = String(rawImage).trim();
  if (!trimmed || trimmed.startsWith('blob:')) return DEFAULT_PRODUCT_IMAGE;
  if (/^(https?:\/\/|data:image\/)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/public/')) return trimmed.replace(/^\/public/, '');
  if (trimmed.startsWith('/')) return trimmed;
  return `/images/products/${trimmed}`;
};

const handleProductImgError = (e) => {
  const img = e.currentTarget;
  const stage = img.dataset.imgStage || '0';
  if (stage === '0' && !img.src.endsWith(DEFAULT_PRODUCT_IMAGE)) {
    img.dataset.imgStage = '1';
    img.src = DEFAULT_PRODUCT_IMAGE;
    return;
  }
  if (stage !== '2') {
    img.dataset.imgStage = '2';
    img.src = PRODUCT_SVG_FALLBACK;
    return;
  }
  img.onerror = null;
};

const normalizeImgKey = (val) =>
  String(val || '')
    .trim()
    .replace(/^\/public/, '')
    .toLowerCase();

const mergeProductsWithCatalog = (apiProducts) => {
  const apiList = Array.isArray(apiProducts) ? apiProducts : [];
  const catalogList = Array.isArray(CATALOG_IMAGE_PRODUCTS) ? CATALOG_IMAGE_PRODUCTS : [];
  if (apiList.length === 0) return catalogList.map(applyStoredPricingFallback);

  const existingImages = new Set(
    apiList
      .map((item) => normalizeImgKey(pick(item, 'HinhAnh', 'hinhanh', 'HinhAnhSP', 'imageUrl')))
      .filter(Boolean)
  );
  const existingCodes = new Set(
    apiList
      .map((item) => normalizeCode(pick(item, 'MaSP', 'masp')))
      .filter(Boolean)
  );

  const extras = catalogList.filter((item) => {
    const imgKey = normalizeImgKey(item.HinhAnh);
    const codeKey = normalizeCode(item.MaSP);
    return (!imgKey || !existingImages.has(imgKey)) && (!codeKey || !existingCodes.has(codeKey));
  });

  return [...apiList, ...extras].map(applyStoredPricingFallback);
};

const formatPromoBadge = (hinhThuc, mucGiam) => {
  const form = String(hinhThuc ?? '').trim();
  const formLower = form.toLowerCase();
  const rawVal = mucGiam !== undefined && mucGiam !== null ? String(mucGiam).trim() : '';
  const num = Number(rawVal);

  if (!Number.isNaN(num) && num > 0) {
    if (formLower.includes('%') || formLower.includes('phần trăm')) {
      return `Giảm ${Math.round(num)}%`;
    }
    if (formLower.includes('tiền') || formLower.includes('đồng giá')) {
      return `Giảm ${num.toLocaleString()}đ`;
    }
    return `Ưu đãi ${num.toLocaleString()}`;
  }
  if (form) return form;
  return 'Ưu đãi đặc biệt';
};

const formatPromoValue = (km) => {
  const hinhThuc = pick(km, 'LoaiKM', 'loaikm', 'HinhThucKM', 'hinhthuckm');
  const mucGiam = pick(km, 'MucGiam', 'mucgiam', 'MucGiamGia', 'mucgiamgia');
  const formLower = String(hinhThuc || '').toLowerCase();
  const num = Number(mucGiam);
  if (!Number.isNaN(num) && num > 0) {
    if (formLower.includes('%') || formLower.includes('phần trăm')) {
      return `${Math.round(num)}%`;
    }
    return `${num.toLocaleString()}đ`;
  }
  return String(mucGiam || 'Theo chương trình');
};

const isPromoCurrentlyActive = (km, todayStr) => {
  const bd = String(pick(km, 'NgayBD', 'ngaybd') ?? '').slice(0, 10);
  const kt = String(pick(km, 'NgayKT', 'ngaykt') ?? '').slice(0, 10);
  if (bd && bd > todayStr) return false;
  if (kt && kt < todayStr) return false;
  const statusText = pick(km, 'TrangThai', 'trangthai');
  if (statusText !== undefined && statusText !== null) {
    const s = String(statusText).toLowerCase();
    if (s.includes('hết hạn') || s.includes('ngừng') || s.includes('hủy')) return false;
  }
  return true;
};

const revokeMessageUrls = (msgs) => {
  if (!Array.isArray(msgs)) return;
  msgs.forEach((m) => {
    if (m?.previewUrl) URL.revokeObjectURL(m.previewUrl);
  });
};

const TODAY_BUY_CHIPS = [
  { label: 'thịt sạch', keyword: 'MeatDeli' },
  { label: 'rau củ', keyword: 'WinEco' },
  { label: 'sữa tươi', keyword: 'Sữa' },
  { label: 'nước giặt', keyword: 'Giặt' },
  { label: 'dầu gội', keyword: 'Hóa mỹ phẩm' },
  { label: 'trái cây', keyword: 'Trái cây' },
];

const AI_QUICK_CHIPS = [
  'Tra cứu đơn hàng',
  'Ưu đãi HOT',
  'Chỉ có tại WinMart',
  'Thịt gà, thịt bò, thịt lợn',
];

const createWelcomeMessage = () => ({
  id: `welcome-${Date.now()}`,
  role: 'bot',
  text: 'Xin chào anh chị, em là trợ lý mua sắm của WinMart. Em có thể giúp gì cho anh chị ạ?',
  suggestions: [],
});

export default function CustomerStoreView({ onOpenStaffLogin }) {
  const [products, setProducts] = useState([]);
  const [promotions, setPromotions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [deliveryAddress, setDeliveryAddress] = useState('Cửa hàng WinMart — Giao nhanh nội đô');
  const [editingAddress, setEditingAddress] = useState(false);
  const [addressDraft, setAddressDraft] = useState('Cửa hàng WinMart — Giao nhanh nội đô');

  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [onlyPromo, setOnlyPromo] = useState(false);
  const [onlyExclusive, setOnlyExclusive] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [showSuggestDropdown, setShowSuggestDropdown] = useState(false);
  const [favorites, setFavorites] = useState([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [showCategoryMenu, setShowCategoryMenu] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedPromoDetail, setSelectedPromoDetail] = useState(null);
  const [showPromoBanner, setShowPromoBanner] = useState(false);
  const [infoModal, setInfoModal] = useState(null);

  // Bong bóng trợ lý & khung chat WinMart AI góc dưới phải
  const [showAssistantBubble, setShowAssistantBubble] = useState(true);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiExpanded, setAiExpanded] = useState(false);
  const [aiLang, setAiLang] = useState('VI');
  const [aiInput, setAiInput] = useState('');
  const [aiAttachment, setAiAttachment] = useState(null);
  const [aiMessages, setAiMessages] = useState(() => [createWelcomeMessage()]);
  const [aiHistory, setAiHistory] = useState([]);
  const [showAiHistory, setShowAiHistory] = useState(false);

  const [cart, setCart] = useState([]);
  const [showCartModal, setShowCartModal] = useState(false);
  const [orderNotice, setOrderNotice] = useState('');

  const catMenuRef = useRef(null);
  const searchWrapRef = useRef(null);
  const shelfRef = useRef(null);
  const aiFileInputRef = useRef(null);
  const aiEndRef = useRef(null);
  const aiMessagesRef = useRef(aiMessages);
  const aiHistoryRef = useRef(aiHistory);
  const aiAttachmentRef = useRef(aiAttachment);

  useEffect(() => {
    aiMessagesRef.current = aiMessages;
  }, [aiMessages]);

  useEffect(() => {
    aiHistoryRef.current = aiHistory;
  }, [aiHistory]);

  useEffect(() => {
    aiAttachmentRef.current = aiAttachment;
  }, [aiAttachment]);

  const loadStoreData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [prods, promos] = await Promise.all([
        getWarehouseProductsApi().catch(() => []),
        getPromotionsApi().catch(() => []),
      ]);
      setProducts(mergeProductsWithCatalog(prods));
      setPromotions(Array.isArray(promos) ? promos : []);
    } catch (err) {
      setProducts(CATALOG_IMAGE_PRODUCTS.map(applyStoredPricingFallback));
      setLoadError(
        err?.message ||
          'Không thể tải dữ liệu sản phẩm; đang hiển thị catalog ảnh nội bộ.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStoreData();
  }, []);

  useEffect(() => {
    const syncStoredPricing = () => {
      setProducts((prev) =>
        (prev.length > 0 ? prev : CATALOG_IMAGE_PRODUCTS).map(applyStoredPricingFallback)
      );
    };
    const onStorage = (e) => {
      if (!e.key || e.key === PRICING_STORAGE_KEY) syncStoredPricing();
    };
    window.addEventListener(PRICING_UPDATED_EVENT, syncStoredPricing);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PRICING_UPDATED_EVENT, syncStoredPricing);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (aiAttachmentRef.current?.previewUrl) {
        URL.revokeObjectURL(aiAttachmentRef.current.previewUrl);
      }
      revokeMessageUrls(aiMessagesRef.current);
      aiHistoryRef.current.forEach((h) => revokeMessageUrls(h.messages));
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (catMenuRef.current && !catMenuRef.current.contains(e.target)) {
        setShowCategoryMenu(false);
      }
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setShowSuggestDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const scrollToShelf = () => {
    setTimeout(() => {
      if (shelfRef.current) {
        shelfRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 40);
  };

  const todayStr = new Date().toISOString().slice(0, 10);

  const { activePromos, promoPriceByProduct } = useMemo(() => {
    const promoMap = {};
    const productPromoMap = {};

    promotions.forEach((row) => {
      if (!isPromoCurrentlyActive(row, todayStr)) return;
      const maKM = normalizeCode(pick(row, 'MaKM', 'makm'));
      if (!maKM) return;

      const chiHoiVien = Number(pick(row, 'ChiHoiVien', 'chihoivien') ?? 0) === 1;
      const hinhThuc = pick(row, 'LoaiKM', 'loaikm', 'HinhThucKM', 'hinhthuckm');
      const mucGiam = pick(row, 'MucGiam', 'mucgiam', 'MucGiamGia', 'mucgiamgia');
      const badgeLabel = formatPromoBadge(hinhThuc, mucGiam);

      if (!promoMap[maKM]) {
        promoMap[maKM] = {
          MaKM: maKM,
          TenCTKM: String(pick(row, 'TenCTKM', 'tenctkm') ?? 'Chương trình ưu đãi'),
          HinhThucKM: String(hinhThuc || '-'),
          MucGiamDisplay: formatPromoValue(row),
          BadgeLabel: badgeLabel,
          DoiTuongApDung: String(
            pick(row, 'DoiTuongApDung', 'doituongapdung') ??
              (chiHoiVien ? 'Hội viên WinClub (WiN)' : 'Tất cả khách hàng')
          ),
          ChiHoiVien: chiHoiVien,
          NgayBD: String(pick(row, 'NgayBD', 'ngaybd') ?? '').slice(0, 10),
          NgayKT: String(pick(row, 'NgayKT', 'ngaykt') ?? '').slice(0, 10),
          Products: [],
        };
      }

      const maSP = normalizeCode(pick(row, 'MaSP', 'masp'));
      const tenSP = String(pick(row, 'TenSP', 'tensp') ?? '').trim();
      const giaKM = Number(pick(row, 'GiaKM', 'giakm') ?? 0);

      if (maSP) {
        promoMap[maKM].Products.push({
          MaSP: maSP,
          TenSP: tenSP || maSP,
          GiaKM: giaKM,
        });

        if (giaKM > 0) {
          if (!productPromoMap[maSP]) {
            productPromoMap[maSP] = { publicMin: null, memberMin: null, badge: badgeLabel };
          }
          if (!chiHoiVien) {
            if (productPromoMap[maSP].publicMin === null || giaKM < productPromoMap[maSP].publicMin) {
              productPromoMap[maSP].publicMin = giaKM;
              productPromoMap[maSP].badge = badgeLabel;
            }
          }
          if (productPromoMap[maSP].memberMin === null || giaKM < productPromoMap[maSP].memberMin) {
            productPromoMap[maSP].memberMin = giaKM;
          }
        }
      }
    });

    return {
      activePromos: Object.values(promoMap),
      promoPriceByProduct: productPromoMap,
    };
  }, [promotions, todayStr]);

  const effectiveProducts = useMemo(
    () => (products.length > 0 ? products : CATALOG_IMAGE_PRODUCTS).map(applyStoredPricingFallback),
    [products]
  );

  // Lọc bỏ sản phẩm đã hết hạn (SoNgayConLai < 0); ẩn HSD/giá nhập nội bộ, hiển thị tồn kho khả dụng
  const publicProducts = useMemo(() => {
    return effectiveProducts
      .filter((p) => Number(pick(p, 'SoNgayConLai', 'songayconlai') ?? 1) >= 0)
      .map((p) => {
        const maSP = normalizeCode(pick(p, 'MaSP', 'masp'));
        const tenSP = String(pick(p, 'TenSP', 'tensp') ?? '');
        const tenLoai = String(pick(p, 'TenLoai', 'tenloai') ?? 'Khác');
        const giaNiemYet = Number(pick(p, 'GiaBan', 'giaban') ?? 0);
        const promoInfo = promoPriceByProduct[maSP];

        const hasPublicDiscount =
          promoInfo &&
          promoInfo.publicMin !== null &&
          promoInfo.publicMin > 0 &&
          giaNiemYet > 0 &&
          promoInfo.publicMin < giaNiemYet;

        const giaBanHienThi = hasPublicDiscount ? promoInfo.publicMin : giaNiemYet;
        const giaGoc = hasPublicDiscount ? giaNiemYet : 0;
        const discountPercent =
          hasPublicDiscount && giaNiemYet > 0
            ? Math.round(((giaNiemYet - giaBanHienThi) / giaNiemYet) * 100)
            : 0;

        const hasMemberPromo =
          promoInfo &&
          promoInfo.memberMin !== null &&
          promoInfo.memberMin > 0 &&
          giaBanHienThi > 0 &&
          promoInfo.memberMin < giaBanHienThi;

        const giaHoiVien = hasMemberPromo
          ? promoInfo.memberMin
          : giaBanHienThi > 0
          ? Math.max(1000, Math.round((giaBanHienThi * 0.95) / 100) * 100)
          : 0;

        const tonKho = Math.max(
          0,
          Math.floor(Number(pick(p, 'SoLuongTonKho', 'soluongtonkho', 'SoLuongTon') ?? 0))
        );
        const rawImage = pick(p, 'HinhAnh', 'hinhanh', 'HinhAnhSP', 'imageUrl', 'image');
        const isWinExclusive =
          matchesAccentInsensitive(tenSP, 'wineco') ||
          matchesAccentInsensitive(tenSP, 'meatdeli') ||
          matchesAccentInsensitive(tenLoai, 'wineco') ||
          matchesAccentInsensitive(tenLoai, 'meatdeli');

        return {
          MaSP: maSP,
          TenSP: tenSP,
          HinhAnh: resolveProductImageSrc(rawImage),
          TenLoai: tenLoai,
          GiaBan: giaBanHienThi,
          GiaGoc: giaGoc,
          DiscountPercent: discountPercent,
          GiaHoiVien: giaHoiVien,
          HasMemberPromo: Boolean(hasMemberPromo),
          IsWinExclusive: isWinExclusive,
          DonVi: String(pick(p, 'DonVi', 'donvi') ?? 'Sản phẩm'),
          InStock: tonKho > 0 && giaBanHienThi > 0,
          MaxQty: tonKho,
          NhomBaoQuan: String(pick(p, 'NhomBaoQuan', 'nhombaoquan') ?? ''),
        };
      });
  }, [effectiveProducts, promoPriceByProduct]);

  const { categories, categoryCounts } = useMemo(() => {
    const counts = {};
    publicProducts.forEach((p) => {
      const cat = p.TenLoai || 'Khác';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    const list = Object.keys(counts).sort((a, b) => a.localeCompare(b, 'vi'));
    return { categories: list, categoryCounts: counts };
  }, [publicProducts]);

  const filteredProducts = useMemo(() => {
    return publicProducts.filter((p) => {
      if (selectedCategory !== 'ALL' && p.TenLoai !== selectedCategory) return false;
      if (onlyPromo && p.DiscountPercent <= 0 && !p.HasMemberPromo) return false;
      if (onlyExclusive && !p.IsWinExclusive) return false;
      if (onlyFavorites && !favorites.includes(p.MaSP)) return false;
      if (searchText.trim()) {
        return matchesAccentInsensitive(`${p.MaSP} ${p.TenSP} ${p.TenLoai}`, searchText);
      }
      return true;
    });
  }, [publicProducts, selectedCategory, onlyPromo, onlyExclusive, onlyFavorites, favorites, searchText]);

  const toggleFavorite = (maSP) => {
    const code = normalizeCode(maSP);
    setFavorites((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]
    );
  };

  const addToCart = (item, delta = 1) => {
    if (!item.InStock) return;
    setOrderNotice('');
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.MaSP === item.MaSP);
      if (idx >= 0) {
        const next = [...prev];
        const nextQty = Math.min(item.MaxQty || 99, Math.max(0, next[idx].qty + delta));
        if (nextQty <= 0) return next.filter((x) => x.MaSP !== item.MaSP);
        next[idx] = { ...next[idx], qty: nextQty, HinhAnh: item.HinhAnh || next[idx].HinhAnh };
        return next;
      }
      if (delta <= 0) return prev;
      return [...prev, { ...item, qty: 1 }];
    });
  };

  const removeFromCart = (maSP) => {
    setCart((prev) => prev.filter((x) => x.MaSP !== maSP));
  };

  const getCartQty = (maSP) => {
    const found = cart.find((x) => x.MaSP === maSP);
    return found ? found.qty : 0;
  };

  const resetFilters = () => {
    setSelectedCategory('ALL');
    setOnlyPromo(false);
    setOnlyExclusive(false);
    setOnlyFavorites(false);
    setSearchText('');
  };

  const buildAiReply = (rawQuery, fileName) => {
    const q = (rawQuery || '').trim();
    const qLower = q.toLowerCase();

    if (fileName && !q) {
      return {
        text: `Em đã nhận tệp "${fileName}". Anh chị muốn tìm sản phẩm tương tự hay kiểm tra ưu đãi nào ạ?`,
        suggestions: publicProducts.filter((p) => p.InStock).slice(0, 3),
        action: null,
      };
    }

    if (qLower.includes('đơn hàng') || qLower.includes('hóa đơn') || qLower.includes('giao')) {
      return {
        text: `Đơn giao tới "${deliveryAddress}" dự kiến giao trong 2-4 giờ (đơn 8:00-14:00 giao trong ngày). Anh chị có thể kiểm tra giỏ hàng hiện tại (${cart.reduce((s, x) => s + x.qty, 0)} món) hoặc gọi 1800 646878.`,
        suggestions: [],
        action: { label: 'Mở giỏ hàng', type: 'CART' },
      };
    }

    if (qLower.includes('ưu đãi') || qLower.includes('khuyến mãi') || qLower.includes('hot')) {
      if (activePromos.length === 0) {
        return {
          text: 'Hiện chưa có chương trình khuyến mãi nào đang áp dụng.',
          suggestions: [],
          action: null,
        };
      }
      const lines = activePromos
        .slice(0, 4)
        .map((km) => `- ${km.TenCTKM} (${km.BadgeLabel})`)
        .join('\n');
      return {
        text: `Các ưu đãi nổi bật hiện tại:\n${lines}`,
        suggestions: publicProducts.filter((p) => p.DiscountPercent > 0 || p.HasMemberPromo).slice(0, 3),
        action: { label: 'Lọc hàng khuyến mãi', type: 'PROMO' },
      };
    }

    if (qLower.includes('chỉ có tại') || qLower.includes('wineco') || qLower.includes('meatdeli')) {
      const exclusives = publicProducts.filter((p) => p.IsWinExclusive).slice(0, 3);
      return {
        text: 'Dòng sản phẩm độc quyền WinMart (MeatDeli & WinEco):',
        suggestions: exclusives,
        action: { label: 'Xem tất cả độc quyền', type: 'EXCLUSIVE' },
      };
    }

    const keywords = qLower.includes('thịt gà')
      ? ['thịt', 'gà', 'bò', 'heo', 'meatdeli']
      : [q];

    const matched = publicProducts.filter((sp) =>
      keywords.some((kw) => matchesAccentInsensitive(`${sp.MaSP} ${sp.TenSP} ${sp.TenLoai}`, kw))
    );

    if (matched.length > 0) {
      return {
        text: `Em tìm thấy ${matched.length} sản phẩm phù hợp với "${q}":`,
        suggestions: matched.slice(0, 3),
        action: { label: 'Hiển thị trên kệ', type: 'SEARCH', query: q },
      };
    }

    return {
      text: `Em chưa tìm thấy sản phẩm khớp "${q}". Anh chị thử chọn gợi ý nhanh bên trên hoặc gõ tên nhóm hàng nhé.`,
      suggestions: [],
      action: null,
    };
  };

  const handleSendAiMessage = (overrideText) => {
    const text = (overrideText ?? aiInput).trim();
    const fileName = aiAttachment?.name || '';
    const previewUrl = aiAttachment?.previewUrl || '';
    if (!text && !fileName) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: text || `Đã gửi tệp: ${fileName}`,
      fileName: fileName || undefined,
      previewUrl: previewUrl || undefined,
    };

    const reply = buildAiReply(text, fileName);
    const botMsg = {
      id: `b-${Date.now() + 1}`,
      role: 'bot',
      ...reply,
    };

    setAiMessages((prev) => [...prev, userMsg, botMsg]);
    setShowAiHistory(false);
    if (!overrideText) setAiInput('');
    setAiAttachment(null);

    setTimeout(() => {
      aiEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  };

  const handleNewAiChat = () => {
    if (aiMessages.length > 1) {
      const firstUser = aiMessages.find((m) => m.role === 'user')?.text || 'Cuộc trò chuyện';
      setAiHistory((prev) => {
        const next = [
          { id: `h-${Date.now()}`, title: firstUser.slice(0, 42), messages: aiMessages },
          ...prev,
        ];
        const dropped = next.slice(8);
        dropped.forEach((h) => revokeMessageUrls(h.messages));
        return next.slice(0, 8);
      });
    } else {
      revokeMessageUrls(aiMessages);
    }
    setAiMessages([createWelcomeMessage()]);
    setShowAiHistory(false);
  };

  const handleAiVoice = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setAiMessages((prev) => [
        ...prev,
        {
          id: `v-${Date.now()}`,
          role: 'bot',
          text: 'Trình duyệt hiện tại chưa hỗ trợ nhận diện giọng nói. Anh chị gõ nội dung cần tìm giúp em nhé.',
          suggestions: [],
        },
      ]);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = aiLang === 'EN' ? 'en-US' : 'vi-VN';
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) setAiInput(transcript);
    };
    rec.start();
  };

  const handleAiAction = (action) => {
    if (!action) return;
    setShowAiPanel(false);
    if (action.type === 'CART') {
      setShowCartModal(true);
      return;
    }
    resetFilters();
    if (action.type === 'PROMO') setOnlyPromo(true);
    if (action.type === 'EXCLUSIVE') setOnlyExclusive(true);
    if (action.type === 'SEARCH' && action.query) setSearchText(action.query);
    scrollToShelf();
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalCartAmount = cart.reduce((sum, item) => sum + item.qty * item.GiaBan, 0);
  const promoProductsCount = publicProducts.filter((p) => p.DiscountPercent > 0 || p.HasMemberPromo).length;
  const exclusiveProductsCount = publicProducts.filter((p) => p.IsWinExclusive).length;

  return (
    <div className="wm-mm-root">
      <style>{`
        .wm-mm-root { min-height: 100vh; background: #F4F6F8; color: #1F2937; display: flex; flex-direction: column; }
        .wm-mm-container { width: 100%; max-width: 1280px; margin: 0 auto; padding: 0 16px; }
        .wm-mm-sticky { position: sticky; top: 0; z-index: 900; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08); }
        .wm-mm-topbar { background: linear-gradient(90deg, #B71C1C 0%, #D32F2F 55%, #E53935 100%); color: #FFFFFF; padding: 10px 0; }
        .wm-mm-toprow { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
        .wm-mm-brand { display: inline-flex; align-items: center; gap: 8px; background: transparent; border: none; color: #FFFFFF; cursor: pointer; text-align: left; flex-shrink: 0; }
        .wm-mm-logo { background: #FFFFFF; color: #D32F2F; font-weight: 900; font-size: 16px; padding: 6px 10px; border-radius: 8px; letter-spacing: 0.3px; line-height: 1; }
        .wm-mm-addr-pill { background: rgba(127, 29, 29, 0.55); border: 1px solid rgba(255, 255, 255, 0.25); color: #FFFFFF; border-radius: 999px; padding: 6px 14px; cursor: pointer; display: inline-flex; align-items: center; gap: 10px; max-width: 280px; text-align: left; }
        .wm-mm-addr-pill:hover { background: rgba(127, 29, 29, 0.78); }
        .wm-mm-search-wrap { position: relative; flex: 1 1 320px; max-width: 540px; }
        .wm-mm-search-box { height: 42px; background: #FFFFFF; border-radius: 999px; padding: 0 6px 0 16px; display: flex; align-items: center; gap: 8px; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.14); }
        .wm-mm-search-box input { border: none !important; outline: none !important; box-shadow: none !important; background: transparent !important; flex: 1; min-width: 0; font-size: 13.5px; color: #1F2937; padding: 0 !important; }
        .wm-mm-ai-pill { background: #FFF5F5; color: #D32F2F; border: 1px solid #FCA5A5; border-radius: 999px; padding: 5px 12px; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; }
        .wm-mm-ai-pill:hover { background: #FEE2E2; }
        .wm-mm-suggest-pop { position: absolute; top: calc(100% + 8px); left: 0; right: 0; background: #FFFFFF; color: #1F2937; border: 1px solid #E5E7EB; border-radius: 12px; padding: 12px; box-shadow: 0 14px 30px rgba(0, 0, 0, 0.16); z-index: 980; }
        .wm-mm-top-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
        .wm-mm-icon-btn { background: transparent; border: none; color: #FFFFFF; cursor: pointer; display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-size: 11.5px; font-weight: 600; padding: 6px 12px; border-radius: 8px; position: relative; min-width: 72px; }
        .wm-mm-icon-btn:hover { background: rgba(255, 255, 255, 0.14); }
        .wm-mm-count-badge { position: absolute; top: 2px; right: 6px; background: #FFFFFF; color: #D32F2F; font-size: 10px; font-weight: 800; min-width: 17px; height: 17px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; padding: 0 4px; }
        .wm-mm-subnav { background: #FFFFFF; border-bottom: 1px solid #E5E7EB; padding: 8px 0; }
        .wm-mm-subrow { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
        .wm-mm-subleft { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; position: relative; }
        .wm-mm-cat-btn { background: transparent; border: none; color: #1F2937; font-size: 13.5px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 5px 4px; }
        .wm-mm-cat-btn:hover { color: #D32F2F; }
        .wm-mm-cat-dropdown { position: absolute; top: calc(100% + 8px); left: 0; width: min(320px, calc(100vw - 32px)); background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px; box-shadow: 0 14px 30px rgba(0, 0, 0, 0.14); padding: 8px; z-index: 970; max-height: 360px; overflow-y: auto; }
        .wm-mm-cat-item { width: 100%; text-align: left; background: transparent; border: none; border-radius: 6px; padding: 8px 10px; font-size: 13px; color: #1F2937; cursor: pointer; display: flex; justify-content: space-between; }
        .wm-mm-cat-item:hover, .wm-mm-cat-item.active { background: #FEF2F2; color: #D32F2F; font-weight: 700; }
        .wm-mm-sublink { background: transparent; border: none; font-size: 13px; font-weight: 600; color: #374151; cursor: pointer; padding: 5px 2px; }
        .wm-mm-sublink:hover, .wm-mm-sublink.active { color: #D32F2F; }
        .wm-mm-staff-cta { background: #D32F2F; color: #FFFFFF; border: none; border-radius: 8px; padding: 7px 14px; font-size: 12.5px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
        .wm-mm-staff-cta:hover { background: #B71C1C; }
        .wm-mm-today-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px 0 4px; }
        .wm-mm-today-label { font-size: 14px; font-weight: 700; color: #B71C1C; white-space: nowrap; }
        .wm-mm-today-pill { background: #D32F2F; color: #FFFFFF; border: none; border-radius: 999px; padding: 6px 14px; font-size: 12.5px; font-weight: 600; cursor: pointer; transition: background 0.15s; }
        .wm-mm-today-pill:hover, .wm-mm-today-pill.active { background: #991B1B; }
        .wm-mm-banner-grid { display: grid; grid-template-columns: 1.38fr 1fr 0.92fr; gap: 12px; align-items: stretch; margin-top: 10px; }
        .wm-mm-banner-card { border-radius: 12px; padding: 20px; display: flex; flex-direction: column; justify-content: space-between; position: relative; overflow: hidden; min-height: 155px; }
        .wm-mm-banner-left { min-height: 324px; background: linear-gradient(135deg, #D32F2F 0%, #B71C1C 62%, #7F1D1D 100%); color: #FFFFFF; box-shadow: 0 6px 18px rgba(183, 28, 28, 0.22); }
        .wm-mm-banner-mid-col { display: grid; grid-template-rows: 1fr 1fr; gap: 12px; }
        .wm-mm-banner-mid-top { background: linear-gradient(135deg, #FFF5F5 0%, #FEE2E2 100%); border: 1px solid #FECACA; color: #1F2937; }
        .wm-mm-banner-mid-bot { background: linear-gradient(135deg, #991B1B 0%, #DC2626 100%); color: #FFFFFF; }
        .wm-mm-banner-right { min-height: 324px; background: linear-gradient(180deg, #FEF2F2 0%, #FEE2E2 60%, #FECACA 100%); border: 1px solid #FCA5A5; color: #1F2937; }
        .wm-mm-buy-now-btn { background: #B71C1C; color: #FFFFFF; border: none; border-radius: 999px; padding: 9px 20px; font-size: 13px; font-weight: 800; cursor: pointer; align-self: flex-start; box-shadow: 0 3px 8px rgba(0, 0, 0, 0.16); }
        .wm-mm-buy-now-btn:hover { background: #7F1D1D; }
        .wm-mm-buy-now-white { background: #FFFFFF; color: #D32F2F; }
        .wm-mm-buy-now-white:hover { background: #FEF2F2; }
        .wm-mm-cat-strip { display: flex; gap: 8px; overflow-x: auto; padding: 14px 0 6px; }
        .wm-mm-cat-chip { background: #FFFFFF; border: 1px solid #FECACA; color: #B71C1C; border-radius: 999px; padding: 6px 14px; font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }
        .wm-mm-cat-chip.active { background: #D32F2F; border-color: #D32F2F; color: #FFFFFF; }
        .wm-mm-shelf { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; padding: 18px; margin-top: 10px; }
        .wm-mm-shelf-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #F3F4F6; }
        .wm-mm-grid-5 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
        .wm-mm-prod-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; }
        .wm-mm-prod-card:hover { border-color: #FCA5A5; box-shadow: 0 6px 16px rgba(211, 47, 47, 0.08); }
        .wm-mm-thumb { height: 126px; border-radius: 8px; background: #F9FAFB; border: 1px solid #FECACA; display: flex; align-items: center; justify-content: center; position: relative; padding: 8px; text-align: center; cursor: pointer; overflow: hidden; }
        .wm-mm-thumb img { width: 100%; height: 100%; object-fit: contain; }
        .wm-mm-storage-tag { position: absolute; bottom: 6px; right: 6px; background: #FEE2E2; color: #B71C1C; border: 1px solid #FECACA; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; }
        .wm-mm-prod-title { font-size: 13.5px; font-weight: 600; color: #1F2937; line-height: 1.38; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 37px; cursor: pointer; margin-top: 4px; }
        .wm-mm-member-box { background: #FFF5F5; border: 1px solid #FECACA; border-radius: 8px; padding: 8px 10px; margin-top: 8px; }
        .wm-mm-fav-btn { height: 36px; padding: 0 12px; border-radius: 8px; border: 1px solid #E5E7EB; background: #FFFFFF; color: #4B5563; cursor: pointer; font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .wm-mm-fav-btn.active { border-color: #FCA5A5; color: #D32F2F; background: #FEF2F2; }
        .wm-mm-add-btn { flex: 1; height: 36px; border-radius: 8px; border: 1px solid #D32F2F; background: #FEF2F2; color: #D32F2F; font-size: 12.5px; font-weight: 700; cursor: pointer; }
        .wm-mm-add-btn:hover:not(:disabled) { background: #D32F2F; color: #FFFFFF; }
        .wm-mm-add-btn:disabled { opacity: 0.45; cursor: not-allowed; }
        .wm-mm-qty-stepper { flex: 1; height: 36px; border-radius: 8px; border: 1px solid #D32F2F; background: #FFF5F5; display: flex; align-items: center; justify-content: space-between; padding: 0 4px; }
        .wm-mm-qty-stepper button { width: 28px; height: 28px; border: none; border-radius: 6px; background: #FFFFFF; color: #D32F2F; font-weight: 800; cursor: pointer; }
        .wm-mm-col-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-top: 14px; }
        .wm-mm-col-card { background: #FFF5F5; border: 1px solid #FECACA; border-radius: 10px; padding: 14px 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
        .wm-mm-footer { background: #FEF2F2; border-top: 1px solid #FECACA; padding: 26px 0; margin-top: 24px; }
        .wm-mm-footer-grid { display: grid; grid-template-columns: 1.3fr 1fr 1fr 1.15fr; gap: 24px; }
        .wm-mm-footer-link { display: block; background: transparent; border: none; padding: 4px 0; text-align: left; font-size: 13px; color: #374151; cursor: pointer; }
        .wm-mm-footer-link:hover { color: #D32F2F; text-decoration: underline; }
        .wm-mm-commit-bar { background: #FFFFFF; border-top: 1px solid #FECACA; padding: 14px 0; }
        .wm-mm-commit-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
        .wm-mm-float-stack { position: fixed; right: 18px; bottom: 18px; z-index: 960; display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
        .wm-mm-ai-drawer { width: min(440px, calc(100vw - 32px)); height: 530px; background: #FFFFFF; border: 2px solid #FCA5A5; border-radius: 20px; box-shadow: 0 18px 44px rgba(15, 23, 42, 0.24); display: flex; flex-direction: column; overflow: hidden; position: relative; }
        .wm-mm-ai-drawer.expanded { width: min(640px, calc(100vw - 32px)); height: min(680px, calc(100vh - 110px)); }
        .wm-mm-ai-head { background: linear-gradient(90deg, #FFF5F5 0%, #FEE2E2 100%); border-bottom: 1px solid #FECACA; padding: 12px 14px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .wm-mm-ai-toolbtn { background: #FFFFFF; border: 1px solid #FECACA; color: #374151; border-radius: 7px; padding: 4px 8px; font-size: 11.5px; font-weight: 700; cursor: pointer; }
        .wm-mm-ai-toolbtn:hover { border-color: #D32F2F; color: #D32F2F; }
        .wm-mm-ai-body { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: #FCFDFE; }
        .wm-mm-ai-bot { background: #F1F5F9; color: #0F172A; padding: 10px 13px; border-radius: 14px; font-size: 13.5px; line-height: 1.48; white-space: pre-line; }
        .wm-mm-ai-user { align-self: flex-end; background: #D32F2F; color: #FFFFFF; padding: 9px 13px; border-radius: 14px; font-size: 13.5px; max-width: 82%; }
        .wm-mm-ai-chip { background: #FFFFFF; border: 1px solid #FCA5A5; color: #1F2937; border-radius: 999px; padding: 5px 11px; font-size: 12px; font-weight: 600; cursor: pointer; }
        .wm-mm-ai-chip:hover { border-color: #D32F2F; color: #D32F2F; background: #FFF5F5; }
        .wm-mm-ai-footer { padding: 10px 12px; background: #FFFFFF; border-top: 1px solid #E5E7EB; }
        .wm-mm-ai-inputbox { display: flex; align-items: center; gap: 6px; border: 1.5px solid #93C5FD; border-radius: 999px; padding: 4px 6px 4px 12px; background: #FFFFFF; }
        .wm-mm-ai-inputbox input { flex: 1; min-width: 0; border: none !important; outline: none !important; box-shadow: none !important; background: transparent !important; font-size: 13px; padding: 5px 0 !important; }
        .wm-mm-assistant-row { display: flex; align-items: flex-end; gap: 10px; }
        .wm-mm-bubble { position: relative; background: #FFF5F5; border: 1px solid #FCA5A5; border-radius: 12px; padding: 12px 26px 12px 14px; max-width: 260px; font-size: 13px; color: #1F2937; line-height: 1.45; box-shadow: 0 8px 22px rgba(0, 0, 0, 0.14); }
        .wm-mm-bubble-close { position: absolute; top: 5px; right: 7px; background: transparent; border: none; color: #6B7280; font-size: 14px; cursor: pointer; line-height: 1; }
        .wm-mm-mascot-btn { height: 44px; padding: 0 16px; border-radius: 999px; background: linear-gradient(135deg, #D32F2F 0%, #B71C1C 100%); border: 2px solid #FFFFFF; color: #FFFFFF; font-size: 12.5px; font-weight: 800; cursor: pointer; box-shadow: 0 6px 18px rgba(183, 28, 28, 0.35); display: inline-flex; align-items: center; justify-content: center; }
        .wm-mm-support-fab { background: #D32F2F; color: #FFFFFF; border: 2px solid #FFFFFF; border-radius: 10px; padding: 9px 14px; min-width: 72px; cursor: pointer; display: inline-flex; flex-direction: column; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; box-shadow: 0 6px 16px rgba(183, 28, 28, 0.32); }
        .wm-mm-support-fab:hover { background: #B71C1C; }
        @media (max-width: 1100px) { .wm-mm-banner-grid { grid-template-columns: 1fr 1fr; } .wm-mm-banner-left { grid-column: 1 / -1; min-height: 220px; } .wm-mm-banner-right { min-height: 220px; } .wm-mm-grid-5 { grid-template-columns: repeat(3, minmax(0, 1fr)); } .wm-mm-footer-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 760px) { .wm-mm-banner-grid, .wm-mm-col-3, .wm-mm-commit-grid, .wm-mm-footer-grid { grid-template-columns: 1fr; } .wm-mm-grid-5 { grid-template-columns: repeat(2, minmax(0, 1fr)); } .wm-mm-search-wrap { order: 3; flex: 1 1 100%; max-width: 100%; } .wm-mm-bubble { display: none; } }
        @media (max-width: 440px) { .wm-mm-grid-5 { grid-template-columns: 1fr; } }
      `}</style>

      {/* 1. HEADER ĐỎ WINMART + SUB-HEADER TRẮNG */}
      <div className="wm-mm-sticky">
        <div className="wm-mm-topbar">
          <div className="wm-mm-container wm-mm-toprow">
            <button
              type="button"
              className="wm-mm-brand"
              onClick={() => {
                resetFilters();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <span className="wm-mm-logo">WinMart</span>
              <span>
                <div style={{ fontSize: '13.5px', fontWeight: 800, lineHeight: 1.15 }}>WinMart</div>
                <div style={{ fontSize: '11px', opacity: 0.92, fontWeight: 600 }}>Click &amp; Get</div>
              </span>
            </button>

            {editingAddress ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (addressDraft.trim()) setDeliveryAddress(addressDraft.trim());
                  setEditingAddress(false);
                }}
                style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}
              >
                <input
                  aria-label="Địa chỉ giao hàng"
                  value={addressDraft}
                  onChange={(e) => setAddressDraft(e.target.value)}
                  style={{ fontSize: '12px', padding: '6px 12px', borderRadius: '999px', width: '220px' }}
                />
                <button type="submit" style={{ background: '#FFFFFF', color: '#D32F2F', border: 'none', borderRadius: '999px', padding: '6px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>Lưu</button>
                <button type="button" onClick={() => setEditingAddress(false)} style={{ background: 'rgba(255,255,255,0.2)', color: '#FFFFFF', border: 'none', borderRadius: '999px', padding: '6px 10px', fontSize: '12px', cursor: 'pointer' }}>Hủy</button>
              </form>
            ) : (
              <button
                type="button"
                className="wm-mm-addr-pill"
                onClick={() => {
                  setAddressDraft(deliveryAddress);
                  setEditingAddress(true);
                }}
                title="Bấm để sửa địa chỉ giao hàng"
              >
                <span style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '10.5px', opacity: 0.9, lineHeight: 1.15 }}>Giao đến địa chỉ</div>
                  <div style={{ fontSize: '12px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{deliveryAddress}</div>
                </span>
                <span style={{ fontSize: '11px', fontWeight: 700 }}>Đổi</span>
              </button>
            )}

            <div className="wm-mm-search-wrap" ref={searchWrapRef}>
              <form
                className="wm-mm-search-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  setShowSuggestDropdown(false);
                  scrollToShelf();
                }}
              >
                <label htmlFor="wm-mm-search-input" style={{ position: 'absolute', left: '-9999px' }}>Bạn cần tìm sản phẩm gì</label>
                <input
                  id="wm-mm-search-input"
                  value={searchText}
                  onFocus={() => setShowSuggestDropdown(true)}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Bạn cần tìm sản phẩm gì?"
                />
                {searchText && (
                  <button
                    type="button"
                    aria-label="Xóa từ khóa"
                    onClick={() => setSearchText('')}
                    style={{ background: 'transparent', border: 'none', color: '#6B7280', cursor: 'pointer', fontSize: '12px', fontWeight: 700 }}
                  >
                    Xóa
                  </button>
                )}
                <button type="button" className="wm-mm-ai-pill" onClick={() => setShowAiPanel(true)}>WinMart AI</button>
              </form>

              {showSuggestDropdown && (
                <div className="wm-mm-suggest-pop">
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6B7280', marginBottom: '8px' }}>GỢI Ý TÌM KIẾM NHANH TẠI WINMART</div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {TODAY_BUY_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        className="wm-mm-today-pill"
                        onClick={() => {
                          setSearchText(chip.keyword);
                          setSelectedCategory('ALL');
                          setShowSuggestDropdown(false);
                          scrollToShelf();
                        }}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="wm-mm-top-actions">
              <button type="button" className="wm-mm-icon-btn" onClick={() => { setOnlyFavorites((v) => !v); scrollToShelf(); }}>
                <span>Yêu thích</span>
                {favorites.length > 0 && <span className="wm-mm-count-badge">{favorites.length}</span>}
              </button>
              {typeof onOpenStaffLogin === 'function' && (
                <button type="button" className="wm-mm-icon-btn" onClick={onOpenStaffLogin}>
                  <span>Tài khoản</span>
                </button>
              )}
              <button type="button" className="wm-mm-icon-btn" onClick={() => setShowCartModal(true)}>
                <span>Giỏ hàng</span>
                {totalCartItems > 0 && <span className="wm-mm-count-badge">{totalCartItems}</span>}
              </button>
            </div>
          </div>
        </div>

        {/* 2. SUB-HEADER */}
        <div className="wm-mm-subnav">
          <div className="wm-mm-container wm-mm-subrow">
            <div className="wm-mm-subleft" ref={catMenuRef}>
              <button type="button" className="wm-mm-cat-btn" aria-expanded={showCategoryMenu} onClick={() => setShowCategoryMenu((v) => !v)}>
                <span>Danh mục sản phẩm</span>
              </button>

              {showCategoryMenu && (
                <div className="wm-mm-cat-dropdown" role="menu">
                  <button
                    type="button"
                    className={`wm-mm-cat-item ${selectedCategory === 'ALL' ? 'active' : ''}`}
                    onClick={() => { setSelectedCategory('ALL'); setShowCategoryMenu(false); scrollToShelf(); }}
                  >
                    <span>Tất cả sản phẩm</span>
                    <span>({publicProducts.length})</span>
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`wm-mm-cat-item ${selectedCategory === cat ? 'active' : ''}`}
                      onClick={() => { setSelectedCategory(cat); setShowCategoryMenu(false); scrollToShelf(); }}
                    >
                      <span>{cat}</span>
                      <span>({categoryCounts[cat] || 0})</span>
                    </button>
                  ))}
                </div>
              )}

              <button type="button" className={`wm-mm-sublink ${onlyPromo ? 'active' : ''}`} onClick={() => { setOnlyPromo((v) => !v); setOnlyExclusive(false); scrollToShelf(); }}>Khuyến mãi</button>
              <button type="button" className={`wm-mm-sublink ${onlyExclusive ? 'active' : ''}`} onClick={() => { setOnlyExclusive((v) => !v); setOnlyPromo(false); scrollToShelf(); }}>Chỉ có tại WinMart ({exclusiveProductsCount})</button>
              <button type="button" className={`wm-mm-sublink ${showPromoBanner ? 'active' : ''}`} onClick={() => setShowPromoBanner((v) => !v)}>Ấn phẩm khuyến mãi ({activePromos.length})</button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#4B5563' }}>VN</span>
              {typeof onOpenStaffLogin === 'function' && (
                <button type="button" className="wm-mm-staff-cta" onClick={onOpenStaffLogin}>
                  <span>Đăng nhập nhân viên</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div className="wm-mm-container" style={{ flex: 1, paddingBottom: '20px' }}>
        {loadError && (
          <div className="alert-error" role="alert" style={{ marginTop: '12px' }}>
            <span>{loadError}</span>
            <button type="button" className="btn-outline" onClick={loadStoreData}>Thử lại</button>
          </div>
        )}

        {/* 3. THANH "HÔM NAY MUA GÌ?" */}
        <div className="wm-mm-today-bar">
          <span className="wm-mm-today-label">Hôm nay mua gì?</span>
          {TODAY_BUY_CHIPS.map((chip) => {
            const isActive = searchText.toLowerCase() === chip.keyword.toLowerCase();
            return (
              <button
                key={chip.label}
                type="button"
                className={`wm-mm-today-pill ${isActive ? 'active' : ''}`}
                onClick={() => {
                  setSelectedCategory('ALL');
                  setOnlyPromo(false);
                  setOnlyExclusive(false);
                  setOnlyFavorites(false);
                  setSearchText(isActive ? '' : chip.keyword);
                  scrollToShelf();
                }}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* 4. KHỐI BANNER */}
        <div className="wm-mm-banner-grid">
          <div className="wm-mm-banner-card wm-mm-banner-left">
            <div>
              <div style={{ display: 'inline-block', background: '#FFFFFF', color: '#D32F2F', fontWeight: 900, fontSize: '12px', padding: '4px 10px', borderRadius: '6px', marginBottom: '12px' }}>WinMart · ĐẶC QUYỀN HỘI VIÊN WiN</div>
              <h2 style={{ fontSize: '26px', fontWeight: 900, lineHeight: 1.2, marginBottom: '10px' }}>Tươi Ngon Thượng Hạng<br />Rinh Khuyến Mãi Mỗi Ngày</h2>
              <p style={{ fontSize: '13.5px', opacity: 0.92, lineHeight: 1.5, maxWidth: '420px' }}>X5 điểm tích lũy WinClub · Giảm sốc {promoProductsCount} sản phẩm đang áp dụng ưu đãi tại cửa hàng.</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginTop: '14px' }}>
              <button type="button" className="wm-mm-buy-now-btn wm-mm-buy-now-white" onClick={() => { setOnlyPromo(true); setOnlyExclusive(false); setSelectedCategory('ALL'); scrollToShelf(); }}>MUA NGAY</button>
              <span style={{ fontSize: '12px', fontWeight: 700, background: 'rgba(0,0,0,0.22)', padding: '5px 10px', borderRadius: '999px' }}>Click &amp; Get · Giao nhanh 2-4h</span>
            </div>
          </div>

          <div className="wm-mm-banner-mid-col">
            <div className="wm-mm-banner-card wm-mm-banner-mid-top">
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#D32F2F', marginBottom: '4px' }}>SĂN ƯU ĐÃI CHĂM SÓC GIA ĐÌNH</div>
                <div style={{ fontSize: '18px', fontWeight: 900, color: '#B71C1C', lineHeight: 1.25 }}>Hóa Mỹ Phẩm &amp; Giặt Tẩy Giá Tốt</div>
              </div>
              <button type="button" className="wm-mm-buy-now-btn" style={{ marginTop: '10px' }} onClick={() => { setSearchText('Hóa mỹ phẩm'); setSelectedCategory('ALL'); scrollToShelf(); }}>MUA NGAY</button>
            </div>

            <div className="wm-mm-banner-card wm-mm-banner-mid-bot">
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: 800, opacity: 0.9, marginBottom: '4px' }}>CHỈ CÓ TẠI WINMART</div>
                <div style={{ fontSize: '18px', fontWeight: 900, lineHeight: 1.25 }}>Thịt Sạch MeatDeli &amp; Rau WinEco</div>
              </div>
              <button type="button" className="wm-mm-buy-now-btn wm-mm-buy-now-white" style={{ marginTop: '10px' }} onClick={() => { setOnlyExclusive(true); setOnlyPromo(false); setSelectedCategory('ALL'); scrollToShelf(); }}>MUA NGAY</button>
            </div>
          </div>

          <div className="wm-mm-banner-card wm-mm-banner-right">
            <div>
              <div style={{ display: 'inline-block', background: '#D32F2F', color: '#FFFFFF', fontSize: '11.5px', fontWeight: 800, padding: '4px 10px', borderRadius: '999px', marginBottom: '10px' }}>ẤN PHẨM KHUYẾN MÃI</div>
              <div style={{ fontSize: '21px', fontWeight: 900, color: '#B71C1C', lineHeight: 1.25, marginBottom: '10px' }}>Săn Deal Nóng<br />Tiết Kiệm Tối Đa</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {activePromos.slice(0, 3).map((km) => (
                  <div
                    key={km.MaKM}
                    onClick={() => setSelectedPromoDetail(km)}
                    style={{ background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: '8px', padding: '7px 10px', fontSize: '12px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', gap: '6px' }}
                  >
                    <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{km.TenCTKM}</span>
                    <b style={{ color: '#D32F2F', whiteSpace: 'nowrap' }}>{km.BadgeLabel}</b>
                  </div>
                ))}
              </div>
            </div>
            <button type="button" className="wm-mm-buy-now-btn" style={{ alignSelf: 'center', marginTop: '12px' }} onClick={() => { setShowPromoBanner(true); setOnlyPromo(true); scrollToShelf(); }}>MUA NGAY</button>
          </div>
        </div>

        {/* Thanh danh mục cuộn ngang */}
        <div className="wm-mm-cat-strip">
          <button type="button" className={`wm-mm-cat-chip ${selectedCategory === 'ALL' ? 'active' : ''}`} onClick={() => setSelectedCategory('ALL')}>Tất cả ({publicProducts.length})</button>
          {categories.map((cat) => (
            <button key={cat} type="button" className={`wm-mm-cat-chip ${selectedCategory === cat ? 'active' : ''}`} onClick={() => setSelectedCategory(cat)}>
              {cat} ({categoryCounts[cat] || 0})
            </button>
          ))}
        </div>

        {/* Ấn phẩm khuyến mãi mở rộng */}
        {(showPromoBanner || onlyPromo) && activePromos.length > 0 && (
          <section className="wm-mm-shelf" style={{ background: '#FFF5F5', borderColor: '#FECACA' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '14px', fontWeight: 800, color: '#D32F2F' }}>ẤN PHẨM KHUYẾN MÃI &amp; ƯU ĐÃI HỘI VIÊN</div>
              <span style={{ fontSize: '12px', color: '#6B7280' }}>Bấm vào chương trình để xem chi tiết</span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {activePromos.map((km) => (
                <button
                  key={km.MaKM}
                  type="button"
                  onClick={() => setSelectedPromoDetail(km)}
                  style={{ background: '#FFFFFF', border: '1px solid #FCA5A5', borderRadius: '8px', padding: '7px 12px', fontSize: '12.5px', fontWeight: 600, color: '#1F2937', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <span style={{ background: '#FEE2E2', color: '#D32F2F', padding: '1px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>{km.BadgeLabel}</span>
                  <span>{km.TenCTKM}</span>
                  <span style={{ color: '#D32F2F' }}>Chi tiết</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* KỆ SẢN PHẨM 5 CỘT */}
        <section className="wm-mm-shelf" ref={shelfRef}>
          <div className="wm-mm-shelf-head">
            <h2 style={{ fontSize: '17px', fontWeight: 800, color: '#D32F2F', textTransform: 'uppercase' }}>
              {onlyFavorites
                ? 'Sản phẩm yêu thích'
                : onlyExclusive
                ? 'Chỉ có tại WinMart (MeatDeli & WinEco)'
                : onlyPromo
                ? 'Sản phẩm đang khuyến mãi'
                : selectedCategory === 'ALL'
                ? 'Gợi ý mua sắm hôm nay'
                : selectedCategory}
            </h2>
            {(selectedCategory !== 'ALL' || onlyPromo || onlyExclusive || onlyFavorites || searchText) && (
              <button type="button" className="btn-outline" style={{ padding: '4px 12px', fontSize: '12px', minHeight: 'auto' }} onClick={resetFilters}>Xem tất cả</button>
            )}
          </div>

          {loading ? (
            <div style={{ padding: '32px', textAlign: 'center', color: '#6B7280' }}>Đang tải sản phẩm...</div>
          ) : filteredProducts.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: '#6B7280' }}>Không có sản phẩm nào phù hợp.</div>
          ) : (
            <div className="wm-mm-grid-5">
              {filteredProducts.map((sp) => {
                const isFav = favorites.includes(sp.MaSP);
                const qtyInCart = getCartQty(sp.MaSP);
                const storageNorm = sp.NhomBaoQuan.toLowerCase();
                const storageBadge = storageNorm.includes('đông')
                  ? 'ĐÔNG LẠNH'
                  : storageNorm.includes('mát') || storageNorm.includes('lạnh')
                  ? 'HÀNG MÁT'
                  : '';

                return (
                  <article key={sp.MaSP} className="wm-mm-prod-card">
                    <div>
                      <div className="wm-mm-thumb" onClick={() => setSelectedProduct(sp)}>
                        <img
                          src={resolveProductImageSrc(sp.HinhAnh)}
                          alt={sp.TenSP}
                          loading="lazy"
                          onError={handleProductImgError}
                        />
                        {storageBadge && <span className="wm-mm-storage-tag">{storageBadge}</span>}
                      </div>

                      <div style={{ marginTop: '10px' }}>
                        <div style={{ fontSize: '17px', fontWeight: 800, color: '#1F2937', lineHeight: 1.25 }}>
                          {sp.GiaBan > 0 ? (
                            <>
                              {sp.GiaBan.toLocaleString()} <span style={{ textDecoration: 'underline' }}>đ</span>{' '}
                              <span style={{ fontSize: '12px', fontWeight: 600, color: '#6B7280' }}>/ {sp.DonVi}</span>
                            </>
                          ) : (
                            <span style={{ fontSize: '14px', color: '#6B7280' }}>Chưa có giá</span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minHeight: '20px', marginTop: '2px' }}>
                          {sp.DiscountPercent > 0 && sp.GiaGoc > sp.GiaBan && (
                            <>
                              <span style={{ fontSize: '12px', color: '#9CA3AF', textDecoration: 'line-through' }}>{sp.GiaGoc.toLocaleString()} đ</span>
                              <span style={{ background: '#FEE2E2', color: '#D32F2F', fontSize: '11px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px' }}>-{sp.DiscountPercent}%</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="wm-mm-prod-title" onClick={() => setSelectedProduct(sp)} title={sp.TenSP}>{sp.TenSP}</div>

                      <div className="wm-mm-member-box">
                        <div style={{ fontSize: '10.5px', color: '#6B7280', fontWeight: 600 }}>{sp.HasMemberPromo ? 'Đặc quyền Hội viên WiN' : 'Giá thành viên WinMart'}</div>
                        <div style={{ color: '#D32F2F', fontSize: '14.5px', fontWeight: 800, marginTop: '1px' }}>
                          {sp.GiaHoiVien > 0 ? (
                            <>
                              {sp.GiaHoiVien.toLocaleString()} <span style={{ textDecoration: 'underline' }}>đ</span>{' '}
                              <span style={{ fontSize: '11.5px', fontWeight: 600 }}>/ {sp.DonVi}</span>
                            </>
                          ) : (
                            <span style={{ fontSize: '12.5px', color: '#6B7280' }}>Liên hệ quầy</span>
                          )}
                        </div>
                        <div style={{ fontSize: '11px', color: sp.InStock ? '#B71C1C' : '#6B7280', fontWeight: 600 }}>
                          {sp.InStock ? `Giao hàng tận nơi · Còn ${sp.MaxQty} ${sp.DonVi}` : 'Tạm hết hàng'}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button type="button" className={`wm-mm-fav-btn ${isFav ? 'active' : ''}`} onClick={() => toggleFavorite(sp.MaSP)} title="Yêu thích" aria-label={`Yêu thích ${sp.TenSP}`}>
                        {isFav ? 'Đã lưu' : 'Lưu'}
                      </button>

                      {qtyInCart > 0 ? (
                        <div className="wm-mm-qty-stepper">
                          <button type="button" onClick={() => addToCart(sp, -1)} aria-label="Giảm số lượng">-</button>
                          <b style={{ fontSize: '13px', color: '#D32F2F' }}>{qtyInCart}</b>
                          <button type="button" onClick={() => addToCart(sp, 1)} aria-label="Tăng số lượng">+</button>
                        </div>
                      ) : (
                        <button type="button" className="wm-mm-add-btn" disabled={!sp.InStock} onClick={() => addToCart(sp, 1)}>
                          {sp.InStock ? 'Thêm vào giỏ' : 'Tạm hết hàng'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 3 CHUYÊN MỤC NGANG */}
        {categories.length > 0 && (
          <div className="wm-mm-col-3">
            {categories.slice(0, 3).map((cat) => (
              <div key={cat} className="wm-mm-col-card">
                <div>
                  <div style={{ fontWeight: 800, fontSize: '13.5px', color: '#D32F2F', textTransform: 'uppercase' }}>{cat}</div>
                  <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '2px' }}>{categoryCounts[cat] || 0} sản phẩm</div>
                </div>
                <button
                  type="button"
                  style={{ background: '#FFFFFF', border: '1px solid #FCA5A5', color: '#D32F2F', fontSize: '12px', fontWeight: 700, padding: '6px 14px', borderRadius: '999px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                  onClick={() => { setSelectedCategory(cat); setOnlyPromo(false); setOnlyExclusive(false); setOnlyFavorites(false); scrollToShelf(); }}
                >
                  Xem thêm
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* FOOTER 4 CỘT + THANH CAM KẾT GIAO HÀNG */}
      <footer className="wm-mm-footer">
        <div className="wm-mm-container wm-mm-footer-grid">
          <div>
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#D32F2F', marginBottom: '8px' }}>WinMart <span style={{ fontSize: '12px', fontWeight: 700, color: '#B71C1C' }}>CLICK &amp; GET</span></div>
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#1F2937', marginBottom: '4px' }}>WinMart Cửa Hàng</div>
            <div style={{ fontSize: '12.5px', color: '#4B5563', lineHeight: 1.5, marginBottom: '8px' }}>{deliveryAddress}</div>
            <div style={{ fontSize: '12.5px', color: '#374151', lineHeight: 1.7, marginBottom: '12px' }}>
              <div>Hotline: <b>1800 646878</b></div>
              <div>Email: <b>cskh@winmart.vn</b></div>
            </div>
            <button
              type="button"
              onClick={() => { setAddressDraft(deliveryAddress); setEditingAddress(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              style={{ background: '#FFFFFF', border: '1px solid #FCA5A5', color: '#D32F2F', borderRadius: '999px', padding: '7px 14px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
            >
              Đổi địa chỉ giao hàng
            </button>
          </div>

          <div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#1F2937', marginBottom: '10px' }}>Thông tin cửa hàng</div>
            {['Giới thiệu WinMart', 'Hệ thống cửa hàng', 'Quản lý chất lượng', 'Quy trình xử lý khiếu nại', 'Chính sách bảo mật', 'Điều khoản sử dụng'].map((label) => (
              <button key={label} type="button" className="wm-mm-footer-link" onClick={() => setInfoModal({ title: label, content: `Thông tin chi tiết về "${label}" tại cửa hàng WinMart.` })}>
                {label}
              </button>
            ))}
          </div>

          <div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#1F2937', marginBottom: '10px' }}>Hỗ trợ khách hàng</div>
            {['Ấn phẩm khuyến mãi', 'Hướng dẫn mua hàng', 'Chính sách đổi - trả', 'Chính sách giao hàng', 'Câu hỏi thường gặp', 'Cách tích điểm hội viên WiN'].map((label) => (
              <button key={label} type="button" className="wm-mm-footer-link" onClick={() => setInfoModal({ title: label, content: `Hướng dẫn và quy định cho mục "${label}" tại WinMart Click & Get.` })}>
                {label}
              </button>
            ))}
          </div>

          <div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#1F2937', marginBottom: '10px' }}>Kết nối với chúng tôi</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
              {['YouTube', 'Zalo', 'Facebook', 'TikTok'].map((soc) => (
                <button key={soc} type="button" onClick={() => setInfoModal({ title: `Kênh ${soc} chính thức WinMart`, content: `Theo dõi ${soc} WinMart để cập nhật cẩm nang ưu đãi và khuyến mãi mới nhất.` })} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '6px', padding: '5px 9px', fontSize: '11px', fontWeight: 800, color: '#D32F2F', cursor: 'pointer' }}>
                  {soc}
                </button>
              ))}
            </div>

            <div style={{ fontSize: '14px', fontWeight: 800, color: '#1F2937', marginBottom: '10px' }}>Phương thức thanh toán</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {['VISA', 'MASTERCARD', 'VIETQR', 'VNPAY', 'MOMO', 'TIỀN MẶT'].map((pay) => (
                <button key={pay} type="button" onClick={() => setInfoModal({ title: `Thanh toán bằng ${pay}`, content: `Cửa hàng hỗ trợ thanh toán tiện lợi, bảo mật qua ${pay}.` })} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '6px', padding: '5px 9px', fontSize: '11px', fontWeight: 800, color: '#1F2937', cursor: 'pointer' }}>
                  {pay}
                </button>
              ))}
            </div>
          </div>
        </div>
      </footer>

      <div className="wm-mm-commit-bar">
        <div className="wm-mm-container wm-mm-commit-grid">
          <div style={{ fontSize: '13px' }}><div>Giao hàng sau</div><b style={{ color: '#D32F2F' }}>2 - 4 giờ</b></div>
          <div style={{ fontSize: '13px' }}><div>Đơn hàng từ <b>8:00 - 14:00</b></div><b>sẽ giao trong ngày</b></div>
          <div style={{ fontSize: '13px' }}><div>Đơn hàng sau <b>14:00</b></div><b>sẽ giao vào ngày hôm sau</b></div>
        </div>
      </div>

      {/* BONG BÓNG TRỢ LÝ, KHUNG WINMART AI & NÚT NỔI HỖ TRỢ GÓC DƯỚI PHẢI */}
      <div className="wm-mm-float-stack">
        {showAiPanel && (
          <div className={`wm-mm-ai-drawer ${aiExpanded ? 'expanded' : ''}`} role="dialog" aria-label="WinMart AI">
            <div className="wm-mm-ai-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '32px', height: '32px', borderRadius: '999px', background: '#D32F2F', color: '#FFFFFF', fontSize: '12px', fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>AI</span>
                <span style={{ fontSize: '16px', fontWeight: 800, color: '#D32F2F' }}>WinMart AI</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button type="button" className="wm-mm-ai-toolbtn" onClick={() => setAiLang((l) => (l === 'VI' ? 'EN' : 'VI'))} title="Đổi ngôn ngữ trợ lý">{aiLang}</button>
                <button type="button" className="wm-mm-ai-toolbtn" onClick={handleNewAiChat} title="Cuộc trò chuyện mới">Mới</button>
                <button type="button" className="wm-mm-ai-toolbtn" onClick={() => setShowAiHistory((v) => !v)} title="Lịch sử trò chuyện">Lịch sử</button>
                <button type="button" className="wm-mm-ai-toolbtn" onClick={() => setAiExpanded((v) => !v)} title={aiExpanded ? 'Thu nhỏ' : 'Mở rộng'}>{aiExpanded ? 'Thu nhỏ' : 'Mở rộng'}</button>
                <button type="button" className="wm-mm-ai-toolbtn" onClick={() => { setShowAiPanel(false); setShowAiHistory(false); }} title="Đóng">Đóng</button>
              </div>
            </div>

            {showAiHistory ? (
              <div className="wm-mm-ai-body">
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#D32F2F' }}>Lịch sử hội thoại gần đây</div>
                {aiHistory.length === 0 ? (
                  <div style={{ fontSize: '13px', color: '#6B7280' }}>Chưa có cuộc trò chuyện nào được lưu.</div>
                ) : (
                  aiHistory.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => { setAiMessages(item.messages); setShowAiHistory(false); }}
                      style={{ textAlign: 'left', background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: '10px', padding: '10px 12px', fontSize: '13px', fontWeight: 600, color: '#1F2937', cursor: 'pointer' }}
                    >
                      {item.title}
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="wm-mm-ai-body">
                {aiMessages.map((msg, idx) => (
                  <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div className={msg.role === 'user' ? 'wm-mm-ai-user' : 'wm-mm-ai-bot'}>
                      {msg.previewUrl && (
                        <img
                          src={msg.previewUrl}
                          alt={msg.fileName || 'Ảnh đính kèm'}
                          style={{ maxWidth: '180px', maxHeight: '120px', borderRadius: '8px', display: 'block', marginBottom: '6px' }}
                        />
                      )}
                      {msg.text}
                    </div>

                    {idx === 0 && (
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {AI_QUICK_CHIPS.map((chip) => (
                          <button key={chip} type="button" className="wm-mm-ai-chip" onClick={() => handleSendAiMessage(chip)}>{chip}</button>
                        ))}
                      </div>
                    )}

                    {Array.isArray(msg.suggestions) && msg.suggestions.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {msg.suggestions.map((sp) => (
                          <div key={sp.MaSP} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: '10px', padding: '8px 10px', fontSize: '12.5px' }}>
                            <div style={{ minWidth: 0 }}>
                              <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sp.TenSP}</b>
                              <span style={{ color: '#D32F2F', fontWeight: 700 }}>{sp.GiaBan.toLocaleString()}đ / {sp.DonVi}</span>
                            </div>
                            <button type="button" className="btn-red" disabled={!sp.InStock} style={{ padding: '4px 10px', fontSize: '11.5px', minHeight: 'auto', whiteSpace: 'nowrap' }} onClick={() => addToCart(sp, 1)}>+ Giỏ</button>
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.action && (
                      <button type="button" className="btn-outline" style={{ alignSelf: 'flex-start', padding: '4px 11px', fontSize: '12px', minHeight: 'auto' }} onClick={() => handleAiAction(msg.action)}>
                        {msg.action.label}
                      </button>
                    )}
                  </div>
                ))}
                <div ref={aiEndRef} />
              </div>
            )}

            <form className="wm-mm-ai-footer" onSubmit={(e) => { e.preventDefault(); handleSendAiMessage(); }}>
              {aiAttachment && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '5px 10px', fontSize: '12px', marginBottom: '6px' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Tệp: {aiAttachment.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (aiAttachment.previewUrl) URL.revokeObjectURL(aiAttachment.previewUrl);
                      setAiAttachment(null);
                    }}
                    style={{ background: 'transparent', border: 'none', color: '#D32F2F', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Xóa
                  </button>
                </div>
              )}

              <input
                ref={aiFileInputRef}
                type="file"
                accept="image/*,.pdf"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (aiAttachmentRef.current?.previewUrl) {
                    URL.revokeObjectURL(aiAttachmentRef.current.previewUrl);
                  }
                  const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : '';
                  setAiAttachment({ name: file.name, previewUrl });
                  e.target.value = '';
                }}
              />

              <div className="wm-mm-ai-inputbox">
                <button type="button" onClick={() => aiFileInputRef.current?.click()} style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700, color: '#374151' }} title="Đính kèm ảnh hoặc tệp">Tệp</button>
                <input value={aiInput} onChange={(e) => setAiInput(e.target.value)} placeholder="Nhập nội dung cần tìm..." />
                <button type="button" onClick={handleAiVoice} style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700, color: '#374151' }} title="Tìm kiếm bằng giọng nói">Voice</button>
                <button
                  type="submit"
                  aria-label="Gửi tin nhắn"
                  style={{ background: aiInput.trim() || aiAttachment ? '#D32F2F' : '#CBD5E1', color: '#FFFFFF', border: 'none', borderRadius: '999px', padding: '0 12px', height: '30px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Gửi
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="wm-mm-assistant-row">
          {showAssistantBubble && !showAiPanel && (
            <div className="wm-mm-bubble" role="status">
              <button type="button" className="wm-mm-bubble-close" aria-label="Đóng bong bóng trợ lý" onClick={() => setShowAssistantBubble(false)}>x</button>
              <div><b>Xin chào, tôi là WinMart AI.</b></div>
              <div style={{ marginTop: '4px', color: '#4B5563' }}>Bạn có câu hỏi nào không?</div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                <button type="button" onClick={() => { setOnlyPromo(true); scrollToShelf(); }} style={{ background: '#FFFFFF', border: '1px solid #FCA5A5', color: '#D32F2F', borderRadius: '999px', padding: '3px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}>Xem khuyến mãi</button>
                <button type="button" onClick={() => { setShowAiPanel(true); setShowAssistantBubble(false); }} style={{ background: '#D32F2F', border: 'none', color: '#FFFFFF', borderRadius: '999px', padding: '3px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}>Chat với AI</button>
              </div>
            </div>
          )}

          <button type="button" className="wm-mm-mascot-btn" aria-label="Mở hoặc đóng WinMart AI" onClick={() => { setShowAiPanel((v) => !v); setShowAssistantBubble(false); }} title="WinMart AI">AI</button>
        </div>

        <button type="button" className="wm-mm-support-fab" onClick={() => { setShowAiPanel(true); setShowAssistantBubble(false); }}>
          <span>Hỗ trợ</span>
        </button>
      </div>

      {infoModal && (
        <DetailModal title={infoModal.title} width="440px" onClose={() => setInfoModal(null)}>
          <div style={{ fontSize: '14px', lineHeight: 1.7, color: '#374151' }}>{infoModal.content}</div>
        </DetailModal>
      )}

      {/* PRODUCT DETAIL MODAL */}
      {selectedProduct && (
        <DetailModal title={selectedProduct.TenSP} subtitle={`${selectedProduct.TenLoai} · Mã ${selectedProduct.MaSP}`} width="460px" onClose={() => setSelectedProduct(null)}>
          <div style={{ display: 'flex', justifyContent: 'center', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', marginBottom: '12px' }}>
            <img
              src={resolveProductImageSrc(selectedProduct.HinhAnh)}
              alt={selectedProduct.TenSP}
              style={{ maxHeight: '180px', objectFit: 'contain' }}
              onError={handleProductImgError}
            />
          </div>
          <div style={{ fontSize: '14px', lineHeight: 1.8 }}>
            <div>
              Giá bán lẻ:{' '}
              {selectedProduct.GiaBan > 0 ? (
                <b style={{ color: '#D32F2F', fontSize: '17px' }}>{selectedProduct.GiaBan.toLocaleString()}đ</b>
              ) : (
                <b style={{ color: '#6B7280' }}>Chưa có giá</b>
              )}{' '}
              / {selectedProduct.DonVi}
              {selectedProduct.DiscountPercent > 0 && selectedProduct.GiaGoc > selectedProduct.GiaBan && (
                <span style={{ marginLeft: '8px', color: '#9CA3AF', textDecoration: 'line-through', fontSize: '13px' }}>{selectedProduct.GiaGoc.toLocaleString()}đ</span>
              )}
            </div>
            <div>Giá thành viên WinMart: <b style={{ color: '#B71C1C' }}>{selectedProduct.GiaHoiVien > 0 ? `${selectedProduct.GiaHoiVien.toLocaleString()}đ` : 'Liên hệ quầy'}</b> / {selectedProduct.DonVi}</div>
            {selectedProduct.NhomBaoQuan && <div>Bảo quản: <b>{selectedProduct.NhomBaoQuan}</b></div>}
            <div>
              Tình trạng:{' '}
              <b>
                {selectedProduct.InStock
                  ? `Còn ${selectedProduct.MaxQty} ${selectedProduct.DonVi} · Giao hàng tận nơi`
                  : 'Tạm hết hàng'}
              </b>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
            <button type="button" className="btn-red" disabled={!selectedProduct.InStock} onClick={() => { addToCart(selectedProduct, 1); setSelectedProduct(null); }}>
              {selectedProduct.InStock ? 'Thêm vào giỏ' : 'Tạm hết hàng'}
            </button>
          </div>
        </DetailModal>
      )}

      {/* PROMO DETAIL MODAL */}
      {selectedPromoDetail && (
        <DetailModal title={selectedPromoDetail.TenCTKM} subtitle={`${selectedPromoDetail.MaKM} · ${selectedPromoDetail.DoiTuongApDung}`} width="520px" onClose={() => setSelectedPromoDetail(null)}>
          <div style={{ fontSize: '14px', lineHeight: 1.8, marginBottom: '10px' }}>
            <div>Hình thức: <b>{selectedPromoDetail.HinhThucKM}</b></div>
            <div>Mức ưu đãi: <b style={{ color: '#D32F2F' }}>{selectedPromoDetail.MucGiamDisplay}</b></div>
            <div>Thời gian: <b>{formatDateVN(selectedPromoDetail.NgayBD)}</b> đến <b>{formatDateVN(selectedPromoDetail.NgayKT)}</b></div>
          </div>
          {selectedPromoDetail.Products && selectedPromoDetail.Products.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Sản phẩm áp dụng</th>
                    <th>Giá ưu đãi</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedPromoDetail.Products.map((item) => (
                    <tr key={`${selectedPromoDetail.MaKM}-${item.MaSP}`}>
                      <td>{item.TenSP}</td>
                      <td><b style={{ color: '#D32F2F' }}>{item.GiaKM > 0 ? `${item.GiaKM.toLocaleString()}đ` : 'Theo CTKM'}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DetailModal>
      )}

      {/* CART MODAL */}
      {showCartModal && (
        <DetailModal title={`Giỏ hàng (${totalCartItems} sản phẩm)`} subtitle={`Giao đến: ${deliveryAddress}`} width="560px" onClose={() => setShowCartModal(false)}>
          {orderNotice && (
            <div style={{ background: '#F0FDF4', border: '1px solid #86EFAC', color: '#166534', borderRadius: '8px', padding: '10px 12px', fontSize: '13px', marginBottom: '12px', fontWeight: 600 }}>
              {orderNotice}
            </div>
          )}

          {cart.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#6B7280' }}>Giỏ hàng đang trống.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {cart.map((item) => (
                <div key={item.MaSP} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', borderBottom: '1px solid #F3F4F6', paddingBottom: '10px', fontSize: '13.5px' }}>
                  <img
                    src={resolveProductImageSrc(item.HinhAnh)}
                    alt={item.TenSP}
                    style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: '6px', background: '#F9FAFB', border: '1px solid #E5E7EB', padding: '2px', flexShrink: 0 }}
                    onError={handleProductImgError}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b>{item.TenSP}</b>
                    <div style={{ fontSize: '12px', color: '#6B7280' }}>{item.GiaBan.toLocaleString()}đ / {item.DonVi}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button type="button" className="btn-outline" style={{ padding: '2px 8px', fontSize: '12px', minHeight: 'auto' }} onClick={() => addToCart(item, -1)}>-</button>
                    <b style={{ minWidth: '20px', textAlign: 'center' }}>{item.qty}</b>
                    <button type="button" className="btn-outline" style={{ padding: '2px 8px', fontSize: '12px', minHeight: 'auto' }} onClick={() => addToCart(item, 1)}>+</button>
                  </div>
                  <b style={{ minWidth: '78px', textAlign: 'right', color: '#D32F2F' }}>{(item.GiaBan * item.qty).toLocaleString()}đ</b>
                  <button type="button" className="btn-outline" style={{ padding: '2px 8px', fontSize: '11.5px', minHeight: 'auto', borderColor: '#E5E7EB', color: '#6B7280' }} onClick={() => removeFromCart(item.MaSP)}>Xóa</button>
                </div>
              ))}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '16px', paddingTop: '8px' }}>
                <span>Tạm tính:</span>
                <b style={{ color: '#D32F2F' }}>{totalCartAmount.toLocaleString()}đ</b>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button type="button" className="btn-outline" onClick={() => setCart([])}>Xóa giỏ</button>
                <button
                  type="button"
                  className="btn-red"
                  onClick={() => {
                    setOrderNotice(`Đã xác nhận danh sách ${totalCartItems} món (${totalCartAmount.toLocaleString()}đ) giao tới "${deliveryAddress}".`);
                    setCart([]);
                  }}
                >
                  Xác nhận danh sách mua
                </button>
              </div>
            </div>
          )}
        </DetailModal>
      )}
    </div>
  );
}