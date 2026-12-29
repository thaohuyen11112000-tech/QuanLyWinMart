import { useEffect, useState } from 'react';
import {
  forgotPasswordApi,
  loginApi,
  registerCustomerAccountApi,
  warmUpAuthServerApi,
} from '../api';

export default function Login({ onLoginSuccess, onBackToCustomer, lockMessage = '' }) {
  const [authTab, setAuthTab] = useState('LOGIN'); // 'LOGIN' | 'REGISTER'

  useEffect(() => {
    warmUpAuthServerApi();
  }, []);
  const [tenTK, setTenTK] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [regPhone, setRegPhone] = useState('');
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [showRegPwd, setShowRegPwd] = useState(false);

  const [showForgot, setShowForgot] = useState(false);
  const [forgotTenTK, setForgotTenTK] = useState('');
  const [forgotReason, setForgotReason] = useState('');
  const [forgotMsg, setForgotMsg] = useState({ type: '', text: '' });
  const [sendingForgot, setSendingForgot] = useState(false);

  const handleLogin = async () => {
    const target = tenTK.trim();
    const pwd = matKhau;
    if (!target) {
      setError('Vui lòng nhập tên tài khoản hoặc số điện thoại!');
      return;
    }
    if (!pwd) {
      setError('Vui lòng nhập mật khẩu!');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const user = await loginApi(target, pwd);
      localStorage.setItem('winmart_user', JSON.stringify(user));
      onLoginSuccess(user);
    } catch (e) {
      setError(String(e?.message || 'Tên tài khoản hoặc mật khẩu không chính xác.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterCustomer = async (e) => {
    e.preventDefault();
    const sdt = regPhone.trim();
    const hoTen = regName.trim();
    if (!sdt) {
      setError('Vui lòng nhập số điện thoại!');
      return;
    }
    if (!hoTen) {
      setError('Vui lòng nhập họ và tên!');
      return;
    }
    if (!regPassword || regPassword.length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (regPassword !== regConfirm) {
      setError('Mật khẩu xác nhận không trùng khớp.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const user = await registerCustomerAccountApi({
        SDT: sdt,
        HoTen: hoTen,
        TenTK: regUsername.trim(),
        MatKhau: regPassword,
        confirm_password: regConfirm,
      });
      localStorage.setItem('winmart_user', JSON.stringify(user));
      onLoginSuccess(user);
    } catch (err) {
      setError(String(err?.message || 'Không thể đăng ký tài khoản khách hàng.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    const target = (forgotTenTK || tenTK).trim();
    if (!target) {
      setForgotMsg({ type: 'error', text: 'Vui lòng nhập tên tài khoản cần cấp lại.' });
      return;
    }
    setSendingForgot(true);
    setForgotMsg({ type: '', text: '' });
    try {
      const res = await forgotPasswordApi(target, forgotReason);
      setForgotMsg({
        type: 'ok',
        text: res?.message || 'Yêu cầu cấp lại mật khẩu đã được gửi tới Cửa hàng trưởng.',
      });
      setForgotReason('');
    } catch (err) {
      setForgotMsg({ type: 'error', text: err?.message || 'Không thể gửi yêu cầu cấp lại.' });
    } finally {
      setSendingForgot(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#fdf2f2',
        padding: '16px',
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: '420px',
          paddingTop: '24px',
          boxShadow: 'inset 0 6px 0 #D32F2F, 0 4px 16px rgba(183, 28, 28, 0.08)',
          overflow: 'hidden',
        }}
      >
        <h2
          style={{
            color: '#D32F2F',
            textAlign: 'center',
            marginBottom: '6px',
            fontSize: '20px',
            letterSpacing: '0.3px',
          }}
        >
          HỆ THỐNG CỬA HÀNG WINMART
        </h2>
        <p style={{ textAlign: 'center', fontSize: '12.5px', color: '#6B7280', marginBottom: '12px' }}>
          Đăng nhập &amp; đăng ký tài khoản cho Khách hàng, Nhân viên &amp; Cửa hàng trưởng
        </p>

        <div style={{ display: 'flex', gap: '6px', marginBottom: '14px', background: '#F3F4F6', padding: '4px', borderRadius: '8px' }}>
          <button
            type="button"
            className={authTab === 'LOGIN' ? 'btn-red' : 'btn-outline'}
            style={{ flex: 1, minHeight: '36px', fontSize: '12.5px', border: authTab === 'LOGIN' ? 'none' : '1px solid transparent', background: authTab === 'LOGIN' ? '#D32F2F' : 'transparent', color: authTab === 'LOGIN' ? '#FFFFFF' : '#4B5563' }}
            onClick={() => { setError(''); setAuthTab('LOGIN'); }}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            className={authTab === 'REGISTER' ? 'btn-red' : 'btn-outline'}
            style={{ flex: 1, minHeight: '36px', fontSize: '12.5px', border: authTab === 'REGISTER' ? 'none' : '1px solid transparent', background: authTab === 'REGISTER' ? '#D32F2F' : 'transparent', color: authTab === 'REGISTER' ? '#FFFFFF' : '#4B5563' }}
            onClick={() => { setError(''); setShowForgot(false); setAuthTab('REGISTER'); }}
          >
            Đăng ký Khách hàng
          </button>
        </div>

        {lockMessage && (
          <div
            role="status"
            style={{
              background: '#FFFBEB',
              border: '1px solid #FDE68A',
              color: '#92400E',
              borderRadius: '6px',
              padding: '9px 11px',
              fontSize: '12.5px',
              marginBottom: '12px',
            }}
          >
            {lockMessage}
          </div>
        )}

        {authTab === 'LOGIN' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLogin();
            }}
          >
            <label htmlFor="login-username" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '5px' }}>
              Tên tài khoản hoặc SĐT
            </label>
            <input
              id="login-username"
              value={tenTK}
              onChange={(e) => setTenTK(e.target.value)}
              placeholder="Nhập tên tài khoản"
              autoComplete="username"
              required
              style={{
                width: '100%',
                marginBottom: '12px',
                minHeight: '42px',
                padding: '8px 11px',
                border: '1px solid #D1D5DB',
                borderRadius: '6px',
              }}
            />

            <label htmlFor="login-password" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '5px' }}>
              Mật khẩu
            </label>
            <div style={{ position: 'relative', marginBottom: '12px' }}>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                value={matKhau}
                onChange={(e) => setMatKhau(e.target.value)}
                placeholder="Nhập mật khẩu"
                autoComplete="current-password"
                required
                style={{
                  width: '100%',
                  minHeight: '42px',
                  padding: '8px 56px 8px 11px',
                  border: '1px solid #D1D5DB',
                  borderRadius: '6px',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                style={{
                  position: 'absolute',
                  right: '6px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: '#F3F4F6',
                  border: '1px solid #D1D5DB',
                  borderRadius: '5px',
                  color: '#374151',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  padding: '4px 8px',
                  cursor: 'pointer',
                  minHeight: 'auto',
                }}
              >
                {showPassword ? 'Ẩn' : 'Hiện'}
              </button>
            </div>

            {error && (
              <div
                role="alert"
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  borderRadius: '6px',
                  padding: '8px 10px',
                  color: '#B91C1C',
                  marginBottom: '10px',
                  fontSize: '12.5px',
                }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              className="btn-red"
              disabled={submitting}
              style={{ width: '100%', minHeight: '44px' }}
            >
              {submitting ? 'ĐANG XÁC THỰC...' : 'ĐĂNG NHẬP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterCustomer}>
            <label htmlFor="reg-phone" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
              Số điện thoại *
            </label>
            <input
              id="reg-phone"
              value={regPhone}
              onChange={(e) => setRegPhone(e.target.value)}
              placeholder="Nhập số điện thoại"
              required
              style={{ width: '100%', marginBottom: '10px', minHeight: '40px', padding: '8px 11px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
            />

            <label htmlFor="reg-name" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
              Họ và tên *
            </label>
            <input
              id="reg-name"
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              placeholder="Nhập họ và tên"
              required
              style={{ width: '100%', marginBottom: '10px', minHeight: '40px', padding: '8px 11px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
            />

            <label htmlFor="reg-username" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
              Tên tài khoản (tùy chọn, mặc định dùng SĐT)
            </label>
            <input
              id="reg-username"
              value={regUsername}
              onChange={(e) => setRegUsername(e.target.value)}
              placeholder="Nhập tên tài khoản (không bắt buộc)"
              style={{ width: '100%', marginBottom: '10px', minHeight: '40px', padding: '8px 11px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
            />

            <label htmlFor="reg-pwd" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
              Mật khẩu *
            </label>
            <div style={{ position: 'relative', marginBottom: '10px' }}>
              <input
                id="reg-pwd"
                type={showRegPwd ? 'text' : 'password'}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Ít nhất 6 ký tự, gồm chữ và số"
                required
                style={{ width: '100%', minHeight: '40px', padding: '8px 56px 8px 11px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
              />
              <button
                type="button"
                onClick={() => setShowRegPwd((v) => !v)}
                style={{ position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)', background: '#F3F4F6', border: '1px solid #D1D5DB', borderRadius: '5px', color: '#374151', fontSize: '11.5px', fontWeight: 600, padding: '4px 8px', cursor: 'pointer', minHeight: 'auto' }}
              >
                {showRegPwd ? 'Ẩn' : 'Hiện'}
              </button>
            </div>

            <label htmlFor="reg-confirm" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '4px' }}>
              Xác nhận mật khẩu *
            </label>
            <input
              id="reg-confirm"
              type={showRegPwd ? 'text' : 'password'}
              value={regConfirm}
              onChange={(e) => setRegConfirm(e.target.value)}
              placeholder="Nhập lại mật khẩu"
              required
              style={{ width: '100%', marginBottom: '12px', minHeight: '40px', padding: '8px 11px', border: '1px solid #D1D5DB', borderRadius: '6px' }}
            />

            {error && (
              <div role="alert" style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '6px', padding: '8px 10px', color: '#B91C1C', marginBottom: '10px', fontSize: '12.5px' }}>
                {error}
              </div>
            )}

            <button type="submit" className="btn-red" disabled={submitting} style={{ width: '100%', minHeight: '44px' }}>
              {submitting ? 'ĐANG TẠO TÀI KHOẢN...' : 'ĐĂNG KÝ KHÁCH HÀNG'}
            </button>
          </form>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', flexWrap: 'wrap', gap: '8px' }}>
          <button
            type="button"
            onClick={() => {
              setForgotTenTK(tenTK);
              setForgotMsg({ type: '', text: '' });
              setShowForgot((v) => !v);
            }}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#D32F2F',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
              padding: '2px 0',
              textDecoration: 'underline',
            }}
          >
            Quên mật khẩu / Yêu cầu cấp lại
          </button>

          {typeof onBackToCustomer === 'function' && (
            <button
              type="button"
              onClick={onBackToCustomer}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#4B5563',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
                padding: '2px 0',
              }}
            >
              ← Quay lại trang cửa hàng
            </button>
          )}
        </div>

        {showForgot && (
          <form
            onSubmit={handleForgotSubmit}
            style={{
              marginTop: '12px',
              padding: '12px',
              background: '#FFF5F5',
              border: '1px solid #FECACA',
              borderRadius: '8px',
            }}
          >
            <div style={{ fontWeight: 700, fontSize: '13px', color: '#991B1B', marginBottom: '6px' }}>
              Yêu cầu cấp lại mật khẩu
            </div>
            <p style={{ fontSize: '12px', color: '#4B5563', marginBottom: '8px', lineHeight: 1.45 }}>
              Nhập tên tài khoản để gửi yêu cầu tới <b>Cửa hàng trưởng</b>. Vì lý do bảo mật, mật khẩu mới sẽ được cấp trực tiếp qua quản lý ca/cửa hàng trưởng.
            </p>
            <input
              value={forgotTenTK}
              onChange={(e) => setForgotTenTK(e.target.value)}
              placeholder="Nhập tên tài khoản"
              style={{
                width: '100%',
                marginBottom: '8px',
                padding: '7px 10px',
                border: '1px solid #D1D5DB',
                borderRadius: '6px',
                fontSize: '13px',
              }}
            />
            <input
              value={forgotReason}
              onChange={(e) => setForgotReason(e.target.value)}
              placeholder="Ghi chú lý do (không bắt buộc)"
              style={{
                width: '100%',
                marginBottom: '8px',
                padding: '7px 10px',
                border: '1px solid #D1D5DB',
                borderRadius: '6px',
                fontSize: '13px',
              }}
            />
            {forgotMsg.text && (
              <div
                style={{
                  fontSize: '12px',
                  marginBottom: '8px',
                  color: forgotMsg.type === 'error' ? '#B91C1C' : '#166534',
                  fontWeight: 600,
                }}
              >
                {forgotMsg.text}
              </div>
            )}
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '5px 10px', fontSize: '12px', minHeight: 'auto' }}
                onClick={() => setShowForgot(false)}
              >
                Đóng
              </button>
              <button
                type="submit"
                className="btn-red"
                disabled={sendingForgot}
                style={{ padding: '5px 12px', fontSize: '12px', minHeight: 'auto' }}
              >
                {sendingForgot ? 'Đang gửi...' : 'Gửi yêu cầu'}
              </button>
            </div>
          </form>
        )}
        <div
          style={{
            marginTop: '14px',
            padding: '10px 12px',
            background: '#FFF5F5',
            border: '1px solid #FECACA',
            borderRadius: '8px',
            fontSize: '12px',
            color: '#374151',
            lineHeight: 1.5,
          }}
        >
          <div style={{ fontWeight: 700, color: '#991B1B', marginBottom: '4px' }}>
            Phân quyền theo đối tượng sử dụng:
          </div>
          <div>• <b>Khách hàng hội viên WiN:</b> Mua sắm trực tuyến, xem giá ưu đãi, tích &amp; quy đổi điểm.</div>
          <div>• <b>Thu ngân / Nhân viên kho:</b> Lập hóa đơn POS, chốt ca hoặc nhập/hủy hàng theo lô FEFO.</div>
          <div>• <b>Cửa hàng trưởng:</b> Quản lý danh mục, giá bán, khuyến mãi, nhân sự &amp; báo cáo.</div>
        </div>
      </div>
    </div>
  );
}
