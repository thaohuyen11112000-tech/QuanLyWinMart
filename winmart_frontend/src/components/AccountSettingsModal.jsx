import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_USER_PREFERENCES,
  adminChangeAccountRoleApi,
  adminResetPasswordApi,
  adminToggleAccountStatusApi,
  changePasswordApi,
  getAccountAuditLogsApi,
  getAdminAccountsApi,
  getAuthMeApi,
  getAuthPreferencesApi,
  getReportSummaryApi,
  saveAuthPreferencesApi,
} from '../api';
import { DetailModal } from './HierarchyUi.jsx';

const ROLE_OPTIONS = [
  'Cửa hàng trưởng',
  'Quản lý ca',
  'Thu ngân',
  'Nhân viên full-time',
  'Nhân viên part-time',
  'Nhân viên kho',
];

function evaluatePasswordStrength(pwd) {
  if (!pwd) return { score: 0, label: 'Chưa nhập', color: '#9CA3AF' };
  let score = 0;
  if (pwd.length >= 6) score += 1;
  if (/[A-Za-z]/.test(pwd) && /\d/.test(pwd)) score += 1;
  if (pwd.length >= 8 && (/[A-Z]/.test(pwd) || /[^A-Za-z0-9]/.test(pwd))) score += 1;
  if (score <= 1) return { score: 1, label: 'Yếu (cần tối thiểu 6 ký tự gồm chữ và số)', color: '#DC2626' };
  if (score === 2) return { score: 2, label: 'Trung bình (đạt chuẩn)', color: '#D97706' };
  return { score: 3, label: 'Mạnh', color: '#16A34A' };
}

function playTestPosBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
  } catch {
    // Bỏ qua nếu trình duyệt chặn audio
  }
}

