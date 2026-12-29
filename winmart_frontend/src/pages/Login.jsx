import { useState } from 'react';
import {
  DEFAULT_DEMO_PASSWORD,
  forgotPasswordApi,
  loginApi,
} from '../api';

export default function Login({ onLoginSuccess, onBackToCustomer, lockMessage = '' }) {
  const [tenTK, setTenTK] = useState('thu.ntm_cht');
  const [matKhau, setMatKhau] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [showForgot, setShowForgot] = useState(false);
  const [forgotTenTK, setForgotTenTK] = useState('');
  const [forgotReason, setForgotReason] = useState('');
  const [forgotMsg, setForgotMsg] = useState({ type: '', text: '' });
  const [sendingForgot, setSendingForgot] = useState(false);

  const handleLogin = async (acc, pwdOverride) => {
    const target = (acc ?? tenTK).trim();
    const pwd = pwdOverride !== undefined ? pwdOverride : matKhau;
    if (!target) {
      setError('Vui lòng nhập tên tài khoản!');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const user = await loginApi(target, pwd);
      localStorage.setItem('winmart_user', JSON.stringify(user));
      onLoginSuccess(user);
    } catch (e) {
      const msg = String(e?.message || 'Không thể đăng nhập.');
      if (msg.includes('chưa đặt mật khẩu')) {
        setError(`${msg} Gợi ý: xóa trống ô mật khẩu và nhấn ĐĂNG NHẬP để vào thiết lập mật khẩu mới.`);
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = (demoTenTK) => {
    setTenTK(demoTenTK);
    setMatKhau(DEFAULT_DEMO_PASSWORD);
    handleLogin(demoTenTK, DEFAULT_DEMO_PASSWORD);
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
          WINMART POS &amp; MANAGEMENT
        </h2>
        <p style={{ textAlign: 'center', fontSize: '12.5px', color: '#6B7280', marginBottom: '16px' }}>
          Đăng nhập nội bộ dành cho Cửa hàng trưởng, Thu ngân &amp; Kho
        </p>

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

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLogin();
          }}
        >
          <label htmlFor="login-username" style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '5px' }}>
            Tên tài khoản
          </label>
          <input
            id="login-username"
            value={tenTK}
            onChange={(e) => setTenTK(e.target.value)}
            placeholder="Tên tài khoản (an_nv01 / binh_nv02 / cuong_nv03)"
            autoComplete="username"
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
              placeholder="Nhập mật khẩu (tài khoản cũ để trống nếu chưa cài)"
              autoComplete="current-password"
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
              placeholder="Tên tài khoản (VD: thanh.hnt_ft)"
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
              placeholder="Ghi chú ngắn (VD: Quên mật khẩu đầu ca 1)"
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

        <div style={{ borderTop: '1px solid #F3F4F6', marginTop: '14px', paddingTop: '12px' }}>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginBottom: '8px', textAlign: 'center', lineHeight: 1.5 }}>
            Tài khoản demo nhanh (mật khẩu mặc định: <b>{DEFAULT_DEMO_PASSWORD}</b>)
            <div>Mã chuẩn: <b>an_nv01</b> (Cửa hàng trưởng) · <b>binh_nv02</b> (Thu ngân) · <b>cuong_nv03</b> (Kho)</div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-outline"
              disabled={submitting}
              style={{ flex: '1 1 120px', fontSize: '12px', minHeight: '42px' }}
              onClick={() => handleQuickDemo('thu.ntm_cht')}
            >
              Demo Cửa hàng trưởng
            </button>
            <button
              type="button"
              className="btn-outline"
              disabled={submitting}
              style={{ flex: '1 1 120px', fontSize: '12px', minHeight: '42px' }}
              onClick={() => handleQuickDemo('thanh.hnt_ft')}
            >
              Demo Thu ngân
            </button>
            <button
              type="button"
              className="btn-outline"
              disabled={submitting}
              style={{ flex: '1 1 120px', fontSize: '12px', minHeight: '42px' }}
              onClick={() => handleQuickDemo('cuong_nv03')}
            >
              Demo Nhân viên kho
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
