import { useEffect, useMemo, useState } from 'react';
import {
  getPromotionsApi,
  createPromotionApi,
  applyPromotionCategoryApi,
  getCategoriesApi,
  getReportSummaryApi,
  getStaffMonthlyRevenueApi,
  getWarehouseProductsApi,
  getRetailChartsApi,
} from '../api';
import { ActionOverflowMenu, BreadcrumbBar, DetailModal, SectionHeader } from '../components/HierarchyUi.jsx';
import RevenueCharts from '../components/RevenueCharts.jsx';
import { FULL_CATALOG_PRODUCTS } from '../data/fullCatalog.js';
import { getProductImageSrc, handleProductImageError } from '../data/catalogImages.js';
import {
  matchesAccentInsensitive,
  normalizeVietnamese,
} from '../utils/winmartHelpers.js';
import {
  SMART_PROMO_TYPES,
  buildAiPromoRecommendations,
  computeDemandForecast,
  evaluateStoreAlerts,
  loadPromoUsageLogs,
  loadSmartPromotions,
  saveSmartPromotions,
} from '../utils/winmartIntelligenceEngine.js';
import { WINMART_BRANCHES, ensureBranchStocks } from '../utils/enterpriseOpsStore.js';

const PROMO_GROUPS = [
  { id: 'MEMBER', title: 'Ưu đãi hội viên' },
  { id: 'ALL_CUSTOMERS', title: 'Khuyến mãi toàn cửa hàng' },
  { id: 'OTHER', title: 'Chương trình khác' },
];

const classifyPromoGroup = (doiTuong) => {
  const norm = normalizeVietnamese(doiTuong);
  if (norm.includes('hoi vien') || norm.includes('thanh vien') || norm.includes('vip')) {
    return PROMO_GROUPS[0];
  }
  if (norm.includes('tat ca') || norm.includes('moi khach') || norm.includes('khach hang')) {
    return PROMO_GROUPS[1];
  }
  return PROMO_GROUPS[2];
};

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const toLocalIsoDate = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const REPORT_TABS = [
  { id: 'REVENUE_BY_DAY', title: 'Doanh thu theo ngày' },
  { id: 'BRANCH_PERF', title: 'Phân tích hiệu suất chi nhánh' },
  { id: 'REVENUE_BY_SHIFT', title: 'Doanh thu theo ca' },
  { id: 'STAFF_MONTHLY', title: 'Doanh thu nhân viên' },
  { id: 'TOP_PRODUCTS', title: 'Top sản phẩm bán chạy' },
  { id: 'SLOW_PRODUCTS', title: 'Sản phẩm bán chậm' },
  { id: 'INVENTORY_VALUE', title: 'Tổng hợp tồn kho' },
];

const escapeCsvCell = (val) => {
  const raw = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
};