export default function AccountSettingsModal({
  user,
  isManager = false,
  preferences = DEFAULT_USER_PREFERENCES,
  onPreferencesChange,
  onUserUpdated,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState('PROFILE');
  const [profile, setProfile] = useState(user || {});
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [notice, setNotice] = useState({ type: '', text: '' });

  // Đổi mật khẩu
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showPwdFields, setShowPwdFields] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);

  // Tùy chỉnh cá nhân
  const [prefForm, setPrefForm] = useState({ ...DEFAULT_USER_PREFERENCES, ...(preferences || {}) });
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Quản trị tài khoản (Cửa hàng trưởng)
  const [accounts, setAccounts] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [adminSearch, setAdminSearch] = useState('');
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [resetNewPwd, setResetNewPwd] = useState('');
  const [roleDraftMap, setRoleDraftMap] = useState({});
  const [adminBusyKey, setAdminBusyKey] = useState('');

  const showNotice = (type, text) => setNotice({ type, text });

  useEffect(() => {
    let cancelled = false;
    setLoadingProfile(true);
    Promise.all([
      getAuthMeApi(user).catch(() => user),
      getAuthPreferencesApi(user?.TenTK).catch(() => preferences),
      getReportSummaryApi().catch(() => null),
    ])
      .then(([me, loadedPrefs, summary]) => {
        if (cancelled) return;
        let shift = me?.current_shift || null;
        if (!shift && Array.isArray(summary?.DanhSachCa) && user?.MaNV) {
          const found = summary.DanhSachCa.find(
            (c) => String(c.MaNV ?? c.manv ?? '').trim() === String(user.MaNV).trim()
          );
          if (found) {
            shift = {
              MaCa: found.MaCa ?? found.maca ?? '',
              TenCa: found.TenCa ?? found.tenca ?? '',
              TienKetDauCa: Number(found.TienKetDauCa ?? found.tienketdauca ?? 0),
              DoanhThuTienMatThucTe: Number(found.DoanhThuTienMatThucTe ?? found.doanhthutienmatthucte ?? 0),
            };
          }
        }
        setProfile({ ...user, ...(me || {}), current_shift: shift });
        if (loadedPrefs) {
          setPrefForm({ ...DEFAULT_USER_PREFERENCES, ...loadedPrefs });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.TenTK]);

  const loadAdminData = async () => {
    if (!isManager) return;
    setLoadingAdmin(true);
    try {
      const [accList, logs] = await Promise.all([
        getAdminAccountsApi(),
        getAccountAuditLogsApi(),
      ]);
      setAccounts(Array.isArray(accList) ? accList : []);
      setAuditLogs(Array.isArray(logs) ? logs : []);
    } catch (err) {
      showNotice('error', err?.message || 'Không thể tải danh sách tài khoản nhân viên.');
    } finally {
      setLoadingAdmin(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'ADMIN' && isManager) {
      loadAdminData();
    }
  }, [activeTab, isManager]);

  const pwdStrength = useMemo(() => evaluatePasswordStrength(newPwd), [newPwd]);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPwd !== confirmPwd) {
      showNotice('error', 'Mật khẩu xác nhận không trùng khớp.');
      return;
    }
    if (pwdStrength.score < 2) {
      showNotice('error', 'Mật khẩu mới cần tối thiểu 6 ký tự và có cả chữ cái lẫn chữ số.');
      return;
    }
    setSavingPwd(true);
    setNotice({ type: '', text: '' });
    try {
      const res = await changePasswordApi(
        {
          current_password: currentPwd,
          new_password: newPwd,
          confirm_password: confirmPwd,
        },
        profile
      );
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      setProfile((prev) => ({ ...prev, has_password: true, must_change_password: false }));
      if (typeof onUserUpdated === 'function') {
        onUserUpdated({ ...profile, has_password: true, must_change_password: false });
      }
      showNotice('ok', res?.message || 'Đổi mật khẩu thành công!');
    } catch (err) {
      showNotice('error', err?.message || 'Không thể đổi mật khẩu.');
    } finally {
      setSavingPwd(false);
    }
  };

  const handleSavePrefs = async (e) => {
    e.preventDefault();
    setSavingPrefs(true);
    setNotice({ type: '', text: '' });
    try {
      const saved = await saveAuthPreferencesApi(user?.TenTK, prefForm, profile);
      setPrefForm(saved);
      if (typeof onPreferencesChange === 'function') {
        onPreferencesChange(saved);
      }
      showNotice('ok', `Đã lưu tùy chỉnh cá nhân riêng cho tài khoản ${user?.TenTK}.`);
    } catch (err) {
      showNotice('error', err?.message || 'Không thể lưu tùy chỉnh cá nhân.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleAdminResetSubmit = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    setAdminBusyKey(`reset:${resetTarget.TenTK}`);
    setNotice({ type: '', text: '' });
    try {
      const res = await adminResetPasswordApi(resetTarget.TenTK, resetNewPwd, profile);
      showNotice('ok', res?.message || `Đã đặt lại mật khẩu cho ${resetTarget.TenTK}.`);
      setResetTarget(null);
      setResetNewPwd('');
      await loadAdminData();
    } catch (err) {
      showNotice('error', err?.message || 'Không thể đặt lại mật khẩu.');
    } finally {
      setAdminBusyKey('');
    }
  };

  const handleToggleStatus = async (acc) => {
    const nextActive = !acc.is_active;
    setAdminBusyKey(`status:${acc.TenTK}`);
    setNotice({ type: '', text: '' });
    try {
      const res = await adminToggleAccountStatusApi(acc.TenTK, nextActive, profile);
      showNotice('ok', res?.message || 'Đã cập nhật trạng thái tài khoản.');
      await loadAdminData();
    } catch (err) {
      showNotice('error', err?.message || 'Không thể đổi trạng thái tài khoản.');
    } finally {
      setAdminBusyKey('');
    }
  };

  const handleChangeRole = async (acc) => {
    const nextRole = roleDraftMap[acc.TenTK] || acc.ChucVu;
    if (!nextRole || nextRole === acc.ChucVu) return;
    setAdminBusyKey(`role:${acc.TenTK}`);
    setNotice({ type: '', text: '' });
    try {
      const res = await adminChangeAccountRoleApi(acc.TenTK, nextRole, profile);
      showNotice('ok', res?.message || 'Đã cập nhật vai trò nhân viên.');
      if (acc.TenTK === profile?.TenTK && typeof onUserUpdated === 'function') {
        onUserUpdated({ ...profile, ChucVu: nextRole });
      }
      await loadAdminData();
    } catch (err) {
      showNotice('error', err?.message || 'Không thể cập nhật chức vụ.');
    } finally {
      setAdminBusyKey('');
    }
  };

  const filteredAccounts = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter((a) =>
      [a.MaNV, a.HoTen, a.TenTK, a.ChucVu].some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [accounts, adminSearch]);

  const pendingCount = useMemo(
    () => accounts.filter((a) => Boolean(a.pending_reset)).length,
    [accounts]
  );

  return (
    <DetailModal
      title="Cài đặt tài khoản & Bảo mật"
      subtitle={`${profile?.HoTen || profile?.TenTK || 'Nhân viên'} · ${profile?.ChucVu || 'Nhân viên'} (${profile?.TenTK || '-'})`}
      width={activeTab === 'ADMIN' ? '860px' : '680px'}
      onClose={onClose}
    >
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <button
          type="button"
          className={activeTab === 'PROFILE' ? 'btn-red' : 'btn-outline'}
          style={{ padding: '6px 12px', fontSize: '12.5px', minHeight: 'auto' }}
          onClick={() => { setActiveTab('PROFILE'); setNotice({ type: '', text: '' }); }}
        >
          Hồ sơ &amp; Ca làm việc
        </button>
        <button
          type="button"
          className={activeTab === 'PASSWORD' ? 'btn-red' : 'btn-outline'}
          style={{ padding: '6px 12px', fontSize: '12.5px', minHeight: 'auto' }}
          onClick={() => { setActiveTab('PASSWORD'); setNotice({ type: '', text: '' }); }}
        >
          Đổi mật khẩu
        </button>
        <button
          type="button"
          className={activeTab === 'PREFS' ? 'btn-red' : 'btn-outline'}
          style={{ padding: '6px 12px', fontSize: '12.5px', minHeight: 'auto' }}
          onClick={() => { setActiveTab('PREFS'); setNotice({ type: '', text: '' }); }}
        >
          Tùy chỉnh cá nhân
        </button>
        {isManager && (
          <button
            type="button"
            className={activeTab === 'ADMIN' ? 'btn-red' : 'btn-outline'}
            style={{ padding: '6px 12px', fontSize: '12.5px', minHeight: 'auto' }}
            onClick={() => { setActiveTab('ADMIN'); setNotice({ type: '', text: '' }); }}
          >
            Quản lý tài khoản nhân viên {pendingCount > 0 ? `(${pendingCount} chờ)` : ''}
          </button>
        )}
      </div>

      {notice.text && (
        <div
          role="status"
          style={{
            marginBottom: '12px',
            padding: '9px 12px',
            borderRadius: '6px',
            fontSize: '12.5px',
            fontWeight: 600,
            background: notice.type === 'error' ? '#FEF2F2' : '#DCFCE7',
            border: `1px solid ${notice.type === 'error' ? '#FECACA' : '#BBF7D0'}`,
            color: notice.type === 'error' ? '#991B1B' : '#166534',
          }}
        >
          {notice.text}
        </div>
      )}

      {activeTab === 'PROFILE' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div
            style={{
              background: '#F9FAFB',
              border: '1px solid #E5E7EB',
              borderRadius: '8px',
              padding: '14px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '10px 16px',
              fontSize: '13.5px',
            }}
          >
            <div><span style={{ color: '#6B7280' }}>Mã nhân viên:</span> <b>{profile?.MaNV || '-'}</b></div>
            <div><span style={{ color: '#6B7280' }}>Họ và tên:</span> <b>{profile?.HoTen || '-'}</b></div>
            <div><span style={{ color: '#6B7280' }}>Tên đăng nhập:</span> <b>{profile?.TenTK || '-'}</b></div>
            <div><span style={{ color: '#6B7280' }}>Chức vụ:</span> <b>{profile?.ChucVu || '-'}</b></div>
            <div><span style={{ color: '#6B7280' }}>Số điện thoại:</span> <b>{profile?.SDT || 'Chưa cập nhật'}</b></div>
            <div><span style={{ color: '#6B7280' }}>Hợp đồng:</span> <b>{profile?.HopDongLaoDong || 'Đang hiệu lực'}</b></div>
            <div>
              <span style={{ color: '#6B7280' }}>Trạng thái mật khẩu:</span>{' '}
              {profile?.has_password === false ? (
                <span className="badge-warning">Chưa cài mật khẩu</span>
              ) : (
                <span className="badge-ok">Đã bảo vệ bằng mật khẩu</span>
              )}
            </div>
            <div>
              <span style={{ color: '#6B7280' }}>Tài khoản:</span>{' '}
              <span className="badge-ok">Đang hoạt động</span>
            </div>
          </div>

          <div
            style={{
              background: '#FFF5F5',
              border: '1px solid #FECACA',
              borderRadius: '8px',
              padding: '14px',
              fontSize: '13px',
            }}
          >
            <div style={{ fontWeight: 700, color: '#991B1B', marginBottom: '6px' }}>
              Ca làm việc hiện tại / gần nhất
            </div>
            {loadingProfile ? (
              <div style={{ color: '#6B7280' }}>Đang tải thông tin ca làm việc...</div>
            ) : profile?.current_shift ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
                <div>Mã ca: <b>{profile.current_shift.MaCa}</b></div>
                <div>Tên ca: <b>{profile.current_shift.TenCa}</b></div>
                <div>Tiền két đầu ca: <b>{Number(profile.current_shift.TienKetDauCa || 0).toLocaleString()}đ</b></div>
                <div>Doanh thu thực tế: <b>{Number(profile.current_shift.DoanhThuTienMatThucTe || 0).toLocaleString()}đ</b></div>
              </div>
            ) : (
              <div style={{ color: '#4B5563' }}>Chưa ghi nhận ca làm việc nào được phân cho nhân viên này.</div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'PASSWORD' && (
        <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {profile?.has_password === false && (
            <div className="badge-warning" style={{ padding: '8px 12px', whiteSpace: 'normal' }}>
              Tài khoản cũ của bạn chưa có mật khẩu. Bạn có thể bỏ trống ô mật khẩu hiện tại để cài mật khẩu mới ngay bên dưới.
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '4px 10px', fontSize: '12px', minHeight: 'auto' }}
              onClick={() => setShowPwdFields((v) => !v)}
            >
              {showPwdFields ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            </button>
          </div>

          <div>
            <label htmlFor="acc-cur-pwd" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
              Mật khẩu hiện tại {profile?.has_password === false ? '(không bắt buộc lần đầu)' : ''}
            </label>
            <input
              id="acc-cur-pwd"
              type={showPwdFields ? 'text' : 'password'}
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
              placeholder="Nhập mật khẩu hiện tại"
              style={{ width: '100%', padding: '8px 10px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
            />
          </div>

          <div>
            <label htmlFor="acc-new-pwd" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
              Mật khẩu mới
            </label>
            <input
              id="acc-new-pwd"
              type={showPwdFields ? 'text' : 'password'}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              placeholder="Ít nhất 6 ký tự, gồm chữ và số"
              required
              style={{ width: '100%', padding: '8px 10px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
            />
            <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ flex: 1, height: '6px', background: '#E5E7EB', borderRadius: '999px', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${(pwdStrength.score / 3) * 100}%`,
                    height: '100%',
                    background: pwdStrength.color,
                    transition: 'width 0.2s ease',
                  }}
                />
              </div>
              <span style={{ fontSize: '11.5px', fontWeight: 600, color: pwdStrength.color }}>{pwdStrength.label}</span>
            </div>
          </div>

          <div>
            <label htmlFor="acc-confirm-pwd" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
              Xác nhận mật khẩu mới
            </label>
            <input
              id="acc-confirm-pwd"
              type={showPwdFields ? 'text' : 'password'}
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              required
              style={{ width: '100%', padding: '8px 10px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
            <button type="submit" className="btn-red" disabled={savingPwd}>
              {savingPwd ? 'Đang cập nhật...' : 'Lưu mật khẩu mới'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'PREFS' && (
        <form onSubmit={handleSavePrefs} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div
            style={{
              background: '#FFF5F5',
              border: '1px solid #FECACA',
              borderRadius: '6px',
              padding: '8px 12px',
              fontSize: '12.5px',
              color: '#991B1B',
            }}
          >
            Tùy chỉnh được lưu riêng biệt cho tài khoản <b>{user?.TenTK}</b> (không ảnh hưởng tới các tài khoản khác trên cùng thiết bị).
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div>
              <label htmlFor="pref-lang" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
                Ngôn ngữ hiển thị
              </label>
              <select
                id="pref-lang"
                value={prefForm.language}
                onChange={(e) => setPrefForm((p) => ({ ...p, language: e.target.value }))}
                style={{ width: '100%', padding: '8px 10px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
              >
                <option value="vi-VN">Tiếng Việt (vi-VN)</option>
                <option value="en-US">English (en-US)</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-date" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
                Định dạng ngày tháng
              </label>
              <select
                id="pref-date"
                value={prefForm.date_format}
                onChange={(e) => setPrefForm((p) => ({ ...p, date_format: e.target.value }))}
                style={{ width: '100%', padding: '8px 10px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY (31/12/2026)</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD (2026-12-31)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="pref-lock" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
              Tự động khóa màn hình khi không thao tác
            </label>
            <select
              id="pref-lock"
              value={prefForm.auto_lock_minutes}
              onChange={(e) => setPrefForm((p) => ({ ...p, auto_lock_minutes: Number(e.target.value) }))}
              style={{ width: '100%', padding: '8px 10px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
            >
              <option value={0}>Tắt tự động khóa</option>
              <option value={5}>Sau 5 phút không thao tác</option>
              <option value={15}>Sau 15 phút không thao tác</option>
              <option value={30}>Sau 30 phút không thao tác</option>
              <option value={60}>Sau 60 phút không thao tác</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: '#F9FAFB', padding: '12px', borderRadius: '8px', border: '1px solid #E5E7EB' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', margin: 0 }}>
                <input
                  type="checkbox"
                  checked={Boolean(prefForm.pos_scan_sound)}
                  onChange={(e) => setPrefForm((p) => ({ ...p, pos_scan_sound: e.target.checked }))}
                  style={{ accentColor: '#D32F2F' }}
                />
                <span>Bật âm thanh bíp khi quét mã / thêm sản phẩm POS</span>
              </label>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '4px 10px', fontSize: '11.5px', minHeight: 'auto' }}
                onClick={playTestPosBeep}
              >
                Nghe thử âm bíp
              </button>
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', margin: 0 }}>
              <input
                type="checkbox"
                checked={Boolean(prefForm.compact_table)}
                onChange={(e) => setPrefForm((p) => ({ ...p, compact_table: e.target.checked }))}
                style={{ accentColor: '#D32F2F' }}
              />
              <span>Chế độ thu gọn bảng dữ liệu (giảm khoảng đệm các dòng bảng)</span>
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="submit" className="btn-red" disabled={savingPrefs}>
              {savingPrefs ? 'Đang lưu...' : 'Lưu tùy chỉnh cá nhân'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'ADMIN' && isManager && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <input
              value={adminSearch}
              onChange={(e) => setAdminSearch(e.target.value)}
              placeholder="Tìm nhân viên theo Mã NV, Họ tên, Tên TK..."
              style={{ flex: '1 1 240px', padding: '7px 10px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
            />
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '6px 12px', fontSize: '12px', minHeight: 'auto' }}
              onClick={loadAdminData}
              disabled={loadingAdmin}
            >
              {loadingAdmin ? 'Đang tải...' : 'Làm mới danh sách'}
            </button>
          </div>

          {resetTarget && (
            <form
              onSubmit={handleAdminResetSubmit}
              style={{
                background: '#FFF5F5',
                border: '1px solid #FECACA',
                borderRadius: '8px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '13px', color: '#991B1B' }}>
                Cấp / Đặt lại mật khẩu cho {resetTarget.HoTen} ({resetTarget.TenTK})
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <input
                  value={resetNewPwd}
                  onChange={(e) => setResetNewPwd(e.target.value)}
                  placeholder="Nhập mật khẩu mới (VD: WinMart@2026)"
                  required
                  style={{ flex: '1 1 220px', padding: '7px 10px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
                />
                <button
                  type="submit"
                  className="btn-red"
                  disabled={adminBusyKey === `reset:${resetTarget.TenTK}`}
                  style={{ padding: '6px 12px', fontSize: '12.5px', minHeight: 'auto' }}
                >
                  Xác nhận đặt lại
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '6px 10px', fontSize: '12.5px', minHeight: 'auto' }}
                  onClick={() => { setResetTarget(null); setResetNewPwd(''); }}
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nhân viên</th>
                  <th>Tài khoản</th>
                  <th>Vai trò / Chức vụ</th>
                  <th>Trạng thái</th>
                  <th>Thao tác quản trị</th>
                </tr>
              </thead>
              <tbody>
                {filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: '#6B7280' }}>
                      {loadingAdmin ? 'Đang tải danh sách tài khoản...' : 'Không có tài khoản nhân viên phù hợp.'}
                    </td>
                  </tr>
                ) : (
                  filteredAccounts.map((acc) => {
                    const isSelf = String(acc.TenTK || '').toLowerCase() === String(user?.TenTK || '').toLowerCase();
                    const draftRole = roleDraftMap[acc.TenTK] ?? acc.ChucVu;
                    return (
                      <tr key={acc.TenTK}>
                        <td>
                          <b>{acc.HoTen}</b>
                          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>{acc.MaNV}</div>
                        </td>
                        <td>
                          <b>{acc.TenTK}</b>
                          {acc.pending_reset && (
                            <div style={{ marginTop: '3px' }}>
                              <span className="badge-warning" title={acc.pending_reset.reason}>
                                Yêu cầu cấp lại MK
                              </span>
                            </div>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <select
                              value={draftRole}
                              onChange={(e) => setRoleDraftMap((m) => ({ ...m, [acc.TenTK]: e.target.value }))}
                              style={{ padding: '4px 6px', fontSize: '12px', border: '1px solid #D1D5DB', borderRadius: '5px' }}
                            >
                              {!ROLE_OPTIONS.includes(draftRole) && <option value={draftRole}>{draftRole}</option>}
                              {ROLE_OPTIONS.map((r) => (
                                <option key={r} value={r}>{r}</option>
                              ))}
                            </select>
                            {draftRole !== acc.ChucVu && (
                              <button
                                type="button"
                                className="btn-red"
                                style={{ padding: '4px 8px', fontSize: '11.5px', minHeight: 'auto' }}
                                disabled={adminBusyKey === `role:${acc.TenTK}`}
                                onClick={() => handleChangeRole(acc)}
                              >
                                Lưu vai trò
                              </button>
                            )}
                          </div>
                        </td>
                        <td>
                          {acc.is_active ? (
                            <span className="badge-ok">Hoạt động</span>
                          ) : (
                            <span className="badge-danger">Đã khóa</span>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn-outline"
                              style={{ padding: '4px 9px', fontSize: '11.5px', minHeight: 'auto', whiteSpace: 'nowrap' }}
                              onClick={() => {
                                setResetTarget(acc);
                                setResetNewPwd('WinMart@2026');
                              }}
                            >
                              Đặt lại MK
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                className="btn-outline"
                                disabled={adminBusyKey === `status:${acc.TenTK}`}
                                style={{
                                  padding: '4px 9px',
                                  fontSize: '11.5px',
                                  minHeight: 'auto',
                                  whiteSpace: 'nowrap',
                                  color: acc.is_active ? '#B91C1C' : '#166534',
                                  borderColor: acc.is_active ? '#FCA5A5' : '#86EFAC',
                                }}
                                onClick={() => handleToggleStatus(acc)}
                              >
                                {acc.is_active ? 'Khóa TK' : 'Mở khóa'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: '12px' }}>
            <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#1F2937', marginBottom: '6px' }}>
              Nhật ký thao tác tài khoản &amp; bảo mật ({auditLogs.length})
            </div>
            <div className="table-wrap" style={{ maxHeight: '220px', overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Người thực hiện</th>
                    <th>Tác vụ</th>
                    <th>Đối tượng</th>
                    <th>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', color: '#6B7280' }}>
                        Chưa có nhật ký thao tác tài khoản nào.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '11.5px' }}>
                          {log.created_at ? String(log.created_at).replace('T', ' ').slice(0, 19) : '-'}
                        </td>
                        <td>{log.actor_ten_tk}</td>
                        <td><span className="badge-warning">{log.action}</span></td>
                        <td><b>{log.target_ten_tk}</b></td>
                        <td style={{ fontSize: '12px' }}>{log.detail}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </DetailModal>
  );
}
