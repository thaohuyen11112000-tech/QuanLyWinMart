import { useEffect, useMemo, useState } from 'react';
import {
  getPosProductsApi,
  getCustomerByPhoneApi,
  registerCustomerApi,
  getRecentInvoicesApi,
  searchInvoicesApi,
  checkoutApi,
  getShiftExpectedCashApi,
  closeShiftApi,
  getReportSummaryApi,
} from '../api';
import {
  CATEGORY_GROUPS,
  getCategoryVisual,
  matchesAccentInsensitive,
} from '../utils/winmartHelpers.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const computeRemainingDays = (hsdRaw, rawDays) => {
  if (rawDays !== undefined && rawDays !== null && !Number.isNaN(Number(rawDays))) {
    return Number(rawDays);
  }
  if (!hsdRaw) return 999;
  const parsed = new Date(hsdRaw);
  if (Number.isNaN(parsed.getTime())) return 999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  parsed.setHours(0, 0, 0, 0);
  return Math.round((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
};

const sortInvoicesNewestFirst = (list) => {
  return [...list].sort((a, b) => {
    const timeA = Date.parse(pick(a, 'NgayTao', 'ngaytao', 'NgayLap', 'ngaylap') ?? '') || 0;
    const timeB = Date.parse(pick(b, 'NgayTao', 'ngaytao', 'NgayLap', 'ngaylap') ?? '') || 0;
    if (timeB !== timeA) return timeB - timeA;
    const idA = String(pick(a, 'MaHD', 'mahd') ?? '');
    const idB = String(pick(b, 'MaHD', 'mahd') ?? '');
    return idB.localeCompare(idA, 'vi', { numeric: true });
  });
};

const formatDateTimeVN = (raw) => {
  if (!raw) return '-';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString('vi-VN');
};

export default function PosPage({
  user,
  selectedStore = 'WinMart+ Huế · Quầy 01',
  cart: controlledCart,
  setCart: setControlledCart,
  search: controlledSearch,
  setSearch: setControlledSearch,
  quickFilter: controlledQuickFilter,
  setQuickFilter: setControlledQuickFilter,
  selectedCategory: controlledCategory,
  setSelectedCategory: setControlledCategory,
}) {
  const [products, setProducts] = useState([]);
  const [bestSellerMap, setBestSellerMap] = useState({});
  const [loadError, setLoadError] = useState('');
  const [loadingProducts, setLoadingProducts] = useState(true);

  const [localSearch, setLocalSearch] = useState('');
  const [localQuickFilter, setLocalQuickFilter] = useState('ALL');
  const [localCategory, setLocalCategory] = useState('ALL');
  const [localCart, setLocalCart] = useState([]);
  const [hideUnavailable, setHideUnavailable] = useState(false);
  const [sortBy, setSortBy] = useState('SMART'); // SMART | BEST_SELLER | DISCOUNT_DESC | PRICE_ASC | PRICE_DESC | FEFO

  const search = controlledSearch !== undefined ? controlledSearch : localSearch;
  const setSearch = setControlledSearch || setLocalSearch;
  const quickFilter = controlledQuickFilter !== undefined ? controlledQuickFilter : localQuickFilter;
  const setQuickFilter = setControlledQuickFilter || setLocalQuickFilter;
  const selectedCategory = controlledCategory !== undefined ? controlledCategory : localCategory;
  const setSelectedCategory = setControlledCategory || setLocalCategory;
  const cart = controlledCart !== undefined ? controlledCart : localCart;
  const setCart = setControlledCart || setLocalCart;

  const currentMaNV = String(pick(user, 'MaNV', 'manv', 'ma_nv') ?? '');

  // Hội viên WinClub & đăng ký nhanh
  const [sdt, setSdt] = useState('');
  const [customer, setCustomer] = useState(null);
  const [customerLookupMsg, setCustomerLookupMsg] = useState('');
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [registeringCustomer, setRegisteringCustomer] = useState(false);

  // Thanh toán & hóa đơn
  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt');
  const [invoice, setInvoice] = useState(null);
  const [allInvoices, setAllInvoices] = useState([]);
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [invoiceQuery, setInvoiceQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Chốt ca & đối chiếu tiền két
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [tenCa, setTenCa] = useState('Ca 1 (06:00 - 14:00)');
  const [tienKetDauCa, setTienKetDauCa] = useState(500000);
  const [tienMatDemDuoc, setTienMatDemDuoc] = useState(500000);
  const [shiftExpectedFromServer, setShiftExpectedFromServer] = useState(null);
  const [closingShift, setClosingShift] = useState(false);
  const [shiftSummary, setShiftSummary] = useState(null);

  const loadProducts = () => {
    setLoadingProducts(true);
    setLoadError('');
    getPosProductsApi()
      .then((d) => setProducts(Array.isArray(d) ? d : []))
      .catch((err) => setLoadError(err.message || 'Không thể tải danh sách sản phẩm POS.'))
      .finally(() => setLoadingProducts(false));
  };

  const loadBestSellers = () => {
    getReportSummaryApi()
      .then((rp) => {
        const list = Array.isArray(rp?.SanPhamBanChay) ? rp.SanPhamBanChay : [];
        const map = {};
        list.forEach((item, idx) => {
          const code = String(pick(item, 'MaSP', 'masp') ?? '');
          if (code) {
            map[code] = {
              sold: Number(pick(item, 'TongSoLuongBan', 'tongsoluongban') ?? 0),
              rank: idx + 1,
            };
          }
        });
        setBestSellerMap(map);
      })
      .catch(() => {});
  };

  const loadRecentInvoices = () => {
    getRecentInvoicesApi()
      .then((d) => {
        const list = Array.isArray(d) ? sortInvoicesNewestFirst(d) : [];
        setAllInvoices(list);
        setRecentInvoices(list);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadProducts();
    loadRecentInvoices();
    loadBestSellers();
  }, []);

  const normalizedProducts = useMemo(() => {
    return products.map((sp) => {
      const hsd = String(pick(sp, 'HSD', 'hsd') ?? '');
      const rawDays = pick(sp, 'SoNgayConLai', 'songayconlai');
      const giaBan = Number(pick(sp, 'GiaBan', 'giaban') ?? 0);
      const rawPublicKM = Number(pick(sp, 'GiaKMCongKhai', 'giakmcongkhai', 'GiaKM', 'giakm') ?? 0);
      const rawMemberKM = Number(pick(sp, 'GiaKMHoiVien', 'giakmhoivien', 'GiaKM', 'giakm') ?? 0);
      const validPublicKM = rawPublicKM > 0 && rawPublicKM < giaBan ? rawPublicKM : 0;
      const validMemberKM = rawMemberKM > 0 && rawMemberKM < giaBan ? rawMemberKM : 0;
      const maSP = String(pick(sp, 'MaSP', 'masp') ?? '');
      return {
        MaSP: maSP,
        TenSP: String(pick(sp, 'TenSP', 'tensp') ?? ''),
        TenLoai: String(pick(sp, 'TenLoai', 'tenloai') ?? ''),
        NhomBaoQuan: String(pick(sp, 'NhomBaoQuan', 'nhombaoquan') ?? ''),
        DonVi: String(pick(sp, 'DonVi', 'donvi') ?? ''),
        GiaBan: giaBan,
        GiaKM: validPublicKM,
        GiaKMCongKhai: validPublicKM,
        GiaKMHoiVien: validMemberKM,
        SoLuongTonKho: Number(pick(sp, 'SoLuongTonKho', 'soluongtonkho') ?? 0),
        HSD: hsd,
        SoNgayConLai: computeRemainingDays(hsd, rawDays),
        SoldQty: bestSellerMap[maSP]?.sold ?? 0,
      };
    });
  }, [products, bestSellerMap]);

  const getEffectivePrice = (sp, hasCustomer) => {
    const candidate = hasCustomer ? sp.GiaKMHoiVien || sp.GiaKMCongKhai : sp.GiaKMCongKhai;
    return candidate > 0 && candidate < sp.GiaBan ? candidate : sp.GiaBan;
  };

  const getDiscountPercent = (sp, hasCustomer) => {
    const price = getEffectivePrice(sp, hasCustomer);
    if (!sp.GiaBan || price >= sp.GiaBan) return 0;
    return Math.round(((sp.GiaBan - price) / sp.GiaBan) * 100);
  };

  useEffect(() => {
    if (normalizedProducts.length === 0) return;
    const hasMember = Boolean(customer);
    setCart((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        const sp = normalizedProducts.find((p) => p.MaSP === item.MaSP);
        if (!sp) return item;
        const newPrice = getEffectivePrice(sp, hasMember);
        if (item.DonGia !== newPrice || item.GiaGoc !== sp.GiaBan) {
          changed = true;
          return { ...item, GiaGoc: sp.GiaBan, DonGia: newPrice };
        }
        return item;
      });
      return changed ? next : prev;
    });
  }, [customer, normalizedProducts]);

  const countByCategory = useMemo(() => {
    const map = {};
    normalizedProducts.forEach((sp) => {
      if (sp.TenLoai) map[sp.TenLoai] = (map[sp.TenLoai] || 0) + 1;
    });
    return map;
  }, [normalizedProducts]);

  const promoCount = normalizedProducts.filter((sp) => sp.GiaKMCongKhai > 0).length;
  const memberPromoCount = normalizedProducts.filter((sp) => sp.GiaKMHoiVien > 0).length;

  const cartQtyMap = useMemo(() => {
    const map = {};
    cart.forEach((i) => {
      map[i.MaSP] = i.SoLuong;
    });
    return map;
  }, [cart]);

  const sortList = (list, mode) => {
    const hasMember = Boolean(customer);
    return [...list].sort((a, b) => {
      const availRank = (p) => (p.SoNgayConLai < 0 ? 2 : p.SoLuongTonKho <= 0 ? 1 : 0);
      const rDiff = availRank(a) - availRank(b);
      if (rDiff !== 0) return rDiff;

      if (mode === 'BEST_SELLER') {
        if (b.SoldQty !== a.SoldQty) return b.SoldQty - a.SoldQty;
      } else if (mode === 'DISCOUNT_DESC') {
        const dA = getDiscountPercent(a, hasMember);
        const dB = getDiscountPercent(b, hasMember);
        if (dB !== dA) return dB - dA;
      } else if (mode === 'PRICE_ASC') {
        const pA = getEffectivePrice(a, hasMember);
        const pB = getEffectivePrice(b, hasMember);
        if (pA !== pB) return pA - pB;
      } else if (mode === 'PRICE_DESC') {
        const pA = getEffectivePrice(a, hasMember);
        const pB = getEffectivePrice(b, hasMember);
        if (pB !== pA) return pB - pA;
      } else if (mode === 'FEFO') {
        if (a.SoNgayConLai !== b.SoNgayConLai) return a.SoNgayConLai - b.SoNgayConLai;
      } else {
        // SMART fallback khi lọc riêng: ưu tiên bán chạy -> giảm giá -> cận date
        if (b.SoldQty !== a.SoldQty) return b.SoldQty - a.SoldQty;
        const dA = getDiscountPercent(a, hasMember);
        const dB = getDiscountPercent(b, hasMember);
        if (dB !== dA) return dB - dA;
        if (a.SoNgayConLai !== b.SoNgayConLai) return a.SoNgayConLai - b.SoNgayConLai;
      }
      return a.MaSP.localeCompare(b.MaSP, 'vi', { numeric: true });
    });
  };

  const filtered = useMemo(() => {
    const base = normalizedProducts.filter((sp) => {
      if (hideUnavailable && (sp.SoNgayConLai < 0 || sp.SoLuongTonKho <= 0)) {
        return false;
      }
      if (quickFilter === 'PROMO' && sp.GiaKMCongKhai <= 0) {
        return false;
      }
      if (quickFilter === 'MEMBER' && sp.GiaKMHoiVien <= 0) {
        return false;
      }
      const matchCat = selectedCategory === 'ALL' || sp.TenLoai === selectedCategory;
      const matchText = matchesAccentInsensitive(
        `${sp.MaSP} ${sp.TenSP} ${sp.TenLoai} ${sp.NhomBaoQuan}`,
        search
      );
      return matchCat && matchText;
    });
    return sortList(base, sortBy);
  }, [normalizedProducts, hideUnavailable, quickFilter, selectedCategory, search, sortBy, customer]);

  // Chế độ xem thông minh kiểu winmart.vn khi xem Tất cả (không search/filter riêng)
  const useSmartSections =
    sortBy === 'SMART' &&
    selectedCategory === 'ALL' &&
    quickFilter === 'ALL' &&
    !search.trim();

  const smartSections = useMemo(() => {
    if (!useSmartSections) return null;
    const pool = filtered.filter((sp) => sp.SoNgayConLai >= 0 && sp.SoLuongTonKho > 0);
    const hasMember = Boolean(customer);

    const promoItems = sortList(
      pool.filter((sp) => getEffectivePrice(sp, hasMember) < sp.GiaBan || sp.GiaKMHoiVien > 0),
      'DISCOUNT_DESC'
    );

    const bestSellerItems = pool
      .filter((sp) => sp.SoldQty > 0)
      .sort((a, b) => b.SoldQty - a.SoldQty);

    const nearDateItems = pool
      .filter((sp) => sp.SoNgayConLai >= 0 && sp.SoNgayConLai <= 3)
      .sort((a, b) => a.SoNgayConLai - b.SoNgayConLai);

    const knownCategories = new Set();
    const industrySections = CATEGORY_GROUPS.map((group) => {
      const catNames = group.items.map((i) => i.category);
      catNames.forEach((c) => knownCategories.add(c));
      const items = filtered.filter((sp) => catNames.includes(sp.TenLoai));
      return { title: group.title, items };
    }).filter((sec) => sec.items.length > 0);

    const otherItems = filtered.filter((sp) => !knownCategories.has(sp.TenLoai));
    if (otherItems.length > 0) {
      industrySections.push({ title: 'Ngành hàng khác', items: otherItems });
    }

    return { promoItems, bestSellerItems, nearDateItems, industrySections };
  }, [useSmartSections, filtered, customer]);

  const getStockById = (maSP) => {
    const found = normalizedProducts.find((p) => p.MaSP === maSP);
    return found ? found.SoLuongTonKho : 999999;
  };

  const addToCart = (sp) => {
    if (sp.SoNgayConLai < 0) {
      alert(`Sản phẩm ${sp.TenSP} đã hết hạn sử dụng — không thể bán!`);
      return;
    }
    if (sp.SoLuongTonKho <= 0) {
      alert(`Sản phẩm ${sp.TenSP} đã hết tồn kho!`);
      return;
    }
    const gia = getEffectivePrice(sp, Boolean(customer));
    setCart((prev) => {
      const ex = prev.find((i) => i.MaSP === sp.MaSP);
      if (ex) {
        if (ex.SoLuong >= sp.SoLuongTonKho) {
          alert(`Chỉ còn tối đa ${sp.SoLuongTonKho} ${sp.DonVi || 'sản phẩm'} trong kho!`);
          return prev;
        }
        return prev.map((i) => (i.MaSP === sp.MaSP ? { ...i, SoLuong: i.SoLuong + 1 } : i));
      }
      return [
        ...prev,
        {
          MaSP: sp.MaSP,
          TenSP: sp.TenSP,
          GiaGoc: sp.GiaBan,
          DonGia: gia,
          SoLuong: 1,
        },
      ];
    });
  };

  const updateQty = (maSP, delta) => {
    const maxStock = getStockById(maSP);
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.MaSP !== maSP) return i;
          const nextQty = i.SoLuong + delta;
          if (delta > 0 && nextQty > maxStock) {
            alert(`Tồn kho chỉ còn ${maxStock}!`);
            return i;
          }
          return { ...i, SoLuong: nextQty };
        })
        .filter((i) => i.SoLuong > 0)
    );
  };

  const removeItem = (maSP) => {
    setCart((prev) => prev.filter((i) => i.MaSP !== maSP));
  };

  const lookupCustomer = async () => {
    const phone = sdt.trim();
    if (!phone) {
      setCustomerLookupMsg('Vui lòng nhập số điện thoại hội viên.');
      return;
    }
    setCustomerLookupMsg('');
    try {
      const found = await getCustomerByPhoneApi(phone);
      setCustomer(found);
      setShowRegisterForm(false);
    } catch {
      setCustomer(null);
      setCustomerLookupMsg(`Không tìm thấy hội viên với SĐT ${phone}.`);
      setShowRegisterForm(true);
    }
  };

  const handleRegisterCustomer = async (e) => {
    e.preventDefault();
    const phone = sdt.trim();
    const name = newCustomerName.trim();
    if (!phone || !name) {
      alert('Vui lòng nhập đầy đủ SĐT và tên hội viên!');
      return;
    }
    setRegisteringCustomer(true);
    try {
      const created = await registerCustomerApi({
        MaKH: phone,
        SDT: phone,
        TenKH: name,
        DiemTichLuy: 0,
        MaNV: currentMaNV || null,
      });
      setCustomer(
        created && (pick(created, 'TenKH', 'tenkh') || pick(created, 'MaKH', 'makh'))
          ? created
          : { MaKH: phone, TenKH: name, DiemTichLuy: 0 }
      );
      setCustomerLookupMsg('');
      setShowRegisterForm(false);
      setNewCustomerName('');
      alert(`Đã đăng ký hội viên WinClub: ${name} (${phone})`);
    } catch (err) {
      alert('Không thể đăng ký hội viên: ' + err.message);
    } finally {
      setRegisteringCustomer(false);
    }
  };

  const handleSearchInvoices = async () => {
    const q = invoiceQuery.trim();
    if (!q) {
      setRecentInvoices(allInvoices);
      return;
    }
    try {
      const res = await searchInvoicesApi(q);
      if (Array.isArray(res)) {
        setRecentInvoices(sortInvoicesNewestFirst(res));
        return;
      }
    } catch {
      // Fallback lọc trên danh sách đã tải
    }
    const ql = q.toLowerCase();
    setRecentInvoices(
      sortInvoicesNewestFirst(
        allInvoices.filter((hd) => {
          const maHD = String(pick(hd, 'MaHD', 'mahd') ?? '').toLowerCase();
          const maKH = String(pick(hd, 'MaKH', 'makh', 'SDT', 'sdt') ?? '').toLowerCase();
          return maHD.includes(ql) || maKH.includes(ql);
        })
      )
    );
  };

  const tongGoc = cart.reduce((s, i) => s + i.GiaGoc * i.SoLuong, 0);
  const tongTT = cart.reduce((s, i) => s + i.DonGia * i.SoLuong, 0);
  const tongGiamGia = Math.max(0, tongGoc - tongTT);

  const handleCheckout = async () => {
    if (submitting) return;
    if (!currentMaNV) {
      alert('Thiếu mã nhân viên (MaNV). Hãy bấm Đăng xuất và đăng nhập lại!');
      return;
    }

    const expiredInCart = cart.filter((item) => {
      const found = normalizedProducts.find((p) => p.MaSP === item.MaSP);
      return found && found.SoNgayConLai < 0;
    });
    if (expiredInCart.length > 0) {
      alert(
        `Không thể thanh toán vì có sản phẩm hết hạn: ${expiredInCart.map((x) => x.TenSP).join(', ')}`
      );
      return;
    }

    const snapshotItems = cart.map((i) => ({ ...i }));
    const snapshotCustomer = customer;
    const snapshotPayment = paymentMethod;

    setSubmitting(true);
    try {
      const res = await checkoutApi({
        MaNV: currentMaNV,
        MaKH: pick(customer, 'MaKH', 'makh') || null,
        HinhThucThanhToan: paymentMethod,
        TongTien: tongTT,
        SoTienGiamGia: tongGiamGia,
        items: snapshotItems.map((i) => ({
          MaSP: i.MaSP,
          SoLuong: i.SoLuong,
          DonGia: i.DonGia,
        })),
      });

      const createdMaHD = pick(res, 'MaHD', 'mahd') || 'HD-MỚI';
      const nowIso = new Date().toISOString();

      setInvoice({
        MaHD: createdMaHD,
        CuaHang: selectedStore,
        NgayTao: new Date().toLocaleString('vi-VN'),
        NhanVien: pick(user, 'HoTen', 'hoten') || currentMaNV,
        KhachHang: snapshotCustomer
          ? `${pick(snapshotCustomer, 'TenKH', 'tenkh') || ''} (${pick(snapshotCustomer, 'MaKH', 'makh') || ''})`
          : 'Khách lẻ',
        HinhThucThanhToan: snapshotPayment,
        TongGoc: tongGoc,
        GiamGia: tongGiamGia,
        TongTien: tongTT,
        items: snapshotItems,
      });

      const optimisticInvoice = {
        MaHD: createdMaHD,
        NgayTao: nowIso,
        TenNhanVien: pick(user, 'HoTen', 'hoten') || currentMaNV,
        MaNV: currentMaNV,
        MaKH: pick(snapshotCustomer, 'MaKH', 'makh') || null,
        HinhThucThanhToan: snapshotPayment,
        TongTien: tongTT,
      };
      setAllInvoices((prev) => sortInvoicesNewestFirst([optimisticInvoice, ...prev]));
      setRecentInvoices((prev) => sortInvoicesNewestFirst([optimisticInvoice, ...prev]));

      setCart([]);
      setSdt('');
      setCustomer(null);
      setCustomerLookupMsg('');
      setShowRegisterForm(false);
      loadProducts();
      loadRecentInvoices();
      loadBestSellers();
    } catch (e) {
      alert('Lỗi thanh toán: ' + e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const tienKetDauCaNum = Math.max(0, Number(tienKetDauCa) || 0);
  const tienMatDemDuocNum = Math.max(0, Number(tienMatDemDuoc) || 0);
  const doanhThuTienMatThucTe = tienMatDemDuocNum - tienKetDauCaNum;
  const todayIso = new Date().toISOString().slice(0, 10);
  const cashInvoicesInShift = allInvoices.filter((hd) => {
    const method = String(pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') ?? '').trim();
    if (method !== 'Tiền mặt') return false;
    const invMaNV = String(pick(hd, 'MaNV', 'manv') ?? '').trim();
    if (currentMaNV && invMaNV && invMaNV !== currentMaNV) return false;
    const rawDate = String(pick(hd, 'NgayTao', 'ngaytao', 'NgayLap', 'ngaylap') ?? '').slice(0, 10);
    if (rawDate && rawDate !== todayIso) return false;
    return true;
  });

  const doanhThuHeThong =
    shiftExpectedFromServer !== null
      ? Number(shiftExpectedFromServer.TienMatHeThong ?? 0)
      : cashInvoicesInShift.reduce(
          (s, hd) => s + Number(pick(hd, 'TongTien', 'tongtien') ?? 0),
          0
        );
  const soDonTienMatHeThong =
    shiftExpectedFromServer !== null
      ? Number(shiftExpectedFromServer.SoDonTienMat ?? 0)
      : cashInvoicesInShift.length;
  const chenhLechKet = doanhThuTienMatThucTe - doanhThuHeThong;

  const openShiftModal = () => {
    setShowShiftModal(true);
    getShiftExpectedCashApi(currentMaNV)
      .then((res) => {
        if (res && res.TienMatHeThong !== undefined) {
          setShiftExpectedFromServer(res);
        }
      })
      .catch(() => setShiftExpectedFromServer(null));
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    if (closingShift) return;
    if (!currentMaNV) {
      alert('Thiếu mã nhân viên (MaNV). Hãy bấm Đăng xuất và đăng nhập lại!');
      return;
    }
    setClosingShift(true);
    try {
      await closeShiftApi({
        MaNV: currentMaNV,
        TenCa: tenCa,
        TienKetDauCa: tienKetDauCaNum,
        TienMatDemDuoc: tienMatDemDuocNum,
        DoanhThuTienMatThucTe: Math.max(0, doanhThuTienMatThucTe),
        ChenhLech: chenhLechKet,
      });
    } catch {
      // Vẫn lập biên bản tại quầy nếu backend chưa lưu được
    } finally {
      setClosingShift(false);
      setShiftSummary({
        tenCa,
        nhanVien: pick(user, 'HoTen', 'hoten') || currentMaNV,
        thoiGian: new Date().toLocaleString('vi-VN'),
        tienKetDauCa: tienKetDauCaNum,
        tienMatDemDuoc: tienMatDemDuocNum,
        doanhThuTienMatThucTe,
        doanhThuHeThong,
        chenhLechKet,
      });
      setShowShiftModal(false);
    }
  };

  const renderProductCard = (sp) => {
    const isExpired = sp.SoNgayConLai < 0;
    const isOut = sp.SoLuongTonKho <= 0;
    const isNearDate = !isExpired && sp.SoNgayConLai <= 3;
    const activePrice = getEffectivePrice(sp, Boolean(customer));
    const discountPct = getDiscountPercent(sp, Boolean(customer));
    const hasMemberExtraDiscount =
      !customer && sp.GiaKMHoiVien > 0 && sp.GiaKMHoiVien < activePrice;
    const visual = getCategoryVisual(sp.TenLoai, sp.NhomBaoQuan);
    const qtyInCart = cartQtyMap[sp.MaSP] || 0;

    return (
      <div
        key={sp.MaSP}
        onClick={() => addToCart(sp)}
        style={{
          position: 'relative',
          border: qtyInCart > 0 ? '1.5px solid #D32F2F' : isExpired ? '1px solid #fca5a5' : '1px solid #e5e7eb',
          borderRadius: '10px',
          padding: '10px',
          cursor: isExpired || isOut ? 'not-allowed' : 'pointer',
          background: isExpired ? '#fef2f2' : '#fff',
          opacity: isExpired || isOut ? 0.72 : 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '6px',
        }}
      >
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px', marginBottom: '6px' }}>
            <span
              style={{
                background: visual.bg,
                color: visual.color,
                fontSize: '11.5px',
                fontWeight: 600,
                padding: '2px 7px',
                borderRadius: '999px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <span>{visual.icon}</span>
              <span>{sp.NhomBaoQuan || sp.MaSP}</span>
            </span>

            {discountPct > 0 && (
              <span
                style={{
                  background: '#D32F2F',
                  color: '#fff',
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 6px',
                  borderRadius: '4px',
                }}
              >
                -{discountPct}%
              </span>
            )}
          </div>

          <div style={{ fontSize: '11.5px', color: '#6b7280' }}>
            {sp.MaSP} · {sp.DonVi}
            {sp.SoldQty > 0 && (
              <span style={{ marginLeft: '6px', color: '#d97706', fontWeight: 600 }}>
                ★ Đã bán {sp.SoldQty}
              </span>
            )}
          </div>

          <div style={{ fontWeight: 600, margin: '3px 0', fontSize: '13.5px', lineHeight: 1.35 }}>
            {sp.TenSP}
          </div>

          {isExpired && (
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#b91c1c', marginTop: '2px' }}>
              HẾT HẠN (CHẶN BÁN)
            </div>
          )}
          {isNearDate && (
            <div style={{ marginTop: '3px' }}>
              <span className="badge-warning">Cận date ({sp.SoNgayConLai} ngày)</span>
            </div>
          )}
        </div>

        <div>
          {activePrice < sp.GiaBan ? (
            <div>
              <span
                style={{
                  textDecoration: 'line-through',
                  color: '#9ca3af',
                  fontSize: '12px',
                  marginRight: '6px',
                }}
              >
                {sp.GiaBan.toLocaleString()}đ
              </span>
              <b style={{ color: '#D32F2F', fontSize: '15px' }}>{activePrice.toLocaleString()}đ</b>
            </div>
          ) : (
            <b style={{ color: '#D32F2F', fontSize: '15px' }}>{sp.GiaBan.toLocaleString()}đ</b>
          )}

          {hasMemberExtraDiscount && (
            <div style={{ fontSize: '11px', color: '#15803d', marginTop: '2px' }}>
              Giá WiN: <b>{sp.GiaKMHoiVien.toLocaleString()}đ</b>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '6px',
              gap: '6px',
            }}
          >
            <span style={{ fontSize: '12px', color: isOut ? '#b91c1c' : '#4b5563' }}>
              Tồn: <b>{sp.SoLuongTonKho}</b>
            </span>

            {qtyInCart > 0 ? (
              <div
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="pos-qty-btn"
                  onClick={() => updateQty(sp.MaSP, -1)}
                >
                  -
                </button>
                <b style={{ fontSize: '13px', minWidth: '18px', textAlign: 'center', color: '#D32F2F' }}>
                  {qtyInCart}
                </b>
                <button
                  type="button"
                  className="pos-qty-btn"
                  onClick={() => updateQty(sp.MaSP, 1)}
                >
                  +
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-outline"
                disabled={isExpired || isOut}
                style={{ padding: '4px 8px', fontSize: '11.5px', minHeight: 'auto' }}
                onClick={(e) => {
                  e.stopPropagation();
                  addToCart(sp);
                }}
              >
                {isExpired ? 'Hết hạn' : isOut ? 'Hết hàng' : '+ Thêm'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <style>{`
        .pos-main-grid {
          display: grid;
          grid-template-columns: 1.75fr 1fr;
          gap: 16px;
          align-items: start;
        }
        .pos-catalog-shell {
          display: grid;
          grid-template-columns: 195px 1fr;
          gap: 14px;
          align-items: start;
        }
        .pos-cat-sidebar {
          border-right: 1px solid #f1f5f9;
          padding-right: 10px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .pos-cat-btn {
          width: 100%;
          text-align: left;
          background: transparent;
          border: none;
          padding: 6px 8px;
          border-radius: 6px;
          font-size: 12.5px;
          color: #374151;
          cursor: pointer;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 6px;
        }
        .pos-cat-btn:hover {
          background: #fef2f2;
          color: #D32F2F;
        }
        .pos-cat-btn.active {
          background: #D32F2F;
          color: #fff;
          font-weight: 700;
        }
        .pos-products-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
          gap: 10px;
        }
        .pos-section-title {
          font-size: 13.5px;
          font-weight: 700;
          color: #D32F2F;
          margin: 14px 0 8px;
          padding-bottom: 4px;
          border-bottom: 1px solid #fee2e2;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .pos-qty-cell {
          white-space: nowrap;
        }
        .pos-qty-btn {
          width: 26px;
          height: 26px;
          border-radius: 4px;
          border: 1px solid #d1d5db;
          background: #fff;
          cursor: pointer;
          font-weight: 700;
        }
        @media (max-width: 1080px) {
          .pos-main-grid {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 768px) {
          .pos-catalog-shell {
            grid-template-columns: 1fr;
          }
          .pos-cat-sidebar {
            border-right: none;
            border-bottom: 1px solid #e5e7eb;
            padding-right: 0;
            padding-bottom: 10px;
            flex-direction: row;
            overflow-x: auto;
          }
          .pos-cat-group-heading {
            display: none;
          }
          .pos-cat-btn {
            width: auto;
            white-space: nowrap;
            border: 1px solid #e5e7eb;
          }
        }
      `}</style>

      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          padding: '12px 16px',
        }}
      >
        <div style={{ fontSize: '14px' }}>
          <b>{selectedStore}</b> · Thu ngân: <b>{pick(user, 'HoTen', 'hoten') || '-'}</b> · Tiền két chuẩn:{' '}
          <b>{tienKetDauCaNum.toLocaleString()}đ</b>
        </div>
        <button type="button" className="btn-outline" onClick={openShiftModal}>
          Chốt ca &amp; Đối chiếu tiền két
        </button>
      </div>

      {loadError && (
        <div className="alert-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn-outline" onClick={loadProducts}>
            Thử tải lại
          </button>
        </div>
      )}

      {shiftSummary && (
        <div className="card" style={{ borderLeft: '5px solid #D32F2F', background: '#fffafa' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <h4 style={{ color: '#D32F2F' }}>BIÊN BẢN CHỐT CA — {shiftSummary.tenCa}</h4>
            <button type="button" className="btn-outline" onClick={() => setShiftSummary(null)}>
              Ẩn
            </button>
          </div>
          <div style={{ fontSize: '14px', lineHeight: 1.7 }}>
            <div>
              Nhân viên: <b>{shiftSummary.nhanVien}</b> · Thời gian: <b>{shiftSummary.thoiGian}</b>
            </div>
            <div>
              Tiền két đầu ca: <b>{shiftSummary.tienKetDauCa.toLocaleString()}đ</b> · Tiền mặt đếm trong két:{' '}
              <b>{shiftSummary.tienMatDemDuoc.toLocaleString()}đ</b>
            </div>
            <div>
              Doanh thu tiền mặt thực tế (sau trừ tiền két):{' '}
              <b style={{ color: '#D32F2F' }}>{shiftSummary.doanhThuTienMatThucTe.toLocaleString()}đ</b> · Chênh lệch so với hệ thống:{' '}
              <b>
                {shiftSummary.chenhLechKet >= 0 ? '+' : ''}
                {shiftSummary.chenhLechKet.toLocaleString()}đ
              </b>
            </div>
          </div>
        </div>
      )}

      <div className="pos-main-grid">
        <div className="card">
          {/* Thanh tìm kiếm & sắp xếp kiểu WinMart */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
            <h3 style={{ color: '#D32F2F' }}>SIÊU THỊ WINMART · BÁN HÀNG</h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', flex: '1 1 320px', justifyContent: 'flex-end' }}>
              <label htmlFor="pos-search-input" style={{ position: 'absolute', left: '-9999px' }}>
                Tìm sản phẩm (hỗ trợ không dấu)
              </label>
              <input
                id="pos-search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên (có/không dấu), mã SP, loại..."
                style={{ flex: '1 1 180px', minWidth: 0 }}
              />
              <select
                aria-label="Sắp xếp thông minh"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                style={{ fontSize: '13px' }}
              >
                <option value="SMART">Sắp xếp: Thông minh WinMart</option>
                <option value="BEST_SELLER">Bán chạy nhất</option>
                <option value="DISCOUNT_DESC">Giảm giá sâu nhất</option>
                <option value="PRICE_ASC">Giá thấp → cao</option>
                <option value="PRICE_DESC">Giá cao → thấp</option>
                <option value="FEFO">Ưu tiên cận date (FEFO)</option>
              </select>
              <label
                htmlFor="pos-hide-unavail"
                style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: 0, fontSize: '12.5px', cursor: 'pointer' }}
              >
                <input
                  id="pos-hide-unavail"
                  type="checkbox"
                  checked={hideUnavailable}
                  onChange={(e) => setHideUnavailable(e.target.checked)}
                />
                Ẩn hết hàng / hết hạn
              </label>
            </div>
          </div>

          {/* Thanh lọc nhanh */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <button
              type="button"
              className={quickFilter === 'ALL' && selectedCategory === 'ALL' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 12px', fontSize: '13px' }}
              onClick={() => {
                setQuickFilter('ALL');
                setSelectedCategory('ALL');
              }}
            >
              Tất cả ({normalizedProducts.length})
            </button>
            <button
              type="button"
              className={quickFilter === 'PROMO' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 12px', fontSize: '13px' }}
              onClick={() => {
                setQuickFilter('PROMO');
                setSelectedCategory('ALL');
              }}
            >
              Khuyến mãi / Giá tốt ({promoCount})
            </button>
            <button
              type="button"
              className={quickFilter === 'MEMBER' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 12px', fontSize: '13px' }}
              onClick={() => {
                setQuickFilter('MEMBER');
                setSelectedCategory('ALL');
              }}
            >
              Ưu đãi Hội viên ({memberPromoCount})
            </button>
          </div>

          {/* Bố cục Sidebar Danh mục bên trái + Sản phẩm bên phải kiểu winmart.vn */}
          <div className="pos-catalog-shell">
            <aside className="pos-cat-sidebar" aria-label="Danh mục ngành hàng">
              <button
                type="button"
                className={`pos-cat-btn ${selectedCategory === 'ALL' && quickFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedCategory('ALL');
                  setQuickFilter('ALL');
                }}
              >
                <span>Tất cả ngành hàng</span>
                <span>({normalizedProducts.length})</span>
              </button>

              {CATEGORY_GROUPS.map((group) => (
                <div key={group.title} style={{ marginTop: '6px' }}>
                  <div
                    className="pos-cat-group-heading"
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#6b7280',
                      textTransform: 'uppercase',
                      padding: '4px 6px 2px',
                    }}
                  >
                    {group.title}
                  </div>
                  {group.items.map((item) => {
                    const cnt = countByCategory[item.category] || 0;
                    return (
                      <button
                        key={item.category}
                        type="button"
                        className={`pos-cat-btn ${selectedCategory === item.category ? 'active' : ''}`}
                        onClick={() => {
                          setQuickFilter('ALL');
                          setSelectedCategory(item.category);
                        }}
                      >
                        <span>{item.label}</span>
                        <span>({cnt})</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </aside>

            <div>
              {loadingProducts && normalizedProducts.length === 0 ? (
                <div style={{ padding: '24px 12px', textAlign: 'center', color: '#6b7280' }}>
                  Đang tải danh sách sản phẩm...
                </div>
              ) : filtered.length === 0 ? (
                <div
                  style={{
                    padding: '24px 12px',
                    textAlign: 'center',
                    color: '#6b7280',
                    border: '1px dashed #d1d5db',
                    borderRadius: '8px',
                    fontSize: '14px',
                  }}
                >
                  Không tìm thấy sản phẩm nào phù hợp với bộ lọc hiện tại.
                </div>
              ) : smartSections ? (
                <div>
                  {smartSections.promoItems.length > 0 && (
                    <section>
                      <div className="pos-section-title" style={{ marginTop: 0 }}>
                        <span>KHUYẾN MÃI GIÁ SỐC / ƯU ĐÃI WIN</span>
                        <span style={{ fontSize: '12px', fontWeight: 600 }}>
                          {smartSections.promoItems.length} SP
                        </span>
                      </div>
                      <div className="pos-products-grid">
                        {smartSections.promoItems.map(renderProductCard)}
                      </div>
                    </section>
                  )}

                  {smartSections.bestSellerItems.length > 0 && (
                    <section>
                      <div className="pos-section-title">
                        <span>SẢN PHẨM BÁN CHẠY / GỢI Ý HÔM NAY</span>
                        <span style={{ fontSize: '12px', fontWeight: 600 }}>
                          Top {smartSections.bestSellerItems.length}
                        </span>
                      </div>
                      <div className="pos-products-grid">
                        {smartSections.bestSellerItems.map(renderProductCard)}
                      </div>
                    </section>
                  )}

                  {smartSections.nearDateItems.length > 0 && (
                    <section>
                      <div className="pos-section-title" style={{ color: '#b45309', borderColor: '#fde68a' }}>
                        <span>HÀNG CẬN DATE CẦN ĐẨY NHANH (0–3 NGÀY)</span>
                        <span style={{ fontSize: '12px', fontWeight: 600 }}>
                          {smartSections.nearDateItems.length} SP
                        </span>
                      </div>
                      <div className="pos-products-grid">
                        {smartSections.nearDateItems.map(renderProductCard)}
                      </div>
                    </section>
                  )}

                  {smartSections.industrySections.map((sec) => (
                    <section key={sec.title}>
                      <div className="pos-section-title">
                        <span>{sec.title.toUpperCase()}</span>
                        <span style={{ fontSize: '12px', fontWeight: 600 }}>{sec.items.length} SP</span>
                      </div>
                      <div className="pos-products-grid">{sec.items.map(renderProductCard)}</div>
                    </section>
                  ))}
                </div>
              ) : (
                <div className="pos-products-grid">{filtered.map(renderProductCard)}</div>
              )}
            </div>
          </div>
        </div>

        <div className="card" id="pos-cart-panel">
          <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>GIỎ HÀNG &amp; THANH TOÁN</h3>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
            <input
              value={sdt}
              onChange={(e) => {
                setSdt(e.target.value);
                setShowRegisterForm(false);
                setCustomerLookupMsg('');
              }}
              placeholder="SĐT hội viên WinClub..."
              style={{ flex: '1 1 160px', minWidth: 0 }}
            />
            <button type="button" className="btn-outline" onClick={lookupCustomer}>
              Kiểm tra
            </button>
          </div>

          {customerLookupMsg && !customer && (
            <div role="alert" style={{ fontSize: '13px', color: '#b91c1c', marginBottom: '8px' }}>
              {customerLookupMsg}
            </div>
          )}

          {customer && (
            <div
              style={{
                fontSize: '13px',
                color: '#15803d',
                marginBottom: '10px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <span>
                Hội viên: <b>{pick(customer, 'TenKH', 'tenkh')}</b> ({pick(customer, 'MaKH', 'makh')}) — Điểm:{' '}
                <b>{pick(customer, 'DiemTichLuy', 'diemtichluy') ?? 0}</b>
              </span>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '3px 8px', fontSize: '12px', minHeight: 'auto' }}
                onClick={() => {
                  setCustomer(null);
                  setSdt('');
                  setCustomerLookupMsg('');
                }}
              >
                Bỏ chọn
              </button>
            </div>
          )}

          {showRegisterForm && !customer && (
            <form
              onSubmit={handleRegisterCustomer}
              style={{
                border: '1px dashed #D32F2F',
                borderRadius: '8px',
                padding: '10px',
                marginBottom: '10px',
                background: '#fffafa',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#D32F2F', marginBottom: '6px' }}>
                Chưa có hội viên SĐT {sdt.trim()} — Đăng ký nhanh WinClub:
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <input
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  placeholder="Nhập họ tên khách hàng..."
                  required
                  style={{ flex: '1 1 160px', minWidth: 0 }}
                />
                <button type="submit" className="btn-red" disabled={registeringCustomer}>
                  {registeringCustomer ? 'Đang lưu...' : 'Đăng ký'}
                </button>
              </div>
            </form>
          )}

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Món</th>
                  <th>SL</th>
                  <th>Tiền</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {cart.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: '#6b7280' }}>
                      Giỏ hàng đang trống.
                    </td>
                  </tr>
                ) : (
                  cart.map((i) => (
                    <tr key={i.MaSP}>
                      <td>{i.TenSP}</td>
                      <td className="pos-qty-cell">
                        <button type="button" className="pos-qty-btn" onClick={() => updateQty(i.MaSP, -1)}>
                          -
                        </button>
                        <b style={{ margin: '0 6px' }}>{i.SoLuong}</b>
                        <button type="button" className="pos-qty-btn" onClick={() => updateQty(i.MaSP, 1)}>
                          +
                        </button>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{(i.DonGia * i.SoLuong).toLocaleString()}đ</td>
                      <td>
                        <button type="button" className="pos-qty-btn" onClick={() => removeItem(i.MaSP)}>
                          X
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: '14px', borderTop: '1px solid #eee', paddingTop: '10px' }}>
            <label htmlFor="pos-payment-select">Hình thức thanh toán</label>
            <select
              id="pos-payment-select"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              style={{ width: '100%', marginBottom: '10px' }}
            >
              <option value="Tiền mặt">Tiền mặt</option>
              <option value="Mã QR">Mã QR</option>
              <option value="Thẻ ngân hàng">Thẻ ngân hàng</option>
              <option value="Ví điện tử">Ví điện tử</option>
            </select>

            {paymentMethod === 'Mã QR' && (
              <div
                style={{
                  border: '1px solid #e5e7eb',
                  borderRadius: '8px',
                  padding: '10px',
                  marginBottom: '10px',
                  textAlign: 'center',
                  background: '#f9fafb',
                  fontSize: '13px',
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: '6px' }}>
                  Quét mã QR thanh toán — {tongTT.toLocaleString()}đ
                </div>
                <div
                  style={{
                    width: '108px',
                    height: '108px',
                    margin: '0 auto 6px',
                    border: '2px solid #111827',
                    borderRadius: '6px',
                    display: 'grid',
                    placeItems: 'center',
                    background: '#fff',
                    fontWeight: 700,
                    color: '#D32F2F',
                  }}
                >
                  WINMART QR
                </div>
                <div style={{ color: '#6b7280', fontSize: '12px' }}>Nội dung: THANH TOAN WINMART</div>
              </div>
            )}

            <div style={{ fontSize: '13.5px', lineHeight: 1.7, marginBottom: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Tạm tính:</span>
                <span>{tongGoc.toLocaleString()}đ</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#15803d' }}>
                <span>Giảm giá:</span>
                <span>-{tongGiamGia.toLocaleString()}đ</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '18px',
                  fontWeight: 700,
                  color: '#D32F2F',
                  marginTop: '4px',
                }}
              >
                <span>Tổng thanh toán:</span>
                <span>{tongTT.toLocaleString()}đ</span>
              </div>
            </div>

            <button
              type="button"
              className="btn-red"
              style={{ width: '100%', padding: '12px' }}
              disabled={cart.length === 0 || submitting}
              onClick={handleCheckout}
            >
              {submitting ? 'ĐANG XỬ LÝ...' : 'THANH TOÁN & XUẤT HÓA ĐƠN'}
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '10px',
          }}
        >
          <h3 style={{ color: '#D32F2F' }}>TRA CỨU &amp; LỊCH SỬ HÓA ĐƠN</h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', flex: '1 1 300px', justifyContent: 'flex-end' }}>
            <input
              value={invoiceQuery}
              onChange={(e) => setInvoiceQuery(e.target.value)}
              placeholder="Nhập SĐT khách hoặc mã HĐ..."
              style={{ flex: '1 1 180px', minWidth: 0 }}
            />
            <button type="button" className="btn-outline" onClick={handleSearchInvoices}>
              Tra cứu
            </button>
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setInvoiceQuery('');
                setRecentInvoices(allInvoices);
                loadRecentInvoices();
              }}
            >
              Tất cả
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã HĐ</th>
                <th>Thời gian</th>
                <th>Thu ngân</th>
                <th>Hội viên / SĐT</th>
                <th>Hình thức</th>
                <th>Tổng tiền</th>
              </tr>
            </thead>
            <tbody>
              {recentInvoices.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: '#6b7280' }}>
                    Không có hóa đơn phù hợp.
                  </td>
                </tr>
              ) : (
                recentInvoices.slice(0, 15).map((hd, idx) => (
                  <tr key={pick(hd, 'MaHD', 'mahd') || idx}>
                    <td><b>{pick(hd, 'MaHD', 'mahd')}</b></td>
                    <td>{formatDateTimeVN(pick(hd, 'NgayTao', 'ngaytao'))}</td>
                    <td>{pick(hd, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv') || '-'}</td>
                    <td>{pick(hd, 'MaKH', 'makh') || 'Khách lẻ'}</td>
                    <td>{pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') || '-'}</td>
                    <td><b>{Number(pick(hd, 'TongTien', 'tongtien') ?? 0).toLocaleString()}đ</b></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showShiftModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px',
          }}
        >
          <form
            onSubmit={handleCloseShift}
            className="card"
            style={{ width: '440px', maxWidth: '100%', boxShadow: 'inset 0 6px 0 #D32F2F, 0 8px 24px rgba(0,0,0,0.2)', paddingTop: '24px' }}
          >
            <h3 style={{ color: '#D32F2F', marginBottom: '12px' }}>CHỐT CA &amp; ĐỐI CHIẾU TIỀN KÉT</h3>

            <div style={{ marginBottom: '10px' }}>
              <label htmlFor="shift-select">Ca làm việc</label>
              <select
                id="shift-select"
                value={tenCa}
                onChange={(e) => setTenCa(e.target.value)}
                style={{ width: '100%' }}
              >
                <option value="Ca 1 (06:00 - 14:00)">Ca 1 (06:00 - 14:00)</option>
                <option value="Ca 2 (14:00 - 22:30)">Ca 2 (14:00 - 22:30)</option>
              </select>
            </div>

            <div style={{ marginBottom: '10px' }}>
              <label htmlFor="shift-init-cash">Tiền két đầu ca (đ)</label>
              <input
                id="shift-init-cash"
                type="number"
                min="0"
                value={tienKetDauCa}
                onChange={(e) => setTienKetDauCa(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="shift-counted-cash">Tổng tiền mặt đếm được trong két (đ)</label>
              <input
                id="shift-counted-cash"
                type="number"
                min="0"
                value={tienMatDemDuoc}
                onChange={(e) => setTienMatDemDuoc(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>

            <div
              style={{
                background: '#f9fafb',
                borderRadius: '8px',
                padding: '10px',
                fontSize: '13px',
                lineHeight: 1.7,
                marginBottom: '14px',
              }}
            >
              <div>
                Doanh thu tiền mặt thực tế: <b>{doanhThuTienMatThucTe.toLocaleString()}đ</b>
              </div>
              <div>
                Tiền mặt trên hệ thống ({soDonTienMatHeThong} đơn của bạn hôm nay):{' '}
                <b>{doanhThuHeThong.toLocaleString()}đ</b>
              </div>
              <div>
                Chênh lệch: <b>{chenhLechKet >= 0 ? '+' : ''}{chenhLechKet.toLocaleString()}đ</b>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn-outline"
                style={{ flex: 1 }}
                onClick={() => setShowShiftModal(false)}
              >
                Hủy
              </button>
              <button type="submit" className="btn-red" style={{ flex: 1 }} disabled={closingShift}>
                {closingShift ? 'Đang chốt...' : 'Xác nhận chốt ca'}
              </button>
            </div>
          </form>
        </div>
      )}

      {invoice && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px',
          }}
        >
          <div
            className="card"
            style={{ width: '440px', maxWidth: '100%', boxShadow: 'inset 0 6px 0 #D32F2F, 0 8px 24px rgba(0,0,0,0.2)', paddingTop: '24px' }}
          >
            <div style={{ textAlign: 'center', marginBottom: '12px' }}>
              <h3 style={{ color: '#D32F2F', marginBottom: '4px' }}>HÓA ĐƠN BÁN HÀNG WINMART</h3>
              <div style={{ fontSize: '12.5px', color: '#6b7280', marginBottom: '2px' }}>{invoice.CuaHang}</div>
              <div style={{ fontSize: '13px', color: '#555' }}>
                Mã HĐ: <b>{invoice.MaHD}</b> · {invoice.NgayTao}
              </div>
            </div>

            <div style={{ fontSize: '13px', marginBottom: '10px', lineHeight: 1.6 }}>
              <div>Thu ngân: <b>{invoice.NhanVien}</b></div>
              <div>Khách hàng: <b>{invoice.KhachHang}</b></div>
              <div>Thanh toán: <b>{invoice.HinhThucThanhToan}</b></div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tên món</th>
                    <th>SL</th>
                    <th>Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((item) => (
                    <tr key={item.MaSP}>
                      <td>{item.TenSP}</td>
                      <td>{item.SoLuong}</td>
                      <td>{(item.DonGia * item.SoLuong).toLocaleString()}đ</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: '12px', borderTop: '1px dashed #ccc', paddingTop: '10px', fontSize: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span>Tạm tính (giá gốc):</span>
                <span>{Number(invoice.TongGoc).toLocaleString()}đ</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', color: '#15803d' }}>
                <span>Tiết kiệm / Giảm giá:</span>
                <span>-{Number(invoice.GiamGia).toLocaleString()}đ</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '18px', fontWeight: 700, color: '#D32F2F' }}>
                <span>Tổng thanh toán:</span>
                <span>{Number(invoice.TongTien).toLocaleString()}đ</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <button
                type="button"
                className="btn-outline"
                style={{ flex: 1 }}
                onClick={() => window.print()}
              >
                In hóa đơn
              </button>
              <button
                type="button"
                className="btn-red"
                style={{ flex: 1 }}
                onClick={() => setInvoice(null)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