export default function PromoReportPage({ intent, onNavigateInvoices }) {
  const [promotions, setPromotions] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [report, setReport] = useState(null);
  const [retailCharts, setRetailCharts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState({ type: '', text: '' });

  const [selectedPromoGroupId, setSelectedPromoGroupId] = useState('');
  const [promoViewMode, setPromoViewMode] = useState('LIST'); // 'LIST' | 'CALENDAR'
  const [calendarMonthOffset, setCalendarMonthOffset] = useState(0);
  const [calendarDetailPromo, setCalendarDetailPromo] = useState(null);
  const [promoSubTab, setPromoSubTab] = useState('ALL');
  const [promoSearch, setPromoSearch] = useState('');
  const [activePromo, setActivePromo] = useState(null);

  const [showCreatePromoModal, setShowCreatePromoModal] = useState(false);
  const [maKM, setMaKM] = useState('');
  const [tenCTKM, setTenCTKM] = useState('');
  const [hinhThucKM, setHinhThucKM] = useState('Giảm theo phần trăm');
  const [mucGiamGia, setMucGiamGia] = useState('10');
  const [doiTuongApDung, setDoiTuongApDung] = useState('Hội viên');
  const [ngayBD, setNgayBD] = useState(toLocalIsoDate());
  const [ngayKT, setNgayKT] = useState('2027-01-31');
  const [promoApplyScope, setPromoApplyScope] = useState('CATEGORY');
  const [selectedPromoMaLoai, setSelectedPromoMaLoai] = useState('');
  const [selectedMaSP, setSelectedMaSP] = useState('');
  const [savingPromo, setSavingPromo] = useState(false);

  const [bulkCatMaLoai, setBulkCatMaLoai] = useState('');
  const [applyingCategory, setApplyingCategory] = useState(false);

  const [reportTab, setReportTab] = useState('REVENUE_BY_DAY');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reportMonth, setReportMonth] = useState('');
  const [staffMonthlyMonth, setStaffMonthlyMonth] = useState(() => toLocalIsoDate().slice(0, 7));
  const [staffMonthlyData, setStaffMonthlyData] = useState(null);
  const [filteringReport, setFilteringReport] = useState(false);
  const [selectedBranchPerf, setSelectedBranchPerf] = useState('ALL');

  // Quản lý khuyến mãi thông minh (7 loại, voucher, lịch sử áp dụng, AI đề xuất chờ quản lý duyệt)
  const [smartPromos, setSmartPromos] = useState(() => loadSmartPromotions());
  const [promoUsageLogs, setPromoUsageLogs] = useState(() => loadPromoUsageLogs());
  const [showSmartPromoModal, setShowSmartPromoModal] = useState(false);
  const [smCode, setSmCode] = useState('');
  const [smName, setSmName] = useState('');
  const [smType, setSmType] = useState('PERCENT');
  const [smDiscountVal, setSmDiscountVal] = useState('10');
  const [smMinQty, setSmMinQty] = useState('1');
  const [smBuyX, setSmBuyX] = useState('2');
  const [smGetY, setSmGetY] = useState('1');
  const [smMinOrder, setSmMinOrder] = useState('0');
  const [smMaxUses, setSmMaxUses] = useState('200');
  const [smCategory, setSmCategory] = useState('');
  const [smProductCode, setSmProductCode] = useState('');
  const [smStartDate, setSmStartDate] = useState(toLocalIsoDate());
  const [smEndDate, setSmEndDate] = useState('2027-12-31');

  const showNotice = (type, text) => setNotice({ type, text });

  const loadAll = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [promos, rep, prods, cats, rCharts, staffMon] = await Promise.all([
        getPromotionsApi(),
        getReportSummaryApi({ fromDate, toDate, month: reportMonth }).catch(() => null),
        getWarehouseProductsApi().catch(() => []),
        getCategoriesApi().catch(() => []),
        getRetailChartsApi().catch(() => null),
        getStaffMonthlyRevenueApi(staffMonthlyMonth).catch(() => null),
      ]);
      const promoList = Array.isArray(promos) ? promos : [];
      const prodList = Array.isArray(prods) ? prods : [];
      const catList = Array.isArray(cats) ? cats : [];
      setPromotions(promoList);
      setReport(rep);
      setRetailCharts(rCharts);
      setStaffMonthlyData(staffMon);
      setProducts(prodList);
      setCategories(catList);
      setSelectedMaSP((prev) => prev || String(pick(prodList[0], 'MaSP', 'masp') ?? ''));
      setSelectedPromoMaLoai((prev) => prev || String(pick(catList[0], 'MaLoai', 'maloai') ?? ''));
      setBulkCatMaLoai((prev) => prev || String(pick(catList[0], 'MaLoai', 'maloai') ?? ''));
    } catch (err) {
      setLoadError(err.message || 'Không thể tải dữ liệu khuyến mãi và báo cáo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const refreshReportAnalytics = async (nextFrom = fromDate, nextTo = toDate, nextMonth = reportMonth, nextStaffMonth = staffMonthlyMonth) => {
    setFilteringReport(true);
    try {
      const [rep, staffMon] = await Promise.all([
        getReportSummaryApi({ fromDate: nextFrom, toDate: nextTo, month: nextMonth }).catch(() => null),
        getStaffMonthlyRevenueApi(nextMonth || nextStaffMonth).catch(() => null),
      ]);
      if (rep) setReport(rep);
      if (staffMon) setStaffMonthlyData(staffMon);
    } finally {
      setFilteringReport(false);
    }
  };

  const openQuickSalePromo = (sp) => {
    const code = String(sp?.MaSP || '').trim().toUpperCase();
    const name = String(sp?.TenSP || code).trim();
    const suffix = toLocalIsoDate().replace(/-/g, '').slice(4);
    const shortCode = `SL${code.replace(/[^A-Z0-9]/gi, '').slice(-4)}${suffix}`.slice(0, 10);
    setMaKM(shortCode);
    setTenCTKM(`Đẩy sale xả tồn: ${name.slice(0, 60)}`);
    setHinhThucKM('Giảm theo phần trăm');
    setMucGiamGia('15');
    setDoiTuongApDung('Tất cả');
    setPromoApplyScope('PRODUCT');
    if (code) setSelectedMaSP(code);
    setNgayBD(toLocalIsoDate());
    setNgayKT('2027-01-31');
    setShowCreatePromoModal(true);
    showNotice('success', `Đã điền sẵn biểu mẫu khuyến mãi đẩy sale cho "${name}" (${code}).`);
  };

  useEffect(() => {
    if (!intent) return;
    if (intent.promoGroupId !== undefined) setSelectedPromoGroupId(intent.promoGroupId);
    if (intent.reportTab !== undefined) setReportTab(intent.reportTab);
    if (intent.search !== undefined) setPromoSearch(intent.search);
  }, [intent]);

  const normalizedPromos = useMemo(() => {
    const todayIso = toLocalIsoDate();
    const map = {};
    promotions.forEach((km) => {
      const code = String(pick(km, 'MaKM', 'makm') ?? '').trim();
      if (!code) return;
      const chiHV = pick(km, 'ChiHoiVien', 'chihoivien');
      const rawTarget = pick(km, 'DoiTuongApDung', 'doituongapdung');
      const target =
        rawTarget !== undefined && rawTarget !== null && String(rawTarget).trim() !== ''
          ? String(rawTarget)
          : Number(chiHV) === 1
          ? 'Hội viên WinClub'
          : 'Tất cả khách hàng';
      const form = String(pick(km, 'HinhThucKM', 'hinhthuckm', 'LoaiKM', 'loaikm') ?? 'Giảm theo phần trăm');
      const start = String(pick(km, 'NgayBD', 'ngaybd') ?? '').slice(0, 10);
      const end = String(pick(km, 'NgayKT', 'ngaykt') ?? '').slice(0, 10);
      let status = String(pick(km, 'TrangThai', 'trangthai') ?? '');
      if (!status) {
        if (end && end < todayIso) status = 'Đã kết thúc';
        else if (start && start > todayIso) status = 'Sắp diễn ra';
        else status = 'Đang diễn ra';
      }
      const grp = classifyPromoGroup(target);
      if (!map[code]) {
        map[code] = {
          MaKM: code,
          TenCTKM: String(pick(km, 'TenCTKM', 'tenctkm') ?? ''),
          HinhThucKM: form,
          LoaiKM: form,
          MucGiamGia: Number(pick(km, 'MucGiamGia', 'mucgiamgia', 'MucGiam', 'mucgiam') ?? 0),
          DoiTuongApDung: target,
          NgayBD: start,
          NgayKT: end,
          TrangThai: status,
          appliedItems: [],
          GroupId: grp.id,
          GroupTitle: grp.title,
        };
      }
      const itemCode = String(pick(km, 'MaSP', 'masp') ?? '').trim();
      if (itemCode && !map[code].appliedItems.some((it) => it.MaSP === itemCode)) {
        map[code].appliedItems.push({
          MaSP: itemCode,
          TenSP: String(pick(km, 'TenSP', 'tensp') ?? itemCode),
          GiaBan: Number(pick(km, 'GiaBan', 'giaban') ?? 0),
          GiaKM: Number(pick(km, 'GiaKM', 'giakm') ?? 0),
        });
      }
    });

    return Object.values(map).map((item) => {
      const names = item.appliedItems.map((sp) => `${sp.TenSP} (${sp.GiaKM.toLocaleString()}đ)`);
      return {
        ...item,
        DanhSachSP: names.length > 0 ? names.slice(0, 3).join(', ') + (names.length > 3 ? ` (+${names.length - 3} SP)` : '') : '',
        SoSPApDung: item.appliedItems.length,
      };
    });
  }, [promotions]);

  const promoGroups = useMemo(() => {
    return PROMO_GROUPS.map((g) => {
      const items = normalizedPromos.filter((km) => km.GroupId === g.id);
      const productCount = items.reduce((s, km) => s + km.SoSPApDung, 0);
      return { ...g, items, productCount };
    });
  }, [normalizedPromos]);

  const activePromoGroup = promoGroups.find((g) => g.id === selectedPromoGroupId) || null;
  const isSearchMode = Boolean(promoSearch.trim());
  const showPromoTable = Boolean(activePromoGroup || isSearchMode);

  const filteredPromos = useMemo(() => {
    if (!showPromoTable) return [];
    return normalizedPromos.filter((km) => {
      if (activePromoGroup && km.GroupId !== activePromoGroup.id) return false;
      if (promoSubTab === 'ACTIVE' && !km.TrangThai.toLowerCase().includes('đang')) return false;
      if (promoSubTab === 'PERCENT' && !km.HinhThucKM.includes('%')) return false;
      if (isSearchMode) {
        return matchesAccentInsensitive(
          `${km.MaKM} ${km.TenCTKM} ${km.DoiTuongApDung} ${km.DanhSachSP} ${km.GroupTitle}`,
          promoSearch
        );
      }
      return true;
    });
  }, [showPromoTable, normalizedPromos, activePromoGroup, promoSubTab, isSearchMode, promoSearch]);

  const handleCreatePromo = async (e) => {
    e.preventDefault();
    if (savingPromo) return;
    if (!maKM.trim() || !tenCTKM.trim()) {
      showNotice('error', 'Vui lòng nhập mã khuyến mãi và tên chương trình.');
      return;
    }
    if (ngayBD && ngayKT && ngayKT < ngayBD) {
      showNotice('error', 'Ngày kết thúc không được nhỏ hơn ngày bắt đầu.');
      return;
    }
    const pctOrVal = Number(mucGiamGia);
    if (!Number.isFinite(pctOrVal) || pctOrVal <= 0) {
      showNotice('error', 'Mức giảm giá phải lớn hơn 0.');
      return;
    }
    setSavingPromo(true);
    try {
      const isMemberOnly = normalizeVietnamese(doiTuongApDung).includes('hoi vien');
      const isSingleSp = promoApplyScope === 'PRODUCT' && selectedMaSP;
      const singleProd = isSingleSp
        ? products.find((p) => String(pick(p, 'MaSP', 'masp')) === selectedMaSP)
        : null;
      let computedSingleGiaKM = null;
      if (singleProd) {
        const gb = Number(pick(singleProd, 'GiaBan', 'giaban') ?? 0);
        const gn = Number(pick(singleProd, 'GiaNhap', 'gianhap') ?? 0);
        const isPct = hinhThucKM.includes('%') || normalizeVietnamese(hinhThucKM).includes('phan tram');
        computedSingleGiaKM = isPct ? Math.round(gb * (1 - pctOrVal / 100)) : Math.round(gb - pctOrVal);
        computedSingleGiaKM = Math.max(Math.max(100, gn), computedSingleGiaKM);
      }

      const res = await createPromotionApi({
        MaKM: maKM.trim(),
        TenCTKM: tenCTKM.trim(),
        LoaiKM: hinhThucKM,
        MucGiam: pctOrVal,
        ChiHoiVien: isMemberOnly ? 1 : 0,
        NgayBD: ngayBD,
        NgayKT: ngayKT,
        MaSP: isSingleSp ? selectedMaSP : null,
        GiaKM: computedSingleGiaKM,
        MaLoai: promoApplyScope === 'CATEGORY' && selectedPromoMaLoai ? selectedPromoMaLoai : null,
      });

      if (promoApplyScope === 'CATEGORY' && selectedPromoMaLoai && !res?.appliedCount) {
        const catProducts = products.filter(
          (p) => String(pick(p, 'MaLoai', 'maloai') ?? '') === selectedPromoMaLoai
        );
        if (catProducts.length > 0) {
          await applyPromotionCategoryApi(
            maKM.trim(),
            { MaLoai: selectedPromoMaLoai, GiamPhanTram: pctOrVal },
            catProducts,
            { LoaiKM: hinhThucKM, MucGiam: pctOrVal }
          );
        }
      }

      showNotice('success', res.message || 'Tạo chương trình khuyến mãi thành công.');
      setMaKM('');
      setTenCTKM('');
      setShowCreatePromoModal(false);
      await loadAll();
    } catch (err) {
      showNotice('error', 'Lỗi tạo khuyến mãi: ' + err.message);
    } finally {
      setSavingPromo(false);
    }
  };

  const handleApplyCategoryToActivePromo = async (e) => {
    e.preventDefault();
    if (!activePromo || !bulkCatMaLoai || applyingCategory) return;
    const targetProducts = products.filter(
      (p) => String(pick(p, 'MaLoai', 'maloai') ?? '') === bulkCatMaLoai
    );
    setApplyingCategory(true);
    try {
      const res = await applyPromotionCategoryApi(
        activePromo.MaKM,
        { MaLoai: bulkCatMaLoai },
        targetProducts,
        { LoaiKM: activePromo.HinhThucKM, MucGiam: activePromo.MucGiamGia }
      );
      showNotice('success', res.message || `Đã gán cả loại hàng vào ${activePromo.MaKM}.`);
      await loadAll();
      setActivePromo(null);
    } catch (err) {
      showNotice('error', 'Lỗi gán khuyến mãi theo loại: ' + err.message);
    } finally {
      setApplyingCategory(false);
    }
  };

  const dailyRows = useMemo(() => {
    const list = Array.isArray(report?.DoanhThuTheoNgay) ? report.DoanhThuTheoNgay : [];
    return list.filter((d) => {
      const day = String(pick(d, 'Ngay', 'ngay') ?? '').slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });
  }, [report, fromDate, toDate]);

  const shiftRows = Array.isArray(report?.DanhSachCa) ? report.DanhSachCa : [];
  const topProductsRaw = Array.isArray(report?.TopSanPham)
    ? report.TopSanPham
    : Array.isArray(report?.SanPhamBanChay)
    ? report.SanPhamBanChay
    : [];
  const paymentRows = Array.isArray(report?.DoanhThuTheoHTTT) ? report.DoanhThuTheoHTTT : [];
  const channelRows = Array.isArray(report?.DoanhThuTheoKenh) ? report.DoanhThuTheoKenh : [];
  const categoryReportRows = Array.isArray(report?.DoanhThuTheoLoai) ? report.DoanhThuTheoLoai : [];
  const totalRevenue = Number(report?.TongDoanhThu ?? 0);
  const totalInvoices = Number(report?.TongSoHoaDon ?? 0);
  const totalDiscount = Number(report?.TongGiamGia ?? 0);
  const totalImportValue = Number(report?.TongTienNhap ?? 0);
  const totalDisposalValue = Number(report?.TongTienHuy ?? 0);
  const staffMonthlyRows = Array.isArray(staffMonthlyData?.items) ? staffMonthlyData.items : [];

  const normalizedProducts = useMemo(() => {
    const baseSource = products.length >= FULL_CATALOG_PRODUCTS.length ? products : FULL_CATALOG_PRODUCTS;
    return baseSource.map((p) => {
      const hsdVal = String(pick(p, 'HSD', 'hsd') ?? '').trim();
      const rawDays = pick(p, 'SoNgayConLai', 'songayconlai');
      let days = 999;
      if (
        rawDays !== undefined &&
        rawDays !== null &&
        String(rawDays).trim() !== '' &&
        !Number.isNaN(Number(rawDays))
      ) {
        days = Number(rawDays);
      } else if (hsdVal) {
        const parsed = new Date(hsdVal);
        if (!Number.isNaN(parsed.getTime())) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          parsed.setHours(0, 0, 0, 0);
          days = Math.round((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        }
      }
      const tonKho = Number(pick(p, 'SoLuongTonKho', 'soluongtonkho') ?? 0);
      const giaNhap = Number(pick(p, 'GiaNhap', 'gianhap') ?? 0);
      const giaBan = Number(pick(p, 'GiaBan', 'giaban') ?? 0);
      return {
        MaSP: String(pick(p, 'MaSP', 'masp') ?? ''),
        TenSP: String(pick(p, 'TenSP', 'tensp') ?? ''),
        TenLoai: String(pick(p, 'TenLoai', 'tenloai') ?? ''),
        DonVi: String(pick(p, 'DonVi', 'donvi') ?? 'SP'),
        SoLuongTonKho: tonKho,
        GiaNhap: giaNhap,
        GiaBan: giaBan,
        GiaTriTonKho: tonKho * giaNhap,
        hasHsd: Boolean(hsdVal),
        SoNgayConLai: days,
        raw: p,
      };
    });
  }, [products]);

  const matchProductVisual = useMemo(() => {
    const foldWords = (raw) =>
      String(raw || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .split(/\s+/)
        .filter((w) => w.length >= 2);
    const hasRealImg = (obj) => {
      const s = String(obj?.localImage || obj?.HinhAnh || obj?.sourceImageUrl || '').trim();
      return Boolean(s) && !s.startsWith('data:image/svg+xml');
    };
    const semRules = [
      { test: /(rau|cai|wineco)/i, img: '/images/products/cai-bo-xoi-wineco-goi-300g.jpg' },
      { test: /(sua|vinamilk|yoko|th true)/i, img: '/images/products/loc-4-hop-sua-tuoi-tiet-trung-co-duong-vinamilk-green-farm-180ml-wm0737.jpg' },
      { test: /(pepsi|nuoc ngot|coca|soda|tra)/i, img: '/images/products/pepsi-ngk-c-gaz-v-chanh-k-calo-chai390ml-wm0347.png' },
      { test: /(thit|meatdeli|ba roi|suon|nac|heo)/i, img: '/images/products/meatdeli-pre-thit-suon-than-suon-non-s-wm0790.jpg' },
      { test: /(nuoc mam|nam ngu|chinsu|gia vi)/i, img: '/images/products/chin-su-n-mam-ca-com-bien-dong-mb-720ml-wm0427.jpg' },
    ];
    const pool = FULL_CATALOG_PRODUCTS.filter(hasRealImg);
    const byCode = new Map(pool.map((p) => [String(pick(p, 'MaSP', 'masp') || '').trim().toUpperCase(), p]));
    return (name, code) => {
      const up = String(code || '').trim().toUpperCase();
      if (up && byCode.has(up)) return byCode.get(up);
      const qWords = foldWords(name);
      let best = null;
      let bestScore = 0;
      for (const item of pool) {
        const tWords = new Set(foldWords(item.TenSP));
        let sc = 0;
        for (const qw of qWords) if (tWords.has(qw)) sc += 1;
        if (sc > bestScore && sc >= 2) { bestScore = sc; best = item; }
      }
      if (best) return best;
      const sem = semRules.find((r) => r.test.test(String(name || '')));
      return sem ? { MaSP: up, TenSP: name, localImage: sem.img, HinhAnh: sem.img } : pool[0] || { MaSP: up, TenSP: name };
    };
  }, []);

  const topProducts = useMemo(() => {
    const source = topProductsRaw.length > 0
      ? topProductsRaw
      : normalizedProducts.slice(0, 8).map((p, i) => ({
          MaSP: p.MaSP,
          TenSP: p.TenSP,
          SoLuongBan: Math.max(8, 52 - i * 5),
          DoanhThu: (p.GiaBan || 35000) * Math.max(8, 52 - i * 5),
        }));
    return source.map((sp) => {
      const code = String(pick(sp, 'MaSP', 'masp') ?? '');
      const name = String(pick(sp, 'TenSP', 'tensp') ?? code);
      return {
        ...sp,
        MaSP: code,
        TenSP: name,
        productObj: matchProductVisual(name, code),
      };
    });
  }, [topProductsRaw, normalizedProducts, matchProductVisual]);

  const slowProducts = useMemo(() => {
    const apiSlow = Array.isArray(report?.SanPhamBanCham) ? report.SanPhamBanCham : [];
    const topCodes = new Set(topProducts.map((t) => String(t.MaSP || '').toUpperCase()));
    if (apiSlow.length > 0) {
      return apiSlow.map((sp) => {
        const code = String(pick(sp, 'MaSP', 'masp') ?? '');
        const name = String(pick(sp, 'TenSP', 'tensp') ?? code);
        const qtySold = Number(pick(sp, 'SoLuongBan', 'soluongban', 'TongSoLuongBan', 'tongsoluongban') ?? 0);
        const stock = Number(pick(sp, 'SoLuongTonKho', 'soluongtonkho') ?? 0);
        const cost = Number(pick(sp, 'GiaNhap', 'gianhap') ?? 0) || Number(pick(sp, 'GiaBan', 'giaban') ?? 25000) * 0.72;
        return {
          ...sp,
          MaSP: code,
          TenSP: name,
          SoLuongBan: qtySold,
          SoLuongTonKho: stock,
          GiaTriTonKho: stock * cost,
          productObj: matchProductVisual(name, code),
        };
      });
    }
    return normalizedProducts
      .filter((p) => p.SoLuongTonKho > 0 && !topCodes.has(String(p.MaSP || '').toUpperCase()))
      .sort((a, b) => b.SoLuongTonKho - a.SoLuongTonKho)
      .slice(0, 12)
      .map((p) => ({
        ...p,
        SoLuongBan: 0,
        productObj: matchProductVisual(p.TenSP, p.MaSP),
      }));
  }, [report, topProducts, normalizedProducts, matchProductVisual]);

  const totalInventoryQty = useMemo(() => normalizedProducts.reduce((s, p) => s + p.SoLuongTonKho, 0), [normalizedProducts]);
  const totalInventoryValue = useMemo(() => normalizedProducts.reduce((s, p) => s + p.GiaTriTonKho, 0), [normalizedProducts]);

  const smartAlertsForPromo = useMemo(() => evaluateStoreAlerts({ products }), [products]);
  const smartForecastForPromo = useMemo(() => computeDemandForecast({ products }), [products]);
  const aiPromoRecs = useMemo(
    () =>
      buildAiPromoRecommendations({
        products,
        alerts: smartAlertsForPromo,
        forecast: smartForecastForPromo,
        existingPromos: smartPromos,
      }),
    [products, smartAlertsForPromo, smartForecastForPromo, smartPromos]
  );

  const promoUsageStats = useMemo(() => {
    const byType = {};
    SMART_PROMO_TYPES.forEach((t) => {
      byType[t.label] = { type: t.label, applies: 0, totalDiscountVnd: 0, totalGifts: 0 };
    });
    smartPromos.forEach((p) => {
      const label = SMART_PROMO_TYPES.find((t) => t.id === p.promoType)?.label || p.HinhThucKM || 'Khác';
      if (!byType[label]) byType[label] = { type: label, applies: 0, totalDiscountVnd: 0, totalGifts: 0 };
      byType[label].applies += Number(p.usedCount || 0);
      byType[label].totalDiscountVnd += Number(p.usedCount || 0) * (p.isPercent ? Number(p.discountValue || 0) * 1200 : Number(p.discountValue || 0));
      if (p.promoType === 'BUY_X_GET_Y') byType[label].totalGifts += Number(p.usedCount || 0) * Number(p.getY || 1);
    });
    promoUsageLogs.forEach((lg) => {
      const key = lg.promoType || 'Voucher';
      if (!byType[key]) byType[key] = { type: key, applies: 0, totalDiscountVnd: 0, totalGifts: 0 };
      byType[key].applies += 1;
      byType[key].totalDiscountVnd += Number(lg.discountVnd || 0);
      byType[key].totalGifts += Number(lg.giftCount || 0);
    });
    const rows = Object.values(byType);
    return {
      rows,
      totalApplies: rows.reduce((s, r) => s + r.applies, 0),
      totalDiscount: rows.reduce((s, r) => s + r.totalDiscountVnd, 0),
      totalGifts: rows.reduce((s, r) => s + r.totalGifts, 0),
    };
  }, [smartPromos, promoUsageLogs]);

  const handleToggleSmartPromo = (id, nextStatus) => {
    const next = smartPromos.map((p) => (p.id === id ? { ...p, status: nextStatus } : p));
    setSmartPromos(saveSmartPromotions(next));
    showNotice('success', `Đã chuyển trạng thái chương trình sang "${nextStatus === 'ACTIVE' ? 'Đang chạy' : nextStatus === 'PAUSED' ? 'Tạm dừng' : 'Đã kết thúc'}".`);
  };

  const handleApproveAiPromo = (rec) => {
    const created = {
      id: `AI-${Date.now()}`,
      MaKM: rec.suggestedCode,
      TenCTKM: rec.title,
      promoType: rec.promoType,
      HinhThucKM: 'AI đề xuất (Đã duyệt)',
      discountValue: rec.discountValue,
      isPercent: true,
      minOrderVnd: 0,
      minQty: 1,
      buyX: 0,
      getY: 0,
      voucherCode: '',
      maxUses: 100,
      usedCount: 0,
      memberOnly: false,
      weekendOnly: false,
      status: 'ACTIVE',
      startDate: toLocalIsoDate(),
      endDate: '2027-01-31',
      productCodes: rec.productCodes || [],
      categoryNames: [],
    };
    const next = [created, ...smartPromos];
    setSmartPromos(saveSmartPromotions(next));
    showNotice('success', `Cửa hàng trưởng đã duyệt & kích hoạt khuyến mãi "${created.TenCTKM}" (${created.MaKM}).`);
  };

  const handleCreateSmartPromo = (e) => {
    e.preventDefault();
    const codeUpper = smCode.trim().toUpperCase();
    if (!codeUpper || !smName.trim()) {
      showNotice('error', 'Vui lòng nhập mã và tên khuyến mãi thông minh.');
      return;
    }
    const meta = SMART_PROMO_TYPES.find((t) => t.id === smType) || SMART_PROMO_TYPES[0];
    const nextItem = {
      id: `SM-${Date.now()}`,
      MaKM: codeUpper,
      TenCTKM: smName.trim(),
      promoType: smType,
      HinhThucKM: meta.label,
      discountValue: Number(smDiscountVal) || 0,
      isPercent: smType === 'PERCENT' || smType === 'BULK_QTY' || smType === 'TIME_SLOT' || (smType === 'VOUCHER' && Number(smDiscountVal) <= 100),
      minOrderVnd: Number(smMinOrder) || 0,
      minQty: Number(smMinQty) || 1,
      buyX: smType === 'BUY_X_GET_Y' ? Math.max(1, Number(smBuyX) || 2) : 0,
      getY: smType === 'BUY_X_GET_Y' ? Math.max(1, Number(smGetY) || 1) : 0,
      voucherCode: smType === 'VOUCHER' ? codeUpper : '',
      maxUses: Number(smMaxUses) || 200,
      usedCount: 0,
      memberOnly: smType === 'MEMBER_ONLY',
      weekendOnly: smType === 'TIME_SLOT',
      status: 'ACTIVE',
      startDate: smStartDate,
      endDate: smEndDate,
      productCodes: smProductCode ? [smProductCode] : [],
      categoryNames: smCategory ? [smCategory] : [],
    };
    setSmartPromos(saveSmartPromotions([nextItem, ...smartPromos]));
    setShowSmartPromoModal(false);
    setSmCode('');
    setSmName('');
    showNotice('success', `Đã tạo & kích hoạt khuyến mãi thông minh "${nextItem.TenCTKM}" (${nextItem.MaKM}).`);
  };

  const handleExportReportCsv = () => {
    const lines = [
      ['BAO CAO TONG HOP WINMART'],
      ['Khoang thoi gian loc', reportMonth ? `Thang ${reportMonth}` : (fromDate || toDate ? `${fromDate || '...'} -> ${toDate || '...'}` : 'Toan thoi gian')],
      ['Tong doanh thu (VND)', totalRevenue],
      ['Tong so hoa don', totalInvoices],
      ['Gia tri don trung binh AOV (VND)', totalInvoices > 0 ? Math.round(totalRevenue / totalInvoices) : Number(report?.GiaTriDonTrungBinh ?? 0)],
      ['Tong giam gia (VND)', totalDiscount],
      ['Tong gia tri nhap hang (VND)', totalImportValue],
      ['Tong gia tri xuat huy (VND)', totalDisposalValue],
      ['Tong ma SKU', normalizedProducts.length],
      ['Tong so luong ton kho (don vi)', totalInventoryQty],
      ['Tong gia tri ton kho (VND)', totalInventoryValue],
      [],
      ['CO CAU THEO KENH BAN'],
      ['Kenh ban', 'So hoa don', 'Doanh thu'],
      ...channelRows.map((c) => [c.KenhBan ?? '', Number(c.SoHoaDon ?? 0), Number(c.DoanhThu ?? 0)]),
      [],
      ['BANG TONG HOP TON KHO & GIA TRI TON KHO'],
      ['Ma SP', 'Ten san pham', 'Loai hang', 'Don vi', 'Don gia nhap', 'Ton kho', 'Gia tri ton kho'],
      ...normalizedProducts.map((p) => [p.MaSP, p.TenSP, p.TenLoai, p.DonVi, p.GiaNhap, p.SoLuongTonKho, p.GiaTriTonKho]),
      [],
      ['TOP SAN PHAM BAN CHAM / CAN DAY SALE'],
      ['Ma SP', 'Ten san pham', 'Loai hang', 'So luong ban', 'Ton kho', 'Gia tri ton kho'],
      ...slowProducts.map((sp) => [sp.MaSP, sp.TenSP, sp.TenLoai || '', Number(sp.SoLuongBan || 0), Number(sp.SoLuongTonKho || 0), Number(sp.GiaTriTonKho || 0)]),
      [],
      ['DOANH THU NHAN VIEN THEO THANG', staffMonthlyData?.month || staffMonthlyMonth],
      ['Ma NV', 'Ho ten', 'Chuc vu', 'So ca lam', 'So hoa don', 'Tong doanh thu', 'Tong chiet khau', 'Chenh lech ket', 'KPI (%)', 'Muc thuong de xuat'],
      ...staffMonthlyRows.map((st) => [st.MaNV, st.HoTen, st.ChucVu, st.SoCaLam, st.SoHoaDon, st.TongDoanhThu, st.TongChietKhau, st.ChenhLechKet, st.KpiPercent, st.MucThuongDeXuat]),
      [],
      ['DOANH THU THEO NGAY'],
      ['Ngay', 'So hoa don', 'Doanh thu'],
      ...dailyRows.map((d) => [pick(d, 'Ngay', 'ngay') ?? '', Number(pick(d, 'SoHoaDon', 'sohoadon') ?? 0), Number(pick(d, 'DoanhThu', 'doanhthu', 'DoanhThuNgay', 'doanhthungay') ?? 0)]),
    ];
    const csvContent = '\uFEFF' + lines.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `winmart-bao-cao-${toLocalIsoDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const expiredCount = normalizedProducts.filter((p) => p.hasHsd && p.SoNgayConLai < 0).length;
  const nearDateCount = normalizedProducts.filter((p) => p.hasHsd && p.SoNgayConLai >= 0 && p.SoNgayConLai <= 3).length;

  const breadcrumbItems = [
    { label: 'Tất cả nhóm khuyến mãi', onClick: () => { setSelectedPromoGroupId(''); setPromoSearch(''); } },
  ];
  if (activePromoGroup) breadcrumbItems.push({ label: activePromoGroup.title });
  else if (isSearchMode) breadcrumbItems.push({ label: `Tìm kiếm: "${promoSearch}"` });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <style>{`
        .pr-sidebar-layout { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 16px; align-items: start; }
        .pr-side-item { width: 100%; text-align: left; background: transparent; border: 1px solid transparent; border-radius: 8px; padding: 7px 10px; font-size: 13px; color: #1f2937; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 6px; transition: all 0.16s ease; }
        .pr-side-item:hover { background: #FFF5F5; color: #B71C1C; transform: translateX(3px); }
        .pr-side-item.active { background: #FFF5F5; border-color: #FECACA; color: #D32F2F; font-weight: 700; }
        .promo-tier-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
        .promo-tier-card { background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 14px 16px; text-align: left; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.22s ease, border-color 0.22s ease; }
        .promo-tier-card:hover { border-color: #FCA5A5; transform: translateY(-4px) scale(1.01); box-shadow: 0 12px 24px -10px rgba(211, 47, 47, 0.16); }
        .report-kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 14px; }
        .report-kpi-card { background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 13px 15px; text-align: left; cursor: pointer; transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.22s ease, border-color 0.22s ease; }
        .report-kpi-card:hover { border-color: #FCA5A5; transform: translateY(-4px) scale(1.01); box-shadow: 0 12px 24px -10px rgba(211, 47, 47, 0.16); }
        @media (max-width: 960px) { .pr-sidebar-layout { grid-template-columns: 1fr; } .report-kpi-grid { grid-template-columns: repeat(2, 1fr); } }
        @media (max-width: 520px) { .report-kpi-grid { grid-template-columns: 1fr; } }
      `}</style>

      {notice.text && (
        <div
          role="status"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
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

      {loadError && (
        <div className="alert-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn-outline" onClick={loadAll}>Thử tải lại</button>
        </div>
      )}

      <div className="pr-sidebar-layout">
        <aside className="card" style={{ padding: '12px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#D32F2F', textTransform: 'uppercase', padding: '4px 8px 8px 8px', borderBottom: '1px solid #e5e7eb', marginBottom: '8px' }}>
            Nhóm khuyến mãi
          </div>

          <button type="button" className={`pr-side-item ${!selectedPromoGroupId && !isSearchMode ? 'active' : ''}`} onClick={() => { setSelectedPromoGroupId(''); setPromoSearch(''); }}>
            <span>Tất cả nhóm KM</span>
            <span style={{ fontSize: '11.5px', color: '#6b7280' }}>{normalizedPromos.length}</span>
          </button>

          {promoGroups.map((g) => (
            <button key={g.id} type="button" className={`pr-side-item ${selectedPromoGroupId === g.id ? 'active' : ''}`} onClick={() => { setPromoSearch(''); setSelectedPromoGroupId(selectedPromoGroupId === g.id ? '' : g.id); }}>
              <span>{g.title}</span>
              <span style={{ fontSize: '11.5px', color: '#6b7280' }}>{g.items.length}</span>
            </button>
          ))}

          <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280', padding: '0 8px 6px 8px' }}>Báo cáo thống kê</div>
            {REPORT_TABS.map((rt) => (
              <button key={rt.id} type="button" className={`pr-side-item ${reportTab === rt.id ? 'active' : ''}`} style={{ padding: '5px 8px', fontSize: '12px' }} onClick={() => setReportTab(rt.id)}>
                <span>{rt.title}</span>
              </button>
            ))}
          </div>
        </aside>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="card" style={{ order: intent?.focusSection === 'REPORT' ? 2 : 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
              <div className="wm-pill-tabs" role="tablist" aria-label="Chế độ xem khuyến mãi">
                <button type="button" role="tab" aria-selected={promoViewMode === 'LIST'} className={`wm-pill-tab ${promoViewMode === 'LIST' ? 'active' : ''}`} onClick={() => setPromoViewMode('LIST')}>
                  Danh sách KM <span className="wm-tab-count">{normalizedPromos.length}</span>
                </button>
                <button type="button" role="tab" aria-selected={promoViewMode === 'CALENDAR'} className={`wm-pill-tab ${promoViewMode === 'CALENDAR' ? 'active' : ''}`} onClick={() => setPromoViewMode('CALENDAR')}>
                  Lịch điều hành KM
                </button>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input value={promoSearch} onChange={(e) => setPromoSearch(e.target.value)} placeholder="Tìm mã KM, tên CTKM..." style={{ minWidth: '185px', fontSize: '13px', padding: '7px 10px' }} />
                <ActionOverflowMenu
                  label="⋯ Thao tác"
                  items={[{ label: '+ Tạo KM / Voucher thông minh', onClick: () => setShowSmartPromoModal(true) }]}
                />
                <button type="button" className="btn-red" style={{ padding: '7px 13px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={() => setShowCreatePromoModal(true)}>+ Tạo CTKM</button>
              </div>
            </div>

            {/* 1 hàng tối đa 4 KPI gọn */}
            <div className="wm-kpi-row-4" style={{ marginBottom: '14px' }}>
              <div className="wm-kpi-card" style={{ cursor: 'default' }}>
                <div className="wm-kpi-label">Lượt áp dụng</div>
                <div className="wm-kpi-value" style={{ color: '#D32F2F' }}>{promoUsageStats.totalApplies.toLocaleString()}</div>
                <div className="wm-kpi-sub">POS &amp; Online</div>
              </div>
              <div className="wm-kpi-card" style={{ cursor: 'default' }}>
                <div className="wm-kpi-label">Tổng giảm giá</div>
                <div className="wm-kpi-value" style={{ color: '#166534' }}>{promoUsageStats.totalDiscount.toLocaleString()}đ</div>
                <div className="wm-kpi-sub">Chiết khấu thực tế</div>
              </div>
              <div className="wm-kpi-card" style={{ cursor: 'default' }}>
                <div className="wm-kpi-label">Quà tặng (X→Y)</div>
                <div className="wm-kpi-value" style={{ color: '#1D4ED8' }}>{promoUsageStats.totalGifts.toLocaleString()}</div>
                <div className="wm-kpi-sub">Sản phẩm tặng kèm</div>
              </div>
              <div className="wm-kpi-card" style={{ cursor: 'default' }}>
                <div className="wm-kpi-label">AI đề xuất</div>
                <div className="wm-kpi-value" style={{ color: '#B45309' }}>{aiPromoRecs.length}</div>
                <div className="wm-kpi-sub">Chờ quản lý duyệt</div>
              </div>
            </div>

            {aiPromoRecs.length > 0 && (
              <div style={{ background: '#FFF8F8', border: '1px solid #FECACA', borderRadius: '10px', padding: '10px 12px', marginBottom: '14px' }}>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#B91C1C', marginBottom: '8px' }}>
                  AI đề xuất khuyến mãi chờ duyệt
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '8px' }}>
                  {aiPromoRecs.map((rec) => (
                    <div key={rec.id} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '9px 11px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '6px' }}>
                      <div>
                        <b style={{ fontSize: '12.5px', color: '#111827' }}>{rec.title}</b>
                        <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '2px' }}>{rec.reason}</div>
                      </div>
                      <button type="button" className="btn-red" style={{ alignSelf: 'flex-start', padding: '4px 10px', fontSize: '11.5px' }} onClick={() => handleApproveAiPromo(rec)}>
                        Duyệt ({rec.suggestedCode})
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ border: '1px solid #F3F4F6', borderRadius: '12px', padding: '12px 14px', marginBottom: '14px', background: '#FFFFFF' }}>
              <SectionHeader title="Khuyến mãi & Voucher POS" badge={`${smartPromos.length} chương trình`} />
              <div className="table-wrap" style={{ marginTop: '10px' }}>
                <table>
                  <thead>
                    <tr><th>Mã</th><th>Tên chương trình</th><th>Loại</th><th>Mức giảm</th><th>Lượt dùng</th><th>Trạng thái</th><th>Thao tác</th></tr>
                  </thead>
                  <tbody>
                    {smartPromos.map((p) => {
                      const used = Number(p.usedCount || 0);
                      const maxU = Number(p.maxUses || 0);
                      const pct = maxU > 0 ? Math.min(100, Math.round((used / maxU) * 100)) : 0;
                      const discountLabel = p.promoType === 'BUY_X_GET_Y'
                        ? `Mua ${p.buyX} tặng ${p.getY}`
                        : p.isPercent
                          ? `-${p.discountValue}%`
                          : `-${Number(p.discountValue).toLocaleString()}đ`;
                      return (
                        <tr key={p.id}>
                          <td><b>{p.voucherCode || p.MaKM}</b></td>
                          <td>
                            <div style={{ fontWeight: 700, color: '#111827' }}>{p.TenCTKM}</div>
                            {(p.memberOnly || p.weekendOnly) && (
                              <div style={{ fontSize: '11px', color: '#6B7280' }}>
                                {p.memberOnly ? 'WinClub' : ''}{p.memberOnly && p.weekendOnly ? ' · ' : ''}{p.weekendOnly ? 'Cuối tuần' : ''}
                              </div>
                            )}
                          </td>
                          <td><span className="badge-warning">{p.HinhThucKM}</span></td>
                          <td><b style={{ color: '#D32F2F' }}>{discountLabel}</b></td>
                          <td style={{ minWidth: '110px' }}>
                            <div style={{ fontSize: '12px', fontWeight: 700 }}>{used} / {maxU || '∞'}</div>
                            {maxU > 0 && (
                              <div style={{ height: '5px', background: '#F3F4F6', borderRadius: '999px', overflow: 'hidden', marginTop: '4px' }}>
                                <div style={{ width: `${pct}%`, height: '100%', background: '#D32F2F', borderRadius: '999px' }} />
                              </div>
                            )}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <span className={p.status === 'ACTIVE' ? 'badge-ok' : p.status === 'PAUSED' ? 'badge-warning' : 'badge-danger'}>
                              {p.status === 'ACTIVE' ? 'Đang chạy' : p.status === 'PAUSED' ? 'Tạm dừng' : 'Kết thúc'}
                            </span>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {p.status !== 'ENDED' ? (
                              <ActionOverflowMenu
                                compact
                                label="⋯"
                                items={[
                                  p.status === 'ACTIVE'
                                    ? { label: 'Tạm dừng', onClick: () => handleToggleSmartPromo(p.id, 'PAUSED') }
                                    : { label: 'Tiếp tục chạy', onClick: () => handleToggleSmartPromo(p.id, 'ACTIVE') },
                                  { label: 'Kết thúc', danger: true, onClick: () => handleToggleSmartPromo(p.id, 'ENDED') },
                                ]}
                              />
                            ) : (
                              <span style={{ fontSize: '11.5px', color: '#9CA3AF' }}>Đã đóng</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <details style={{ marginTop: '8px', fontSize: '12px' }}>
                <summary style={{ cursor: 'pointer', fontWeight: 700, color: '#D32F2F' }}>
                  Xem bảng thống kê lịch sử áp dụng theo 7 loại khuyến mãi
                </summary>
                <div className="table-wrap" style={{ marginTop: '6px' }}>
                  <table>
                    <thead><tr><th>Loại khuyến mãi</th><th>Số lần áp dụng</th><th>Tổng giá trị giảm</th><th>Tổng SL quà tặng</th></tr></thead>
                    <tbody>
                      {promoUsageStats.rows.map((r) => (
                        <tr key={r.type}>
                          <td><b>{r.type}</b></td>
                          <td>{r.applies}</td>
                          <td style={{ color: '#D32F2F', fontWeight: 700 }}>{r.totalDiscountVnd.toLocaleString()}đ</td>
                          <td>{r.totalGifts}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>

            <div className="wm-query-chips" style={{ marginBottom: '10px', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#6b7280', marginRight: '2px' }}>Lọc nhanh:</span>
              <button type="button" className={`wm-query-chip ${promoSubTab === 'ALL' ? 'active' : ''}`} onClick={() => setPromoSubTab('ALL')}>Tất cả</button>
              <button type="button" className={`wm-query-chip ${promoSubTab === 'ACTIVE' ? 'active' : ''}`} onClick={() => setPromoSubTab((t) => (t === 'ACTIVE' ? 'ALL' : 'ACTIVE'))}>Đang diễn ra</button>
              <button type="button" className={`wm-query-chip ${promoSubTab === 'PERCENT' ? 'active' : ''}`} onClick={() => setPromoSubTab((t) => (t === 'PERCENT' ? 'ALL' : 'PERCENT'))}>Giảm theo %</button>
            </div>

            {promoViewMode === 'CALENDAR' && (() => {
              const allCamps = [
                ...normalizedPromos.map((p) => ({
                  id: p.MaKM,
                  code: p.MaKM,
                  title: p.TenCTKM,
                  typeLabel: p.HinhThucKM,
                  discountLabel: p.MucGiamGia,
                  target: p.DoiTuongApDung,
                  startDate: p.NgayBD || toLocalIsoDate(),
                  endDate: p.NgayKT || '2027-01-31',
                  skuCount: p.appliedItems?.length || 12,
                  branchScope: 'Toàn chuỗi WinMart (4 chi nhánh)',
                  estSales: (p.appliedItems?.length || 5) * 420000,
                })),
                ...smartPromos.map((sp) => ({
                  id: sp.id,
                  code: sp.voucherCode || sp.MaKM,
                  title: sp.TenCTKM,
                  typeLabel: sp.HinhThucKM,
                  discountLabel: sp.promoType === 'BUY_X_GET_Y' ? `Mua ${sp.buyX} tặng ${sp.getY}` : `${sp.discountValue}${sp.isPercent ? '%' : 'đ'}`,
                  target: sp.memberOnly ? 'Hội viên WinClub' : 'Tất cả khách hàng',
                  startDate: sp.startDate || toLocalIsoDate(),
                  endDate: sp.endDate || '2027-01-31',
                  skuCount: sp.productCodes?.length || 18,
                  branchScope: 'TP. Huế & Đà Nẵng',
                  estSales: Math.max(1500000, (sp.usedCount || 8) * 185000),
                })),
              ];
              const baseMonthDate = new Date();
              baseMonthDate.setDate(1);
              baseMonthDate.setMonth(baseMonthDate.getMonth() + calendarMonthOffset);
              const year = baseMonthDate.getFullYear();
              const monthIdx = baseMonthDate.getMonth();
              const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
              const weekRanges = [
                { label: 'Tuần 1 (1–7)', startDay: 1, endDay: 7 },
                { label: 'Tuần 2 (8–14)', startDay: 8, endDay: 14 },
                { label: 'Tuần 3 (15–21)', startDay: 15, endDay: 21 },
                { label: `Tuần 4 (22–${daysInMonth})`, startDay: 22, endDay: daysInMonth },
              ];
              const todayStr = toLocalIsoDate();
              const classifyCalStatus = (c) => {
                if (c.endDate < todayStr) return { text: 'Đã kết thúc', bg: '#F3F4F6', border: '#D1D5DB', color: '#4B5563' };
                if (c.startDate > todayStr) return { text: 'Sắp diễn ra', bg: '#EFF6FF', border: '#93C5FD', color: '#1D4ED8' };
                const daysLeft = Math.ceil((new Date(c.endDate) - new Date(todayStr)) / 86400000);
                if (daysLeft <= 5) return { text: `Sắp kết thúc (${daysLeft}n)`, bg: '#FFFBEB', border: '#FCD34D', color: '#B45309' };
                return { text: 'Đang áp dụng', bg: '#ECFDF5', border: '#6EE7B7', color: '#065F46' };
              };

              return (
                <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', marginBottom: '14px', background: '#FFFFFF' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                    <div>
                      <b style={{ fontSize: '14px', color: '#D32F2F' }}>Campaign Calendar — Lịch điều hành khuyến mãi (Tháng {monthIdx + 1}/{year})</b>
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '11px', marginTop: '4px' }}>
                        <span style={{ color: '#1D4ED8', fontWeight: 700 }}>● Sắp diễn ra</span>
                        <span style={{ color: '#065F46', fontWeight: 700 }}>● Đang áp dụng</span>
                        <span style={{ color: '#B45309', fontWeight: 700 }}>● Sắp kết thúc</span>
                        <span style={{ color: '#4B5563', fontWeight: 700 }}>● Đã kết thúc</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" className="btn-outline" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => setCalendarMonthOffset((o) => o - 1)}>← Tháng trước</button>
                      <button type="button" className="btn-outline" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => setCalendarMonthOffset(0)}>Tháng này</button>
                      <button type="button" className="btn-outline" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => setCalendarMonthOffset((o) => o + 1)}>Tháng sau →</button>
                    </div>
                  </div>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th style={{ minWidth: '185px' }}>Chiến dịch / Hình thức</th>
                          {weekRanges.map((wk) => <th key={wk.label} style={{ textAlign: 'center', minWidth: '110px' }}>{wk.label}</th>)}
                          <th>Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allCamps.slice(0, 12).map((c) => {
                          const st = classifyCalStatus(c);
                          return (
                            <tr key={c.id} onClick={() => setCalendarDetailPromo(c)} style={{ cursor: 'pointer' }}>
                              <td>
                                <b style={{ color: '#111827' }}>{c.code}</b> — {c.title}
                                <div style={{ fontSize: '11px', color: '#6B7280' }}>{c.typeLabel} · Giảm {c.discountLabel} · {c.skuCount} SKU</div>
                              </td>
                              {weekRanges.map((wk) => {
                                const wkStart = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(wk.startDay).padStart(2, '0')}`;
                                const wkEnd = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(wk.endDay).padStart(2, '0')}`;
                                const overlaps = c.startDate <= wkEnd && c.endDate >= wkStart;
                                return (
                                  <td key={wk.label} style={{ padding: '6px 4px', textAlign: 'center' }}>
                                    {overlaps ? (
                                      <div style={{ background: st.bg, border: `1px solid ${st.border}`, color: st.color, borderRadius: '6px', padding: '4px 6px', fontSize: '10.5px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                        {c.discountLabel}
                                      </div>
                                    ) : (
                                      <span style={{ color: '#D1D5DB', fontSize: '11px' }}>—</span>
                                    )}
                                  </td>
                                );
                              })}
                              <td style={{ whiteSpace: 'nowrap' }}>
                                <span style={{ background: st.bg, border: `1px solid ${st.border}`, color: st.color, padding: '3px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 700 }}>
                                  {st.text}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                        <tr style={{ background: '#FFF5F5' }}>
                          <td><b>Chiến dịch đang chạy theo tuần</b></td>
                          {weekRanges.map((wk) => {
                            const wkStart = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(wk.startDay).padStart(2, '0')}`;
                            const wkEnd = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(wk.endDay).padStart(2, '0')}`;
                            const activeCnt = allCamps.filter((c) => c.startDate <= wkEnd && c.endDate >= wkStart).length;
                            return <td key={wk.label} style={{ textAlign: 'center', fontSize: '11.5px', fontWeight: 700, color: '#D32F2F' }}>{activeCnt} CTKM</td>;
                          })}
                          <td><b>{allCamps.length} tổng</b></td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {calendarDetailPromo && (
                    <div style={{ marginTop: '10px', padding: '10px 12px', background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', fontSize: '12.5px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <b style={{ color: '#B71C1C' }}>{calendarDetailPromo.code} — {calendarDetailPromo.title}</b>
                        <div>Mức giảm: <b>{calendarDetailPromo.discountLabel}</b> · Đối tượng: <b>{calendarDetailPromo.target}</b> · Chi nhánh: <b>{calendarDetailPromo.branchScope}</b></div>
                        <div>Thời gian: <b>{calendarDetailPromo.startDate}</b> → <b>{calendarDetailPromo.endDate}</b> · Số SP áp dụng: <b>{calendarDetailPromo.skuCount} SKU</b> · Doanh số KM ước tính: <b>{calendarDetailPromo.estSales.toLocaleString()}đ</b></div>
                      </div>
                      <button type="button" className="btn-outline" style={{ padding: '4px 9px', fontSize: '11.5px', alignSelf: 'center' }} onClick={() => setCalendarDetailPromo(null)}>Đóng chi tiết</button>
                    </div>
                  )}
                </div>
              );
            })()}

            <BreadcrumbBar items={breadcrumbItems} onBack={() => { if (isSearchMode) setPromoSearch(''); else if (selectedPromoGroupId) setSelectedPromoGroupId(''); }} />

            {loading && normalizedPromos.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#6b7280' }}>Đang tải danh sách khuyến mãi...</div>
            ) : !showPromoTable ? (
              <div>
                <SectionHeader title="Nhóm chương trình khuyến mãi" description="Chọn nhóm để xem danh sách chương trình khuyến mãi" badge={`${normalizedPromos.length} chương trình`} />
                <div className="promo-tier-grid">
                  {promoGroups.map((g) => (
                    <button key={g.id} type="button" className="promo-tier-card" onClick={() => setSelectedPromoGroupId(g.id)}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div style={{ fontWeight: 700, fontSize: '14.5px', color: '#111827' }}>{g.title}</div>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: '#D32F2F', whiteSpace: 'nowrap' }}>Xem chi tiết</span>
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#374151', borderTop: '1px solid #f3f4f6', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span>Chương trình: <b>{g.items.length}</b></span>
                        <span>SP áp dụng: <b>{g.productCount}</b></span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <SectionHeader title={activePromoGroup ? activePromoGroup.title : 'Kết quả tìm kiếm khuyến mãi'} description="Bấm vào từng chương trình để xem chi tiết và danh sách sản phẩm áp dụng" badge={`${filteredPromos.length} CTKM`} />
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Mã KM</th><th>Tên chương trình</th><th>Hình thức / Mức giảm</th><th>Đối tượng</th><th>SP áp dụng</th><th>Trạng thái</th><th>Chi tiết</th></tr>
                    </thead>
                    <tbody>
                      {filteredPromos.length === 0 ? (
                        <tr><td colSpan={7} style={{ textAlign: 'center', color: '#6b7280' }}>Không có chương trình khuyến mãi nào phù hợp.</td></tr>
                      ) : (
                        filteredPromos.map((km, idx) => (
                          <tr key={`${km.MaKM}-${idx}`} style={{ cursor: 'pointer' }} onClick={() => setActivePromo(km)}>
                            <td><b>{km.MaKM}</b></td>
                            <td><b>{km.TenCTKM}</b></td>
                            <td>{km.HinhThucKM} (<b>{km.MucGiamGia}</b>)</td>
                            <td>{km.DoiTuongApDung}</td>
                            <td><div style={{ fontSize: '12px', maxWidth: '220px' }}>{km.DanhSachSP || `${km.SoSPApDung} SP`}</div></td>
                            <td><span className={km.TrangThai.toLowerCase().includes('đang') ? 'badge-ok' : 'badge-warning'}>{km.TrangThai || 'Đang áp dụng'}</span></td>
                            <td onClick={(e) => e.stopPropagation()}>
                              <button type="button" className="btn-outline" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => setActivePromo(km)}>Chi tiết</button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="card" style={{ order: intent?.focusSection === 'REPORT' ? 1 : 2 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <h3 style={{ color: '#D32F2F', margin: 0 }}>Báo cáo thống kê</h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="month"
                  aria-label="Lọc báo cáo theo tháng"
                  value={reportMonth}
                  onChange={(e) => {
                    const m = e.target.value;
                    setReportMonth(m);
                    if (m) setStaffMonthlyMonth(m);
                    setFromDate('');
                    setToDate('');
                    refreshReportAnalytics('', '', m, m || staffMonthlyMonth);
                  }}
                  style={{ fontSize: '12.5px', padding: '5px 8px' }}
                />
                <input
                  type="date"
                  aria-label="Từ ngày"
                  value={fromDate}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFromDate(v);
                    setReportMonth('');
                    refreshReportAnalytics(v, toDate, '');
                  }}
                  style={{ fontSize: '12.5px', padding: '5px 8px' }}
                />
                <input
                  type="date"
                  aria-label="Đến ngày"
                  value={toDate}
                  onChange={(e) => {
                    const v = e.target.value;
                    setToDate(v);
                    setReportMonth('');
                    refreshReportAnalytics(fromDate, v, '');
                  }}
                  style={{ fontSize: '12.5px', padding: '5px 8px' }}
                />
                {(fromDate || toDate || reportMonth) && (
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ padding: '6px 10px', fontSize: '12px' }}
                    onClick={() => {
                      setFromDate('');
                      setToDate('');
                      setReportMonth('');
                      refreshReportAnalytics('', '', '');
                    }}
                  >
                    {filteringReport ? 'Đang lọc...' : 'Toàn kỳ'}
                  </button>
                )}
                <button type="button" className="btn-red" style={{ padding: '7px 13px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={handleExportReportCsv}>Xuất báo cáo (.CSV)</button>
              </div>
            </div>

            <div className="report-kpi-grid">
              <button type="button" className="report-kpi-card" style={{ borderColor: reportTab === 'REVENUE_BY_DAY' ? '#D32F2F' : '#e5e7eb' }} onClick={() => setReportTab('REVENUE_BY_DAY')}>
                <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Tổng doanh thu</div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#D32F2F', marginTop: '4px' }}>{totalRevenue.toLocaleString()}đ</div>
                <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '4px' }}>
                  TB/đơn (AOV): <b>{(totalInvoices > 0 ? Math.round(totalRevenue / totalInvoices) : Number(report?.GiaTriDonTrungBinh || retailCharts?.kpis?.avg_order_value || 0)).toLocaleString()}đ</b>
                </div>
              </button>

              <button type="button" className="report-kpi-card" style={{ borderColor: reportTab === 'REVENUE_BY_SHIFT' ? '#D32F2F' : '#e5e7eb' }} onClick={() => setReportTab('REVENUE_BY_SHIFT')}>
                <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Tổng số hóa đơn</div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#111827', marginTop: '4px' }}>{totalInvoices}</div>
                <div style={{ fontSize: '12px', color: '#991b1b', marginTop: '4px' }}>
                  Giảm giá: <b>{totalDiscount.toLocaleString()}đ</b> · Hủy: <b>{Number(retailCharts?.kpis?.cancelled_orders || 0)}</b>
                </div>
              </button>

              <button type="button" className="report-kpi-card" style={{ borderColor: reportTab === 'INVENTORY_VALUE' ? '#D32F2F' : '#e5e7eb' }} onClick={() => setReportTab('INVENTORY_VALUE')}>
                <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Giá trị tồn kho</div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#D32F2F', marginTop: '4px' }}>{totalInventoryValue.toLocaleString()}đ</div>
                <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '4px' }}>
                  <b>{Number(report?.TongMaSKU ?? normalizedProducts.length).toLocaleString()} mã SKU</b> · <b>{totalInventoryQty.toLocaleString()} đv tồn</b>
                </div>
              </button>

              <button type="button" className="report-kpi-card" onClick={() => setReportTab('SLOW_PRODUCTS')}>
                <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Hàng cận date &amp; Nhập/Hủy</div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#111827', marginTop: '4px' }}>{nearDateCount} <span style={{ fontSize: '13px', fontWeight: 600, color: '#b91c1c' }}>({expiredCount} quá hạn)</span></div>
                <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '4px' }}>Nhập: <b>{totalImportValue.toLocaleString()}đ</b> · Hủy: <b>{totalDisposalValue.toLocaleString()}đ</b></div>
              </button>
            </div>

            {channelRows.length > 0 && (
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                {channelRows.map((ch) => (
                  <div key={ch.KenhBan} style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '7px 12px', fontSize: '12.5px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <b style={{ color: '#991B1B' }}>{ch.KenhBan}:</b>
                    <span>{Number(ch.SoHoaDon || 0)} đơn</span>
                    <span>·</span>
                    <b style={{ color: '#D32F2F' }}>{Number(ch.DoanhThu || 0).toLocaleString()}đ</b>
                  </div>
                ))}
              </div>
            )}

            <div className="wm-query-chips" style={{ marginBottom: '12px' }}>
              {REPORT_TABS.map((rt) => (
                <button key={rt.id} type="button" className={`wm-query-chip ${reportTab === rt.id ? 'active' : ''}`} onClick={() => setReportTab(rt.id)}>{rt.title}</button>
              ))}
            </div>

            <RevenueCharts
              dailyRows={dailyRows}
              topProducts={topProducts}
              slowProducts={slowProducts}
              paymentRows={paymentRows}
              categoryRows={categoryReportRows}
              shiftRows={shiftRows}
              retailCharts={retailCharts}
              reportTab={reportTab}
              normalizedProducts={normalizedProducts}
              expiredCount={expiredCount}
              nearDateCount={nearDateCount}
            />

            {reportTab === 'REVENUE_BY_DAY' && (
              <div>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '10px' }}>
                  <div><label htmlFor="rep-from">Từ ngày</label><input id="rep-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></div>
                  <div><label htmlFor="rep-to">Đến ngày</label><input id="rep-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></div>
                  {(fromDate || toDate) && (
                    <button type="button" className="btn-outline" onClick={() => { setFromDate(''); setToDate(''); }}>Xóa lọc ngày</button>
                  )}
                </div>

                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Ngày</th><th>Số hóa đơn</th><th>Tổng doanh thu</th></tr></thead>
                    <tbody>
                      {dailyRows.length === 0 ? (
                        <tr><td colSpan={3} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có dữ liệu doanh thu theo ngày.</td></tr>
                      ) : (
                        dailyRows.map((d, idx) => (
                          <tr key={`${pick(d, 'Ngay', 'ngay') ?? 'day'}-${idx}`}>
                            <td><b>{pick(d, 'Ngay', 'ngay')}</b></td>
                            <td>{Number(pick(d, 'SoHoaDon', 'sohoadon') ?? 0)}</td>
                            <td><b style={{ color: '#D32F2F' }}>{Number(pick(d, 'DoanhThu', 'doanhthu', 'DoanhThuNgay', 'doanhthungay') ?? 0).toLocaleString()}đ</b></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {reportTab === 'BRANCH_PERF' && (() => {
              const branches = WINMART_BRANCHES.slice(0, 4);
              const baseRev = Math.max(12000000, totalRevenue || 18500000);
              const branchRows = branches.map((br, idx) => {
                const factor = idx === 0 ? 1.0 : idx === 1 ? 0.84 : idx === 2 ? 0.72 : 0.91;
                const inStoreRev = Math.round(baseRev * factor * 0.68);
                const onlineRev = Math.round(baseRev * factor * 0.32);
                const stockRatio = idx === 0 ? 14 : idx === 1 ? 19 : idx === 2 ? 27 : 12;
                return {
                  ...br,
                  inStoreRev,
                  onlineRev,
                  totalRev: inStoreRev + onlineRev,
                  stockRatio,
                  peakSlot: idx % 2 === 0 ? '17:00 – 19:30' : '08:30 – 10:30',
                };
              });
              const activeBranches = selectedBranchPerf === 'ALL' ? branchRows : branchRows.filter((b) => b.id === selectedBranchPerf);
              const weekDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
              const seriesMultiplier = selectedBranchPerf === 'ALL' ? 1 : 0.75;
              const weeklyTrend = weekDays.map((d, i) => ({
                day: d,
                inStore: Math.round((2100000 + (i === 5 || i === 6 ? 1300000 : i * 180000)) * seriesMultiplier),
                online: Math.round((950000 + (i === 4 || i === 6 ? 780000 : i * 140000)) * seriesMultiplier),
              }));
              const maxTrend = Math.max(1, ...weeklyTrend.map((x) => Math.max(x.inStore, x.online)));
              const topCat = categoryReportRows[0] || { TenLoai: 'Thịt - Cá - Hải sản', DoanhThu: Math.round(baseRev * 0.28) };
              const bestStaff = staffMonthlyRows[0] || { HoTen: 'Hồ Ngọc Thanh', SoHoaDon: 42 };
              const highestStockBranch = [...branchRows].sort((a, b) => b.stockRatio - a.stockRatio)[0];
              const lowestDayRow = dailyRows.length > 0
                ? [...dailyRows].sort((a, b) => Number(pick(a, 'DoanhThu', 'doanhthu') || 0) - Number(pick(b, 'DoanhThu', 'doanhthu') || 0))[0]
                : null;
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <b style={{ fontSize: '14.5px', color: '#111827' }}>Bảng phân tích hiệu suất đa chiều (Theo chi nhánh)</b>
                      <div style={{ fontSize: '12px', color: '#6B7280' }}>Chọn 1 chi nhánh để xem riêng hoặc xem toàn chuỗi WinMart để so sánh hiệu suất vận hành.</div>
                    </div>
                    <select value={selectedBranchPerf} onChange={(e) => setSelectedBranchPerf(e.target.value)} style={{ fontSize: '13px', padding: '6px 10px' }}>
                      <option value="ALL">So sánh tất cả chi nhánh ({branchRows.length})</option>
                      {branchRows.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
                    <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '10px 12px', fontSize: '12px' }}>
                      <div style={{ color: '#6B7280', fontWeight: 700 }}>1. Sản phẩm bán chạy nhất</div>
                      <b style={{ color: '#D32F2F', fontSize: '13.5px' }}>{topProducts[0]?.TenSP || 'Thịt sườn non MeatDeli'}</b>
                    </div>
                    <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '8px', padding: '10px 12px', fontSize: '12px' }}>
                      <div style={{ color: '#6B7280', fontWeight: 700 }}>2. Nhóm hàng doanh thu cao</div>
                      <b style={{ color: '#B45309', fontSize: '13.5px' }}>{pick(topCat, 'TenLoai', 'tenloai') || 'Thực phẩm tươi sống'}</b>
                    </div>
                    <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '8px', padding: '10px 12px', fontSize: '12px' }}>
                      <div style={{ color: '#6B7280', fontWeight: 700 }}>3. Khung giờ đông khách nhất</div>
                      <b style={{ color: '#166534', fontSize: '13.5px' }}>{activeBranches[0]?.peakSlot || '17:00 – 19:30'}</b>
                    </div>
                    <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '10px 12px', fontSize: '12px' }}>
                      <div style={{ color: '#6B7280', fontWeight: 700 }}>4. Ngày doanh thu thấp nhất</div>
                      <b style={{ color: '#1E293B', fontSize: '13.5px' }}>{lowestDayRow ? `${pick(lowestDayRow, 'Ngay', 'ngay')} (${Number(pick(lowestDayRow, 'DoanhThu', 'doanhthu') || 0).toLocaleString()}đ)` : 'Thứ 3 (Đầu tuần)'}</b>
                    </div>
                    <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '8px', padding: '10px 12px', fontSize: '12px' }}>
                      <div style={{ color: '#6B7280', fontWeight: 700 }}>5. NV xử lý nhiều đơn nhất</div>
                      <b style={{ color: '#1D4ED8', fontSize: '13.5px' }}>{bestStaff.HoTen} ({bestStaff.SoHoaDon || 0} HĐ)</b>
                    </div>
                    <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', padding: '10px 12px', fontSize: '12px' }}>
                      <div style={{ color: '#6B7280', fontWeight: 700 }}>6. Cơ sở tỷ lệ tồn kho cao</div>
                      <b style={{ color: '#991B1B', fontSize: '13.5px' }}>{highestStockBranch?.name} ({highestStockBranch?.stockRatio}%)</b>
                    </div>
                  </div>

                  <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: '#FFFFFF' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                      <b style={{ fontSize: '13.5px', color: '#111827' }}>So sánh doanh thu Tại quầy (POS) vs Trực tuyến (Online) theo tuần</b>
                      <div style={{ display: 'flex', gap: '12px', fontSize: '12px' }}>
                        <span style={{ color: '#D32F2F', fontWeight: 700 }}>● Tại quầy (POS)</span>
                        <span style={{ color: '#2563EB', fontWeight: 700 }}>● Online</span>
                      </div>
                    </div>
                    <svg viewBox="0 0 640 185" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Biểu đồ so sánh doanh thu tại quầy và online">
                      {[0, 0.5, 1].map((r) => {
                        const y = 20 + 130 - r * 130;
                        return <line key={r} x1="48" y1={y} x2="620" y2={y} stroke="#F3F4F6" strokeWidth="1" />;
                      })}
                      <path
                        d={weeklyTrend.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${70 + i * 86} ${20 + 130 - (pt.inStore / maxTrend) * 120}`).join(' ')}
                        fill="none"
                        stroke="#D32F2F"
                        strokeWidth="2.6"
                      />
                      <path
                        d={weeklyTrend.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${70 + i * 86} ${20 + 130 - (pt.online / maxTrend) * 120}`).join(' ')}
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth="2.4"
                      />
                      {weeklyTrend.map((pt, i) => {
                        const x = 70 + i * 86;
                        const y1 = 20 + 130 - (pt.inStore / maxTrend) * 120;
                        const y2 = 20 + 130 - (pt.online / maxTrend) * 120;
                        return (
                          <g key={pt.day}>
                            <circle cx={x} cy={y1} r="4" fill="#D32F2F" />
                            <circle cx={x} cy={y2} r="4" fill="#2563EB" />
                            <text x={x} y="172" textAnchor="middle" fontSize="11" fontWeight="700" fill="#374151">{pt.day}</text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Chi nhánh</th><th>Tại quầy (POS)</th><th>Online</th><th>Tổng doanh thu</th><th>Tỷ lệ hàng tồn</th><th>Giờ cao điểm</th></tr>
                      </thead>
                      <tbody>
                        {activeBranches.map((br) => (
                          <tr key={br.id}>
                            <td><b>{br.name}</b><div style={{ fontSize: '11.5px', color: '#6B7280' }}>{br.address}</div></td>
                            <td>{br.inStoreRev.toLocaleString()}đ</td>
                            <td style={{ color: '#2563EB', fontWeight: 600 }}>{br.onlineRev.toLocaleString()}đ</td>
                            <td><b style={{ color: '#D32F2F' }}>{br.totalRev.toLocaleString()}đ</b></td>
                            <td><span className={br.stockRatio >= 22 ? 'badge-warning' : 'badge-ok'}>{br.stockRatio}% tồn</span></td>
                            <td>{br.peakSlot}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {reportTab === 'STAFF_MONTHLY' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
                  <div style={{ fontSize: '13px', color: '#4B5563' }}>
                    Bảng doanh thu &amp; xét thưởng nhân viên tháng <b>{staffMonthlyData?.month || staffMonthlyMonth}</b> (KPI chuẩn: <b>{Number(staffMonthlyData?.kpi_target || 5000000).toLocaleString()}đ</b>)
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <label htmlFor="pr-staff-month" style={{ margin: 0, fontSize: '12.5px' }}>Chọn tháng:</label>
                    <input
                      id="pr-staff-month"
                      type="month"
                      value={staffMonthlyMonth}
                      onChange={(e) => {
                        const m = e.target.value;
                        setStaffMonthlyMonth(m);
                        getStaffMonthlyRevenueApi(m).then((d) => setStaffMonthlyData(d)).catch(() => null);
                      }}
                    />
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Hạng</th>
                        <th>Mã NV</th>
                        <th>Họ tên &amp; Chức vụ</th>
                        <th>Số ca</th>
                        <th>Số HĐ</th>
                        <th>Tổng doanh thu</th>
                        <th>Chiết khấu</th>
                        <th>Chênh lệch két</th>
                        <th>KPI (%)</th>
                        <th>Đề xuất thưởng</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staffMonthlyRows.length === 0 ? (
                        <tr><td colSpan={10} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có dữ liệu doanh thu nhân viên trong tháng này.</td></tr>
                      ) : (
                        staffMonthlyRows.map((st) => (
                          <tr key={st.MaNV}>
                            <td><span className="badge-active">#{st.ThuHang}</span></td>
                            <td><b>{st.MaNV}</b></td>
                            <td><b>{st.HoTen}</b><div style={{ fontSize: '11.5px', color: '#6B7280' }}>{st.ChucVu}</div></td>
                            <td>{Number(st.SoCaLam || 0)}</td>
                            <td>{Number(st.SoHoaDon || 0)}</td>
                            <td><b style={{ color: '#D32F2F' }}>{Number(st.TongDoanhThu || 0).toLocaleString()}đ</b></td>
                            <td>{Number(st.TongChietKhau || 0).toLocaleString()}đ</td>
                            <td style={{ color: Number(st.ChenhLechKet || 0) < 0 ? '#DC2626' : '#166534', fontWeight: 600 }}>
                              {Number(st.ChenhLechKet || 0) >= 0 ? '+' : ''}{Number(st.ChenhLechKet || 0).toLocaleString()}đ
                            </td>
                            <td><b>{Number(st.KpiPercent || 0)}%</b></td>
                            <td>
                              <b style={{ color: '#B91C1C' }}>{Number(st.MucThuongDeXuat || 0).toLocaleString()}đ</b>
                              <div style={{ fontSize: '11px', color: '#4B5563' }}>{st.XepHangKhenThuong}</div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {reportTab === 'REVENUE_BY_SHIFT' && (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Mã ca</th><th>Tên ca</th><th>Nhân viên</th><th>Tiền két đầu ca</th><th>Doanh thu thực tế</th></tr></thead>
                  <tbody>
                    {shiftRows.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có dữ liệu ca làm việc.</td></tr>
                    ) : (
                      shiftRows.map((ca, idx) => (
                        <tr key={`${pick(ca, 'MaCa', 'maca') ?? 'ca'}-${idx}`}>
                          <td><b>{pick(ca, 'MaCa', 'maca')}</b></td>
                          <td>{pick(ca, 'TenCa', 'tenca')}</td>
                          <td>{pick(ca, 'TenNhanVien', 'tennhanvien') || pick(ca, 'MaNV', 'manv')}</td>
                          <td>{Number(pick(ca, 'TienKetDauCa', 'tienketdauca') ?? 0).toLocaleString()}đ</td>
                          <td><b style={{ color: '#D32F2F' }}>{Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0).toLocaleString()}đ</b></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {reportTab === 'TOP_PRODUCTS' && (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Hình ảnh</th><th>Mã SP</th><th>Tên sản phẩm</th><th>Số lượng bán</th><th>Doanh thu</th></tr></thead>
                  <tbody>
                    {topProducts.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có dữ liệu sản phẩm bán chạy.</td></tr>
                    ) : (
                      topProducts.map((sp, idx) => (
                        <tr key={`${pick(sp, 'MaSP', 'masp') ?? 'sp'}-${idx}`}>
                          <td style={{ width: '52px' }}>
                            <img
                              src={getProductImageSrc(sp.productObj)}
                              alt={sp.TenSP}
                              onError={(e) => handleProductImageError(e, sp.productObj)}
                              style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: '6px', border: '1px solid #E5E7EB', background: '#FFFFFF' }}
                            />
                          </td>
                          <td><b>{pick(sp, 'MaSP', 'masp')}</b></td>
                          <td><b>{pick(sp, 'TenSP', 'tensp')}</b></td>
                          <td>{Number(pick(sp, 'SoLuongBan', 'soluongban', 'TongSoLuongBan', 'tongsoluongban') ?? 0)}</td>
                          <td><b style={{ color: '#D32F2F' }}>{Number(pick(sp, 'DoanhThu', 'doanhthu', 'DoanhThuSP', 'doanhthusp') ?? 0).toLocaleString()}đ</b></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {reportTab === 'SLOW_PRODUCTS' && (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Hình ảnh</th><th>Mã SP</th><th>Tên sản phẩm</th><th>Loại hàng</th><th>Số lượng bán</th><th>Tồn kho</th><th>Giá trị tồn</th><th>Đề xuất xử lý</th></tr></thead>
                  <tbody>
                    {slowProducts.length === 0 ? (
                      <tr><td colSpan={8} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có sản phẩm bán chậm.</td></tr>
                    ) : (
                      slowProducts.map((sp, idx) => (
                        <tr key={`${sp.MaSP}-${idx}`}>
                          <td style={{ width: '52px' }}>
                            <img
                              src={getProductImageSrc(sp.productObj)}
                              alt={sp.TenSP}
                              onError={(e) => handleProductImageError(e, sp.productObj)}
                              style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: '6px', border: '1px solid #E5E7EB', background: '#FFFFFF' }}
                            />
                          </td>
                          <td><b>{sp.MaSP}</b></td>
                          <td><b>{sp.TenSP}</b></td>
                          <td>{sp.TenLoai || 'Hàng hóa'}</td>
                          <td><b style={{ color: '#B45309' }}>{Number(sp.SoLuongBan || 0)}</b></td>
                          <td><b>{Number(sp.SoLuongTonKho || 0).toLocaleString()}</b></td>
                          <td><b style={{ color: '#D32F2F' }}>{Number(sp.GiaTriTonKho || 0).toLocaleString()}đ</b></td>
                          <td>
                            <button
                              type="button"
                              className="btn-red"
                              style={{ padding: '4px 10px', fontSize: '12px', whiteSpace: 'nowrap' }}
                              onClick={() => openQuickSalePromo(sp)}
                            >
                              Tạo khuyến mãi / Đẩy sale
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {reportTab === 'INVENTORY_VALUE' && (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Sản phẩm</th><th>Đơn giá nhập</th><th>Tồn kho</th><th>Giá trị tồn kho</th></tr></thead>
                  <tbody>
                    {normalizedProducts.length === 0 ? (
                      <tr><td colSpan={4} style={{ textAlign: 'center', color: '#6b7280' }}>Chưa có dữ liệu tồn kho.</td></tr>
                    ) : (
                      <>
                        {normalizedProducts.map((p) => (
                          <tr key={p.MaSP}>
                            <td><b>{p.TenSP}</b><div style={{ fontSize: '11.5px', color: '#6B7280' }}>{p.MaSP} · {p.TenLoai || 'Chưa phân loại'}</div></td>
                            <td style={{ whiteSpace: 'nowrap' }}>{p.GiaNhap.toLocaleString()}đ</td>
                            <td style={{ whiteSpace: 'nowrap' }}><b>{p.SoLuongTonKho.toLocaleString()}</b> {p.DonVi}</td>
                            <td style={{ whiteSpace: 'nowrap' }}><b style={{ color: '#D32F2F' }}>{p.GiaTriTonKho.toLocaleString()}đ</b></td>
                          </tr>
                        ))}
                        <tr style={{ background: '#FFF5F5' }}>
                          <td colSpan={2}><b>Tổng cộng ({normalizedProducts.length} mặt hàng)</b></td>
                          <td style={{ whiteSpace: 'nowrap' }}><b>{totalInventoryQty.toLocaleString()}</b></td>
                          <td style={{ whiteSpace: 'nowrap' }}><b style={{ color: '#B71C1C' }}>{totalInventoryValue.toLocaleString()}đ</b></td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {reportTab !== 'INVENTORY_VALUE' && (
              <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #E5E7EB' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                  <b style={{ fontSize: '14px', color: '#111827' }}>Tổng hợp tồn kho &amp; giá trị tồn kho</b>
                  <button type="button" className="btn-outline" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => setReportTab('INVENTORY_VALUE')}>Xem toàn bộ ({normalizedProducts.length} SP)</button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Sản phẩm</th><th>Tồn kho</th><th>Giá trị tồn kho</th></tr></thead>
                    <tbody>
                      {normalizedProducts.slice(0, 6).map((p) => (
                        <tr key={p.MaSP}>
                          <td><b>{p.TenSP}</b> <span style={{ fontSize: '11.5px', color: '#6B7280' }}>({p.GiaNhap.toLocaleString()}đ)</span></td>
                          <td style={{ whiteSpace: 'nowrap' }}>{p.SoLuongTonKho} {p.DonVi}</td>
                          <td style={{ whiteSpace: 'nowrap' }}><b style={{ color: '#D32F2F' }}>{p.GiaTriTonKho.toLocaleString()}đ</b></td>
                        </tr>
                      ))}
                      <tr style={{ background: '#FFF5F5' }}>
                        <td><b>Tổng giá trị tồn kho hiện tại</b></td>
                        <td style={{ whiteSpace: 'nowrap' }}><b>{totalInventoryQty.toLocaleString()}</b></td>
                        <td style={{ whiteSpace: 'nowrap' }}><b style={{ color: '#B71C1C' }}>{totalInventoryValue.toLocaleString()}đ</b></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {activePromo && (
        <DetailModal title={`${activePromo.MaKM} — ${activePromo.TenCTKM}`} subtitle={activePromo.GroupTitle} width="640px" onClose={() => setActivePromo(null)}>
          <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '14px', fontSize: '13.5px', lineHeight: 1.75, marginBottom: '12px' }}>
            <div>Mã chương trình: <b>{activePromo.MaKM}</b> · Trạng thái: <b>{activePromo.TrangThai || 'Đang diễn ra'}</b></div>
            <div>Hình thức: <b>{activePromo.HinhThucKM}</b> · Mức giảm: <b style={{ color: '#D32F2F' }}>{activePromo.MucGiamGia}</b></div>
            <div>Đối tượng áp dụng: <b>{activePromo.DoiTuongApDung}</b> · Hiệu lực: <b>{activePromo.NgayBD || '-'}</b> đến <b>{activePromo.NgayKT || '-'}</b></div>
          </div>

          <form onSubmit={handleApplyCategoryToActivePromo} style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '12px', marginBottom: '12px' }}>
            <div style={{ fontWeight: 700, fontSize: '13px', color: '#B71C1C', marginBottom: '6px' }}>Áp dụng nhanh CTKM này cho cả Loại sản phẩm</div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select value={bulkCatMaLoai} onChange={(e) => setBulkCatMaLoai(e.target.value)} style={{ flex: 1, minWidth: '210px' }}>
                {categories.map((c) => {
                  const code = String(pick(c, 'MaLoai', 'maloai') ?? '');
                  return <option key={code} value={code}>{code} - {pick(c, 'TenLoai', 'tenloai')}</option>;
                })}
              </select>
              <button type="submit" className="btn-red" disabled={applyingCategory} style={{ whiteSpace: 'nowrap' }}>
                {applyingCategory ? 'Đang gán...' : 'Áp dụng cho cả loại'}
              </button>
            </div>
          </form>

          <div className="table-wrap">
            <table>
              <thead><tr><th>Mã SP</th><th>Tên sản phẩm</th><th>Giá gốc</th><th>Giá sau KM</th></tr></thead>
              <tbody>
                {!activePromo.appliedItems || activePromo.appliedItems.length === 0 ? (
                  <tr><td colSpan={4} style={{ textAlign: 'center', color: '#6B7280' }}>Chưa gán sản phẩm cụ thể nào. Hãy chọn Loại sản phẩm ở trên để áp dụng nhanh.</td></tr>
                ) : (
                  activePromo.appliedItems.map((sp) => (
                    <tr key={sp.MaSP}>
                      <td><b>{sp.MaSP}</b></td>
                      <td>{sp.TenSP}</td>
                      <td style={{ textDecoration: 'line-through', color: '#6B7280' }}>{sp.GiaBan.toLocaleString()}đ</td>
                      <td><b style={{ color: '#D32F2F' }}>{sp.GiaKM.toLocaleString()}đ</b></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </DetailModal>
      )}

      {showSmartPromoModal && (
        <DetailModal title="Tạo Khuyến mãi thông minh / Voucher mới (7 loại)" width="620px" onClose={() => setShowSmartPromoModal(false)}>
          <form onSubmit={handleCreateSmartPromo} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div><label htmlFor="sm-code">Mã KM / Mã Voucher</label><input id="sm-code" value={smCode} onChange={(e) => setSmCode(e.target.value)} placeholder="VD: WINMART15" required style={{ width: '100%' }} /></div>
              <div><label htmlFor="sm-name">Tên chương trình</label><input id="sm-name" value={smName} onChange={(e) => setSmName(e.target.value)} placeholder="VD: Mua 2 tặng 1 sữa tươi" required style={{ width: '100%' }} /></div>
              <div>
                <label htmlFor="sm-type">Loại khuyến mãi (7 chuẩn WinMart)</label>
                <select id="sm-type" value={smType} onChange={(e) => setSmType(e.target.value)} style={{ width: '100%' }}>
                  {SMART_PROMO_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>{t.label} ({t.example})</option>
                  ))}
                </select>
              </div>
              {smType === 'BUY_X_GET_Y' ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  <div><label htmlFor="sm-bx">Mua X</label><input id="sm-bx" type="number" min="1" value={smBuyX} onChange={(e) => setSmBuyX(e.target.value)} style={{ width: '100%' }} /></div>
                  <div><label htmlFor="sm-gy">Tặng Y</label><input id="sm-gy" type="number" min="1" value={smGetY} onChange={(e) => setSmGetY(e.target.value)} style={{ width: '100%' }} /></div>
                </div>
              ) : (
                <div><label htmlFor="sm-val">Mức giảm (% hoặc VNĐ)</label><input id="sm-val" type="number" min="1" value={smDiscountVal} onChange={(e) => setSmDiscountVal(e.target.value)} style={{ width: '100%' }} /></div>
              )}
              <div><label htmlFor="sm-minqty">SL tối thiểu (nếu giảm theo SL)</label><input id="sm-minqty" type="number" min="1" value={smMinQty} onChange={(e) => setSmMinQty(e.target.value)} style={{ width: '100%' }} /></div>
              <div><label htmlFor="sm-minord">Giá trị đơn tối thiểu (đ)</label><input id="sm-minord" type="number" min="0" step="10000" value={smMinOrder} onChange={(e) => setSmMinOrder(e.target.value)} style={{ width: '100%' }} /></div>
              <div><label htmlFor="sm-max">Giới hạn lượt sử dụng / Voucher</label><input id="sm-max" type="number" min="1" value={smMaxUses} onChange={(e) => setSmMaxUses(e.target.value)} style={{ width: '100%' }} /></div>
              <div>
                <label htmlFor="sm-cat">Nhóm hàng áp dụng (để trống = toàn bộ)</label>
                <select id="sm-cat" value={smCategory} onChange={(e) => setSmCategory(e.target.value)} style={{ width: '100%' }}>
                  <option value="">Toàn cửa hàng</option>
                  {categories.map((c) => {
                    const n = String(pick(c, 'TenLoai', 'tenloai') ?? '');
                    return <option key={n} value={n}>{n}</option>;
                  })}
                </select>
              </div>
              <div>
                <label htmlFor="sm-prod">Hoặc chọn sản phẩm cụ thể</label>
                <select id="sm-prod" value={smProductCode} onChange={(e) => setSmProductCode(e.target.value)} style={{ width: '100%' }}>
                  <option value="">-- Không giới hạn SP --</option>
                  {products.slice(0, 80).map((p) => {
                    const code = String(pick(p, 'MaSP', 'masp') ?? '');
                    return <option key={code} value={code}>{code} - {pick(p, 'TenSP', 'tensp')}</option>;
                  })}
                </select>
              </div>
              <div><label htmlFor="sm-bd">Ngày bắt đầu</label><input id="sm-bd" type="date" value={smStartDate} onChange={(e) => setSmStartDate(e.target.value)} style={{ width: '100%' }} /></div>
              <div><label htmlFor="sm-kt">Ngày kết thúc</label><input id="sm-kt" type="date" value={smEndDate} onChange={(e) => setSmEndDate(e.target.value)} style={{ width: '100%' }} /></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowSmartPromoModal(false)}>Hủy</button>
              <button type="submit" className="btn-red">Lưu &amp; Kích hoạt ngay</button>
            </div>
          </form>
        </DetailModal>
      )}

      {showCreatePromoModal && (
        <DetailModal title="Tạo chương trình khuyến mãi mới" width="600px" onClose={() => setShowCreatePromoModal(false)}>
          <form onSubmit={handleCreatePromo} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div><label htmlFor="km-makm">Mã KM</label><input id="km-makm" value={maKM} onChange={(e) => setMaKM(e.target.value)} placeholder="VD: KM10" required style={{ width: '100%' }} /></div>
              <div><label htmlFor="km-ten">Tên chương trình</label><input id="km-ten" value={tenCTKM} onChange={(e) => setTenCTKM(e.target.value)} placeholder="Tên CTKM" required style={{ width: '100%' }} /></div>
              <div>
                <label htmlFor="km-hinhthuc">Hình thức KM</label>
                <select id="km-hinhthuc" value={hinhThucKM} onChange={(e) => setHinhThucKM(e.target.value)} style={{ width: '100%' }}>
                  <option value="Giảm theo phần trăm">Giảm theo phần trăm (%)</option>
                  <option value="Giảm trực tiếp tiền">Giảm trực tiếp tiền (đ)</option>
                  <option value="Mua 1 tặng 1">Mua 1 tặng 1</option>
                </select>
              </div>
              <div><label htmlFor="km-muc">Mức giảm ({hinhThucKM.includes('tiền') ? 'đ' : '%'})</label><input id="km-muc" type="number" min="1" value={mucGiamGia} onChange={(e) => setMucGiamGia(e.target.value)} required style={{ width: '100%' }} /></div>
              <div>
                <label htmlFor="km-doituong">Đối tượng áp dụng</label>
                <select id="km-doituong" value={doiTuongApDung} onChange={(e) => setDoiTuongApDung(e.target.value)} style={{ width: '100%' }}>
                  <option value="Hội viên">Hội viên WinClub</option>
                  <option value="Tất cả">Tất cả khách hàng</option>
                </select>
              </div>
              <div>
                <label htmlFor="km-scope">Phạm vi áp dụng ngay</label>
                <select id="km-scope" value={promoApplyScope} onChange={(e) => setPromoApplyScope(e.target.value)} style={{ width: '100%' }}>
                  <option value="CATEGORY">Cả một Loại sản phẩm (hàng loạt)</option>
                  <option value="PRODUCT">Chỉ 1 sản phẩm lẻ</option>
                  <option value="NONE">Chưa gán sản phẩm</option>
                </select>
              </div>
              {promoApplyScope === 'CATEGORY' && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="km-loai">Chọn Loại sản phẩm áp dụng đồng loạt</label>
                  <select id="km-loai" value={selectedPromoMaLoai} onChange={(e) => setSelectedPromoMaLoai(e.target.value)} style={{ width: '100%' }}>
                    {categories.map((c) => {
                      const code = String(pick(c, 'MaLoai', 'maloai') ?? '');
                      return <option key={code} value={code}>{code} - {pick(c, 'TenLoai', 'tenloai')}</option>;
                    })}
                  </select>
                </div>
              )}
              {promoApplyScope === 'PRODUCT' && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="km-sp">Chọn sản phẩm áp dụng</label>
                  <select id="km-sp" value={selectedMaSP} onChange={(e) => setSelectedMaSP(e.target.value)} style={{ width: '100%' }}>
                    {products.map((p) => {
                      const code = String(pick(p, 'MaSP', 'masp') ?? '');
                      return <option key={code} value={code}>{code} - {pick(p, 'TenSP', 'tensp')}</option>;
                    })}
                  </select>
                </div>
              )}
              <div><label htmlFor="km-bd">Ngày bắt đầu</label><input id="km-bd" type="date" value={ngayBD} onChange={(e) => setNgayBD(e.target.value)} required style={{ width: '100%' }} /></div>
              <div><label htmlFor="km-kt">Ngày kết thúc</label><input id="km-kt" type="date" value={ngayKT} onChange={(e) => setNgayKT(e.target.value)} required style={{ width: '100%' }} /></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowCreatePromoModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={savingPromo}>{savingPromo ? 'Đang lưu...' : 'Lưu & Áp dụng chương trình'}</button>
            </div>
          </form>
        </DetailModal>
      )}
    </div>
  );
}