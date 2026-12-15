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
import { BreadcrumbBar, DetailModal, SectionHeader } from '../components/HierarchyUi.jsx';
import {
  POS_TREE,
  findPosPathForCategory,
  formatDateVN,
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
  level1Id: controlledLevel1,
  setLevel1Id: setControlledLevel1,
  level2Id: controlledLevel2,
  setLevel2Id: setControlledLevel2,
  invoiceJump,
  onSmartQuery,
}) {
  const [products, setProducts] = useState([]);
  const [bestSellerMap, setBestSellerMap] = useState({});
  const [loadError, setLoadError] = useState('');
  const [loadingProducts, setLoadingProducts] = useState(true);

  const [localSearch, setLocalSearch] = useState('');
  const [localLevel1, setLocalLevel1] = useState('');
  const [localLevel2, setLocalLevel2] = useState('');
  const [localCart, setLocalCart] = useState([]);
  const [hideUnavailable, setHideUnavailable] = useState(false);
  const [sortBy, setSortBy] = useState('FEFO'); // FEFO | BEST_SELLER | DISCOUNT_DESC | PRICE_ASC | PRICE_DESC
  const [detailProduct, setDetailProduct] = useState(null);

  const search = controlledSearch !== undefined ? controlledSearch : localSearch;
  const setSearch = setControlledSearch || setLocalSearch;
  const level1Id = controlledLevel1 !== undefined ? controlledLevel1 : localLevel1;
  const setLevel1Id = setControlledLevel1 || setLocalLevel1;
  const level2Id = controlledLevel2 !== undefined ? controlledLevel2 : localLevel2;
  const setLevel2Id = setControlledLevel2 || setLocalLevel2;
  const cart = controlledCart !== undefined ? controlledCart : localCart;
  const setCart = setControlledCart || setLocalCart;

  const currentMaNV = String(pick(user, 'MaNV', 'manv', 'ma_nv') ?? '');
  const isManager = (user?.ChucVu || '').toLowerCase().includes('cửa hàng trưởng');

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
  const [invoiceGroupMode, setInvoiceGroupMode] = useState('PAYMENT'); // PAYMENT | CUSTOMER
  const [selectedInvoiceGroup, setSelectedInvoiceGroup] = useState('');
  const [detailInvoice, setDetailInvoice] = useState(null);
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

  useEffect(() => {
    if (!invoiceJump) return;
    if (invoiceJump.groupMode) setInvoiceGroupMode(invoiceJump.groupMode);
    if (invoiceJump.groupKey !== undefined) setSelectedInvoiceGroup(invoiceJump.groupKey);
    if (invoiceJump.query !== undefined) {
      setInvoiceQuery(invoiceJump.query);
      if (invoiceJump.query) {
        searchInvoicesApi(invoiceJump.query)
          .then((res) => Array.isArray(res) && setRecentInvoices(sortInvoicesNewestFirst(res)))
          .catch(() => {});
      }
    }
  }, [invoiceJump]);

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

  const cartQtyMap = useMemo(() => {
    const map = {};
    cart.forEach((i) => {
      map[i.MaSP] = i.SoLuong;
    });
    return map;
  }, [cart]);

  // Hàm kiểm tra sản phẩm có thuộc một mục Cấp 2 không
  const matchLevel2Item = (sp, child) => {
    if (!child) return true;
    if (child.mode === 'PROMO') return sp.GiaKMCongKhai > 0;
    if (child.mode === 'MEMBER') return sp.GiaKMHoiVien > 0;
    if (child.mode === 'NEAR_DATE') return sp.SoNgayConLai >= 0 && sp.SoNgayConLai <= 3 && sp.SoLuongTonKho > 0;
    return sp.TenLoai === child.category || sp.TenLoai === child.id;
  };

  // Bổ sung nhánh "Ngành hàng khác" nếu có loại SP ngoài 4 nhóm chuẩn
  const fullPosTree = useMemo(() => {
    const knownCatSet = new Set();
    POS_TREE.forEach((g) => g.children.forEach((c) => c.category && knownCatSet.add(c.category)));
    const extraCats = Array.from(
      new Set(normalizedProducts.map((sp) => sp.TenLoai).filter((c) => c && !knownCatSet.has(c)))
    );
    if (extraCats.length === 0) return POS_TREE;
    return [
      ...POS_TREE,
      {
        id: 'OTHER',
        title: 'Ngành hàng khác',
        subtitle: 'Các nhóm hàng mở rộng mới thêm vào kho',
        icon: '🛒',
        accent: '#4b5563',
        children: extraCats.map((cat) => ({ id: cat, title: cat, mode: 'CAT', category: cat })),
      },
    ];
  }, [normalizedProducts]);

  const activeLevel1 = fullPosTree.find((g) => g.id === level1Id) || null;
  const activeLevel2 = activeLevel1?.children.find((c) => c.id === level2Id) || null;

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
      } else {
        if (a.SoNgayConLai !== b.SoNgayConLai) return a.SoNgayConLai - b.SoNgayConLai;
      }
      return a.MaSP.localeCompare(b.MaSP, 'vi', { numeric: true });
    });
  };

  // Danh sách sản phẩm Cấp 3 (khi đã chọn Cấp 2 HOẶC đang dùng tìm kiếm nhanh)
  const isSearchMode = Boolean(search.trim());
  const level3Products = useMemo(() => {
    if (!activeLevel2 && !isSearchMode) return [];
    const base = normalizedProducts.filter((sp) => {
      if (hideUnavailable && (sp.SoNgayConLai < 0 || sp.SoLuongTonKho <= 0)) {
        return false;
      }
      if (activeLevel2 && !matchLevel2Item(sp, activeLevel2)) {
        return false;
      }
      if (isSearchMode) {
        return matchesAccentInsensitive(
          `${sp.MaSP} ${sp.TenSP} ${sp.TenLoai} ${sp.NhomBaoQuan}`,
          search
        );
      }
      return true;
    });
    return sortList(base, sortBy);
  }, [normalizedProducts, activeLevel2, isSearchMode, hideUnavailable, search, sortBy, customer]);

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
        SoTienGiamGia: tongGiamGia,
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

  // Phân cấp Hóa đơn (3 tầng)
  const getInvoiceGroupKey = (hd) => {
    if (invoiceGroupMode === 'CUSTOMER') {
      return pick(hd, 'MaKH', 'makh') ? 'Hội viên WinClub' : 'Khách lẻ';
    }
    return String(pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') || 'Khác');
  };

  const invoiceLevel1Groups = useMemo(() => {
    const baseKeys =
      invoiceGroupMode === 'CUSTOMER'
        ? ['Hội viên WinClub', 'Khách lẻ']
        : ['Tiền mặt', 'Mã QR', 'Thẻ ngân hàng', 'Ví điện tử'];

    const map = {};
    baseKeys.forEach((k) => {
      map[k] = { key: k, count: 0, total: 0 };
    });

    allInvoices.forEach((hd) => {
      const k = getInvoiceGroupKey(hd);
      if (!map[k]) map[k] = { key: k, count: 0, total: 0 };
      map[k].count += 1;
      map[k].total += Number(pick(hd, 'TongTien', 'tongtien') ?? 0);
    });

    return Object.values(map);
  }, [allInvoices, invoiceGroupMode]);

  const displayedInvoicesLevel2 = useMemo(() => {
    const source = invoiceQuery.trim() ? recentInvoices : allInvoices;
    if (!selectedInvoiceGroup && !invoiceQuery.trim()) return [];
    return source.filter((hd) => {
      if (selectedInvoiceGroup && getInvoiceGroupKey(hd) !== selectedInvoiceGroup) return false;
      return true;
    });
  }, [recentInvoices, allInvoices, invoiceQuery, selectedInvoiceGroup, invoiceGroupMode]);

  // Chốt ca & đối chiếu tiền két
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
      // Vẫn lập biên bản tại quầy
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
    const pathInfo = findPosPathForCategory(sp.TenLoai);

    return (
      <div
        key={sp.MaSP}
        onClick={() => addToCart(sp)}
        style={{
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

          {isSearchMode && !activeLevel2 && (
            <div style={{ fontSize: '11px', color: '#6b7280', marginBottom: '3px' }}>
              {pathInfo.level1.title} › <b>{pathInfo.level2.title}</b>
            </div>
          )}

          <div style={{ fontSize: '11.5px', color: '#6b7280' }}>
            {sp.MaSP} · {sp.DonVi}
            {sp.SoldQty > 0 && (
              <span style={{ marginLeft: '6px', color: '#d97706', fontWeight: 600 }}>
                ★ Bán {sp.SoldQty}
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

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', gap: '4px' }}>
            <span style={{ fontSize: '12px', color: isOut ? '#b91c1c' : '#4b5563' }}>
              Tồn: <b>{sp.SoLuongTonKho}</b>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDetailProduct(sp);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#0369a1',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                textDecoration: 'underline',
              }}
            >
              Chi tiết
            </button>
          </div>

          <div style={{ marginTop: '6px' }} onClick={(e) => e.stopPropagation()}>
            {qtyInCart > 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <button type="button" className="pos-qty-btn" onClick={() => updateQty(sp.MaSP, -1)}>
                  -
                </button>
                <b style={{ fontSize: '13px', color: '#D32F2F' }}>Trong giỏ: {qtyInCart}</b>
                <button type="button" className="pos-qty-btn" onClick={() => updateQty(sp.MaSP, 1)}>
                  +
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-outline"
                disabled={isExpired || isOut}
                style={{ width: '100%', padding: '5px 8px', fontSize: '12px', minHeight: 'auto' }}
                onClick={() => addToCart(sp)}
              >
                {isExpired ? 'Hết hạn' : isOut ? 'Hết hàng' : '+ Thêm vào giỏ'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Breadcrumb sản phẩm 3 tầng
  const productBreadcrumbItems = [
    {
      label: 'Tất cả ngành hàng',
      onClick: () => {
        setLevel1Id('');
        setLevel2Id('');
        setSearch('');
      },
    },
  ];
  if (activeLevel1) {
    productBreadcrumbItems.push({
      label: activeLevel1.title,
      onClick: () => setLevel2Id(''),
    });
  }
  if (activeLevel2) {
    productBreadcrumbItems.push({ label: activeLevel2.title });
  } else if (isSearchMode) {
    productBreadcrumbItems.push({ label: `Tìm kiếm: "${search}"` });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <style>{`
        .pos-main-grid {
          display: grid;
          grid-template-columns: 1.65fr 1fr;
          gap: 16px;
          align-items: start;
        }
        .pos-tier-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
          gap: 12px;
        }
        .pos-products-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
          gap: 10px;
        }
        .pos-tier-card {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 10px;
          padding: 14px;
          text-align: left;
          cursor: pointer;
          transition: border-color 0.15s, box-shadow 0.15s;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 8px;
        }
        .pos-tier-card:hover {
          border-color: #D32F2F;
          box-shadow: 0 4px 12px rgba(211, 47, 47, 0.1);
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
        @media (max-width: 1024px) {
          .pos-main-grid {
            grid-template-columns: 1fr;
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

      {/* Dải nút gợi ý truy vấn nhanh "Hôm nay truy vấn gì?" kiểu MM Click & Get */}
      <div className="wm-today-strip">
        <span style={{ fontSize: '13px', fontWeight: 700, color: '#D32F2F', whiteSpace: 'nowrap' }}>
          Hôm nay truy vấn gì?
        </span>
        <div className="wm-query-chips">
          {[
            { label: '🔥 Giá tốt đang KM', l1: 'PROMO_GROUP', l2: 'PROMO_ACTIVE' },
            { label: '👑 Đặc quyền WiN', l1: 'PROMO_GROUP', l2: 'PROMO_MEMBER' },
            { label: '⏰ Hàng cận date', l1: 'PROMO_GROUP', l2: 'PROMO_NEARDATE' },
            { label: '🥩 Thịt sạch MeatDeli', l1: 'FRESH_FROZEN', l2: 'Thịt sạch MeatDeli' },
            { label: '🥬 Rau WinEco', l1: 'FRESH_FROZEN', l2: 'Rau củ quả tươi WinEco' },
            { label: '🥛 Sữa tươi & Sữa chua', l1: 'DAIRY_DRINK_SNACK', l2: 'Sữa tươi & Sữa chua' },
          ].map((chip) => {
            const isActive = level1Id === chip.l1 && level2Id === chip.l2 && !search.trim();
            return (
              <button
                key={chip.label}
                type="button"
                className={`wm-query-chip ${isActive ? 'active' : ''}`}
                onClick={() => {
                  setSearch('');
                  setLevel1Id(chip.l1);
                  setLevel2Id(chip.l2);
                }}
              >
                {chip.label}
              </button>
            );
          })}
          <button
            type="button"
            className="wm-query-chip"
            onClick={() => {
              if (onSmartQuery) onSmartQuery('Hóa đơn Tiền mặt');
            }}
          >
            🧾 Hóa đơn Tiền mặt
          </button>
          {isManager && onSmartQuery && (
            <button
              type="button"
              className="wm-query-chip"
              onClick={() => onSmartQuery('Nhân viên Ca 1')}
            >
              👤 Nhân viên Ca 1
            </button>
          )}
        </div>
      </div>

      {/* Khu vực Banner & Thẻ Ưu đãi Nổi bật kiểu MM (hiển thị tại màn hình tổng quan POS) */}
      {!activeLevel1 && !isSearchMode && (
        <div className="wm-hero-grid">
          <div className="wm-hero-banner">
            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, letterSpacing: '0.6px', opacity: 0.9, marginBottom: '6px' }}>
                WINMART CLICK &amp; POS · ƯU ĐÃI TRONG NGÀY
              </div>
              <h2 style={{ fontSize: '21px', fontWeight: 800, lineHeight: 1.25, marginBottom: '8px' }}>
                Tươi ngon thượng hạng — Chọn nhanh theo ngành hàng &amp; ưu đãi
              </h2>
              <p style={{ fontSize: '13.5px', opacity: 0.92, lineHeight: 1.5 }}>
                Hiện có{' '}
                <b>{normalizedProducts.filter((sp) => sp.GiaKMCongKhai > 0).length}</b> mặt hàng đang khuyến mãi giá tốt và{' '}
                <b>{normalizedProducts.filter((sp) => sp.GiaKMHoiVien > 0).length}</b> ưu đãi dành cho hội viên WiN.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-outline"
                style={{ background: '#FFFFFF', color: '#D32F2F', borderColor: '#FFFFFF' }}
                onClick={() => {
                  setLevel1Id('PROMO_GROUP');
                  setLevel2Id('PROMO_ACTIVE');
                }}
              >
                Xem Giá tốt đang KM →
              </button>
              <button
                type="button"
                className="btn-outline"
                style={{ background: 'rgba(255,255,255,0.14)', color: '#FFFFFF', borderColor: 'rgba(255,255,255,0.6)' }}
                onClick={() => {
                  setLevel1Id('PROMO_GROUP');
                  setLevel2Id('PROMO_MEMBER');
                }}
              >
                Đặc quyền Hội viên WiN
              </button>
            </div>
          </div>

          <div className="wm-hero-side">
            <button
              type="button"
              className="wm-spotlight-card"
              onClick={() => {
                setLevel1Id('PROMO_GROUP');
                setLevel2Id('PROMO_NEARDATE');
              }}
            >
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#D97706', marginBottom: '4px' }}>
                  XẢ KHO NHANH (FEFO)
                </div>
                <div style={{ fontWeight: 700, fontSize: '15px', color: '#1F2937' }}>
                  Hàng Cận Date (0–3 ngày)
                </div>
                <div style={{ fontSize: '12.5px', color: '#6B7280', marginTop: '3px' }}>
                  <b>
                    {normalizedProducts.filter((sp) => sp.SoNgayConLai >= 0 && sp.SoNgayConLai <= 3 && sp.SoLuongTonKho > 0).length}
                  </b>{' '}
                  mặt hàng sẵn sàng đẩy bán
                </div>
              </div>
              <span style={{ fontSize: '26px' }}>⏰</span>
            </button>

            <button
              type="button"
              className="wm-spotlight-card"
              onClick={() => {
                setLevel1Id('FRESH_FROZEN');
                setLevel2Id('');
              }}
            >
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#15803D', marginBottom: '4px' }}>
                  NHÓM HÀNG CHỦ LỰC
                </div>
                <div style={{ fontWeight: 700, fontSize: '15px', color: '#1F2937' }}>
                  Thực phẩm Tươi sống &amp; Đông lạnh
                </div>
                <div style={{ fontSize: '12.5px', color: '#6B7280', marginTop: '3px' }}>
                  Thịt sạch MeatDeli, Rau WinEco, Trái cây
                </div>
              </div>
              <span style={{ fontSize: '26px' }}>🥩</span>
            </button>
          </div>
        </div>
      )}

      <div className="pos-main-grid">
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
            <h3 style={{ color: '#D32F2F' }}>SIÊU THỊ WINMART · BÁN HÀNG</h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', flex: '1 1 280px', justifyContent: 'flex-end' }}>
              <label htmlFor="pos-search-input" style={{ position: 'absolute', left: '-9999px' }}>
                Tìm sản phẩm (hỗ trợ không dấu)
              </label>
              <input
                id="pos-search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên sản phẩm, mã SP, loại hàng..."
                style={{ flex: '1 1 180px', minWidth: 0 }}
              />
              {(activeLevel2 || isSearchMode) && (
                <select
                  aria-label="Sắp xếp sản phẩm"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  style={{ fontSize: '13px' }}
                >
                  <option value="FEFO">Ưu tiên cận date (FEFO)</option>
                  <option value="BEST_SELLER">Bán chạy nhất</option>
                  <option value="DISCOUNT_DESC">Giảm giá sâu nhất</option>
                  <option value="PRICE_ASC">Giá thấp → cao</option>
                  <option value="PRICE_DESC">Giá cao → thấp</option>
                </select>
              )}
            </div>
          </div>

          <BreadcrumbBar
            items={productBreadcrumbItems}
            onBack={() => {
              if (isSearchMode) {
                setSearch('');
              } else if (activeLevel2) {
                setLevel2Id('');
              } else if (activeLevel1) {
                setLevel1Id('');
              }
            }}
          />

          {loadingProducts && normalizedProducts.length === 0 ? (
            <div style={{ padding: '24px 12px', textAlign: 'center', color: '#6b7280' }}>
              Đang tải dữ liệu sản phẩm...
            </div>
          ) : !activeLevel1 && !isSearchMode ? (
            <div>
              <SectionHeader
                title="Ngành hàng WinMart"
                description="Chọn ngành hàng lớn để xem các nhóm sản phẩm trực thuộc"
                badge={`${fullPosTree.length} ngành hàng`}
              />
              <div className="pos-tier-grid">
                {fullPosTree.map((group) => {
                  const uniqueMap = new Map();
                  group.children.forEach((child) => {
                    normalizedProducts.forEach((sp) => {
                      if (matchLevel2Item(sp, child)) uniqueMap.set(sp.MaSP, sp);
                    });
                  });
                  const groupItems = Array.from(uniqueMap.values());
                  const inStockCount = groupItems.filter((x) => x.SoLuongTonKho > 0 && x.SoNgayConLai >= 0).length;
                  const nearCount = groupItems.filter((x) => x.SoNgayConLai >= 0 && x.SoNgayConLai <= 3).length;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      className="pos-tier-card"
                      style={{ borderTop: `4px solid ${group.accent}` }}
                      onClick={() => {
                        setLevel1Id(group.id);
                        setLevel2Id('');
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span style={{ fontSize: '22px' }}>{group.icon}</span>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: group.accent }}>
                            {group.children.length} mục con →
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '15px', color: '#111827', marginBottom: '4px' }}>
                          {group.title}
                        </div>
                        <div style={{ fontSize: '12px', color: '#6b7280', lineHeight: 1.4 }}>{group.subtitle}</div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '12px', borderTop: '1px solid #f3f4f6', paddingTop: '8px' }}>
                        <span>Tổng: <b>{groupItems.length}</b> SP</span>
                        <span>Sẵn bán: <b style={{ color: '#15803d' }}>{inStockCount}</b></span>
                        {nearCount > 0 && (
                          <span style={{ color: '#d97706' }}>Cận date: <b>{nearCount}</b></span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : activeLevel1 && !activeLevel2 && !isSearchMode ? (
            <div>
              <SectionHeader
                title={`Phân nhóm thuộc "${activeLevel1.title}"`}
                description="Chọn loại sản phẩm để xem danh sách hàng bán"
                badge={`${activeLevel1.children.length} nhóm hàng`}
              />
              <div className="pos-tier-grid">
                {activeLevel1.children.map((child) => {
                  const items = normalizedProducts.filter((sp) => matchLevel2Item(sp, child));
                  const avail = items.filter((sp) => sp.SoLuongTonKho > 0 && sp.SoNgayConLai >= 0);
                  const promoCnt = items.filter((sp) => getEffectivePrice(sp, Boolean(customer)) < sp.GiaBan).length;
                  const visual = getCategoryVisual(child.category || child.title, '');
                  return (
                    <button
                      key={child.id}
                      type="button"
                      className="pos-tier-card"
                      onClick={() => setLevel2Id(child.id)}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span style={{ fontSize: '20px' }}>{visual.icon}</span>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#D32F2F' }}>Xem SP →</span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '14.5px', color: '#111827' }}>{child.title}</div>
                      </div>
                      <div style={{ fontSize: '12px', color: '#4b5563', display: 'flex', gap: '8px', flexWrap: 'wrap', borderTop: '1px solid #f3f4f6', paddingTop: '8px' }}>
                        <span>Mặt hàng: <b>{items.length}</b></span>
                        <span>Còn bán: <b style={{ color: '#15803d' }}>{avail.length}</b></span>
                        {promoCnt > 0 && (
                          <span style={{ color: '#D32F2F' }}>Đang KM: <b>{promoCnt}</b></span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                <SectionHeader
                  title={activeLevel2 ? activeLevel2.title : 'Kết quả tìm kiếm'}
                  badge={`${level3Products.length} sản phẩm`}
                />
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

              {level3Products.length === 0 ? (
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
                  Không có sản phẩm nào trong mục này.
                </div>
              ) : (
                <div className="pos-products-grid">{level3Products.map(renderProductCard)}</div>
              )}
            </div>
          )}
        </div>

        {/* CỘT PHẢI: GIỎ HÀNG & THANH TOÁN */}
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

      {/* KHU VỰC DƯỚI: TRA CỨU & LỊCH SỬ HÓA ĐƠN */}
      <div className="card" id="pos-invoice-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <h3 style={{ color: '#D32F2F' }}>TRA CỨU &amp; LỊCH SỬ HÓA ĐƠN</h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={invoiceGroupMode === 'PAYMENT' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 10px', fontSize: '12.5px' }}
              onClick={() => {
                setInvoiceGroupMode('PAYMENT');
                setSelectedInvoiceGroup('');
              }}
            >
              Theo Hình thức TT
            </button>
            <button
              type="button"
              className={invoiceGroupMode === 'CUSTOMER' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 10px', fontSize: '12.5px' }}
              onClick={() => {
                setInvoiceGroupMode('CUSTOMER');
                setSelectedInvoiceGroup('');
              }}
            >
              Theo Nhóm khách hàng
            </button>
            <input
              value={invoiceQuery}
              onChange={(e) => setInvoiceQuery(e.target.value)}
              placeholder="Tìm Mã HĐ hoặc SĐT hội viên..."
              style={{ minWidth: '180px' }}
            />
            <button type="button" className="btn-outline" onClick={handleSearchInvoices}>
              Tra cứu
            </button>
          </div>
        </div>

        <BreadcrumbBar
          items={[
            {
              label: 'Tất cả nhóm hóa đơn',
              onClick: () => {
                setSelectedInvoiceGroup('');
                setInvoiceQuery('');
                setRecentInvoices(allInvoices);
              },
            },
            ...(selectedInvoiceGroup ? [{ label: selectedInvoiceGroup }] : []),
            ...(invoiceQuery.trim() ? [{ label: `Tra cứu: "${invoiceQuery.trim()}"` }] : []),
          ]}
          onBack={() => {
            if (invoiceQuery.trim()) {
              setInvoiceQuery('');
              setRecentInvoices(allInvoices);
            } else {
              setSelectedInvoiceGroup('');
            }
          }}
        />

        {!selectedInvoiceGroup && !invoiceQuery.trim() ? (
          <div>
            <SectionHeader
              title={invoiceGroupMode === 'PAYMENT' ? 'Phân nhóm theo Hình thức thanh toán' : 'Phân nhóm theo Đối tượng khách hàng'}
              description="Chọn một nhóm để xem danh sách hóa đơn trực thuộc"
            />
            <div className="pos-tier-grid">
              {invoiceLevel1Groups.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  className="pos-tier-card"
                  onClick={() => setSelectedInvoiceGroup(g.key)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b style={{ fontSize: '15px', color: '#111827' }}>{g.key}</b>
                    <span style={{ fontSize: '12px', color: '#D32F2F', fontWeight: 700 }}>Mở →</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#4b5563', borderTop: '1px solid #f3f4f6', paddingTop: '8px' }}>
                    <span>Số HĐ: <b>{g.count}</b></span>
                    <span>Tổng: <b style={{ color: '#D32F2F' }}>{g.total.toLocaleString()}đ</b></span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <SectionHeader
              title={selectedInvoiceGroup || 'Kết quả tra cứu hóa đơn'}
              description="Bấm vào từng dòng Mã HĐ để xem chi tiết hóa đơn"
              badge={`${displayedInvoicesLevel2.length} hóa đơn`}
            />
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mã HĐ</th>
                    <th>Thời gian</th>
                    <th>Thu ngân</th>
                    <th>Khách hàng</th>
                    <th>Hình thức</th>
                    <th>Tổng tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedInvoicesLevel2.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: '#6b7280' }}>
                        Không có hóa đơn phù hợp trong nhóm này.
                      </td>
                    </tr>
                  ) : (
                    displayedInvoicesLevel2.map((hd, idx) => (
                      <tr
                        key={pick(hd, 'MaHD', 'mahd') || idx}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setDetailInvoice(hd)}
                      >
                        <td><b style={{ color: '#D32F2F', textDecoration: 'underline' }}>{pick(hd, 'MaHD', 'mahd')}</b></td>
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
        )}
      </div>

      {/* CẤP 3 MODAL: CHI TIẾT SẢN PHẨM POS */}
      {detailProduct && (
        <DetailModal
          title={`${detailProduct.MaSP} — ${detailProduct.TenSP}`}
          subtitle={`${findPosPathForCategory(detailProduct.TenLoai).level1.title} / ${detailProduct.TenLoai}`}
          width="480px"
          onClose={() => setDetailProduct(null)}
        >
          <div style={{ fontSize: '14px', lineHeight: 1.8 }}>
            <div>Đơn vị tính: <b>{detailProduct.DonVi}</b> · Nhóm bảo quản: <b>{detailProduct.NhomBaoQuan || '-'}</b></div>
            <div>
              Tồn kho hiện tại: <b>{detailProduct.SoLuongTonKho}</b> · Hạn sử dụng: <b>{formatDateVN(detailProduct.HSD)}</b>{' '}
              ({detailProduct.SoNgayConLai} ngày)
            </div>
            <div>Giá niêm yết: <b>{detailProduct.GiaBan.toLocaleString()}đ</b></div>
            {detailProduct.GiaKMCongKhai > 0 && (
              <div>Giá khuyến mãi công khai: <b style={{ color: '#D32F2F' }}>{detailProduct.GiaKMCongKhai.toLocaleString()}đ</b></div>
            )}
            {detailProduct.GiaKMHoiVien > 0 && (
              <div>Giá đặc quyền Hội viên WiN: <b style={{ color: '#15803d' }}>{detailProduct.GiaKMHoiVien.toLocaleString()}đ</b></div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
            <button
              type="button"
              className="btn-red"
              style={{ flex: 1 }}
              disabled={detailProduct.SoNgayConLai < 0 || detailProduct.SoLuongTonKho <= 0}
              onClick={() => {
                addToCart(detailProduct);
                setDetailProduct(null);
              }}
            >
              + Thêm vào giỏ hàng
            </button>
          </div>
        </DetailModal>
      )}

      {/* CẤP 3 MODAL: CHI TIẾT HÓA ĐƠN TỪ LỊCH SỬ */}
      {detailInvoice && (
        <DetailModal
          title={`Chi tiết Hóa đơn ${pick(detailInvoice, 'MaHD', 'mahd')}`}
          subtitle={`Nhóm: ${getInvoiceGroupKey(detailInvoice)}`}
          width="460px"
          onClose={() => setDetailInvoice(null)}
        >
          {(() => {
            const tong = Number(pick(detailInvoice, 'TongTien', 'tongtien') ?? 0);
            const giam = Number(pick(detailInvoice, 'SoTienGiamGia', 'sotiengiamgia') ?? 0);
            const tamTinh = tong + giam;
            return (
              <div style={{ fontSize: '14px', lineHeight: 1.8 }}>
                <div>Thời gian lập: <b>{formatDateTimeVN(pick(detailInvoice, 'NgayTao', 'ngaytao'))}</b></div>
                <div>Thu ngân lập: <b>{pick(detailInvoice, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv') || '-'}</b></div>
                <div>Khách hàng / Hội viên: <b>{pick(detailInvoice, 'MaKH', 'makh') || 'Khách lẻ'}</b></div>
                <div>Hình thức thanh toán: <b>{pick(detailInvoice, 'HinhThucThanhToan', 'hinhthucthanhtoan') || '-'}</b></div>
                <div style={{ borderTop: '1px dashed #d1d5db', marginTop: '10px', paddingTop: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Tạm tính:</span>
                    <span>{tamTinh.toLocaleString()}đ</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#15803d' }}>
                    <span>Giảm giá:</span>
                    <span>-{giam.toLocaleString()}đ</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '17px', fontWeight: 700, color: '#D32F2F', marginTop: '4px' }}>
                    <span>Thành tiền:</span>
                    <span>{tong.toLocaleString()}đ</span>
                  </div>
                </div>
              </div>
            );
          })()}
        </DetailModal>
      )}

      {showShiftModal && (
        <DetailModal
          title="CHỐT CA & ĐỐI CHIẾU TIỀN KÉT"
          subtitle={`${selectedStore} · ${pick(user, 'HoTen', 'hoten') || currentMaNV}`}
          width="440px"
          onClose={() => setShowShiftModal(false)}
        >
          <form onSubmit={handleCloseShift}>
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
              <div>Doanh thu tiền mặt thực tế: <b>{doanhThuTienMatThucTe.toLocaleString()}đ</b></div>
              <div>
                Tiền mặt trên hệ thống ({soDonTienMatHeThong} đơn của bạn hôm nay):{' '}
                <b>{doanhThuHeThong.toLocaleString()}đ</b>
              </div>
              <div>
                Chênh lệch: <b>{chenhLechKet >= 0 ? '+' : ''}{chenhLechKet.toLocaleString()}đ</b>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" className="btn-outline" style={{ flex: 1 }} onClick={() => setShowShiftModal(false)}>
                Hủy
              </button>
              <button type="submit" className="btn-red" style={{ flex: 1 }} disabled={closingShift}>
                {closingShift ? 'Đang chốt...' : 'Xác nhận chốt ca'}
              </button>
            </div>
          </form>
        </DetailModal>
      )}

      {invoice && (
        <DetailModal
          title="HÓA ĐƠN BÁN HÀNG WINMART"
          subtitle={`${invoice.CuaHang} · Mã HĐ: ${invoice.MaHD} · ${invoice.NgayTao}`}
          width="460px"
          onClose={() => setInvoice(null)}
        >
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
            <button type="button" className="btn-outline" style={{ flex: 1 }} onClick={() => window.print()}>
              In hóa đơn
            </button>
            <button type="button" className="btn-red" style={{ flex: 1 }} onClick={() => setInvoice(null)}>
              Đóng
            </button>
          </div>
        </DetailModal>
      )}
    </div>
  );
}
