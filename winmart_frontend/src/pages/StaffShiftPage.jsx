import { useEffect, useMemo, useState } from 'react';
import {
  getStaffApi,
  createStaffApi,
  assignShiftApi,
  getReportSummaryApi,
  getStaffMonthlyRevenueApi,
  getReportDrilldownApi,
  getRecentInvoicesApi,
  getWarehouseHistoryApi,
} from '../api';
import { ActionOverflowMenu, BreadcrumbBar, DetailModal, SectionHeader } from '../components/HierarchyUi.jsx';
import {
  STAFF_DEPARTMENTS,
  classifyStaffDepartment,
  formatDateVN,
  matchesAccentInsensitive,
  normalizeVietnamese,
} from '../utils/winmartHelpers.js';
import {
  STAFF_OPS_EVENT,
  claimMarketplaceTask,
  getTodayShiftAttendance,
  loadAttendanceLogs,
  loadInternalNotices,
  loadShiftRequests,
  loadStoreTasks,
  markInternalNoticeRead,
  publishInternalNotice,
  recordEmployeeClock,
  resolveShiftRequest,
  submitShiftRequest,
  updateStoreTaskStatus,
} from '../utils/staffOperationsStore.js';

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

const escapeCsvCell = (val) => {
  const raw = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
};

const PERMISSION_ITEMS = [
  { id: 'view_products', label: 'Xem sản phẩm & tồn kho' },
  { id: 'pos_sell', label: 'Bán hàng & tạo hóa đơn POS' },
  { id: 'member_care', label: 'Tra cứu & đăng ký hội viên' },
  { id: 'confirm_payment', label: 'Xác nhận thanh toán & chốt ca' },
  { id: 'warehouse_edit', label: 'Thêm/sửa SP, nhập & xuất hủy kho' },
  { id: 'hr_report', label: 'Quản lý nhân sự, phân ca & báo cáo' },
];

const DEFAULT_ROLE_PERMS = {
  'Cửa hàng trưởng': {
    view_products: true,
    pos_sell: true,
    member_care: true,
    confirm_payment: true,
    warehouse_edit: true,
    hr_report: true,
  },
  'Thu ngân': {
    view_products: true,
    pos_sell: true,
    member_care: true,
    confirm_payment: true,
    warehouse_edit: false,
    hr_report: false,
  },
  'Nhân viên kho': {
    view_products: true,
    pos_sell: false,
    member_care: false,
    confirm_payment: false,
    warehouse_edit: true,
    hr_report: false,
  },
  'Nhân viên bán hàng': {
    view_products: true,
    pos_sell: true,
    member_care: true,
    confirm_payment: false,
    warehouse_edit: false,
    hr_report: false,
  },
};

const WEEK_DAYS = [
  { id: 'T2', label: 'Thứ 2' },
  { id: 'T3', label: 'Thứ 3' },
  { id: 'T4', label: 'Thứ 4' },
  { id: 'T5', label: 'Thứ 5' },
  { id: 'T6', label: 'Thứ 6' },
  { id: 'T7', label: 'Thứ 7' },
  { id: 'CN', label: 'Chủ nhật' },
];

const SHIFT_SLOTS = [
  { id: 'S1', name: 'Ca sáng', time: '06:00–14:00', hours: 8, bg: '#FEF2F2', border: '#FCA5A5', color: '#B91C1C' },
  { id: 'S2', name: 'Ca chiều', time: '14:00–22:00', hours: 8, bg: '#FFF7ED', border: '#FDBA74', color: '#C2410C' },
  { id: 'S3', name: 'Ca đêm', time: '22:00–06:00', hours: 8, bg: '#EFF6FF', border: '#93C5FD', color: '#1D4ED8' },
  { id: 'OFF', name: 'Nghỉ phép', time: 'Cả ngày', hours: 0, bg: '#F3F4F6', border: '#D1D5DB', color: '#4B5563' },
];

const WEEKLY_SCHEDULE_KEY = 'winmart_weekly_schedule_v1';
const SHIFT_SWAP_LOG_KEY = 'winmart_shift_swap_logs_v1';

const resolveRoleGroup = (chucVu) => {
  const n = normalizeVietnamese(chucVu);
  if (n.includes('truong') || n.includes('quan ly')) return 'Cửa hàng trưởng';
  if (n.includes('kho') || n.includes('tiep nhan')) return 'Nhân viên kho';
  if (n.includes('ban hang') || n.includes('tu van')) return 'Nhân viên bán hàng';
  return 'Thu ngân';
};

const SUB_GROUPS = [
  { id: 'ALL', title: 'Tất cả nhân sự thuộc khối' },
  { id: 'HAS_ACCOUNT', title: 'Đang hoạt động (Đã cấp tài khoản)' },
  { id: 'NO_ACCOUNT', title: 'Chưa cấp tài khoản' },
  { id: 'SHIFT_1', title: 'Phân theo Ca 1 (06:00–14:00)' },
  { id: 'SHIFT_2', title: 'Phân theo Ca 2 (14:00–22:30)' },
];

// Dữ liệu nhân sự mẫu bổ sung khi CSDL chưa đủ 3 khối (Kho vận / Chưa cấp TK / Quản lý ca)
const DEFAULT_SUPPLEMENTAL_STAFF = [
  {
    MaNV: 'NV03',
    HoTen: 'Lê Minh Cường',
    NgaySinh: '1995-11-03',
    SDT: '0905111223',
    DiaChi: '78 Nguyễn Huệ, TP. Huế',
    ChucVu: 'Nhân viên kho',
    NgayBatDau: '2023-05-01',
    MaTK: 'TK03',
    TenTK: 'cuong_nv03',
    HopDongLaoDong: 'HĐ 24 tháng',
  },
  {
    MaNV: 'NV05',
    HoTen: 'Hoàng Quốc Đạt',
    NgaySinh: '1994-09-25',
    SDT: '0905111225',
    DiaChi: '33 Bến Nghé, TP. Huế',
    ChucVu: 'Nhân viên kho',
    NgayBatDau: '2024-01-05',
    MaTK: 'TK05',
    TenTK: 'dat_nv05',
    HopDongLaoDong: 'HĐ 12 tháng',
  },
  {
    MaNV: 'NV07',
    HoTen: 'Đặng Quang Huy',
    NgaySinh: '1993-12-08',
    SDT: '0905111227',
    DiaChi: '102 Hai Bà Trưng, TP. Huế',
    ChucVu: 'Quản lý ca',
    NgayBatDau: '2024-03-18',
    MaTK: 'TK07',
    TenTK: 'huy_nv07',
    HopDongLaoDong: 'HĐ Không thời hạn',
  },
  {
    MaNV: 'NV13',
    HoTen: 'Trần Hữu Nghĩa',
    NgaySinh: '2002-05-19',
    SDT: '0905111233',
    DiaChi: '14 Phan Bội Châu, TP. Huế',
    ChucVu: 'Nhân viên kho',
    NgayBatDau: '2026-11-15',
    MaTK: '',
    TenTK: '',
    HopDongLaoDong: 'HĐ Thử việc kho vận',
  },
  {
    MaNV: 'NV14',
    HoTen: 'Nguyễn Thảo Vy',
    NgaySinh: '2003-08-22',
    SDT: '0905111234',
    DiaChi: '61 Hùng Vương, TP. Huế',
    ChucVu: 'Thu ngân part-time',
    NgayBatDau: '2026-12-01',
    MaTK: '',
    TenTK: '',
    HopDongLaoDong: 'HĐ Thời vụ',
  },
];

