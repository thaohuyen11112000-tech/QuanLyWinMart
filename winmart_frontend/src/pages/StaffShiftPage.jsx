import { useEffect, useMemo, useState } from 'react';
import {
  getStaffApi,
  createStaffApi,
  assignShiftApi,
  getReportSummaryApi,
  getRecentInvoicesApi,
  getWarehouseHistoryApi,
} from '../api';
import { BreadcrumbBar, DetailModal, SectionHeader } from '../components/HierarchyUi.jsx';
import {
  STAFF_DEPARTMENTS,
  classifyStaffDepartment,
  formatDateVN,
  matchesAccentInsensitive,
  normalizeVietnamese,
} from '../utils/winmartHelpers.js';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const escapeCsvCell = (val) => {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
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
    warehouse_edit: false,
    hr_report: false,
  },
};

const resolveRoleGroup = (chucVu) => {
  const n = normalizeVietnamese(chucVu);
  if (n.includes('truong') || n.includes('quan ly')) return 'Cửa hàng trưởng';
  if (n.includes('kho') || n.includes('tiep nhan')) return 'Nhân viên kho';
  return 'Thu ngân';
};

const SUB_GROUPS = [
  { id: 'ALL', title: 'Tất cả nhân sự thuộc khối' },
  { id: 'HAS_ACCOUNT', title: 'Đang hoạt động (Đã cấp tài khoản)' },
  { id: 'NO_ACCOUNT', title: 'Chưa cấp tài khoản' },
  { id: 'SHIFT_1', title: 'Phân theo Ca 1 (06:00–14:00)' },
  { id: 'SHIFT_2', title: 'Phân theo Ca 2 (14:00–22:30)' },
];

