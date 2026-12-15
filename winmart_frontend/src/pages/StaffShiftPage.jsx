import { useEffect, useMemo, useState } from 'react';
import {
  getStaffApi,
  createStaffApi,
  assignShiftApi,
  getReportSummaryApi,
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

const LEVEL2_GROUPS = [
  { id: 'ALL', title: 'Tất cả nhân sự thuộc khối' },
  { id: 'HAS_ACCOUNT', title: 'Đang hoạt động (Đã cấp tài khoản)' },
  { id: 'NO_ACCOUNT', title: 'Chưa cấp tài khoản' },
  { id: 'SHIFT_1', title: 'Phân theo Ca 1 (06:00–14:00)' },
  { id: 'SHIFT_2', title: 'Phân theo Ca 2 (14:00–22:30)' },
];

export default function StaffShiftPage({ intent }) {
  const [staffList, setStaffList] = useState([]);
  const [shiftList, setShiftList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Điều hướng 3 tầng
  const [selectedDeptId, setSelectedDeptId] = useState(''); // Cấp 1
  const [selectedSubGroupId, setSelectedSubGroupId] = useState(''); // Cấp 2
  const [staffSearch, setStaffSearch] = useState('');

  // Hồ sơ chi tiết nhân viên Cấp 3 (3 tab nhỏ bên trong)
  const [activeStaff, setActiveStaff] = useState(null);
  const [profileTab, setProfileTab] = useState('INFO'); // INFO | ACCOUNT | SHIFTS

  // Modal thêm nhân viên mới
  const [showCreateModal, setShowCreateModal] = useState(false);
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

  // Form phân ca trực tiếp trong hồ sơ nhân viên Cấp 3
  const [shiftTenCa, setShiftTenCa] = useState('Ca 1 (06:00 - 14:00) - 14/12/2026');
  const [shiftTienKet, setShiftTienKet] = useState('500000');
  const [shiftDoanhThu, setShiftDoanhThu] = useState('0');
  const [assigningShift, setAssigningShift] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [st, rp] = await Promise.all([
        getStaffApi(),
        getReportSummaryApi().catch(() => null),
      ]);
      setStaffList(Array.isArray(st) ? st : []);
      setShiftList(Array.isArray(rp?.DanhSachCa) ? rp.DanhSachCa : []);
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
        Shifts: staffShifts,
      };
    });
  }, [staffList, shiftsByMaNV]);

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

  // Dữ liệu Cấp 1 (Khối chức vụ / Bộ phận)
  const level1Depts = useMemo(() => {
    return STAFF_DEPARTMENTS.map((d) => {
      const members = normalizedStaff.filter((nv) => nv.DeptId === d.id);
      const withAccount = members.filter((nv) => Boolean(nv.TenTK)).length;
      const totalShifts = members.reduce((s, nv) => s + nv.Shifts.length, 0);
      return { ...d, members, withAccount, totalShifts };
    });
  }, [normalizedStaff]);

  const activeDept = level1Depts.find((d) => d.id === selectedDeptId) || null;
  const activeSubGroup = LEVEL2_GROUPS.find((g) => g.id === selectedSubGroupId) || null;
  const isSearchMode = Boolean(staffSearch.trim());

  // Danh sách nhân viên sau khi chọn Cấp 2 hoặc Tìm kiếm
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
      alert('Vui lòng nhập đầy đủ mã nhân viên và họ tên!');
      return;
    }
    setSavingStaff(true);
    try {
      const res = await createStaffApi({
        MaNV: maNV.trim(),
        HoTen: hoTen.trim(),
        NgaySinh: ngaySinh,
        SoCCCD: soCCCD.trim(),
        SDT: sdt.trim(),
        DiaChi: diaChi.trim(),
        ChucVu: chucVu,
        SoTKNH: soTKNH.trim(),
        NgayBatDau: ngayBatDau,
        TenTK: tenTK.trim(),
        HopDongLaoDong: hopDong.trim(),
      });
      alert(res.message || 'Thêm nhân viên thành công!');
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
      alert('Vui lòng nhập tên ca làm việc!');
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
      alert(res.message || `Đã phân ca cho ${activeStaff.HoTen}!`);
      setShiftDoanhThu('0');
      await loadAll();
    } catch (err) {
      alert('Lỗi phân ca: ' + err.message);
    } finally {
      setAssigningShift(false);
    }
  };

  // Đồng bộ activeStaff khi danh sách ca cập nhật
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <style>{`
        .staff-tier-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
          gap: 12px;
        }
        .staff-tier-card {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 10px;
          padding: 16px;
          text-align: left;
          cursor: pointer;
          transition: border-color 0.15s, box-shadow 0.15s;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 10px;
        }
        .staff-tier-card:hover {
          border-color: #D32F2F;
          box-shadow: 0 4px 12px rgba(211, 47, 47, 0.1);
        }
        .staff-form-2col {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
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

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <h3 style={{ color: '#D32F2F' }}>QUẢN LÝ NHÂN SỰ &amp; PHÂN CA</h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              value={staffSearch}
              onChange={(e) => setStaffSearch(e.target.value)}
              placeholder="Tìm mã NV, tên, SĐT, tài khoản..."
              style={{ minWidth: '210px' }}
            />
            <button type="button" className="btn-red" onClick={() => setShowCreateModal(true)}>
              + Thêm nhân viên mới
            </button>
          </div>
        </div>

        <div className="wm-query-chips" style={{ marginBottom: '10px', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280', marginRight: '2px' }}>
            Truy vấn nhanh:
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
            Ban Quản Lý
          </button>
        </div>

        <BreadcrumbBar
          items={breadcrumbItems}
          onBack={() => {
            if (isSearchMode) {
              setStaffSearch('');
            } else if (selectedSubGroupId) {
              setSelectedSubGroupId('');
            } else if (selectedDeptId) {
              setSelectedDeptId('');
            }
          }}
        />

        {loading && normalizedStaff.length === 0 ? (
          <div style={{ padding: '24px 12px', textAlign: 'center', color: '#6B7280' }}>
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
              {level1Depts.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className="staff-tier-card"
                  style={{ borderTop: `4px solid ${d.accent}` }}
                  onClick={() => {
                    setSelectedDeptId(d.id);
                    setSelectedSubGroupId('');
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <span style={{ fontSize: '24px' }}>{d.icon}</span>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: d.accent }}>Mở bộ phận →</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '15.5px', color: '#111827', marginBottom: '4px' }}>
                      {d.title}
                    </div>
                    <div style={{ fontSize: '12px', color: '#6b7280' }}>{d.subtitle}</div>
                  </div>
                  <div style={{ fontSize: '13px', color: '#4b5563', borderTop: '1px solid #f3f4f6', paddingTop: '8px', lineHeight: 1.7 }}>
                    <div>Tổng nhân sự: <b>{d.members.length}</b> người</div>
                    <div>Đã cấp tài khoản: <b style={{ color: '#15803d' }}>{d.withAccount}</b> / {d.members.length}</div>
                    <div>Số ca đang phụ trách: <b>{d.totalShifts}</b> ca</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : activeDept && !activeSubGroup && !isSearchMode ? (
          <div>
            <SectionHeader
              title={`Nhóm nhân sự thuộc "${activeDept.title}"`}
              description="Chọn trạng thái tài khoản hoặc ca làm việc để xem danh sách nhân viên"
              badge={`${activeDept.members.length} người`}
            />
            <div className="staff-tier-grid">
              {LEVEL2_GROUPS.map((grp) => {
                const count = activeDept.members.filter((nv) => matchesSubGroup(nv, grp.id)).length;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    className="staff-tier-card"
                    onClick={() => setSelectedSubGroupId(grp.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <b style={{ fontSize: '14.5px', color: '#111827' }}>{grp.title}</b>
                      <span style={{ fontSize: '12px', color: '#D32F2F', fontWeight: 700 }}>Xem →</span>
                    </div>
                    <div style={{ fontSize: '13px', color: '#4b5563', borderTop: '1px solid #f3f4f6', paddingTop: '8px' }}>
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
              title={activeSubGroup ? `${activeDept.title} · ${activeSubGroup.title}` : 'Kết quả tìm kiếm nhân sự'}
              description="Bấm vào từng nhân viên để xem hồ sơ chi tiết, quyền truy cập và phân ca"
              badge={`${displayedStaff.length} nhân viên`}
            />
            <div className="table-wrap">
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
                            style={{ padding: '4px 10px', fontSize: '12px' }}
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
      </div>

      {/* CẤP 3 MODAL: HỒ SƠ CHI TIẾT TỪNG NHÂN VIÊN (3 TAB NHỎ BÊN TRONG) */}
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
              1. Thông tin cá nhân &amp; Hợp đồng
            </button>
            <button
              type="button"
              className={profileTab === 'ACCOUNT' ? 'btn-red' : 'btn-outline'}
              style={{ padding: '6px 12px', fontSize: '13px' }}
              onClick={() => setProfileTab('ACCOUNT')}
            >
              2. Tài khoản &amp; Phân quyền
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
                Vai trò truy cập hệ thống:{' '}
                <b>
                  {normalizeVietnamese(syncedActiveStaff.ChucVu).includes('cua hang truong')
                    ? 'Cửa hàng trưởng (Toàn quyền: POS, Kho, Nhân sự, Khuyến mãi & Báo cáo)'
                    : 'Nhân viên (Bán hàng POS & Xem tồn kho / Hạn sử dụng)'}
                </b>
              </div>
            </div>
          )}

          {profileTab === 'SHIFTS' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="table-wrap">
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
                      syncedActiveStaff.Shifts.map((ca) => (
                        <tr key={pick(ca, 'MaCa', 'maca')}>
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
                <h4 style={{ color: '#D32F2F' }}>Phân ca mới trực tiếp cho {syncedActiveStaff.HoTen}</h4>
                <div>
                  <label htmlFor="st-direct-tenca">Tên ca làm việc</label>
                  <input
                    id="st-direct-tenca"
                    value={shiftTenCa}
                    onChange={(e) => setShiftTenCa(e.target.value)}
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

      {/* MODAL THÊM NHÂN VIÊN MỚI */}
      {showCreateModal && (
        <DetailModal title="THÊM NHÂN VIÊN & TÀI KHOẢN MỚI" width="620px" onClose={() => setShowCreateModal(false)}>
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
              <div>
                <label htmlFor="st-tentk">Tên tài khoản (tùy chọn)</label>
                <input id="st-tentk" value={tenTK} onChange={(e) => setTenTK(e.target.value)} placeholder="VD: an.nv_pt" style={{ width: '100%' }} />
              </div>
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
