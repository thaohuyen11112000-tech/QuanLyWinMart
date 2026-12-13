import { useEffect, useState } from 'react';
import {
  getStaffApi,
  createStaffApi,
  assignShiftApi,
  getReportSummaryApi,
} from '../api';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const formatDateVN = (raw) => {
  if (!raw) return '-';
  const s = String(raw).slice(0, 10);
  const parts = s.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return s;
};

export default function StaffShiftPage() {
  const [staffList, setStaffList] = useState([]);
  const [shiftList, setShiftList] = useState([]);
  const [staffSearch, setStaffSearch] = useState('');
  const [loadError, setLoadError] = useState('');

  // Thêm nhân viên
  const [maNV, setMaNV] = useState('');
  const [hoTen, setHoTen] = useState('');
  const [ngaySinh, setNgaySinh] = useState('2004-01-01');
  const [soCCCD, setSoCCCD] = useState('');
  const [sdt, setSdt] = useState('');
  const [diaChi, setDiaChi] = useState('TP. Huế');
  const [chucVu, setChucVu] = useState('Nhân viên part-time');
  const [soTKNH, setSoTKNH] = useState('');
  const [ngayBatDau, setNgayBatDau] = useState('2026-12-01');
  const [tenTK, setTenTK] = useState('');
  const [hopDong, setHopDong] = useState('HDTV-2026-020');
  const [savingStaff, setSavingStaff] = useState(false);

  // Phân công ca
  const [shiftNV, setShiftNV] = useState('');
  const [shiftTenCa, setShiftTenCa] = useState('Ca 1 (06:00 - 14:00) - 14/12/2026');
  const [shiftTienKet, setShiftTienKet] = useState('500000');
  const [shiftDoanhThu, setShiftDoanhThu] = useState('0');
  const [assigningShift, setAssigningShift] = useState(false);

  const loadAll = async () => {
    setLoadError('');
    try {
      const [st, rp] = await Promise.all([
        getStaffApi(),
        getReportSummaryApi().catch(() => null),
      ]);
      const stList = Array.isArray(st) ? st : [];
      setStaffList(stList);
      setShiftList(Array.isArray(rp?.DanhSachCa) ? rp.DanhSachCa : []);
      if (!shiftNV && stList.length > 0) {
        setShiftNV(String(pick(stList[0], 'MaNV', 'manv') ?? ''));
      }
    } catch (err) {
      setLoadError(err.message || 'Không thể tải danh sách nhân sự và ca làm việc.');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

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
      await loadAll();
    } catch (err) {
      alert('Lỗi thêm nhân viên: ' + err.message);
    } finally {
      setSavingStaff(false);
    }
  };

  const handleAssignShift = async (e) => {
    e.preventDefault();
    if (assigningShift) return;
    if (!shiftNV || !shiftTenCa.trim()) {
      alert('Vui lòng chọn nhân viên và nhập tên ca làm việc!');
      return;
    }
    setAssigningShift(true);
    try {
      const res = await assignShiftApi({
        MaNV: shiftNV,
        TenCa: shiftTenCa.trim(),
        TienKetDauCa: Math.max(0, Number(shiftTienKet) || 0),
        DoanhThuTienMatThucTe: Math.max(0, Number(shiftDoanhThu) || 0),
      });
      alert(res.message || 'Phân ca thành công!');
      setShiftDoanhThu('0');
      await loadAll();
    } catch (err) {
      alert('Lỗi phân ca: ' + err.message);
    } finally {
      setAssigningShift(false);
    }
  };

  const filteredStaff = [...staffList]
    .filter((nv) => {
      const q = staffSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        String(pick(nv, 'MaNV', 'manv') ?? '').toLowerCase().includes(q) ||
        String(pick(nv, 'HoTen', 'hoten') ?? '').toLowerCase().includes(q) ||
        String(pick(nv, 'SDT', 'sdt') ?? '').toLowerCase().includes(q) ||
        String(pick(nv, 'ChucVu', 'chucvu') ?? '').toLowerCase().includes(q) ||
        String(pick(nv, 'TenTK', 'tentk') ?? '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) =>
      String(pick(a, 'MaNV', 'manv') ?? '').localeCompare(String(pick(b, 'MaNV', 'manv') ?? ''), 'vi', {
        numeric: true,
      })
    );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <style>{`
        .staff-top-grid {
          display: grid;
          grid-template-columns: 1.4fr 1fr;
          gap: 16px;
          align-items: start;
        }
        .staff-form-2col {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        @media (max-width: 768px) {
          .staff-top-grid,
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

      <div className="staff-top-grid">
        <form onSubmit={handleAddStaff} className="card">
          <h3 style={{ color: '#D32F2F', marginBottom: '12px' }}>THÊM NHÂN VIÊN &amp; TÀI KHOẢN</h3>
          <div className="staff-form-2col">
            <div>
              <label htmlFor="st-manv">Mã NV</label>
              <input
                id="st-manv"
                value={maNV}
                onChange={(e) => setMaNV(e.target.value)}
                placeholder="VD: NV13"
                required
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="st-hoten">Họ và tên</label>
              <input
                id="st-hoten"
                value={hoTen}
                onChange={(e) => setHoTen(e.target.value)}
                placeholder="Họ và tên"
                required
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="st-ngaysinh">Ngày sinh</label>
              <input
                id="st-ngaysinh"
                type="date"
                value={ngaySinh}
                onChange={(e) => setNgaySinh(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="st-cccd">Số CCCD</label>
              <input
                id="st-cccd"
                value={soCCCD}
                onChange={(e) => setSoCCCD(e.target.value)}
                placeholder="Số CCCD (12 số)"
                required
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="st-sdt">Số điện thoại</label>
              <input
                id="st-sdt"
                value={sdt}
                onChange={(e) => setSdt(e.target.value)}
                placeholder="Số điện thoại"
                required
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="st-diachi">Địa chỉ</label>
              <input
                id="st-diachi"
                value={diaChi}
                onChange={(e) => setDiaChi(e.target.value)}
                placeholder="Địa chỉ"
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="st-chucvu">Chức vụ</label>
              <select
                id="st-chucvu"
                value={chucVu}
                onChange={(e) => setChucVu(e.target.value)}
                style={{ width: '100%' }}
              >
                <option value="Nhân viên part-time">Nhân viên part-time</option>
                <option value="Nhân viên full-time">Nhân viên full-time</option>
                <option value="Cửa hàng trưởng">Cửa hàng trưởng</option>
              </select>
            </div>
            <div>
              <label htmlFor="st-tknh">Số TK ngân hàng</label>
              <input
                id="st-tknh"
                value={soTKNH}
                onChange={(e) => setSoTKNH(e.target.value)}
                placeholder="Số TK ngân hàng (tùy chọn)"
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="st-ngaybd">Ngày bắt đầu</label>
              <input
                id="st-ngaybd"
                type="date"
                value={ngayBatDau}
                onChange={(e) => setNgayBatDau(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="st-tentk">Tên tài khoản (tùy chọn)</label>
              <input
                id="st-tentk"
                value={tenTK}
                onChange={(e) => setTenTK(e.target.value)}
                placeholder="VD: an.nv_pt"
                style={{ width: '100%' }}
              />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label htmlFor="st-hopdong">Mã hợp đồng lao động</label>
              <input
                id="st-hopdong"
                value={hopDong}
                onChange={(e) => setHopDong(e.target.value)}
                placeholder="Mã hợp đồng lao động"
                style={{ width: '100%' }}
              />
            </div>
          </div>
          <button type="submit" className="btn-red" style={{ marginTop: '12px' }} disabled={savingStaff}>
            {savingStaff ? 'Đang lưu...' : 'Lưu nhân viên'}
          </button>
        </form>

        <form onSubmit={handleAssignShift} className="card">
          <h3 style={{ color: '#D32F2F', marginBottom: '12px' }}>PHÂN CÔNG CA LÀM VIỆC</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <label htmlFor="sh-nv">Nhân viên</label>
              <select
                id="sh-nv"
                value={shiftNV}
                onChange={(e) => setShiftNV(e.target.value)}
                required
                style={{ width: '100%' }}
              >
                {staffList.map((nv) => {
                  const code = String(pick(nv, 'MaNV', 'manv') ?? '');
                  const name = String(pick(nv, 'HoTen', 'hoten') ?? '');
                  return (
                    <option key={code} value={code}>
                      {code} - {name}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label htmlFor="sh-tenca">Tên ca làm việc</label>
              <input
                id="sh-tenca"
                value={shiftTenCa}
                onChange={(e) => setShiftTenCa(e.target.value)}
                placeholder="VD: Ca 1 (06:00 - 14:00) - 14/12/2026"
                required
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="sh-tienket">Tiền két đầu ca (đ)</label>
              <input
                id="sh-tienket"
                type="number"
                min="0"
                value={shiftTienKet}
                onChange={(e) => setShiftTienKet(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="sh-doanhthu">Doanh thu tiền mặt thực tế (nếu có)</label>
              <input
                id="sh-doanhthu"
                type="number"
                min="0"
                value={shiftDoanhThu}
                onChange={(e) => setShiftDoanhThu(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>
            <button type="submit" className="btn-red" style={{ marginTop: '4px' }} disabled={assigningShift}>
              {assigningShift ? 'Đang phân ca...' : 'Phân công ca'}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <h3 style={{ color: '#D32F2F' }}>DANH SÁCH NHÂN SỰ ({filteredStaff.length})</h3>
          <input
            value={staffSearch}
            onChange={(e) => setStaffSearch(e.target.value)}
            placeholder="Tìm mã NV, họ tên, SĐT, chức vụ..."
            style={{ minWidth: 0, flex: '0 1 280px' }}
          />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã NV</th>
                <th>Họ tên</th>
                <th>Chức vụ</th>
                <th>SĐT</th>
                <th>Ngày bắt đầu</th>
                <th>Tên tài khoản</th>
                <th>Hợp đồng</th>
              </tr>
            </thead>
            <tbody>
              {filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: '#6b7280' }}>
                    Chưa có nhân viên nào phù hợp.
                  </td>
                </tr>
              ) : (
                filteredStaff.map((nv) => (
                  <tr key={pick(nv, 'MaNV', 'manv')}>
                    <td><b>{pick(nv, 'MaNV', 'manv')}</b></td>
                    <td><b>{pick(nv, 'HoTen', 'hoten')}</b></td>
                    <td>{pick(nv, 'ChucVu', 'chucvu')}</td>
                    <td>{pick(nv, 'SDT', 'sdt')}</td>
                    <td>{formatDateVN(pick(nv, 'NgayBatDau', 'ngaybatdau'))}</td>
                    <td>{pick(nv, 'TenTK', 'tentk') || '-'}</td>
                    <td>{pick(nv, 'HopDongLaoDong', 'hopdonglaodong') || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3 style={{ color: '#D32F2F', marginBottom: '10px' }}>DANH SÁCH CA LÀM VIỆC ({shiftList.length})</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã ca</th>
                <th>Tên ca</th>
                <th>Nhân viên</th>
                <th>Tiền két đầu ca</th>
                <th>Doanh thu thực tế</th>
              </tr>
            </thead>
            <tbody>
              {shiftList.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: '#6b7280' }}>
                    Chưa có ca làm việc nào được ghi nhận.
                  </td>
                </tr>
              ) : (
                shiftList.map((ca) => (
                  <tr key={pick(ca, 'MaCa', 'maca')}>
                    <td><b>{pick(ca, 'MaCa', 'maca')}</b></td>
                    <td>{pick(ca, 'TenCa', 'tenca')}</td>
                    <td>{pick(ca, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv')}</td>
                    <td>{Number(pick(ca, 'TienKetDauCa', 'tienketdauca') ?? 0).toLocaleString()}đ</td>
                    <td><b>{Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0).toLocaleString()}đ</b></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