export default function StaffShiftPage({ intent }) {
  const [staffList, setStaffList] = useState([]);
  const [shiftList, setShiftList] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [warehouseHistory, setWarehouseHistory] = useState({ imports: [], disposals: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [hrSection, setHrSection] = useState('DIRECTORY'); // DIRECTORY | PERMISSIONS | SALES_TOP | ACTIVITY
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

  const loadAll = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [st, rp, invs, whHist] = await Promise.all([
        getStaffApi(),
        getReportSummaryApi().catch(() => null),
        getRecentInvoicesApi().catch(() => []),
        getWarehouseHistoryApi().catch(() => ({ imports: [], disposals: [] })),
      ]);
      setStaffList(Array.isArray(st) ? st : []);
      setShiftList(Array.isArray(rp?.DanhSachCa) ? rp.DanhSachCa : []);
      setInvoices(Array.isArray(invs) ? invs : []);
      setWarehouseHistory({
        imports: Array.isArray(whHist?.imports) ? whHist.imports : [],
        disposals: Array.isArray(whHist?.disposals) ? whHist.disposals : [],
      });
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
    return staffList.map((nv) => {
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
      const key =
        ma ||
        normalizedStaff.find((nv) => nv.HoTen === ten)?.MaNV ||
        'OTHER';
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
      items.push({
        id: `shift-${maCa}-${idx}`,
        ts: 0,
        timeLabel: maCa || 'Phân ca',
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
      ['BAO CAO DOANH SO NHAN VIEN WINMART'],
      ['Ma NV', 'Nhan vien', 'Chuc vu', 'SL don', 'Doanh thu thuan (VND)', 'Tong doanh thu (VND)', 'Doanh thu ca (VND)'],
      ...staffSalesStats.map((r) => [
        r.MaNV,
        r.HoTen,
        r.ChucVu,
        r.orderCount,
        r.netRevenue,
        r.grossRevenue,
        r.shiftRevenue,
      ]),
    ];
    const csv = '\uFEFF' + rows.map((line) => line.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `winmart-doanh-so-nhan-vien-${new Date().toISOString().slice(0, 10)}.csv`;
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
      return nv.Shifts.some((ca) => normalizeVietnamese(pick(ca, 'TenCa', 'tenca')).includes('ca 1'));
    }
    if (groupId === 'SHIFT_2') {
      return nv.Shifts.some((ca) => normalizeVietnamese(pick(ca, 'TenCa', 'tenca')).includes('ca 2'));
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
    if (!activeSubGroup && !isSearchMode) return [];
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
  }, [normalizedStaff, activeDept, activeSubGroup, isSearchMode, staffSearch]);

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (savingStaff) return;
    if (!maNV.trim() || !hoTen.trim()) {
      alert('Vui lòng nhập đầy đủ mã nhân viên và họ tên.');
      return;
    }
    const cleanCCCD = soCCCD.trim();
    if (cleanCCCD && !/^\d{9,12}$/.test(cleanCCCD)) {
      alert('Số CCCD phải gồm 9 đến 12 chữ số.');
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
      alert(res.message || 'Thêm nhân viên thành công.');
      setMaNV('');
      setHoTen('');
      setSoCCCD('');
      setSdt('');
      setSoTKNH('');
      setTenTK('');
      setShowCreateModal(false);
      await loadAll();
    } catch (err) {
      alert('Lỗi thêm nhân viên: ' + err.message);
    } finally {
      setSavingStaff(false);
    }
  };

  const handleAssignShiftForActiveStaff = async (e) => {
    e.preventDefault();
    if (!activeStaff || assigningShift) return;
    if (!shiftTenCa.trim()) {
      alert('Vui lòng nhập tên ca làm việc.');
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
      alert(res.message || `Đã phân ca cho ${activeStaff.HoTen}.`);
      setShiftDoanhThu('0');
      await loadAll();
    } catch (err) {
      alert('Lỗi phân ca: ' + err.message);
    } finally {
      setAssigningShift(false);
    }
  };

  const syncedActiveStaff = activeStaff
    ? normalizedStaff.find((x) => x.MaNV === activeStaff.MaNV) || activeStaff
    : null;

  const breadcrumbItems = [
    {
      label: 'Tất cả khối bộ phận',
      onClick: () => {
        setSelectedDeptId('');
        setSelectedSubGroupId('');
        setStaffSearch('');
      },
    },
  ];
  if (activeDept) {
    breadcrumbItems.push({
      label: activeDept.title,
      onClick: () => setSelectedSubGroupId(''),
    });
  }
  if (activeSubGroup) {
    breadcrumbItems.push({ label: activeSubGroup.title });
  } else if (isSearchMode) {
    breadcrumbItems.push({ label: `Tìm kiếm: "${staffSearch}"` });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <style>{`
        .st-sidebar-layout {
          display: grid;
          grid-template-columns: 240px minmax(0, 1fr);
          gap: 14px;
          align-items: start;
        }
        .st-side-item {
          width: 100%;
          text-align: left;
          background: transparent;
          border: 1px solid transparent;
          border-radius: 8px;
          padding: 8px 11px;
          font-size: 13px;
          color: #1F2937;
          cursor: pointer;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          margin-bottom: 3px;
        }
        .st-side-item:hover {
          background: #FFF5F5;
          color: #B71C1C;
        }
        .st-side-item.active {
          background: #FFF5F5;
          border-color: #FECACA;
          color: #D32F2F;
          font-weight: 700;
        }
        .staff-tier-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
          gap: 14px;
        }
        .staff-tier-card {
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 10px;
          padding: 16px 18px;
          text-align: left;
          cursor: pointer;
          transition: border-color 0.15s, background-color 0.15s;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 12px;
        }
        .staff-tier-card:hover {
          border-color: #D32F2F;
          background: #FFF5F5;
        }
        .st-quick-chips .wm-query-chip.active {
          background: #FFF5F5;
          border-color: #FECACA;
          color: #D32F2F;
          font-weight: 700;
        }
        .st-quick-chips .wm-query-chip:hover {
          background: #FFF5F5;
          border-color: #FECACA;
          color: #B71C1C;
        }
        .st-table-wrap {
          width: 100%;
          overflow-x: auto;
          border: 1px solid #E5E7EB;
          border-radius: 10px;
          background: #FFFFFF;
        }
        .st-table-wrap table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 0;
        }
        .st-table-wrap th {
          background: #FFF5F5;
          color: #991B1B;
          border-bottom: 1px solid #FECACA;
          padding: 12px 15px;
          font-size: 12.5px;
          font-weight: 700;
          white-space: nowrap;
        }
        .st-table-wrap td {
          padding: 13px 15px;
          border-bottom: 1px solid #F3F4F6;
          font-size: 13px;
          line-height: 1.5;
          vertical-align: middle;
        }
        .st-table-wrap tbody tr:hover {
          background: #FFF5F5;
        }
        .st-table-wrap .badge-ok,
        .st-table-wrap .badge-warning,
        .st-table-wrap .badge-danger {
          white-space: nowrap;
        }
        .st-hr-tabs {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          margin-bottom: 14px;
          padding-bottom: 10px;
          border-bottom: 1px solid #E5E7EB;
        }
        .st-hr-tab {
          background: #F4F6F8;
          color: #1F2937;
          border: 1px solid #E5E7EB;
          border-radius: 999px;
          padding: 6px 14px;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .st-hr-tab:hover:not(.active) {
          background: #FFF5F5;
          border-color: #FECACA;
          color: #B71C1C;
        }
        .st-hr-tab.active {
          background: #D32F2F;
          border-color: #B71C1C;
          color: #FFFFFF;
        }
        .st-perm-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
          gap: 10px;
          margin-top: 10px;
        }
        .st-perm-item {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 8px;
          padding: 9px 12px;
          font-size: 13px;
          color: #1F2937;
          cursor: pointer;
        }
        .st-perm-item input[type="checkbox"] {
          width: 15px;
          height: 15px;
          accent-color: #D32F2F;
        }
        .st-timeline {
          position: relative;
          padding-left: 20px;
          border-left: 2px dotted #FCA5A5;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .st-timeline-item {
          position: relative;
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 10px;
          padding: 10px 14px;
        }
        .st-timeline-dot {
          position: absolute;
          left: -26px;
          top: 14px;
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #D32F2F;
          border: 2px solid #FFFFFF;
        }
        .staff-form-2col {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        @media (max-width: 960px) {
          .st-sidebar-layout {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 768px) {
          .staff-form-2col {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {loadError && (
        <div className="alert-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn-outline" onClick={loadAll}>
            Thử tải lại
          </button>
        </div>
      )}

      <div className="st-sidebar-layout">
        <aside className="card" style={{ padding: '12px' }}>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 700,
              color: '#D32F2F',
              textTransform: 'uppercase',
              padding: '4px 8px 8px 8px',
              borderBottom: '1px solid #e5e7eb',
              marginBottom: '8px',
            }}
          >
            Khối bộ phận
          </div>

          <button
            type="button"
            className={`st-side-item ${!selectedDeptId && !selectedSubGroupId && !isSearchMode ? 'active' : ''}`}
            onClick={() => {
              setSelectedDeptId('');
              setSelectedSubGroupId('');
              setStaffSearch('');
            }}
          >
            <span>Tất cả nhân sự</span>
            <span style={{ fontSize: '11.5px', color: '#6b7280' }}>{normalizedStaff.length}</span>
          </button>

          {deptGroups.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`st-side-item ${selectedDeptId === d.id && !selectedSubGroupId ? 'active' : ''}`}
              onClick={() => {
                setStaffSearch('');
                setSelectedDeptId(selectedDeptId === d.id ? '' : d.id);
                setSelectedSubGroupId('');
              }}
            >
              <span>{d.title}</span>
              <span style={{ fontSize: '11.5px', color: '#6b7280' }}>{d.members.length}</span>
            </button>
          ))}

          <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280', padding: '0 8px 6px 8px' }}>
              Trạng thái &amp; Ca làm
            </div>
            {SUB_GROUPS.map((grp) => (
              <button
                key={grp.id}
                type="button"
                className={`st-side-item ${selectedSubGroupId === grp.id ? 'active' : ''}`}
                style={{ padding: '5px 8px', fontSize: '12px' }}
                onClick={() => {
                  setStaffSearch('');
                  if (!selectedDeptId) setSelectedDeptId('CASHIER_CS');
                  setSelectedSubGroupId(selectedSubGroupId === grp.id ? '' : grp.id);
                }}
              >
                <span>{grp.title}</span>
              </button>
            ))}
          </div>
        </aside>

        <section className="card" style={{ padding: '18px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <h3 style={{ color: '#D32F2F', margin: 0 }}>Quản lý nhân sự &amp; phân ca</h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                value={staffSearch}
                onChange={(e) => {
                  setStaffSearch(e.target.value);
                  setHrSection('DIRECTORY');
                }}
                placeholder="Tìm mã NV, tên, SĐT, tài khoản..."
                style={{ minWidth: '195px', fontSize: '13px', padding: '6px 9px' }}
              />
              <button type="button" className="btn-outline" style={{ padding: '6px 12px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={handleExportStaffReportCsv}>
                Xuất báo cáo (.CSV)
              </button>
              <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12.5px', whiteSpace: 'nowrap' }} onClick={() => setShowCreateModal(true)}>
                + Thêm nhân viên
              </button>
            </div>
          </div>

          <div className="st-hr-tabs" role="tablist" aria-label="Phân mục quản lý nhân sự">
            {[
              { id: 'DIRECTORY', label: 'Hồ sơ & Tài khoản' },
              { id: 'PERMISSIONS', label: 'Phân quyền vai trò' },
              { id: 'SALES_TOP', label: 'Doanh số & Top nhân viên' },
              { id: 'ACTIVITY', label: `Nhật ký hoạt động (${activityLogs.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={hrSection === item.id}
                className={`st-hr-tab ${hrSection === item.id ? 'active' : ''}`}
                onClick={() => setHrSection(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {hrSection === 'PERMISSIONS' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <SectionHeader
                title="Phân quyền nhân viên theo vai trò"
                description="Cấu hình checklist quyền thao tác phù hợp cho từng vai trò trong cửa hàng"
                badge={selectedRoleKey}
              />

              <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '14px' }}>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <div>
                    <label htmlFor="st-role-select">Chọn vai trò áp dụng</label>
                    <select
                      id="st-role-select"
                      value={selectedRoleKey}
                      onChange={(e) => setSelectedRoleKey(e.target.value)}
                      style={{ display: 'block', minWidth: '240px' }}
                    >
                      <option value="Cửa hàng trưởng">Cửa hàng trưởng (Quản lý)</option>
                      <option value="Thu ngân">Thu ngân (Bán hàng POS)</option>
                      <option value="Nhân viên kho">Nhân viên kho &amp; tiếp nhận</option>
                    </select>
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#4B5563' }}>
                    Nhân sự thuộc vai trò này:{' '}
                    <b>{normalizedStaff.filter((nv) => nv.RoleGroup === selectedRoleKey).length}</b> người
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
                          onChange={() =>
                            setRolePermsMap((prev) => ({
                              ...prev,
                              [selectedRoleKey]: {
                                ...(prev[selectedRoleKey] || {}),
                                [perm.id]: !checked,
                              },
                            }))
                          }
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
                    <tr>
                      <th>Nhân viên</th>
                      <th>Vai trò</th>
                      <th>Tài khoản</th>
                      <th>Trạng thái</th>
                      <th>Thao tác tài khoản</th>
                    </tr>
                  </thead>
                  <tbody>
                    {normalizedStaff.map((nv) => {
                      const isHidden = Boolean(hiddenAccountMap[nv.MaNV]);
                      return (
                        <tr key={nv.MaNV}>
                          <td>
                            <b>{nv.HoTen}</b>
                            <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{nv.MaNV} · {nv.SDT || '-'}</div>
                          </td>
                          <td>{nv.RoleGroup}</td>
                          <td>{nv.TenTK || <span style={{ color: '#9CA3AF' }}>Chưa cấp TK</span>}</td>
                          <td>
                            {!nv.TenTK ? (
                              <span className="badge-warning">Chưa cấp TK</span>
                            ) : isHidden ? (
                              <span className="badge-danger">Đã ẩn tài khoản</span>
                            ) : (
                              <span className="badge-ok">Đang kích hoạt</span>
                            )}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {nv.TenTK && (
                              <button
                                type="button"
                                className="btn-outline"
                                style={{ padding: '4px 10px', fontSize: '12px' }}
                                onClick={() =>
                                  setHiddenAccountMap((prev) => ({ ...prev, [nv.MaNV]: !isHidden }))
                                }
                              >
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
                  title="Doanh số bán hàng & Top nhân viên"
                  description="Tổng hợp số đơn hàng, doanh thu thuần và xếp hạng nhân viên từ dữ liệu hóa đơn và phân ca"
                  badge={`${staffSalesStats.length} nhân sự`}
                />
                <button type="button" className="btn-red" style={{ padding: '6px 12px', fontSize: '12.5px' }} onClick={handleExportStaffReportCsv}>
                  Xuất báo cáo (.CSV)
                </button>
              </div>

              <div className="st-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Nhân viên</th>
                      <th>Chức vụ</th>
                      <th>SL đơn</th>
                      <th>Doanh thu thuần</th>
                      <th>Tổng doanh thu</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ background: '#FFF5F5' }}>
                      <td colSpan={2}><b>Tổng cộng</b></td>
                      <td><b>{staffSalesStats.reduce((s, r) => s + r.orderCount, 0)}</b></td>
                      <td><b style={{ color: '#D32F2F' }}>{staffSalesStats.reduce((s, r) => s + r.netRevenue, 0).toLocaleString()}đ</b></td>
                      <td><b style={{ color: '#B71C1C' }}>{staffSalesStats.reduce((s, r) => s + r.grossRevenue, 0).toLocaleString()}đ</b></td>
                    </tr>
                    {staffSalesStats.map((row) => (
                      <tr key={row.MaNV}>
                        <td>
                          <b>{row.HoTen}</b>
                          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{row.MaNV}</div>
                        </td>
                        <td>{row.ChucVu}</td>
                        <td><b>{row.orderCount}</b></td>
                        <td><b style={{ color: '#D32F2F' }}>{row.netRevenue.toLocaleString()}đ</b></td>
                        <td><b>{row.grossRevenue.toLocaleString()}đ</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <b style={{ fontSize: '14px', color: '#111827', display: 'block', marginBottom: '8px' }}>
                  Top nhân viên bán hàng
                </b>
                <div className="staff-tier-grid">
                  {staffSalesStats.slice(0, 3).map((top, index) => (
                    <div key={top.MaNV} className="staff-tier-card" style={{ cursor: 'default' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="badge-ok">Hạng #{index + 1}</span>
                        <span style={{ fontSize: '12px', color: '#6B7280' }}>{top.orderCount} đơn hàng</span>
                      </div>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '14.5px', color: '#111827' }}>{top.HoTen}</div>
                        <div style={{ fontSize: '12px', color: '#6B7280' }}>{top.ChucVu}</div>
                      </div>
                      <div style={{ borderTop: '1px solid #F3F4F6', paddingTop: '8px', fontSize: '13px' }}>
                        Doanh thu: <b style={{ color: '#D32F2F' }}>{top.netRevenue.toLocaleString()}đ</b>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : hrSection === 'ACTIVITY' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <SectionHeader
                  title="Nhật ký hoạt động nhân viên"
                  description="Theo dõi lịch sử tạo đơn POS, chốt ca và phiếu nhập/xuất hủy kho"
                  badge={`${activityLogs.length} hoạt động`}
                />
                <input
                  value={activitySearch}
                  onChange={(e) => setActivitySearch(e.target.value)}
                  placeholder="Tìm theo nhân viên, mã HĐ, phiếu..."
                  style={{ minWidth: '220px', fontSize: '13px', padding: '6px 10px' }}
                />
              </div>

              {activityLogs.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: '#6B7280', border: '1px dashed #D1D5DB', borderRadius: '10px' }}>
                  Chưa có nhật ký hoạt động nào phù hợp.
                </div>
              ) : (
                <div className="st-timeline">
                  {activityLogs.slice(0, 20).map((log) => (
                    <div key={log.id} className="st-timeline-item">
                      <span className="st-timeline-dot" aria-hidden="true" />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#D32F2F' }}>{log.module}</span>
                        <span style={{ fontSize: '11.5px', color: '#6B7280' }}>{log.timeLabel}</span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#111827', marginTop: '3px' }}>
                        {log.actor}
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#4B5563', marginTop: '2px' }}>
                        {log.detail}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>

          <div className="wm-query-chips st-quick-chips" style={{ marginBottom: '12px', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#6b7280', marginRight: '2px' }}>
              Lọc nhanh:
            </span>
            <button
              type="button"
              className={`wm-query-chip ${selectedDeptId === 'CASHIER_CS' && selectedSubGroupId === 'SHIFT_1' ? 'active' : ''}`}
              onClick={() => {
                setStaffSearch('');
                setSelectedDeptId('CASHIER_CS');
                setSelectedSubGroupId('SHIFT_1');
              }}
            >
              Nhân viên Ca 1
            </button>
            <button
              type="button"
              className={`wm-query-chip ${selectedDeptId === 'CASHIER_CS' && selectedSubGroupId === 'SHIFT_2' ? 'active' : ''}`}
              onClick={() => {
                setStaffSearch('');
                setSelectedDeptId('CASHIER_CS');
                setSelectedSubGroupId('SHIFT_2');
              }}
            >
              Nhân viên Ca 2
            </button>
            <button
              type="button"
              className={`wm-query-chip ${selectedSubGroupId === 'NO_ACCOUNT' ? 'active' : ''}`}
              onClick={() => {
                setStaffSearch('');
                setSelectedDeptId('CASHIER_CS');
                setSelectedSubGroupId('NO_ACCOUNT');
              }}
            >
              Chưa cấp tài khoản
            </button>
            <button
              type="button"
              className={`wm-query-chip ${selectedDeptId === 'MANAGEMENT' ? 'active' : ''}`}
              onClick={() => {
                setStaffSearch('');
                setSelectedDeptId('MANAGEMENT');
                setSelectedSubGroupId('');
              }}
            >
              Ban quản lý
            </button>
          </div>

          <BreadcrumbBar
            items={breadcrumbItems}
            onBack={() => {
              if (isSearchMode) setStaffSearch('');
              else if (selectedSubGroupId) setSelectedSubGroupId('');
              else if (selectedDeptId) setSelectedDeptId('');
            }}
          />

          {loading && normalizedStaff.length === 0 ? (
            <div style={{ padding: '24px 12px', textAlign: 'center', color: '#6b7280' }}>
              Đang tải danh sách nhân sự...
            </div>
          ) : !activeDept && !isSearchMode ? (
            <div>
              <SectionHeader
                title="Cơ cấu tổ chức cửa hàng"
                description="Chọn khối bộ phận để xem trạng thái tài khoản và lịch phân ca"
                badge={`${normalizedStaff.length} nhân sự`}
              />
              <div className="staff-tier-grid">
                {deptGroups.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="staff-tier-card"
                    onClick={() => {
                      setSelectedDeptId(d.id);
                      setSelectedSubGroupId('');
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '4px' }}>
                        <div style={{ fontWeight: 700, fontSize: '14.5px', color: '#111827' }}>
                          {d.title}
                        </div>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: '#D32F2F', whiteSpace: 'nowrap' }}>
                          Xem chi tiết
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: '#6b7280', lineHeight: 1.4 }}>{d.subtitle}</div>
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#374151', borderTop: '1px solid #f3f4f6', paddingTop: '8px', lineHeight: 1.65 }}>
                      <div>Tổng nhân sự: <b>{d.members.length}</b> người</div>
                      <div>Đã cấp tài khoản: <b>{d.withAccount}</b> / {d.members.length}</div>
                      <div>Số ca đang phụ trách: <b>{d.totalShifts}</b> ca</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : activeDept && !activeSubGroup && !isSearchMode ? (
            <div>
              <SectionHeader
                title={`Nhóm nhân sự — ${activeDept.title}`}
                description="Chọn trạng thái tài khoản hoặc ca làm việc để xem danh sách nhân viên"
                badge={`${activeDept.members.length} người`}
              />
              <div className="staff-tier-grid">
                {SUB_GROUPS.map((grp) => {
                  const count = activeDept.members.filter((nv) => matchesSubGroup(nv, grp.id)).length;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      className="staff-tier-card"
                      onClick={() => setSelectedSubGroupId(grp.id)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <b style={{ fontSize: '14px', color: '#111827' }}>{grp.title}</b>
                        <span style={{ fontSize: '12px', color: '#D32F2F', fontWeight: 600, whiteSpace: 'nowrap' }}>Xem chi tiết</span>
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#4b5563', borderTop: '1px solid #f3f4f6', paddingTop: '8px' }}>
                        Số nhân viên: <b>{count}</b>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div>
              <SectionHeader
                title={
                  activeSubGroup
                    ? `${activeDept ? activeDept.title : 'Tất cả khối'} · ${activeSubGroup.title}`
                    : 'Kết quả tìm kiếm nhân sự'
                }
                description="Bấm vào từng nhân viên để xem hồ sơ chi tiết, quyền truy cập và phân ca"
                badge={`${displayedStaff.length} nhân viên`}
              />
              <div className="st-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Mã NV</th>
                      <th>Họ tên</th>
                      {isSearchMode && <th>Bộ phận</th>}
                      <th>Chức vụ</th>
                      <th>Tài khoản</th>
                      <th>Số ca phụ trách</th>
                      <th>Hồ sơ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedStaff.length === 0 ? (
                      <tr>
                        <td colSpan={isSearchMode ? 7 : 6} style={{ textAlign: 'center', color: '#6b7280' }}>
                          Không có nhân viên nào trong nhóm này.
                        </td>
                      </tr>
                    ) : (
                      displayedStaff.map((nv) => (
                        <tr
                          key={nv.MaNV}
                          style={{ cursor: 'pointer' }}
                          onClick={() => {
                            setActiveStaff(nv);
                            setProfileTab('INFO');
                          }}
                        >
                          <td><b>{nv.MaNV}</b></td>
                          <td><b>{nv.HoTen}</b></td>
                          {isSearchMode && <td style={{ fontSize: '12px', color: '#4b5563' }}>{nv.DeptTitle}</td>}
                          <td>{nv.ChucVu}</td>
                          <td>
                            {nv.TenTK ? (
                              <span className="badge-ok">{nv.TenTK}</span>
                            ) : (
                              <span className="badge-warning">Chưa cấp TK</span>
                            )}
                          </td>
                          <td><b>{nv.Shifts.length}</b> ca</td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="btn-outline"
                              style={{ padding: '5px 11px', fontSize: '12px', whiteSpace: 'nowrap' }}
                              onClick={() => {
                                setActiveStaff(nv);
                                setProfileTab('INFO');
                              }}
                            >
                              Mở hồ sơ
                            </button>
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

      {syncedActiveStaff && (
        <DetailModal
          title={`${syncedActiveStaff.MaNV} — ${syncedActiveStaff.HoTen}`}
          subtitle={`${syncedActiveStaff.DeptTitle} · ${syncedActiveStaff.ChucVu}`}
          width="660px"
          onClose={() => setActiveStaff(null)}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <button
              type="button"
              className={profileTab === 'INFO' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 12px', fontSize: '13px' }}
              onClick={() => setProfileTab('INFO')}
            >
              1. Thông tin &amp; hợp đồng
            </button>
            <button
              type="button"
              className={profileTab === 'ACCOUNT' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 12px', fontSize: '13px' }}
              onClick={() => setProfileTab('ACCOUNT')}
            >
              2. Tài khoản &amp; phân quyền
            </button>
            <button
              type="button"
              className={profileTab === 'SHIFTS' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 12px', fontSize: '13px' }}
              onClick={() => setProfileTab('SHIFTS')}
            >
              3. Lịch sử phân ca ({syncedActiveStaff.Shifts.length})
            </button>
          </div>

          {profileTab === 'INFO' && (
            <div
              style={{
                background: '#f9fafb',
                border: '1px solid #e5e7eb',
                borderRadius: '8px',
                padding: '14px',
                fontSize: '14px',
                lineHeight: 1.8,
              }}
            >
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
              <div
                style={{
                  background: '#f9fafb',
                  border: '1px solid #e5e7eb',
                  borderRadius: '8px',
                  padding: '14px',
                  fontSize: '14px',
                  lineHeight: 1.8,
                }}
              >
                <div>Mã tài khoản (MaTK): <b>{syncedActiveStaff.MaTK || 'Chưa cấp'}</b></div>
                <div>Tên đăng nhập (TenTK): <b>{syncedActiveStaff.TenTK || 'Chưa có tài khoản'}</b></div>
                <div>
                  Trạng thái hiển thị:{' '}
                  <b>
                    {!syncedActiveStaff.TenTK
                      ? 'Chưa cấp tài khoản'
                      : hiddenAccountMap[syncedActiveStaff.MaNV]
                      ? 'Đã ẩn tài khoản'
                      : 'Đang kích hoạt'}
                  </b>
                </div>
                {syncedActiveStaff.TenTK && (
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ marginTop: '8px', padding: '5px 11px', fontSize: '12px' }}
                    onClick={() =>
                      setHiddenAccountMap((prev) => ({
                        ...prev,
                        [syncedActiveStaff.MaNV]: !prev[syncedActiveStaff.MaNV],
                      }))
                    }
                  >
                    {hiddenAccountMap[syncedActiveStaff.MaNV] ? 'Hiển thị lại tài khoản' : 'Ẩn tài khoản'}
                  </button>
                )}
              </div>

              <div>
                <b style={{ fontSize: '13px', color: '#111827' }}>
                  Checklist phân quyền ({syncedActiveStaff.RoleGroup})
                </b>
                <div className="st-perm-grid">
                  {PERMISSION_ITEMS.map((perm) => (
                    <div key={perm.id} className="st-perm-item" style={{ cursor: 'default' }}>
                      <input
                        type="checkbox"
                        readOnly
                        checked={Boolean(rolePermsMap[syncedActiveStaff.RoleGroup]?.[perm.id])}
                      />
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
                    <tr>
                      <th>Mã ca</th>
                      <th>Tên ca</th>
                      <th>Tiền két đầu ca</th>
                      <th>Doanh thu thực tế</th>
                    </tr>
                  </thead>
                  <tbody>
                    {syncedActiveStaff.Shifts.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', color: '#6b7280' }}>
                          Nhân viên này chưa được phân ca nào.
                        </td>
                      </tr>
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

              <form
                onSubmit={handleAssignShiftForActiveStaff}
                style={{
                  borderTop: '1px solid #e5e7eb',
                  paddingTop: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <h4 style={{ color: '#D32F2F', margin: 0 }}>Phân ca mới cho {syncedActiveStaff.HoTen}</h4>
                <div>
                  <label htmlFor="st-direct-tenca">Tên ca làm việc</label>
                  <input
                    id="st-direct-tenca"
                    value={shiftTenCa}
                    onChange={(e) => setShiftTenCa(e.target.value)}
                    placeholder="VD: Ca 1 (06:00 - 14:00)"
                    required
                    style={{ width: '100%' }}
                  />
                </div>
                <div className="staff-form-2col">
                  <div>
                    <label htmlFor="st-direct-ket">Tiền két đầu ca (đ)</label>
                    <input
                      id="st-direct-ket"
                      type="number"
                      min="0"
                      value={shiftTienKet}
                      onChange={(e) => setShiftTienKet(e.target.value)}
                      required
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="st-direct-dt">Doanh thu thực tế (nếu có)</label>
                    <input
                      id="st-direct-dt"
                      type="number"
                      min="0"
                      value={shiftDoanhThu}
                      onChange={(e) => setShiftDoanhThu(e.target.value)}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>
                <button type="submit" className="btn-red" disabled={assigningShift}>
                  {assigningShift ? 'Đang lưu phân ca...' : 'Xác nhận phân ca mới'}
                </button>
              </form>
            </div>
          )}
        </DetailModal>
      )}

      {showCreateModal && (
        <DetailModal title="Thêm nhân viên & tài khoản mới" width="620px" onClose={() => setShowCreateModal(false)}>
          <form onSubmit={handleAddStaff}>
            <div className="staff-form-2col">
              <div>
                <label htmlFor="st-manv">Mã NV</label>
                <input id="st-manv" value={maNV} onChange={(e) => setMaNV(e.target.value)} placeholder="VD: NV13" required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="st-hoten">Họ và tên</label>
                <input id="st-hoten" value={hoTen} onChange={(e) => setHoTen(e.target.value)} placeholder="Họ và tên" required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="st-ngaysinh">Ngày sinh</label>
                <input id="st-ngaysinh" type="date" value={ngaySinh} onChange={(e) => setNgaySinh(e.target.value)} required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="st-cccd">Số CCCD</label>
                <input id="st-cccd" value={soCCCD} onChange={(e) => setSoCCCD(e.target.value)} placeholder="Số CCCD (12 số)" required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="st-sdt">Số điện thoại</label>
                <input id="st-sdt" value={sdt} onChange={(e) => setSdt(e.target.value)} placeholder="Số điện thoại" required style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="st-diachi">Địa chỉ</label>
                <input id="st-diachi" value={diaChi} onChange={(e) => setDiaChi(e.target.value)} placeholder="Địa chỉ" style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="st-chucvu">Chức vụ / Khối bộ phận</label>
                <select id="st-chucvu" value={chucVu} onChange={(e) => setChucVu(e.target.value)} style={{ width: '100%' }}>
                  <option value="Nhân viên full-time">Thu ngân (Nhân viên full-time)</option>
                  <option value="Nhân viên part-time">Thu ngân (Nhân viên part-time)</option>
                  <option value="Nhân viên kho">Nhân viên kho &amp; tiếp nhận hàng</option>
                  <option value="Cửa hàng trưởng">Cửa hàng trưởng</option>
                </select>
              </div>
              <div>
                <label htmlFor="st-tknh">Số TK ngân hàng</label>
                <input id="st-tknh" value={soTKNH} onChange={(e) => setSoTKNH(e.target.value)} placeholder="Tùy chọn" style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="st-ngaybd">Ngày bắt đầu</label>
                <input id="st-ngaybd" type="date" value={ngayBatDau} onChange={(e) => setNgayBatDau(e.target.value)} required style={{ width: '100%' }} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', paddingTop: '20px' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: 0 }}>
                  <input
                    type="checkbox"
                    checked={showAccountFields}
                    onChange={(e) => setShowAccountFields(e.target.checked)}
                    style={{ accentColor: '#D32F2F' }}
                  />
                  <span>Cấp tài khoản đăng nhập (bỏ chọn để ẩn)</span>
                </label>
              </div>
              {showAccountFields && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="st-tentk">Tên tài khoản đăng nhập</label>
                  <input id="st-tentk" value={tenTK} onChange={(e) => setTenTK(e.target.value)} placeholder="VD: an.nv_pt" style={{ width: '100%' }} />
                </div>
              )}
              <div style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="st-hopdong">Mã hợp đồng lao động</label>
                <input id="st-hopdong" value={hopDong} onChange={(e) => setHopDong(e.target.value)} style={{ width: '100%' }} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
              <button type="button" className="btn-outline" onClick={() => setShowCreateModal(false)}>Hủy</button>
              <button type="submit" className="btn-red" disabled={savingStaff}>
                {savingStaff ? 'Đang lưu...' : 'Lưu nhân viên'}
              </button>
            </div>
          </form>
        </DetailModal>
      )}
    </div>
  );
}