export default function StaffShiftPage({ intent, user = null, storeRole = 'manager', isManager = true }) {
  const [opsTick, setOpsTick] = useState(0);
  const [reqType, setReqType] = useState('Đổi ca làm việc');
  const [reqSlot, setReqSlot] = useState('Ca chiều (14:00–22:00)');
  const [reqDate, setReqDate] = useState(() => toLocalIsoDate());
  const [reqReason, setReqReason] = useState('');
  const [noticeCat, setNoticeCat] = useState('Vận hành');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeContent, setNoticeContent] = useState('');
  const [selfTab, setSelfTab] = useState('MY_SHIFTS'); // 'MY_SHIFTS' | 'NOTICES'
  const [showStaffFilters, setShowStaffFilters] = useState(false);

  useEffect(() => {
    const onOps = () => setOpsTick((t) => t + 1);
    window.addEventListener(STAFF_OPS_EVENT, onOps);
    window.addEventListener('storage', onOps);
    return () => {
      window.removeEventListener(STAFF_OPS_EVENT, onOps);
      window.removeEventListener('storage', onOps);
    };
  }, []);

  const attendanceLogs = useMemo(() => loadAttendanceLogs(), [opsTick]);
  const todayMyAttendance = useMemo(
    () => getTodayShiftAttendance(user?.MaNV || user?.TenTK),
    [user, opsTick]
  );
  const shiftRequests = useMemo(() => loadShiftRequests(), [opsTick]);
  const pendingShiftReqsCount = shiftRequests.filter((r) => String(r.status || '').includes('Chờ')).length;
  const internalNotices = useMemo(() => loadInternalNotices(), [opsTick]);
  const storeTasks = useMemo(() => loadStoreTasks(), [opsTick]);
  const openTasksForMe = useMemo(
    () =>
      storeTasks.filter(
        (tk) =>
          tk.status !== 'Hoàn thành' &&
          (!tk.assigneeMaNV || !user?.MaNV || String(tk.assigneeMaNV) === String(user.MaNV))
      ),
    [storeTasks, user]
  );

  const [staffList, setStaffList] = useState([]);
  const [shiftList, setShiftList] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [warehouseHistory, setWarehouseHistory] = useState({ imports: [], disposals: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState({ type: '', text: '' });

  const [hrSection, setHrSection] = useState('DIRECTORY');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [selectedSubGroupId, setSelectedSubGroupId] = useState('');
  const [staffSearch, setStaffSearch] = useState('');
  const [activitySearch, setActivitySearch] = useState('');

  const [hiddenAccountMap, setHiddenAccountMap] = useState({});
  const [selectedRoleKey, setSelectedRoleKey] = useState('Thu ngân');
  const [rolePermsMap, setRolePermsMap] = useState(DEFAULT_ROLE_PERMS);

  const [activeStaff, setActiveStaff] = useState(null);
  const [profileTab, setProfileTab] = useState('INFO');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAccountFields, setShowAccountFields] = useState(true);
  const [maNV, setMaNV] = useState('');
  const [hoTen, setHoTen] = useState('');
  const [ngaySinh, setNgaySinh] = useState('2004-01-01');
  const [soCCCD, setSoCCCD] = useState('');
  const [sdt, setSdt] = useState('');
  const [diaChi, setDiaChi] = useState('TP. Huế');
  const [chucVu, setChucVu] = useState('Nhân viên full-time');
  const [soTKNH, setSoTKNH] = useState('');
  const [ngayBatDau, setNgayBatDau] = useState('2026-12-01');
  const [tenTK, setTenTK] = useState('');
  const [hopDong, setHopDong] = useState('HDTV-2026-020');
  const [savingStaff, setSavingStaff] = useState(false);

  const [shiftTenCa, setShiftTenCa] = useState('Ca 1 (06:00 - 14:00)');
  const [shiftTienKet, setShiftTienKet] = useState('500000');
  const [shiftDoanhThu, setShiftDoanhThu] = useState('0');
  const [assigningShift, setAssigningShift] = useState(false);

  const [weeklySchedule, setWeeklySchedule] = useState(() => {
    try {
      const raw = localStorage.getItem(WEEKLY_SCHEDULE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [swapLogs, setSwapLogs] = useState(() => {
    try {
      const raw = localStorage.getItem(SHIFT_SWAP_LOG_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [schedMaNV, setSchedMaNV] = useState('');
  const [schedDayId, setSchedDayId] = useState('T2');
  const [schedSlotId, setSchedSlotId] = useState('S1');
  const [scheduleViewMode, setScheduleViewMode] = useState('MONTH'); // 'MONTH' | 'WEEK'
  const [schedMonthDate, setSchedMonthDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d;
  });
  const [selectedCalDate, setSelectedCalDate] = useState(() => toLocalIsoDate());
  const [schedDeptFilter, setSchedDeptFilter] = useState('ALL');
  const [selectedShiftCell, setSelectedShiftCell] = useState(null);
  const [swapTargetMaNV, setSwapTargetMaNV] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(() => toLocalIsoDate().slice(0, 7));
  const [monthlyStaffReport, setMonthlyStaffReport] = useState(null);
  const [loadingMonthly, setLoadingMonthly] = useState(false);
  const [drilldownStaff, setDrilldownStaff] = useState(null);

  const showNotice = (type, text) => setNotice({ type, text });

  const loadAll = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [st, rp, invs, whHist, monthlyRp] = await Promise.all([
        getStaffApi(),
        getReportSummaryApi().catch(() => null),
        getRecentInvoicesApi().catch(() => []),
        getWarehouseHistoryApi().catch(() => ({ imports: [], disposals: [] })),
        getStaffMonthlyRevenueApi(selectedMonth).catch(() => null),
      ]);
      setStaffList(Array.isArray(st) ? st : []);
      setShiftList(Array.isArray(rp?.DanhSachCa) ? rp.DanhSachCa : []);
      setInvoices(Array.isArray(invs) ? invs : []);
      setWarehouseHistory({
        imports: Array.isArray(whHist?.imports) ? whHist.imports : [],
        disposals: Array.isArray(whHist?.disposals) ? whHist.disposals : [],
      });
      setMonthlyStaffReport(monthlyRp);
    } catch (err) {
      setLoadError(err.message || 'Không thể tải danh sách nhân sự và phân ca.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!intent) return;
    if (intent.deptId !== undefined) setSelectedDeptId(intent.deptId);
    if (intent.subGroupId !== undefined) setSelectedSubGroupId(intent.subGroupId);
    if (intent.search !== undefined) setStaffSearch(intent.search);
  }, [intent]);

  const shiftsByMaNV = useMemo(() => {
    const map = {};
    shiftList.forEach((ca) => {
      const code = String(pick(ca, 'MaNV', 'manv') ?? '');
      if (!code) return;
      if (!map[code]) map[code] = [];
      map[code].push(ca);
    });
    return map;
  }, [shiftList]);

  const normalizedStaff = useMemo(() => {
    const mergedRaw = [...staffList];
    const existingCodes = new Set(
      mergedRaw.map((nv) => String(pick(nv, 'MaNV', 'manv') ?? '').trim().toUpperCase())
    );
    const hasWarehouse = mergedRaw.some((nv) => {
      const roleStr = String(pick(nv, 'ChucVu', 'chucvu') ?? '');
      return classifyStaffDepartment(roleStr).id === 'WAREHOUSE_LOGISTICS';
    });
    const hasUnaccounted = mergedRaw.some((nv) => !String(pick(nv, 'TenTK', 'tentk') ?? '').trim());
    DEFAULT_SUPPLEMENTAL_STAFF.forEach((sup) => {
      const supDept = classifyStaffDepartment(sup.ChucVu).id;
      if (existingCodes.has(sup.MaNV.toUpperCase())) return;
      if ((supDept === 'WAREHOUSE_LOGISTICS' && !hasWarehouse) || (!sup.TenTK && !hasUnaccounted) || supDept === 'MANAGEMENT') {
        mergedRaw.push(sup);
        existingCodes.add(sup.MaNV.toUpperCase());
      }
    });

    return mergedRaw.map((nv) => {
      const code = String(pick(nv, 'MaNV', 'manv') ?? '');
      const role = String(pick(nv, 'ChucVu', 'chucvu') ?? '');
      const dept = classifyStaffDepartment(role);
      const account = String(pick(nv, 'TenTK', 'tentk') ?? '');
      const staffShifts = shiftsByMaNV[code] || [];
      return {
        MaNV: code,
        HoTen: String(pick(nv, 'HoTen', 'hoten') ?? ''),
        NgaySinh: String(pick(nv, 'NgaySinh', 'ngaysinh') ?? ''),
        SDT: String(pick(nv, 'SDT', 'sdt') ?? ''),
        DiaChi: String(pick(nv, 'DiaChi', 'diachi') ?? ''),
        ChucVu: role,
        NgayBatDau: String(pick(nv, 'NgayBatDau', 'ngaybatdau') ?? ''),
        MaTK: String(pick(nv, 'MaTK', 'matk') ?? ''),
        TenTK: account,
        HopDongLaoDong: String(pick(nv, 'HopDongLaoDong', 'hopdonglaodong') ?? ''),
        DeptId: dept.id,
        DeptTitle: dept.title,
        RoleGroup: resolveRoleGroup(role),
        Shifts: staffShifts,
      };
    });
  }, [staffList, shiftsByMaNV]);

  const staffSalesStats = useMemo(() => {
    const map = {};
    normalizedStaff.forEach((nv) => {
      map[nv.MaNV] = {
        MaNV: nv.MaNV,
        HoTen: nv.HoTen,
        ChucVu: nv.ChucVu,
        TenTK: nv.TenTK,
        orderCount: 0,
        netRevenue: 0,
        grossRevenue: 0,
        shiftRevenue: nv.Shifts.reduce(
          (s, ca) => s + Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0),
          0
        ),
      };
    });

    invoices.forEach((hd) => {
      const ma = String(pick(hd, 'MaNV', 'manv') ?? '').trim();
      const ten = String(pick(hd, 'TenNhanVien', 'tennhanvien') ?? '').trim();
      const key = ma || normalizedStaff.find((nv) => nv.HoTen === ten)?.MaNV || 'OTHER';
      if (!map[key]) {
        map[key] = {
          MaNV: key,
          HoTen: ten || key,
          ChucVu: 'Thu ngân',
          TenTK: '',
          orderCount: 0,
          netRevenue: 0,
          grossRevenue: 0,
          shiftRevenue: 0,
        };
      }
      const total = Number(pick(hd, 'TongTien', 'tongtien') ?? 0);
      const discount = Number(pick(hd, 'SoTienGiamGia', 'sotiengiamgia') ?? 0);
      map[key].orderCount += 1;
      map[key].netRevenue += total;
      map[key].grossRevenue += total + discount;
    });

    return Object.values(map).sort((a, b) => {
      if (b.netRevenue !== a.netRevenue) return b.netRevenue - a.netRevenue;
      return b.shiftRevenue - a.shiftRevenue;
    });
  }, [normalizedStaff, invoices]);

  const handleSelectMonth = async (monthVal) => {
    setSelectedMonth(monthVal);
    setLoadingMonthly(true);
    try {
      const rp = await getStaffMonthlyRevenueApi(monthVal).catch(() => null);
      if (rp) setMonthlyStaffReport(rp);
    } finally {
      setLoadingMonthly(false);
    }
  };

  const monthlyStaffRows = useMemo(() => {
    const apiItems = Array.isArray(monthlyStaffReport?.items) ? monthlyStaffReport.items : [];
    const byApiCode = new Map(apiItems.map((it) => [String(it.MaNV || '').trim().toUpperCase(), it]));
    if (apiItems.length > 0 && (!selectedMonth || String(monthlyStaffReport?.month || '') === selectedMonth)) {
      return apiItems;
    }

    const kpiTarget = Number(monthlyStaffReport?.kpi_target || 5000000);
    const calcBonusTier = (rev) => {
      if (rev >= 8000000) return { label: 'Xuất sắc (Thưởng 600.000đ)', bonus: 600000 };
      if (rev >= 5000000) return { label: 'Hoàn thành tốt (Thưởng 400.000đ)', bonus: 400000 };
      if (rev >= 2000000) return { label: 'Đạt chỉ tiêu (Thưởng 200.000đ)', bonus: 200000 };
      if (rev > 0) return { label: 'Cần cố gắng (Hỗ trợ 100.000đ)', bonus: 100000 };
      return { label: 'Chưa phát sinh doanh số', bonus: 0 };
    };

    const invMap = {};
    invoices.forEach((hd) => {
      const created = String(pick(hd, 'NgayTao', 'ngaytao') ?? '');
      if (selectedMonth && created && !created.startsWith(selectedMonth)) return;
      const ma = String(pick(hd, 'MaNV', 'manv') ?? '').trim();
      if (!ma) return;
      if (!invMap[ma]) invMap[ma] = { count: 0, rev: 0, disc: 0, cashSys: 0 };
      const total = Number(pick(hd, 'TongTien', 'tongtien') ?? 0);
      const disc = Number(pick(hd, 'SoTienGiamGia', 'sotiengiamgia') ?? 0);
      const httt = String(pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') ?? '').toLowerCase();
      invMap[ma].count += 1;
      invMap[ma].rev += total;
      invMap[ma].disc += disc;
      if (httt.includes('tien mat') || httt.includes('tiền mặt')) invMap[ma].cashSys += total;
    });

    const rows = normalizedStaff.map((nv) => {
      const apiHit = byApiCode.get(String(nv.MaNV || '').toUpperCase());
      if (apiHit) return apiHit;
      const mShifts = nv.Shifts.filter((ca) => {
        const d = String(pick(ca, 'NgayLamViec', 'ngaylamviec') ?? '');
        return !selectedMonth || !d || d.startsWith(selectedMonth);
      });
      const stat = invMap[nv.MaNV] || { count: 0, rev: 0, disc: 0, cashSys: 0 };
      const ket = mShifts.reduce((s, c) => s + Number(pick(c, 'TienKetDauCa', 'tienketdauca') ?? 0), 0);
      const actualCash = mShifts.reduce((s, c) => s + Number(pick(c, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0), 0);
      const chenhLech = actualCash > 0 ? actualCash - (ket + stat.cashSys) : 0;
      const tier = calcBonusTier(stat.rev);
      return {
        MaNV: nv.MaNV,
        HoTen: nv.HoTen,
        ChucVu: nv.ChucVu,
        TenTK: nv.TenTK,
        SoCaLam: mShifts.length,
        SoHoaDon: stat.count,
        TongDoanhThu: stat.rev,
        TongChietKhau: stat.disc,
        ChenhLechKet: chenhLech,
        KpiPercent: Number(((stat.rev / Math.max(1, kpiTarget)) * 100).toFixed(1)),
        MucThuongDeXuat: tier.bonus,
        XepHangKhenThuong: tier.label,
      };
    });

    return rows
      .sort((a, b) => Number(b.TongDoanhThu || 0) - Number(a.TongDoanhThu || 0))
      .map((r, i) => ({ ...r, ThuHang: i + 1 }));
  }, [monthlyStaffReport, selectedMonth, normalizedStaff, invoices]);

  const openEmployeeInvoicesDrilldown = async (row) => {
    setDrilldownStaff({ row, invoices: [], loading: true });
    try {
      const res = await getReportDrilldownApi({ maNV: row.MaNV, month: selectedMonth }).catch(() => null);
      let list = Array.isArray(res?.invoices) ? res.invoices : [];
      if (list.length === 0) {
        list = invoices
          .filter((hd) => {
            const ma = String(pick(hd, 'MaNV', 'manv') ?? '').trim();
            const created = String(pick(hd, 'NgayTao', 'ngaytao') ?? '');
            return ma === row.MaNV && (!selectedMonth || !created || created.startsWith(selectedMonth));
          })
          .map((hd) => ({
            MaHD: pick(hd, 'MaHD', 'mahd'),
            NgayTao: pick(hd, 'NgayTao', 'ngaytao'),
            TongTien: Number(pick(hd, 'TongTien', 'tongtien') ?? 0),
            SoTienGiamGia: Number(pick(hd, 'SoTienGiamGia', 'sotiengiamgia') ?? 0),
            HinhThucThanhToan: pick(hd, 'HinhThucThanhToan', 'hinhthucthanhtoan') || 'Tiền mặt',
            KenhBan: pick(hd, 'KenhBan', 'kenhban') || 'Tại quầy',
            TrangThai: pick(hd, 'TrangThai', 'trangthai') || 'Hoàn tất',
          }));
      }
      setDrilldownStaff({ row, invoices: list, loading: false });
    } catch {
      setDrilldownStaff({ row, invoices: [], loading: false });
    }
  };

  const activityLogs = useMemo(() => {
    const items = [];
    invoices.forEach((hd, idx) => {
      const maHD = String(pick(hd, 'MaHD', 'mahd') ?? '');
      const tenNV = String(pick(hd, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv') ?? 'Thu ngân');
      const rawTime = pick(hd, 'NgayTao', 'ngaytao');
      const tong = Number(pick(hd, 'TongTien', 'tongtien') ?? 0);
      items.push({
        id: `inv-${maHD}-${idx}`,
        ts: rawTime ? new Date(rawTime).getTime() : 0,
        timeLabel: rawTime ? new Date(rawTime).toLocaleString('vi-VN') : '-',
        module: 'Đơn hàng POS',
        actor: tenNV,
        detail: `Thanh toán hóa đơn ${maHD} (${tong.toLocaleString()}đ)`,
      });
    });

    shiftList.forEach((ca, idx) => {
      const maCa = String(pick(ca, 'MaCa', 'maca') ?? '');
      const tenCa = String(pick(ca, 'TenCa', 'tenca') ?? '');
      const actor = String(pick(ca, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv') ?? 'Nhân viên');
      const dt = Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0);
      const rawShiftTime = pick(ca, 'NgayCapNhat', 'ngaycapnhat', 'NgayChotCa', 'ngaychotca', 'NgayBatDau', 'ngaybatdau') || '';
      const shiftTs = rawShiftTime ? new Date(rawShiftTime).getTime() : 0;
      items.push({
        id: `shift-${maCa}-${idx}`,
        ts: Number.isFinite(shiftTs) ? shiftTs : 0,
        timeLabel: rawShiftTime ? new Date(rawShiftTime).toLocaleString('vi-VN') : maCa || 'Phân ca',
        module: 'Phân ca / Chốt ca',
        actor,
        detail: `${tenCa} · Doanh thu tiền mặt ${dt.toLocaleString()}đ`,
      });
    });

    warehouseHistory.imports.forEach((row, idx) => {
      const maPhieu = String(pick(row, 'MaPhieu', 'maphieu') ?? '');
      const rawDate = pick(row, 'NgayGiao', 'ngaygiao');
      const sp = String(pick(row, 'TenSP', 'tensp', 'MaSP', 'masp') ?? '');
      const sl = Number(pick(row, 'SoLuongNhap', 'soluongnhap') ?? 0);
      items.push({
        id: `imp-${maPhieu}-${idx}`,
        ts: rawDate ? new Date(rawDate).getTime() : 0,
        timeLabel: rawDate ? formatDateVN(rawDate) : maPhieu,
        module: 'Kho hàng (Nhập)',
        actor: String(pick(row, 'TenNCC', 'tenncc') ?? 'Kho WinMart'),
        detail: `Phiếu nhập ${maPhieu}: ${sp} (+${sl})`,
      });
    });

    warehouseHistory.disposals.forEach((row, idx) => {
      const maPhieu = String(pick(row, 'MaPhieuHuy', 'maphieuhuy') ?? '');
      const rawDate = pick(row, 'NgayHuy', 'ngayhuy');
      const sp = String(pick(row, 'TenSP', 'tensp', 'MaSP', 'masp') ?? '');
      const sl = Number(pick(row, 'SoLuongHuy', 'soluonghuy') ?? 0);
      items.push({
        id: `disp-${maPhieu}-${idx}`,
        ts: rawDate ? new Date(rawDate).getTime() : 0,
        timeLabel: rawDate ? formatDateVN(rawDate) : maPhieu,
        module: 'Kho hàng (Hủy)',
        actor: 'Quản lý kho',
        detail: `Phiếu hủy ${maPhieu}: ${sp} (-${sl})`,
      });
    });

    return items
      .filter((log) =>
        activitySearch.trim()
          ? matchesAccentInsensitive(`${log.module} ${log.actor} ${log.detail}`, activitySearch)
          : true
      )
      .sort((a, b) => b.ts - a.ts);
  }, [invoices, shiftList, warehouseHistory, activitySearch]);

  const handleExportStaffReportCsv = () => {
    const rows = [
      ['BAO CAO DOANH SO NHAN VIEN & XET THUONG CUOI THANG WINMART', selectedMonth],
      ['Thu hang', 'Ma NV', 'Nhan vien', 'Chuc vu', 'So ca lam', 'SL hoa don', 'Tong doanh thu (VND)', 'Tong chiet khau (VND)', 'Chenh lech ket (VND)', 'KPI (%)', 'Muc thuong de xuat (VND)', 'Xep loai'],
      ...monthlyStaffRows.map((r) => [
        r.ThuHang,
        r.MaNV,
        r.HoTen,
        r.ChucVu,
        r.SoCaLam,
        r.SoHoaDon,
        r.TongDoanhThu,
        r.TongChietKhau,
        r.ChenhLechKet,
        r.KpiPercent,
        r.MucThuongDeXuat,
        r.XepHangKhenThuong,
      ]),
    ];
    const csv = '\uFEFF' + rows.map((line) => line.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `winmart-doanh-so-nhan-vien-${toLocalIsoDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const matchesSubGroup = (nv, groupId) => {
    if (!groupId || groupId === 'ALL') return true;
    if (groupId === 'HAS_ACCOUNT') return Boolean(nv.TenTK);
    if (groupId === 'NO_ACCOUNT') return !nv.TenTK;
    if (groupId === 'SHIFT_1') {
      const inDbShift = nv.Shifts.some((ca) => {
        const s = normalizeVietnamese(pick(ca, 'TenCa', 'tenca'));
        return s.includes('ca 1') || s.includes('ca sang') || s.includes('06:00');
      });
      const inWeekly = weeklySchedule.some((x) => x.MaNV === nv.MaNV && x.slotId === 'S1');
      return inDbShift || inWeekly;
    }
    if (groupId === 'SHIFT_2') {
      const inDbShift = nv.Shifts.some((ca) => {
        const s = normalizeVietnamese(pick(ca, 'TenCa', 'tenca'));
        return s.includes('ca 2') || s.includes('ca chieu') || s.includes('14:00');
      });
      const inWeekly = weeklySchedule.some((x) => x.MaNV === nv.MaNV && x.slotId === 'S2');
      return inDbShift || inWeekly;
    }
    return true;
  };

  const deptGroups = useMemo(() => {
    return STAFF_DEPARTMENTS.map((d) => {
      const members = normalizedStaff.filter((nv) => nv.DeptId === d.id);
      const withAccount = members.filter((nv) => Boolean(nv.TenTK)).length;
      const totalShifts = members.reduce((s, nv) => s + nv.Shifts.length, 0);
      return { ...d, members, withAccount, totalShifts };
    });
  }, [normalizedStaff]);

  const activeDept = deptGroups.find((d) => d.id === selectedDeptId) || null;
  const activeSubGroup = SUB_GROUPS.find((g) => g.id === selectedSubGroupId) || null;
  const isSearchMode = Boolean(staffSearch.trim());

  const displayedStaff = useMemo(() => {
    return normalizedStaff
      .filter((nv) => {
        if (activeDept && nv.DeptId !== activeDept.id) return false;
        if (activeSubGroup && !matchesSubGroup(nv, activeSubGroup.id)) return false;
        if (isSearchMode) {
          return matchesAccentInsensitive(
            `${nv.MaNV} ${nv.HoTen} ${nv.ChucVu} ${nv.SDT} ${nv.TenTK} ${nv.DeptTitle}`,
            staffSearch
          );
        }
        return true;
      })
      .sort((a, b) => a.MaNV.localeCompare(b.MaNV, 'vi', { numeric: true }));
  }, [normalizedStaff, activeDept, activeSubGroup, isSearchMode, staffSearch, weeklySchedule]);

  const visibleStaffCodes = useMemo(() => new Set(displayedStaff.map((nv) => nv.MaNV)), [displayedStaff]);

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (savingStaff) return;
    if (!maNV.trim() || !hoTen.trim()) {
      showNotice('error', 'Vui lòng nhập đầy đủ mã nhân viên và họ tên.');
      return;
    }
    const cleanCCCD = soCCCD.trim();
    if (cleanCCCD && !/^\d{9,12}$/.test(cleanCCCD)) {
      showNotice('error', 'Số CCCD phải gồm 9 đến 12 chữ số.');
      return;
    }
    setSavingStaff(true);
    try {
      const res = await createStaffApi({
        MaNV: maNV.trim(),
        HoTen: hoTen.trim(),
        NgaySinh: ngaySinh,
        SoCCCD: cleanCCCD,
        SDT: sdt.trim(),
        DiaChi: diaChi.trim(),
        ChucVu: chucVu,
        SoTKNH: soTKNH.trim(),
        NgayBatDau: ngayBatDau,
        TenTK: showAccountFields ? tenTK.trim() : '',
        HopDongLaoDong: hopDong.trim(),
      });
      showNotice('success', res.message || 'Thêm nhân viên thành công.');
      setMaNV('');
      setHoTen('');
      setSoCCCD('');
      setSdt('');
      setSoTKNH('');
      setTenTK('');
      setShowCreateModal(false);
      await loadAll();
    } catch (err) {
      showNotice('error', 'Lỗi thêm nhân viên: ' + err.message);
    } finally {
      setSavingStaff(false);
    }
  };

  const handleAssignShiftForActiveStaff = async (e) => {
    e.preventDefault();
    if (!activeStaff || assigningShift) return;
    if (!shiftTenCa.trim()) {
      showNotice('error', 'Vui lòng nhập tên ca làm việc.');
      return;
    }
    setAssigningShift(true);
    try {
      const res = await assignShiftApi({
        MaNV: activeStaff.MaNV,
        TenCa: shiftTenCa.trim(),
        TienKetDauCa: Math.max(0, Number(shiftTienKet) || 0),
        DoanhThuTienMatThucTe: Math.max(0, Number(shiftDoanhThu) || 0),
      });
      showNotice('success', res.message || `Đã phân ca cho ${activeStaff.HoTen}.`);
      setShiftDoanhThu('0');
      await loadAll();
    } catch (err) {
      showNotice('error', 'Lỗi phân ca: ' + err.message);
    } finally {
      setAssigningShift(false);
    }
  };

  useEffect(() => {
    if (normalizedStaff.length === 0) return;
    setSchedMaNV((prev) => prev || normalizedStaff[0].MaNV);
    setSwapTargetMaNV((prev) => prev || normalizedStaff[Math.min(1, normalizedStaff.length - 1)].MaNV);
    if (weeklySchedule.length === 0) {
      const seed = [];
      normalizedStaff.forEach((nv, sIdx) => {
        WEEK_DAYS.forEach((day, dIdx) => {
          if ((sIdx + dIdx) % 7 === 6) return;
          const slotId = (sIdx + dIdx) % 2 === 0 ? 'S1' : 'S2';
          seed.push({
            id: `${nv.MaNV}-${day.id}-${slotId}`,
            MaNV: nv.MaNV,
            dayId: day.id,
            slotId,
            attendance: dIdx <= 1 ? 'Đúng giờ' : 'Đã xếp ca',
          });
        });
      });
      setWeeklySchedule(seed);
      try {
        localStorage.setItem(WEEKLY_SCHEDULE_KEY, JSON.stringify(seed));
      } catch {}
    }
  }, [normalizedStaff, weeklySchedule.length]);

  const persistWeeklySchedule = (nextList) => {
    setWeeklySchedule(nextList);
    try {
      localStorage.setItem(WEEKLY_SCHEDULE_KEY, JSON.stringify(nextList));
    } catch {}
  };

  const handleAssignWeeklyShift = async (e) => {
    e.preventDefault();
    if (!schedMaNV) return;
    const emp = normalizedStaff.find((x) => x.MaNV === schedMaNV);
    const slotMeta = SHIFT_SLOTS.find((s) => s.id === schedSlotId) || SHIFT_SLOTS[0];

    const sameDayEntries = weeklySchedule.filter((x) => x.MaNV === schedMaNV && x.dayId === schedDayId);
    const exactDuplicate = sameDayEntries.find((x) => x.slotId === schedSlotId);
    if (exactDuplicate) {
      showNotice('error', `Phát hiện trùng ca: ${emp?.HoTen || schedMaNV} đã được xếp ${slotMeta.name} (${slotMeta.time}) vào ${schedDayId}!`);
      return;
    }
    if (schedSlotId !== 'OFF' && sameDayEntries.some((x) => x.slotId === 'OFF')) {
      showNotice('error', `${emp?.HoTen || schedMaNV} đang đăng ký Nghỉ phép vào ${schedDayId}, không thể xếp thêm ca.`);
      return;
    }
    if (schedSlotId === 'OFF' && sameDayEntries.length > 0) {
      showNotice('error', `${emp?.HoTen || schedMaNV} đang có ca làm việc vào ${schedDayId}, hãy gỡ ca trước khi đặt Nghỉ phép.`);
      return;
    }

    const newItem = {
      id: `${schedMaNV}-${schedDayId}-${schedSlotId}-${Date.now()}`,
      MaNV: schedMaNV,
      dayId: schedDayId,
      slotId: schedSlotId,
      attendance: schedSlotId === 'OFF' ? 'Nghỉ phép' : 'Đã xếp ca',
    };
    const next = [...weeklySchedule, newItem];
    persistWeeklySchedule(next);

    if (schedSlotId !== 'OFF') {
      assignShiftApi({
        MaNV: schedMaNV,
        TenCa: `${slotMeta.name} (${slotMeta.time})`,
        TienKetDauCa: 500000,
        DoanhThuTienMatThucTe: 0,
      }).catch(() => {});
    }

    const newWeeklyHours = next
      .filter((x) => x.MaNV === schedMaNV)
      .reduce((s, x) => s + (SHIFT_SLOTS.find((sl) => sl.id === x.slotId)?.hours || 0), 0);
    if (newWeeklyHours > 48) {
      showNotice('error', `Cảnh báo vượt định mức: ${emp?.HoTen || schedMaNV} đã đạt ${newWeeklyHours} giờ/tuần (> 48h).`);
    } else {
      showNotice('success', `Đã phân ${slotMeta.name} (${schedDayId}) cho ${emp?.HoTen || schedMaNV}.`);
    }
  };

  const handleUpdateAttendance = (cellId, status) => {
    const next = weeklySchedule.map((item) => (item.id === cellId ? { ...item, attendance: status } : item));
    persistWeeklySchedule(next);
    setSelectedShiftCell((prev) => (prev && prev.id === cellId ? { ...prev, attendance: status } : prev));
    showNotice('success', `Đã cập nhật chấm công: ${status}.`);
  };

  const handleSwapShiftToStaff = (cellItem) => {
    if (!cellItem || !swapTargetMaNV || swapTargetMaNV === cellItem.MaNV) {
      showNotice('error', 'Vui lòng chọn nhân viên khác để đổi ca.');
      return;
    }
    const targetEmp = normalizedStaff.find((x) => x.MaNV === swapTargetMaNV);
    const sourceEmp = normalizedStaff.find((x) => x.MaNV === cellItem.MaNV);
    const conflict = weeklySchedule.some(
      (x) => x.MaNV === swapTargetMaNV && x.dayId === cellItem.dayId && x.slotId === cellItem.slotId
    );
    if (conflict) {
      showNotice('error', `Không thể đổi ca: ${targetEmp?.HoTen || swapTargetMaNV} đã có ca này vào ${cellItem.dayId}.`);
      return;
    }
    const next = weeklySchedule.map((x) =>
      x.id === cellItem.id ? { ...x, MaNV: swapTargetMaNV, attendance: 'Nhận đổi ca' } : x
    );
    persistWeeklySchedule(next);
    const slotMeta = SHIFT_SLOTS.find((s) => s.id === cellItem.slotId);
    const swapRecord = {
      id: `SWAP-${Date.now()}`,
      time: new Date().toLocaleString('vi-VN'),
      text: `${sourceEmp?.HoTen || cellItem.MaNV} → ${targetEmp?.HoTen || swapTargetMaNV} (${cellItem.dayId} · ${slotMeta?.name || cellItem.slotId})`,
    };
    const nextLogs = [swapRecord, ...swapLogs].slice(0, 20);
    setSwapLogs(nextLogs);
    try {
      localStorage.setItem(SHIFT_SWAP_LOG_KEY, JSON.stringify(nextLogs));
    } catch {}
    setSelectedShiftCell(null);
    showNotice('success', `Đã ghi nhận đổi ca: ${swapRecord.text}`);
  };

  const handleRemoveShiftCell = (cellId) => {
    persistWeeklySchedule(weeklySchedule.filter((x) => x.id !== cellId));
    setSelectedShiftCell(null);
  };

  const scheduleAlerts = useMemo(() => {
    const understaffed = [];
    const overLimit = [];
    WEEK_DAYS.forEach((day) => {
      ['S1', 'S2'].forEach((slotId) => {
        const count = weeklySchedule.filter((x) => x.dayId === day.id && x.slotId === slotId).length;
        if (count < 2) {
          const sl = SHIFT_SLOTS.find((s) => s.id === slotId);
          understaffed.push(`${day.label} (${sl?.name}): ${count}/2 NV`);
        }
      });
    });
    normalizedStaff.forEach((nv) => {
      const hours = weeklySchedule
        .filter((x) => x.MaNV === nv.MaNV)
        .reduce((s, x) => s + (SHIFT_SLOTS.find((sl) => sl.id === x.slotId)?.hours || 0), 0);
      if (hours > 48) {
        overLimit.push(`${nv.HoTen}: ${hours}h/tuần`);
      }
    });
    return { understaffed, overLimit };
  }, [weeklySchedule, normalizedStaff]);

  const syncedActiveStaff = activeStaff
    ? normalizedStaff.find((x) => x.MaNV === activeStaff.MaNV) || activeStaff
    : null;

  const breadcrumbItems = [
    {
      label: 'Tất cả khối bộ phận',
      onClick: () => { setSelectedDeptId(''); setSelectedSubGroupId(''); setStaffSearch(''); },
    },
  ];
  if (activeDept) breadcrumbItems.push({ label: activeDept.title, onClick: () => setSelectedSubGroupId('') });
  if (activeSubGroup) breadcrumbItems.push({ label: activeSubGroup.title });
  else if (isSearchMode) breadcrumbItems.push({ label: `Tìm kiếm: "${staffSearch}"` });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <style>{`
        .st-sidebar-layout { display: flex; flex-direction: column; gap: 14px; }
        .st-filter-drawer { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; padding: 14px 16px; background: #FAFAFA; border: 1px solid #E5E7EB; border-radius: 12px; margin-bottom: 14px; }
        .st-side-item { width: 100%; text-align: left; background: #FFFFFF; border: 1px solid #F3F4F6; border-radius: 8px; padding: 7px 11px; font-size: 12.5px; color: #1F2937; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 4px; transition: all 0.16s ease; }
        .st-side-item:hover { background: #FFF5F5; color: #B71C1C; border-color: #FECACA; transform: translateX(3px); }
        .st-side-item.active { background: #FFF5F5; border-color: #D32F2F; color: #D32F2F; font-weight: 700; }
        .staff-tier-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 14px; }
        .staff-tier-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; padding: 16px 18px; text-align: left; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; gap: 12px; transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.22s ease, border-color 0.22s ease; }
        .staff-tier-card:hover { border-color: #FCA5A5; background: #FFFBFB; transform: translateY(-4px) scale(1.01); box-shadow: 0 12px 24px -10px rgba(211, 47, 47, 0.16); }
        .st-dept-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; border-top: 1px solid #F3F4F6; padding-top: 10px; }
        .st-dept-stat { display: flex; flex-direction: column; gap: 1px; }
        .st-dept-stat b { font-size: 16px; color: #111827; font-weight: 800; }
        .st-dept-stat span { font-size: 11px; color: #6B7280; }
        .st-table-wrap { width: 100%; overflow-x: auto; border: 1px solid #F3F4F6; border-radius: 12px; background: #FFFFFF; }
        .st-table-wrap table { width: 100%; border-collapse: collapse; margin-top: 0; }
        .st-table-wrap th { background: #FAFAFA; color: #6B7280; border-bottom: 1px solid #E5E7EB; padding: 12px 16px; font-size: 12px; font-weight: 700; white-space: nowrap; }
        .st-table-wrap td { padding: 12px 16px; border-bottom: 1px solid #F3F4F6; font-size: 13px; line-height: 1.5; vertical-align: middle; }
        .st-table-wrap tbody tr { transition: background 0.16s ease, box-shadow 0.16s ease; }
        .st-table-wrap tbody tr:hover { background: #FFF8F8; box-shadow: inset 3px 0 0 #D32F2F; }
        .st-table-wrap .badge-ok, .st-table-wrap .badge-warning, .st-table-wrap .badge-danger { white-space: nowrap; }
        .st-perm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; margin-top: 10px; }
        .st-perm-item { display: flex; align-items: center; gap: 8px; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 8px; padding: 9px 12px; font-size: 13px; color: #1F2937; cursor: pointer; }
        .st-perm-item input[type="checkbox"] { width: 15px; height: 15px; accent-color: #D32F2F; }
        .st-timeline { position: relative; padding-left: 20px; border-left: 2px dotted #FCA5A5; display: flex; flex-direction: column; gap: 12px; }
        .st-timeline-item { position: relative; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px; padding: 10px 14px; }
        .st-timeline-dot { position: absolute; left: -26px; top: 14px; width: 10px; height: 10px; border-radius: 50%; background: #D32F2F; border: 2px solid #FFFFFF; }
        .st-sched-form { display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-end; background: #FAFAFA; border: 1px solid #E5E7EB; border-radius: 12px; padding: 12px 14px; }
        .st-sched-field { display: flex; flex-direction: column; gap: 4px; min-width: 155px; }
        .st-sched-field label { margin-bottom: 0; font-size: 12px; font-weight: 700; color: #4B5563; display: block; }
        .st-month-dow { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; margin-bottom: 6px; }
        .st-month-dow div { text-align: center; font-size: 11.5px; font-weight: 700; color: #6B7280; text-transform: uppercase; padding: 4px 0; }
        .st-month-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
        .st-month-cell { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px; padding: 8px; min-height: 92px; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 4px; transition: transform 160ms ease, border-color 160ms ease, box-shadow 160ms ease; }
        .st-month-cell:hover { border-color: #FCA5A5; transform: translateY(-2px); box-shadow: 0 6px 14px rgba(183, 28, 28, 0.08); }
        .st-month-cell.is-other { background: #F9FAFB; opacity: 0.55; }
        .st-month-cell.is-today { border-color: #FCA5A5; background: #FFFDFD; }
        .st-month-cell.is-selected { border: 1.5px solid #D32F2F; background: #FFF5F5; box-shadow: 0 4px 12px rgba(211, 47, 47, 0.12); }
        .st-cal-pill { font-size: 10.5px; font-weight: 700; padding: 2px 6px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; line-height: 1.3; white-space: nowrap; }
        .staff-form-2col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        @media (max-width: 900px) { .st-month-grid, .st-month-dow { min-width: 680px; } }
        @media (max-width: 768px) { .staff-form-2col { grid-template-columns: 1fr; } }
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

      {!isManager ? (
        <div className="card" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderBottom: '1px solid #E5E7EB', paddingBottom: '12px' }}>
            <div>
              <h3 style={{ color: '#D32F2F', margin: 0 }}>Ca làm việc &amp; Thông báo nội bộ WinMart</h3>
              <div style={{ fontSize: '12.5px', color: '#4B5563', marginTop: '3px' }}>
                Nhân viên: <b>{user?.HoTen || user?.TenTK}</b> ({user?.MaNV || '-'}) · Vai trò: <b>{storeRole === 'warehouse' ? 'Nhân viên kho' : 'Thu ngân & Bán hàng'}</b>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-red"
                style={{ padding: '7px 14px', fontSize: '12.5px' }}
                onClick={() => {
                  const action = todayMyAttendance?.status === 'Đang trong ca' ? 'CLOCK_OUT' : 'CLOCK_IN';
                  recordEmployeeClock({ user, action, shiftName: 'Ca làm việc WinMart' });
                  setOpsTick((t) => t + 1);
                  showNotice('success', action === 'CLOCK_IN' ? 'Đã chấm công vào ca thành công!' : 'Đã chấm công kết thúc ca!');
                }}
              >
                {todayMyAttendance?.status === 'Đang trong ca' ? 'Chấm công tan ca' : 'Chấm công vào ca'}
              </button>
            </div>
          </div>

          <div className="st-hr-tabs" role="tablist">
            <button type="button" className={`st-hr-tab ${selfTab === 'MY_SHIFTS' ? 'active' : ''}`} onClick={() => setSelfTab('MY_SHIFTS')}>
              Chấm công &amp; Đổi ca của tôi
            </button>
            <button type="button" className={`st-hr-tab ${selfTab === 'TASKS' ? 'active' : ''}`} onClick={() => setSelfTab('TASKS')}>
              Nhiệm vụ được giao ({openTasksForMe.length})
            </button>
            <button type="button" className={`st-hr-tab ${selfTab === 'NOTICES' ? 'active' : ''}`} onClick={() => setSelfTab('NOTICES')}>
              Thông báo nội bộ ({internalNotices.length})
            </button>
          </div>

          {selfTab === 'MY_SHIFTS' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '14px', alignItems: 'start' }}>
              <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: '#F9FAFB' }}>
                <b style={{ color: '#D32F2F', fontSize: '13.5px', display: 'block', marginBottom: '6px' }}>Lịch sử chấm công cá nhân</b>
                {attendanceLogs.filter((a) => String(a.maNV) === String(user?.MaNV || user?.TenTK)).length === 0 ? (
                  <div style={{ fontSize: '12.5px', color: '#6B7280' }}>Bạn chưa bấm chấm công hôm nay. Bấm "Chấm công vào ca" ở góc trên để ghi nhận giờ vào ca.</div>
                ) : (
                  attendanceLogs
                    .filter((a) => String(a.maNV) === String(user?.MaNV || user?.TenTK))
                    .slice(0, 7)
                    .map((a) => (
                      <div key={a.id} style={{ padding: '6px 0', borderTop: '1px solid #E5E7EB', fontSize: '12.5px', display: 'flex', justifyContent: 'space-between' }}>
                        <span><b>{a.date}</b> · {a.clockInAt ? new Date(a.clockInAt).toLocaleTimeString('vi-VN') : '-'}</span>
                        <span className={a.status === 'Đang trong ca' ? 'badge-ok' : 'badge-warning'}>{a.status}</span>
                      </div>
                    ))
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!reqReason.trim()) return;
                  submitShiftRequest({ user, requestType: reqType, shiftSlot: reqSlot, targetDate: reqDate, reason: reqReason });
                  setReqReason('');
                  setOpsTick((t) => t + 1);
                  showNotice('success', 'Đã gửi yêu cầu đổi ca / nghỉ phép tới Cửa hàng trưởng.');
                }}
                style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '8px' }}
              >
                <b style={{ color: '#D32F2F', fontSize: '13.5px' }}>Gửi yêu cầu đổi ca / Xin nghỉ phép</b>
                <select value={reqType} onChange={(e) => setReqType(e.target.value)} style={{ fontSize: '12.5px', padding: '6px 8px' }}>
                  <option value="Đổi ca làm việc">Đổi ca làm việc</option>
                  <option value="Xin nghỉ phép">Xin nghỉ phép</option>
                  <option value="Điều chỉnh chấm công">Điều chỉnh chấm công</option>
                </select>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input type="date" value={reqDate} onChange={(e) => setReqDate(e.target.value)} style={{ flex: 1, fontSize: '12.5px', padding: '6px 8px' }} />
                  <select value={reqSlot} onChange={(e) => setReqSlot(e.target.value)} style={{ flex: 1, fontSize: '12.5px', padding: '6px 8px' }}>
                    {SHIFT_SLOTS.map((s) => (
                      <option key={s.id} value={`${s.name} (${s.time})`}>{s.name} ({s.time})</option>
                    ))}
                  </select>
                </div>
                <input value={reqReason} onChange={(e) => setReqReason(e.target.value)} required placeholder="Lý do đổi ca / nghỉ phép..." style={{ fontSize: '12.5px', padding: '6px 8px' }} />
                <button type="submit" className="btn-red" style={{ padding: '7px 12px', fontSize: '12.5px' }}>Gửi đề nghị cho Quản lý</button>
              </form>
            </div>
          ) : selfTab === 'TASKS' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 12px', fontSize: '12px', color: '#7F1D1D' }}>
                <b>Chợ nhiệm vụ nội bộ (Task Marketplace):</b> Hệ thống tự phát hiện công việc cần xử lý trong ca. Nhân viên chủ động bấm <b>Nhận nhiệm vụ</b> phù hợp với vị trí/kỹ năng và xác nhận hoàn thành.
              </div>
              {storeTasks.length === 0 ? (
                <div style={{ fontSize: '12.5px', color: '#6B7280', padding: '16px', textAlign: 'center' }}>Chưa có nhiệm vụ nào trên chợ nhiệm vụ.</div>
              ) : (
                storeTasks.map((tk) => {
                  const isUnclaimed = !tk.assigneeName || tk.assigneeName === 'Chưa nhận' || tk.status === 'Chợ nhiệm vụ';
                  return (
                    <div key={tk.id} style={{ border: isUnclaimed ? '1.5px solid #FCA5A5' : '1px solid #E5E7EB', background: isUnclaimed ? '#FFFDFD' : '#FFFFFF', borderRadius: '10px', padding: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <div>
                        <b style={{ color: '#111827', fontSize: '13.5px' }}>#{tk.id} · {tk.title}</b>
                        <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '2px' }}>
                          Khu vực: <b>{tk.area}</b> · Kỹ năng: <b>{tk.skillTag || 'Chung'}</b> · Ưu tiên: <b style={{ color: tk.priority === 'Cao' ? '#DC2626' : '#B45309' }}>{tk.priority}</b> · Người nhận: <b>{tk.assigneeName || 'Chưa nhận'}</b>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <span className={tk.status === 'Hoàn thành' ? 'badge-ok' : isUnclaimed ? 'badge-danger' : 'badge-warning'}>{tk.status}</span>
                        {isUnclaimed ? (
                          <button
                            type="button"
                            className="btn-red"
                            style={{ padding: '5px 10px', fontSize: '12px' }}
                            onClick={() => {
                              claimMarketplaceTask({ taskId: tk.id, actorUser: user });
                              setOpsTick((t) => t + 1);
                              showNotice('success', `Bạn đã tự nhận nhiệm vụ #${tk.id} (${tk.title}).`);
                            }}
                          >
                            Nhận nhiệm vụ
                          </button>
                        ) : tk.status !== 'Hoàn thành' ? (
                          <button
                            type="button"
                            className="btn-red"
                            style={{ padding: '5px 10px', fontSize: '12px' }}
                            onClick={() => {
                              updateStoreTaskStatus({ taskId: tk.id, status: 'Hoàn thành', actorUser: user });
                              setOpsTick((t) => t + 1);
                              showNotice('success', `Đã báo hoàn thành nhiệm vụ #${tk.id}.`);
                            }}
                          >
                            Báo hoàn thành
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {internalNotices.map((n) => {
                const isRead = Array.isArray(n.readBy) && user?.MaNV && n.readBy.includes(String(user.MaNV));
                return (
                  <div key={n.id} style={{ border: isRead ? '1px solid #E5E7EB' : '1px solid #FECACA', background: isRead ? '#FFFFFF' : '#FFF5F5', borderRadius: '10px', padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <b style={{ color: '#D32F2F', fontSize: '13.5px' }}>[{n.category}] {n.title}</b>
                      {!isRead && user?.MaNV && (
                        <button type="button" className="btn-outline" style={{ padding: '3px 9px', fontSize: '11.5px' }} onClick={() => { markInternalNoticeRead(n.id, user.MaNV); setOpsTick((t) => t + 1); }}>
                          Đánh dấu đã xem
                        </button>
                      )}
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#374151', marginTop: '4px' }}>{n.content}</div>
                    <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '4px' }}>{n.author} · {new Date(n.createdAt).toLocaleString('vi-VN')}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
      <div className="st-sidebar-layout">
        <section className="card" style={{ padding: '18px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <div className="wm-pill-tabs" role="tablist" aria-label="Phân mục quản lý nhân sự">
              {[
                { id: 'DIRECTORY', label: 'Hồ sơ', count: normalizedStaff.length },
                { id: 'SCHEDULE', label: 'Lịch ca' },
                { id: 'ATTENDANCE_NOTICES', label: 'Chấm công', count: pendingShiftReqsCount },
                { id: 'PERMISSIONS', label: 'Phân quyền' },
                { id: 'SALES_TOP', label: 'Doanh số' },
                { id: 'ACTIVITY', label: 'Nhật ký', count: activityLogs.length },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={hrSection === item.id}
                  className={`wm-pill-tab ${hrSection === item.id ? 'active' : ''}`}
                  onClick={() => setHrSection(item.id)}
                >
                  {item.label}
                  {typeof item.count === 'number' && <span className="wm-tab-count">{item.count}</span>}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input value={staffSearch} onChange={(e) => { setStaffSearch(e.target.value); setHrSection('DIRECTORY'); }} placeholder="Tìm mã NV, tên, SĐT..." style={{ minWidth: '185px', fontSize: '13px', padding: '7px 10px' }} />
              <button
                type="button"
                className="btn-outline"
                style={{
                  padding: '7px 12px',
                  fontSize: '12.5px',
                  whiteSpace: 'nowrap',
                  borderColor: showStaffFilters || selectedDeptId || selectedSubGroupId ? '#D32F2F' : '#D1D5DB',
                  color: showStaffFilters || selectedDeptId || selectedSubGroupId ? '#D32F2F' : '#374151',
                  background: showStaffFilters || selectedDeptId || selectedSubGroupId ? '#FFF5F5' : '#FFFFFF',
                }}
                onClick={() => setShowStaffFilters((v) => !v)}
              >
                Bộ lọc{(selectedDeptId ? 1 : 0) + (selectedSubGroupId ? 1 : 0) > 0 ? ` (${(selectedDeptId ? 1 : 0) + (selectedSubGroupId ? 1 : 0)})` : ''}
              </button>
              <ActionOverflowMenu
                label="⋯"
                compact
                items={[
                  { label: 'Xuất báo cáo (.CSV)', onClick: handleExportStaffReportCsv },
                  ...(selectedDeptId || selectedSubGroupId
                    ? [{ label: 'Đặt lại bộ lọc', onClick: () => { setSelectedDeptId(''); setSelectedSubGroupId(''); } }]
                    : []),
                ]}
              />
              <button type="button" className="btn-red" style={{ padding: '7px 13px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={() => setShowCreateModal(true)}>+ Thêm nhân viên</button>
            </div>
          </div>

          {showStaffFilters && (
            <div className="st-filter-drawer" aria-label="Bộ lọc bộ phận và ca làm">
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', marginBottom: '6px' }}>Khối bộ phận</div>
                <button type="button" className={`st-side-item ${!selectedDeptId && !selectedSubGroupId && !isSearchMode ? 'active' : ''}`} onClick={() => { setSelectedDeptId(''); setSelectedSubGroupId(''); setStaffSearch(''); setHrSection('DIRECTORY'); }}>
                  <span>Tất cả nhân sự</span>
                  <span style={{ fontSize: '11.5px', color: '#6b7280' }}>{normalizedStaff.length}</span>
                </button>
                {deptGroups.map((d) => (
                  <button key={d.id} type="button" className={`st-side-item ${selectedDeptId === d.id && !selectedSubGroupId ? 'active' : ''}`} onClick={() => { setStaffSearch(''); setHrSection('DIRECTORY'); setSelectedDeptId(selectedDeptId === d.id ? '' : d.id); setSelectedSubGroupId(''); }}>
                    <span>{d.title}</span>
                    <span style={{ fontSize: '11.5px', color: '#6b7280' }}>{d.members.length}</span>
                  </button>
                ))}
              </div>
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', marginBottom: '6px' }}>Trạng thái &amp; Ca làm</div>
                {SUB_GROUPS.map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    className={`st-side-item ${selectedSubGroupId === grp.id ? 'active' : ''}`}
                    onClick={() => {
                      setStaffSearch('');
                      setHrSection('DIRECTORY');
                      setSelectedSubGroupId(selectedSubGroupId === grp.id ? '' : grp.id);
                    }}
                  >
                    <span>{grp.title}</span>
                    <span style={{ fontSize: '11px', color: '#6b7280' }}>
                      {normalizedStaff.filter((nv) => (!activeDept || nv.DeptId === activeDept.id) && matchesSubGroup(nv, grp.id)).length}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {hrSection === 'ATTENDANCE_NOTICES' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <SectionHeader
                title="Chấm công trong ngày, Phê duyệt đổi ca & Thông báo nội bộ"
                description="Kiểm soát nhân viên vào/ra ca, phê duyệt đề nghị đổi ca/nghỉ phép và phát thông báo vận hành toàn cửa hàng"
                badge={`${attendanceLogs.length} lượt chấm công`}
              />

              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: '14px', alignItems: 'start' }}>
                <div style={{ border: '1px solid #E5E7EB', borderRadius: '10px', padding: '12px', background: '#FFFFFF' }}>
                  <b style={{ color: '#D32F2F', fontSize: '13.5px', display: 'block', marginBottom: '8px' }}>
                    Đề nghị đổi ca / Nghỉ phép từ nhân viên ({shiftRequests.length})
                  </b>
                  {shiftRequests.length === 0 ? (
                    <div style={{ fontSize: '12.5px', color: '#6B7280' }}>Chưa có yêu cầu đổi ca hoặc xin nghỉ nào.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto' }}>
                      {shiftRequests.map((rq) => (
                        <div key={rq.id} style={{ border: '1px solid #F3F4F6', borderRadius: '8px', padding: '9px 11px', fontSize: '12.5px', background: '#FAFAFA' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                            <b>{rq.hoTen} ({rq.maNV}) · {rq.requestType}</b>
                            <span style={{ fontWeight: 700, color: rq.status === 'Đã duyệt' ? '#15803D' : rq.status === 'Từ chối' ? '#B91C1C' : '#B45309' }}>
                              {rq.status}
                            </span>
                          </div>
                          <div style={{ color: '#4B5563' }}>Ngày: <b>{rq.targetDate}</b> · Khung: <b>{rq.shiftSlot}</b></div>
                          <div style={{ color: '#374151', marginTop: '3px' }}>Lý do: {rq.reason}</div>
                          {String(rq.status || '').includes('Chờ') && (
                            <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                              <button
                                type="button"
                                className="btn-red"
                                style={{ padding: '4px 10px', fontSize: '11.5px' }}
                                onClick={() => {
                                  resolveShiftRequest({ requestId: rq.id, approved: true, managerUser: user });
                                  setOpsTick((t) => t + 1);
                                  showNotice('success', `Đã phê duyệt yêu cầu #${rq.id} của ${rq.hoTen}.`);
                                }}
                              >
                                Phê duyệt
                              </button>
                              <button
                                type="button"
                                className="btn-outline"
                                style={{ padding: '4px 10px', fontSize: '11.5px' }}
                                onClick={() => {
                                  resolveShiftRequest({ requestId: rq.id, approved: false, managerUser: user });
                                  setOpsTick((t) => t + 1);
                                  showNotice('success', `Đã từ chối yêu cầu #${rq.id}.`);
                                }}
                              >
                                Từ chối
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!noticeTitle.trim() || !noticeContent.trim()) return;
                    publishInternalNotice({
                      category: noticeCat,
                      title: noticeTitle,
                      content: noticeContent,
                      managerUser: user,
                    });
                    setNoticeTitle('');
                    setNoticeContent('');
                    setOpsTick((t) => t + 1);
                    showNotice('success', 'Đã đăng thông báo nội bộ đến toàn thể nhân viên WinMart.');
                  }}
                  style={{ border: '1px solid #FECACA', borderRadius: '10px', padding: '12px', background: '#FFF5F5', display: 'flex', flexDirection: 'column', gap: '8px' }}
                >
                  <b style={{ color: '#B71C1C', fontSize: '13.5px' }}>Phát thông báo nội bộ cửa hàng</b>
                  <select value={noticeCat} onChange={(e) => setNoticeCat(e.target.value)} style={{ fontSize: '12.5px', padding: '6px 8px' }}>
                    <option value="Vận hành">Vận hành</option>
                    <option value="Công việc">Công việc</option>
                    <option value="Khuyến mãi">Khuyến mãi</option>
                    <option value="Nhân sự">Nhân sự</option>
                  </select>
                  <input value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} required placeholder="Tiêu đề thông báo / nhiệm vụ..." style={{ fontSize: '12.5px', padding: '6px 8px' }} />
                  <textarea rows={2} value={noticeContent} onChange={(e) => setNoticeContent(e.target.value)} required placeholder="Nội dung chỉ đạo chi tiết cho ca làm việc..." style={{ fontSize: '12.5px', padding: '6px 8px' }} />
                  <button type="submit" className="btn-red" style={{ padding: '7px 12px', fontSize: '12.5px' }}>Đăng thông báo nội bộ</button>
                </form>
              </div>

              <div className="st-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ngày</th>
                      <th>Mã NV</th>
                      <th>Họ tên</th>
                      <th>Chức vụ</th>
                      <th>Giờ vào ca</th>
                      <th>Giờ tan ca</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(attendanceLogs.filter((att) => !activeDept && !activeSubGroup && !isSearchMode ? true : visibleStaffCodes.has(String(att.maNV)))).length === 0 ? (
                      <tr><td colSpan={7} style={{ textAlign: 'center', color: '#6B7280' }}>Chưa có lượt chấm công vào/ra ca nào phù hợp bộ lọc.</td></tr>
                    ) : (
                      attendanceLogs
                        .filter((att) => (!activeDept && !activeSubGroup && !isSearchMode) || visibleStaffCodes.has(String(att.maNV)))
                        .map((att) => (
                        <tr key={att.id}>
                          <td>{att.date}</td>
                          <td><b>{att.maNV}</b></td>
                          <td>{att.hoTen}</td>
                          <td>{att.chucVu}</td>
                          <td>{att.clockInAt ? new Date(att.clockInAt).toLocaleTimeString('vi-VN') : '-'}</td>
                          <td>{att.clockOutAt ? new Date(att.clockOutAt).toLocaleTimeString('vi-VN') : '-'}</td>
                          <td><span className={att.status === 'Đang trong ca' ? 'badge-ok' : 'badge-warning'}>{att.status}</span></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : hrSection === 'SCHEDULE' ? (() => {
            const schedStaffList = schedDeptFilter === 'ALL'
              ? normalizedStaff
              : normalizedStaff.filter((nv) => nv.DeptId === schedDeptFilter);
            const schedMaSet = new Set(schedStaffList.map((nv) => nv.MaNV));
            const filteredWeekly = weeklySchedule.filter((x) => schedMaSet.has(x.MaNV));

            const calYear = schedMonthDate.getFullYear();
            const calMonth = schedMonthDate.getMonth();
            const firstOfMonth = new Date(calYear, calMonth, 1);
            const startDow = (firstOfMonth.getDay() + 6) % 7; // Mon=0 .. Sun=6
            const gridStart = new Date(calYear, calMonth, 1 - startDow);
            const calCells = Array.from({ length: 42 }, (_, idx) => {
              const d = new Date(gridStart);
              d.setDate(gridStart.getDate() + idx);
              const iso = toLocalIsoDate(d);
              const dowIdx = (d.getDay() + 6) % 7;
              const dayId = WEEK_DAYS[dowIdx]?.id || 'T2';
              const dayEntries = filteredWeekly.filter((x) => x.dayId === dayId);
              return {
                iso,
                dayNum: d.getDate(),
                inMonth: d.getMonth() === calMonth,
                isToday: iso === toLocalIsoDate(),
                dayId,
                dayLabel: WEEK_DAYS[dowIdx]?.label || 'Thứ 2',
                s1: dayEntries.filter((x) => x.slotId === 'S1'),
                s2: dayEntries.filter((x) => x.slotId === 'S2'),
                s3: dayEntries.filter((x) => x.slotId === 'S3'),
                off: dayEntries.filter((x) => x.slotId === 'OFF'),
              };
            });
            const selectedCellInfo = calCells.find((c) => c.iso === selectedCalDate) || calCells.find((c) => c.isToday) || calCells[startDow];

            return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <SectionHeader
                  title="Lịch làm việc & Phân ca tổng quát"
                  badge={`${filteredWeekly.filter((x) => x.slotId !== 'OFF').length} ca / tuần · ${schedStaffList.length} NV`}
                />
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <div className="wm-pill-tabs" role="tablist" aria-label="Chế độ lịch làm việc">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scheduleViewMode === 'MONTH'}
                      className={`wm-pill-tab ${scheduleViewMode === 'MONTH' ? 'active' : ''}`}
                      onClick={() => setScheduleViewMode('MONTH')}
                    >
                      Lịch tổng quát tháng
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scheduleViewMode === 'WEEK'}
                      className={`wm-pill-tab ${scheduleViewMode === 'WEEK' ? 'active' : ''}`}
                      onClick={() => setScheduleViewMode('WEEK')}
                    >
                      Bảng phân ca tuần
                    </button>
                  </div>
                  <select
                    aria-label="Lọc lịch theo bộ phận"
                    value={schedDeptFilter}
                    onChange={(e) => setSchedDeptFilter(e.target.value)}
                    style={{ fontSize: '12.5px', padding: '7px 10px', borderRadius: '8px' }}
                  >
                    <option value="ALL">Toàn cửa hàng ({normalizedStaff.length} NV)</option>
                    {deptGroups.map((d) => (
                      <option key={d.id} value={d.id}>{d.title} ({d.members.length})</option>
                    ))}
                  </select>
                </div>
              </div>

              {(scheduleAlerts.understaffed.length > 0 || scheduleAlerts.overLimit.length > 0) && (
                <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '10px', padding: '10px 14px', fontSize: '12.5px', color: '#92400E', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {scheduleAlerts.understaffed.length > 0 && (
                    <div>
                      <b>Cảnh báo ca thiếu nhân viên (&lt;2 người):</b> {scheduleAlerts.understaffed.slice(0, 5).join(' · ')}
                      {scheduleAlerts.understaffed.length > 5 ? ` (+${scheduleAlerts.understaffed.length - 5} ca khác)` : ''}
                    </div>
                  )}
                  {scheduleAlerts.overLimit.length > 0 && (
                    <div style={{ color: '#B91C1C' }}>
                      <b>Cảnh báo vượt giới hạn 48 giờ/tuần:</b> {scheduleAlerts.overLimit.join(', ')}
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleAssignWeeklyShift} className="st-sched-form">
                <div className="st-sched-field" style={{ flex: '1 1 220px' }}>
                  <label htmlFor="sched-staff">Nhân viên</label>
                  <select id="sched-staff" value={schedMaNV} onChange={(e) => setSchedMaNV(e.target.value)} style={{ width: '100%', fontSize: '13px' }}>
                    {normalizedStaff.map((nv) => (
                      <option key={nv.MaNV} value={nv.MaNV}>{nv.HoTen} ({nv.RoleGroup})</option>
                    ))}
                  </select>
                </div>
                <div className="st-sched-field" style={{ flex: '0 1 150px' }}>
                  <label htmlFor="sched-day">Ngày trong tuần</label>
                  <select id="sched-day" value={schedDayId} onChange={(e) => setSchedDayId(e.target.value)} style={{ width: '100%', fontSize: '13px' }}>
                    {WEEK_DAYS.map((d) => (
                      <option key={d.id} value={d.id}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div className="st-sched-field" style={{ flex: '0 1 210px' }}>
                  <label htmlFor="sched-slot">Khung ca</label>
                  <select id="sched-slot" value={schedSlotId} onChange={(e) => setSchedSlotId(e.target.value)} style={{ width: '100%', fontSize: '13px' }}>
                    {SHIFT_SLOTS.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.time})</option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="btn-red" style={{ padding: '8px 16px', fontSize: '13px', whiteSpace: 'nowrap' }}>
                  + Đăng ký / Gán ca
                </button>
              </form>

              {scheduleViewMode === 'MONTH' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '12px 14px' }}>
                    <div>
                      <b style={{ fontSize: '15px', color: '#111827' }}>Lịch phân ca tháng {calMonth + 1}/{calYear}</b>
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '11.5px', color: '#6B7280', marginTop: '2px' }}>
                        <span style={{ color: '#B91C1C', fontWeight: 700 }}>● Sáng (06–14h)</span>
                        <span style={{ color: '#C2410C', fontWeight: 700 }}>● Chiều (14–22h)</span>
                        <span style={{ color: '#1D4ED8', fontWeight: 700 }}>● Đêm (22–06h)</span>
                        <span>· Bấm vào từng ngày để xem &amp; điều phối nhân sự</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" className="btn-outline" style={{ padding: '5px 10px', fontSize: '12px' }} onClick={() => setSchedMonthDate(new Date(calYear, calMonth - 1, 1))}>← Tháng trước</button>
                      <button type="button" className="btn-outline" style={{ padding: '5px 10px', fontSize: '12px' }} onClick={() => { const t = new Date(); t.setDate(1); setSchedMonthDate(t); setSelectedCalDate(toLocalIsoDate()); }}>Hôm nay</button>
                      <button type="button" className="btn-outline" style={{ padding: '5px 10px', fontSize: '12px' }} onClick={() => setSchedMonthDate(new Date(calYear, calMonth + 1, 1))}>Tháng sau →</button>
                    </div>
                  </div>

                  <div style={{ overflowX: 'auto', paddingBottom: '4px' }}>
                    <div className="st-month-dow">
                      {WEEK_DAYS.map((d) => <div key={d.id}>{d.label}</div>)}
                    </div>
                    <div className="st-month-grid">
                      {calCells.map((c) => {
                        const isSel = selectedCellInfo?.iso === c.iso;
                        return (
                          <button
                            key={c.iso}
                            type="button"
                            onClick={() => {
                              setSelectedCalDate(c.iso);
                              setSchedDayId(c.dayId);
                            }}
                            className={`st-month-cell ${!c.inMonth ? 'is-other' : ''} ${c.isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}`}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                              <b style={{ fontSize: '13px', color: c.isToday ? '#D32F2F' : '#111827' }}>{c.dayNum}</b>
                              {c.isToday && (
                                <span style={{ fontSize: '10px', fontWeight: 800, background: '#FEE2E2', color: '#B91C1C', padding: '1px 6px', borderRadius: '999px' }}>Hôm nay</span>
                              )}
                            </div>
                            <div className="st-cal-pill" style={{ background: c.s1.length < 2 ? '#FEE2E2' : '#FEF2F2', color: '#B91C1C' }}>
                              <span>Sáng</span>
                              <span>{c.s1.length} NV</span>
                            </div>
                            <div className="st-cal-pill" style={{ background: c.s2.length < 2 ? '#FFEDD5' : '#FFF7ED', color: '#C2410C' }}>
                              <span>Chiều</span>
                              <span>{c.s2.length} NV</span>
                            </div>
                            <div className="st-cal-pill" style={{ background: '#EFF6FF', color: '#1D4ED8' }}>
                              <span>Đêm</span>
                              <span>{c.s3.length} NV</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {selectedCellInfo && (
                    <div style={{ background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: '12px', padding: '14px 16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                        <div>
                          <b style={{ fontSize: '14.5px', color: '#D32F2F' }}>
                            Chi tiết trực ca {selectedCellInfo.dayLabel} ({selectedCellInfo.iso.split('-').reverse().join('/')})
                          </b>
                          <div style={{ fontSize: '12px', color: '#6B7280' }}>
                            Tổng nhân sự trực: <b>{selectedCellInfo.s1.length + selectedCellInfo.s2.length + selectedCellInfo.s3.length}</b> lượt ca · Nghỉ phép: <b>{selectedCellInfo.off.length}</b>
                          </div>
                        </div>
                        <button type="button" className="btn-outline" style={{ padding: '5px 11px', fontSize: '12px' }} onClick={() => setScheduleViewMode('WEEK')}>
                          Mở bảng tuần chi tiết →
                        </button>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                        {SHIFT_SLOTS.map((sl) => {
                          const list = sl.id === 'S1' ? selectedCellInfo.s1 : sl.id === 'S2' ? selectedCellInfo.s2 : sl.id === 'S3' ? selectedCellInfo.s3 : selectedCellInfo.off;
                          return (
                            <div key={sl.id} style={{ border: `1px solid ${sl.border}`, background: sl.bg, borderRadius: '10px', padding: '10px 12px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                <b style={{ fontSize: '13px', color: sl.color }}>{sl.name} ({sl.time})</b>
                                <span style={{ fontSize: '11.5px', fontWeight: 800, color: sl.color }}>{list.length} NV</span>
                              </div>
                              {list.length === 0 ? (
                                <div style={{ fontSize: '12px', color: '#6B7280' }}>Chưa phân công nhân viên</div>
                              ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  {list.map((cell) => {
                                    const emp = normalizedStaff.find((nv) => nv.MaNV === cell.MaNV);
                                    return (
                                      <div key={cell.id} style={{ background: '#FFFFFF', borderRadius: '6px', padding: '5px 8px', fontSize: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                                        <span><b>{emp?.HoTen || cell.MaNV}</b> <span style={{ color: '#6B7280' }}>· {emp?.RoleGroup || ''}</span></span>
                                        <span style={{ fontSize: '11px', fontWeight: 700, color: cell.attendance === 'Đúng giờ' ? '#16A34A' : '#6B7280' }}>{cell.attendance}</span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
              <>
              {/* Tổng hợp định biên theo ca x ngày trong tuần */}
              <div className="st-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Định biên ca</th>
                      {WEEK_DAYS.map((d) => <th key={d.id} style={{ textAlign: 'center' }}>{d.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {SHIFT_SLOTS.filter((s) => s.id !== 'OFF').map((sl) => (
                      <tr key={sl.id}>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <b style={{ color: sl.color }}>{sl.name}</b> <span style={{ fontSize: '11.5px', color: '#6B7280' }}>({sl.time})</span>
                        </td>
                        {WEEK_DAYS.map((d) => {
                          const cnt = filteredWeekly.filter((x) => x.dayId === d.id && x.slotId === sl.id).length;
                          return (
                            <td key={d.id} style={{ textAlign: 'center' }}>
                              <span className={cnt < 2 ? 'badge-danger' : 'badge-ok'}>{cnt} NV</span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="st-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Nhân viên</th>
                      <th>Giờ/tuần</th>
                      {WEEK_DAYS.map((d) => (
                        <th key={d.id} style={{ textAlign: 'center', minWidth: '105px' }}>{d.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {schedStaffList.map((nv) => {
                      const empEntries = filteredWeekly.filter((x) => x.MaNV === nv.MaNV);
                      const weekHours = empEntries.reduce((s, x) => s + (SHIFT_SLOTS.find((sl) => sl.id === x.slotId)?.hours || 0), 0);
                      const isOver = weekHours > 48;
                      return (
                        <tr key={nv.MaNV}>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <b>{nv.HoTen}</b>
                            <div style={{ fontSize: '11px', color: '#6B7280' }}>{nv.RoleGroup}</div>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <span className={isOver ? 'badge-danger' : 'badge-ok'}>
                              {weekHours}h / 48h
                            </span>
                          </td>
                          {WEEK_DAYS.map((day) => {
                            const dayCells = empEntries.filter((x) => x.dayId === day.id);
                            return (
                              <td key={day.id} style={{ verticalAlign: 'top', padding: '8px' }}>
                                {dayCells.length === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSchedMaNV(nv.MaNV);
                                      setSchedDayId(day.id);
                                    }}
                                    style={{ width: '100%', padding: '6px 4px', border: '1px dashed #D1D5DB', borderRadius: '6px', background: 'transparent', color: '#9CA3AF', fontSize: '11px', cursor: 'pointer' }}
                                  >
                                    + Gán ca
                                  </button>
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    {dayCells.map((cell) => {
                                      const sl = SHIFT_SLOTS.find((s) => s.id === cell.slotId) || SHIFT_SLOTS[0];
                                      const isSelected = selectedShiftCell?.id === cell.id;
                                      return (
                                        <button
                                          key={cell.id}
                                          type="button"
                                          onClick={() => setSelectedShiftCell(isSelected ? null : cell)}
                                          style={{
                                            textAlign: 'left',
                                            background: sl.bg,
                                            border: `1.5px solid ${isSelected ? '#D32F2F' : sl.border}`,
                                            color: sl.color,
                                            borderRadius: '6px',
                                            padding: '4px 6px',
                                            fontSize: '11px',
                                            cursor: 'pointer',
                                            lineHeight: 1.25,
                                          }}
                                        >
                                          <b style={{ display: 'block' }}>{sl.name}</b>
                                          <span style={{ fontSize: '10px', opacity: 0.9 }}>{sl.time}</span>
                                          <div style={{ fontSize: '10px', fontWeight: 700, marginTop: '2px', color: '#1F2937' }}>{cell.attendance}</div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {selectedShiftCell && (
                <div style={{ background: '#FFF5F5', border: '1px solid #FCA5A5', borderRadius: '10px', padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '12.5px' }}>
                    <b>Thao tác ca ({selectedShiftCell.dayId}):</b>{' '}
                    {normalizedStaff.find((x) => x.MaNV === selectedShiftCell.MaNV)?.HoTen} ·{' '}
                    {SHIFT_SLOTS.find((s) => s.id === selectedShiftCell.slotId)?.name}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {['Đúng giờ', 'Đi muộn', 'Vắng'].map((st) => (
                      <button key={st} type="button" className="btn-outline" style={{ padding: '4px 9px', fontSize: '11.5px' }} onClick={() => handleUpdateAttendance(selectedShiftCell.id, st)}>
                        {st}
                      </button>
                    ))}
                    <select aria-label="Chọn nhân viên đổi ca" value={swapTargetMaNV} onChange={(e) => setSwapTargetMaNV(e.target.value)} style={{ fontSize: '12px', padding: '4px 8px' }}>
                      {normalizedStaff.filter((x) => x.MaNV !== selectedShiftCell.MaNV).map((nv) => (
                        <option key={nv.MaNV} value={nv.MaNV}>Đổi sang: {nv.HoTen}</option>
                      ))}
                    </select>
                    <button type="button" className="btn-red" style={{ padding: '4px 10px', fontSize: '11.5px' }} onClick={() => handleSwapShiftToStaff(selectedShiftCell)}>
                      Xác nhận đổi ca
                    </button>
                    <button type="button" className="btn-outline" style={{ padding: '4px 9px', fontSize: '11.5px', color: '#B91C1C', borderColor: '#FCA5A5' }} onClick={() => handleRemoveShiftCell(selectedShiftCell.id)}>
                      Gỡ ca
                    </button>
                  </div>
                </div>
              )}

              {swapLogs.length > 0 && (
                <div style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '10px 14px', fontSize: '12px' }}>
                  <b style={{ color: '#991B1B', display: 'block', marginBottom: '6px' }}>Lịch sử đổi ca gần đây:</b>
                  {swapLogs.slice(0, 5).map((lg) => (
                    <div key={lg.id} style={{ color: '#374151', padding: '2px 0' }}>• <b>{lg.time}:</b> {lg.text}</div>
                  ))}
                </div>
              )}
              </>
              )}
            </div>
            );
          })() : hrSection === 'PERMISSIONS' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <SectionHeader title="Phân quyền nhân viên theo vai trò" description="Cấu hình checklist quyền thao tác phù hợp cho từng vai trò trong cửa hàng" badge={selectedRoleKey} />

              <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '14px' }}>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <div>
                    <label htmlFor="st-role-select">Chọn vai trò áp dụng</label>
                    <select id="st-role-select" value={selectedRoleKey} onChange={(e) => setSelectedRoleKey(e.target.value)} style={{ display: 'block', minWidth: '240px' }}>
                      <option value="Cửa hàng trưởng">Cửa hàng trưởng (Quản lý)</option>
                      <option value="Thu ngân">Thu ngân (Bán hàng POS)</option>
                      <option value="Nhân viên bán hàng">Nhân viên bán hàng (Tư vấn &amp; POS)</option>
                      <option value="Nhân viên kho">Nhân viên kho &amp; tiếp nhận</option>
                    </select>
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#4B5563' }}>
                    Nhân sự thuộc vai trò này: <b>{normalizedStaff.filter((nv) => nv.RoleGroup === selectedRoleKey).length}</b> người
                  </div>
                </div>

                <div className="st-perm-grid">
                  {PERMISSION_ITEMS.map((perm) => {
                    const checked = Boolean(rolePermsMap[selectedRoleKey]?.[perm.id]);
                    return (
                      <label key={perm.id} className="st-perm-item">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setRolePermsMap((prev) => ({ ...prev, [selectedRoleKey]: { ...(prev[selectedRoleKey] || {}), [perm.id]: !checked } }))}
                        />
                        <span>{perm.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="st-table-wrap">
                <table>
                  <thead>
                    <tr><th>Nhân viên</th><th>Vai trò</th><th>Tài khoản</th><th>Trạng thái</th><th>Thao tác tài khoản</th></tr>
                  </thead>
                  <tbody>
                    {displayedStaff.map((nv) => {
                      const isHidden = Boolean(hiddenAccountMap[nv.MaNV]);
                      return (
                        <tr key={nv.MaNV}>
                          <td><b>{nv.HoTen}</b><div style={{ fontSize: '11.5px', color: '#6B7280' }}>{nv.MaNV} · {nv.SDT || '-'}</div></td>
                          <td>{nv.RoleGroup}</td>
                          <td>{nv.TenTK || <span style={{ color: '#9CA3AF' }}>Chưa cấp TK</span>}</td>
                          <td>{!nv.TenTK ? <span className="badge-warning">Chưa cấp TK</span> : isHidden ? <span className="badge-danger">Đã ẩn tài khoản</span> : <span className="badge-ok">Đang kích hoạt</span>}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {nv.TenTK && (
                              <button type="button" className="btn-outline" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => setHiddenAccountMap((prev) => ({ ...prev, [nv.MaNV]: !isHidden }))}>
                                {isHidden ? 'Kích hoạt lại' : 'Ẩn tài khoản'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : hrSection === 'SALES_TOP' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <SectionHeader
                  title="Doanh thu nhân viên theo tháng & Xét thưởng"
                  description={`Tổng hợp số ca, số hóa đơn, doanh thu, chênh lệch két và đề xuất thưởng KPI tháng ${selectedMonth}`}
                  badge={`${monthlyStaffRows.length} nhân sự`}
                />
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    type="month"
                    aria-label="Chọn tháng xét thưởng"
                    value={selectedMonth}
                    onChange={(e) => handleSelectMonth(e.target.value)}
                    style={{ fontSize: '13px', padding: '5px 8px' }}
                  />
                  <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={handleExportStaffReportCsv}>Xuất báo cáo (.CSV)</button>
                </div>
              </div>

              {loadingMonthly && <div style={{ fontSize: '12.5px', color: '#6B7280' }}>Đang tổng hợp doanh thu tháng {selectedMonth}...</div>}

              <div className="st-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Hạng</th>
                      <th>Nhân viên</th>
                      <th>Chức vụ</th>
                      <th>Số ca</th>
                      <th>Số HĐ</th>
                      <th>Tổng doanh thu</th>
                      <th>Chiết khấu</th>
                      <th>Chênh lệch két</th>
                      <th>KPI (%)</th>
                      <th>Đề xuất mức thưởng</th>
                      <th>Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ background: '#FFF5F5' }}>
                      <td colSpan={3}><b>Tổng cộng tháng {selectedMonth}</b></td>
                      <td><b>{monthlyStaffRows.reduce((s, r) => s + Number(r.SoCaLam || 0), 0)}</b></td>
                      <td><b>{monthlyStaffRows.reduce((s, r) => s + Number(r.SoHoaDon || 0), 0)}</b></td>
                      <td><b style={{ color: '#D32F2F' }}>{monthlyStaffRows.reduce((s, r) => s + Number(r.TongDoanhThu || 0), 0).toLocaleString()}đ</b></td>
                      <td><b>{monthlyStaffRows.reduce((s, r) => s + Number(r.TongChietKhau || 0), 0).toLocaleString()}đ</b></td>
                      <td><b>{monthlyStaffRows.reduce((s, r) => s + Number(r.ChenhLechKet || 0), 0).toLocaleString()}đ</b></td>
                      <td><b>KPI 5tr</b></td>
                      <td colSpan={2}><b style={{ color: '#B71C1C' }}>Tổng thưởng: {monthlyStaffRows.reduce((s, r) => s + Number(r.MucThuongDeXuat || 0), 0).toLocaleString()}đ</b></td>
                    </tr>
                    {monthlyStaffRows.filter((r) => visibleStaffCodes.has(r.MaNV) || !visibleStaffCodes.size).map((row) => (
                      <tr key={row.MaNV}>
                        <td><span className="badge-ok">#{row.ThuHang}</span></td>
                        <td><b>{row.HoTen}</b><div style={{ fontSize: '11.5px', color: '#6B7280' }}>{row.MaNV}</div></td>
                        <td>{row.ChucVu}</td>
                        <td>{Number(row.SoCaLam || 0)}</td>
                        <td><b>{Number(row.SoHoaDon || 0)}</b></td>
                        <td><b style={{ color: '#D32F2F' }}>{Number(row.TongDoanhThu || 0).toLocaleString()}đ</b></td>
                        <td>{Number(row.TongChietKhau || 0).toLocaleString()}đ</td>
                        <td style={{ color: Number(row.ChenhLechKet || 0) < 0 ? '#DC2626' : '#166534', fontWeight: 600 }}>
                          {Number(row.ChenhLechKet || 0) >= 0 ? '+' : ''}{Number(row.ChenhLechKet || 0).toLocaleString()}đ
                        </td>
                        <td><b>{Number(row.KpiPercent || 0)}%</b></td>
                        <td>
                          <b style={{ color: '#B91C1C' }}>{Number(row.MucThuongDeXuat || 0).toLocaleString()}đ</b>
                          <div style={{ fontSize: '11px', color: '#4B5563' }}>{row.XepHangKhenThuong}</div>
                        </td>
                        <td>
                          <button type="button" className="btn-outline" style={{ padding: '4px 8px', fontSize: '12px', whiteSpace: 'nowrap' }} onClick={() => openEmployeeInvoicesDrilldown(row)}>
                            Xem HĐ
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <b style={{ fontSize: '14px', color: '#111827', display: 'block', marginBottom: '8px' }}>Top nhân viên xuất sắc tháng {selectedMonth}</b>
                <div className="staff-tier-grid">
                  {monthlyStaffRows.slice(0, 3).map((top, index) => (
                    <div key={top.MaNV} className="staff-tier-card" style={{ cursor: 'pointer' }} onClick={() => openEmployeeInvoicesDrilldown(top)}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="badge-ok">Hạng #{index + 1}</span>
                        <span style={{ fontSize: '12px', color: '#6B7280' }}>{Number(top.SoHoaDon || 0)} đơn · {Number(top.SoCaLam || 0)} ca</span>
                      </div>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '14.5px', color: '#111827' }}>{top.HoTen}</div>
                        <div style={{ fontSize: '12px', color: '#6B7280' }}>{top.ChucVu} · KPI {Number(top.KpiPercent || 0)}%</div>
                      </div>
                      <div style={{ borderTop: '1px solid #F3F4F6', paddingTop: '8px', fontSize: '13px', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span>Doanh thu: <b style={{ color: '#D32F2F' }}>{Number(top.TongDoanhThu || 0).toLocaleString()}đ</b></span>
                        <span style={{ color: '#166534', fontWeight: 700 }}>+{Number(top.MucThuongDeXuat || 0).toLocaleString()}đ</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : hrSection === 'ACTIVITY' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <SectionHeader title="Nhật ký hoạt động nhân viên" description="Theo dõi lịch sử tạo đơn POS, chốt ca và phiếu nhập/xuất hủy kho" badge={`${activityLogs.length} hoạt động`} />
                <input value={activitySearch} onChange={(e) => setActivitySearch(e.target.value)} placeholder="Tìm theo nhân viên, mã HĐ, phiếu..." style={{ minWidth: '220px', fontSize: '13px', padding: '6px 10px' }} />
              </div>

              {activityLogs.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: '#6B7280', border: '1px dashed #D1D5DB', borderRadius: '10px' }}>Chưa có nhật ký hoạt động nào phù hợp.</div>
              ) : (
                <div className="st-timeline">
                  {activityLogs.slice(0, 20).map((log) => (
                    <div key={log.id} className="st-timeline-item">
                      <span className="st-timeline-dot" aria-hidden="true" />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#D32F2F' }}>{log.module}</span>
                        <span style={{ fontSize: '11.5px', color: '#6B7280' }}>{log.timeLabel}</span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#111827', marginTop: '3px' }}>{log.actor}</div>
                      <div style={{ fontSize: '12.5px', color: '#4B5563', marginTop: '2px' }}>{log.detail}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {(activeDept || activeSubGroup || isSearchMode) && (
                <BreadcrumbBar
                  items={breadcrumbItems}
                  onBack={() => {
                    if (isSearchMode) setStaffSearch('');
                    else if (selectedSubGroupId) setSelectedSubGroupId('');
                    else if (selectedDeptId) setSelectedDeptId('');
                  }}
                />
              )}

              {loading && normalizedStaff.length === 0 ? (
                <div style={{ padding: '24px 12px', textAlign: 'center', color: '#6b7280' }}>Đang tải danh sách nhân sự...</div>
              ) : !activeDept && !activeSubGroup && !isSearchMode ? (
                <div>
                  <SectionHeader title="Cơ cấu bộ phận" badge={`${normalizedStaff.length} nhân sự`} />
                  <div className="staff-tier-grid">
                    {deptGroups.map((d) => (
                      <button key={d.id} type="button" className="staff-tier-card" onClick={() => { setSelectedDeptId(d.id); setSelectedSubGroupId(''); }}>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                            <div style={{ fontWeight: 800, fontSize: '15px', color: '#111827' }}>{d.title}</div>
                            <span style={{ fontSize: '12px', fontWeight: 700, color: '#D32F2F' }}>→</span>
                          </div>
                          <div style={{ fontSize: '12px', color: '#6B7280', lineHeight: 1.4 }}>{d.subtitle}</div>
                        </div>
                        <div className="st-dept-stats">
                          <div className="st-dept-stat">
                            <b>{d.members.length}</b>
                            <span>Nhân sự</span>
                          </div>
                          <div className="st-dept-stat">
                            <b>{d.withAccount}</b>
                            <span>Tài khoản</span>
                          </div>
                          <div className="st-dept-stat">
                            <b>{d.totalShifts}</b>
                            <span>Ca làm</span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <SectionHeader title={activeSubGroup ? `${activeDept ? activeDept.title : 'Tất cả khối'} · ${activeSubGroup.title}` : activeDept ? activeDept.title : 'Kết quả tìm kiếm nhân sự'} description="Bấm vào từng nhân viên để xem hồ sơ chi tiết, quyền truy cập và phân ca" badge={`${displayedStaff.length} nhân viên`} />
                  <div className="st-table-wrap">
                    <table>
                      <thead>
                        <tr><th>Mã NV</th><th>Họ tên</th>{isSearchMode && <th>Bộ phận</th>}<th>Chức vụ</th><th>Tài khoản</th><th>Số ca phụ trách</th><th>Hồ sơ</th></tr>
                      </thead>
                      <tbody>
                        {displayedStaff.length === 0 ? (
                          <tr><td colSpan={isSearchMode ? 7 : 6} style={{ textAlign: 'center', color: '#6b7280' }}>Không có nhân viên nào trong nhóm này.</td></tr>
                        ) : (
                          displayedStaff.map((nv) => (
                            <tr key={nv.MaNV} style={{ cursor: 'pointer' }} onClick={() => { setActiveStaff(nv); setProfileTab('INFO'); }}>
                              <td><b>{nv.MaNV}</b></td>
                              <td><b>{nv.HoTen}</b></td>
                              {isSearchMode && <td style={{ fontSize: '12px', color: '#4b5563' }}>{nv.DeptTitle}</td>}
                              <td>{nv.ChucVu}</td>
                              <td>{nv.TenTK ? <span className="badge-ok">{nv.TenTK}</span> : <span className="badge-warning">Chưa cấp TK</span>}</td>
                              <td><b>{nv.Shifts.length}</b> ca</td>
                              <td onClick={(e) => e.stopPropagation()}>
                                <button type="button" className="btn-outline" style={{ padding: '5px 11px', fontSize: '12px', whiteSpace: 'nowrap' }} onClick={() => { setActiveStaff(nv); setProfileTab('INFO'); }}>Mở hồ sơ</button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
      )}

      {syncedActiveStaff && (
        <DetailModal title={`${syncedActiveStaff.MaNV} — ${syncedActiveStaff.HoTen}`} subtitle={`${syncedActiveStaff.DeptTitle} · ${syncedActiveStaff.ChucVu}`} width="660px" onClose={() => setActiveStaff(null)}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <button type="button" className={profileTab === 'INFO' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 12px', fontSize: '13px' }} onClick={() => setProfileTab('INFO')}>1. Thông tin &amp; hợp đồng</button>
            <button type="button" className={profileTab === 'ACCOUNT' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 12px', fontSize: '13px' }} onClick={() => setProfileTab('ACCOUNT')}>2. Tài khoản &amp; phân quyền</button>
            <button type="button" className={profileTab === 'SHIFTS' ? 'btn-red' : 'btn-outline'} style={{ padding: '6px 12px', fontSize: '13px' }} onClick={() => setProfileTab('SHIFTS')}>3. Lịch sử phân ca ({syncedActiveStaff.Shifts.length})</button>
          </div>

          {profileTab === 'INFO' && (
            <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '14px', fontSize: '14px', lineHeight: 1.8 }}>
              <div>Mã nhân viên: <b>{syncedActiveStaff.MaNV}</b></div>
              <div>Họ và tên: <b>{syncedActiveStaff.HoTen}</b></div>
              <div>Ngày sinh: <b>{formatDateVN(syncedActiveStaff.NgaySinh)}</b></div>
              <div>Số điện thoại: <b>{syncedActiveStaff.SDT || '-'}</b></div>
              <div>Địa chỉ: <b>{syncedActiveStaff.DiaChi || '-'}</b></div>
              <div>Chức vụ: <b>{syncedActiveStaff.ChucVu}</b></div>
              <div>Ngày bắt đầu làm việc: <b>{formatDateVN(syncedActiveStaff.NgayBatDau)}</b></div>
              <div>Hợp đồng lao động: <b>{syncedActiveStaff.HopDongLaoDong || '-'}</b></div>
            </div>
          )}

          {profileTab === 'ACCOUNT' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '14px', fontSize: '14px', lineHeight: 1.8 }}>
                <div>Mã tài khoản (MaTK): <b>{syncedActiveStaff.MaTK || 'Chưa cấp'}</b></div>
                <div>Tên đăng nhập (TenTK): <b>{syncedActiveStaff.TenTK || 'Chưa có tài khoản'}</b></div>
                <div>Trạng thái hiển thị: <b>{!syncedActiveStaff.TenTK ? 'Chưa cấp tài khoản' : hiddenAccountMap[syncedActiveStaff.MaNV] ? 'Đã ẩn tài khoản' : 'Đang kích hoạt'}</b></div>
                {syncedActiveStaff.TenTK && (
                  <button type="button" className="btn-outline" style={{ marginTop: '8px', padding: '5px 11px', fontSize: '12px' }} onClick={() => setHiddenAccountMap((prev) => ({ ...prev, [syncedActiveStaff.MaNV]: !prev[syncedActiveStaff.MaNV] }))}>
                    {hiddenAccountMap[syncedActiveStaff.MaNV] ? 'Hiển thị lại tài khoản' : 'Ẩn tài khoản'}
                  </button>
                )}
              </div>

              <div>
                <b style={{ fontSize: '13px', color: '#111827' }}>Checklist phân quyền ({syncedActiveStaff.RoleGroup})</b>
                <div className="st-perm-grid">
                  {PERMISSION_ITEMS.map((perm) => (
                    <div key={perm.id} className="st-perm-item" style={{ cursor: 'default' }}>
                      <input type="checkbox" readOnly checked={Boolean(rolePermsMap[syncedActiveStaff.RoleGroup]?.[perm.id])} />
                      <span>{perm.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {profileTab === 'SHIFTS' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="st-table-wrap">
                <table>
                  <thead>
                    <tr><th>Mã ca</th><th>Tên ca</th><th>Tiền két đầu ca</th><th>Doanh thu thực tế</th></tr>
                  </thead>
                  <tbody>
                    {syncedActiveStaff.Shifts.length === 0 ? (
                      <tr><td colSpan={4} style={{ textAlign: 'center', color: '#6b7280' }}>Nhân viên này chưa được phân ca nào.</td></tr>
                    ) : (
                      syncedActiveStaff.Shifts.map((ca, idx) => (
                        <tr key={`${pick(ca, 'MaCa', 'maca') ?? 'ca'}-${idx}`}>
                          <td><b>{pick(ca, 'MaCa', 'maca')}</b></td>
                          <td>{pick(ca, 'TenCa', 'tenca')}</td>
                          <td>{Number(pick(ca, 'TienKetDauCa', 'tienketdauca') ?? 0).toLocaleString()}đ</td>
                          <td><b>{Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0).toLocaleString()}đ</b></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <form onSubmit={handleAssignShiftForActiveStaff} style={{ borderTop: '1px solid #e5e7eb', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <h4 style={{ color: '#D32F2F', margin: 0 }}>Phân ca mới cho {syncedActiveStaff.HoTen}</h4>
                <div><label htmlFor="st-direct-tenca">Tên ca làm việc</label><input id="st-direct-tenca" value={shiftTenCa} onChange={(e) => setShiftTenCa(e.target.value)} placeholder="VD: Ca 1 (06:00 - 14:00)" required style={{ width: '100%' }} /></div>
                <div className="staff-form-2col">
                  <div><label htmlFor="st-direct-ket">Tiền két đầu ca (đ)</label><input id="st-direct-ket" type="number" min="0" value={shiftTienKet} onChange={(e) => setShiftTienKet(e.target.value)} required style={{ width: '100%' }} /></div>
                  <div><label htmlFor="st-direct-dt">Doanh thu thực tế (nếu có)</label><input id="st-direct-dt" type="number" min="0" value={shiftDoanhThu} onChange={(e) => setShiftDoanhThu(e.target.value)} style={{ width: '100%' }} /></div>
                </div>
                <button type="submit" className="btn-red" disabled={assigningShift}>{assigningShift ? 'Đang lưu phân ca...' : 'Xác nhận phân ca mới'}</button>
              </form>
            </div>
          )}
        </DetailModal>
      )}

      {showCreateModal && (
        <DetailModal title="Thêm nhân viên & tài khoản mới" width="620px" onClose={() => setShowCreateModal(false)}>
          <form onSubmit={handleAddStaff}>
            <div className="staff-form-2col">
              <div><label htmlFor="st-manv">Mã NV</label><input id="st-manv" value={maNV} onChange={(e) => setMaNV(e.target.value)} placeholder="VD: NV13" required style={{ width: '100%' }} /></div>
              <div><label htmlFor="st-hoten">Họ và tên</label><input id="st-hoten" value={hoTen} onChange={(e) => setHoTen(e.target.value)} placeholder="Họ và tên" required style={{ width: '100%' }} /></div>
              <div><label htmlFor="st-ngaysinh">Ngày sinh</label><input id="st-ngaysinh" type="date" value={ngaySinh} onChange={(e) => setNgaySinh(e.target.value)} required style={{ width: '100%' }} /></div>
              <div><label htmlFor="st-cccd">Số CCCD</label><input id="st-cccd" value={soCCCD} onChange={(e) => setSoCCCD(e.target.value)} placeholder="Số CCCD (12 số)" required style={{ width: '100%' }} /></div>
              <div><label htmlFor="st-sdt">Số điện thoại</label><input id="st-sdt" value={sdt} onChange={(e) => setSdt(e.target.value)} placeholder="Số điện thoại" required style={{ width: '100%' }} /></div>
              <div><label htmlFor="st-diachi">Địa chỉ</label><input id="st-diachi" value={diaChi} onChange={(e) => setDiaChi(e.target.value)} placeholder="Địa chỉ" style={{ width: '100%' }} /></div>
              <div>
                <label htmlFor="st-chucvu">Chức vụ / Khối bộ phận</label>
                <select id="st-chucvu" value={chucVu} onChange={(e) => setChucVu(e.target.value)} style={{ width: '100%' }}>
                  <option value="Nhân viên full-time">Thu ngân (Nhân viên full-time)</option>
                  <option value="Nhân viên part-time">Thu ngân (Nhân viên part-time)</option>
                  <option value="Nhân viên kho">Nhân viên kho &amp; tiếp nhận hàng</option>
                  <option value="Cửa hàng trưởng">Cửa hàng trưởng</option>
                </select>
              </div>
              <div><label htmlFor="st-tknh">Số TK ngân hàng</label><input id="st-tknh" value={soTKNH} onChange={(e) => setSoTKNH(e.target.value)} placeholder="Tùy chọn" style={{ width: '100%' }} /></div>
              <div><label htmlFor="st-ngaybd">Ngày bắt đầu</label><input id="st-ngaybd" type="date" value={ngayBatDau} onChange={(e) => setNgayBatDau(e.target.value)} required style={{ width: '100%' }} /></div>
              <div style={{ display: 'flex', alignItems: 'center', paddingTop: '20px' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: 0 }}>
                  <input type="checkbox" checked={showAccountFields} onChange={(e) => setShowAccountFields(e.target.checked)} style={{ accentColor: '#D32F2F' }} />
                  <span>Cấp tài khoản đăng nhập (bỏ chọn để ẩn)</span>
                </label>
              </div>
              {showAccountFields && (
                <div style={{ gridColumn: '1 / -1' }}><label htmlFor="st-tentk">Tên tài khoản đăng nhập</label><input id="st-tentk" value={tenTK} onChange={(e) => setTenTK(e.target.value)} placeholder="VD: an.nv_pt" style={{ width: '100%' }} /></div>
              )}
              <div style={{ gridColumn: '1 / -1' }}><label htmlFor="st-hopdong">Mã hợp đồng lao động</label><input id="st-hopdong" value={hopDong} onChange={(e) => setHopDong(e.target.value)} style={{ width: '100%' }} /></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowCreateModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={savingStaff}>{savingStaff ? 'Đang lưu...' : 'Lưu nhân viên'}</button>
            </div>
          </form>
        </DetailModal>
      )}

      {drilldownStaff && (
        <DetailModal
          title={`Danh sách hóa đơn tháng ${selectedMonth} — ${drilldownStaff.row?.HoTen || drilldownStaff.row?.MaNV}`}
          subtitle={`Mã NV: ${drilldownStaff.row?.MaNV} · ${drilldownStaff.row?.ChucVu || ''} · Doanh thu: ${Number(drilldownStaff.row?.TongDoanhThu || 0).toLocaleString()}đ`}
          width="760px"
          onClose={() => setDrilldownStaff(null)}
        >
          {drilldownStaff.loading ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#6B7280' }}>Đang tải danh sách hóa đơn của nhân viên...</div>
          ) : drilldownStaff.invoices.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#6B7280' }}>Nhân viên chưa lập hóa đơn nào trong tháng {selectedMonth}.</div>
          ) : (
            <div className="st-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mã HĐ</th>
                    <th>Ngày giờ lập</th>
                    <th>Kênh bán</th>
                    <th>Hình thức TT</th>
                    <th>Giảm giá</th>
                    <th>Thành tiền</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {drilldownStaff.invoices.map((inv, idx) => (
                    <tr key={`${inv.MaHD}-${idx}`}>
                      <td><b>{inv.MaHD}</b></td>
                      <td>{inv.NgayTao ? new Date(inv.NgayTao).toLocaleString('vi-VN') : '-'}</td>
                      <td>{inv.KenhBan || 'Tại quầy'}</td>
                      <td>{inv.HinhThucThanhToan || 'Tiền mặt'}</td>
                      <td>{Number(inv.SoTienGiamGia || 0).toLocaleString()}đ</td>
                      <td><b style={{ color: '#D32F2F' }}>{Number(inv.TongTien || 0).toLocaleString()}đ</b></td>
                      <td><span className="badge-ok">{inv.TrangThai || 'Hoàn tất'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DetailModal>
      )}
    </div>
  );
}