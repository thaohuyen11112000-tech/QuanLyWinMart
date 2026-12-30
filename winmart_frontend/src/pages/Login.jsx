import { useEffect, useState } from 'react';
import {
  forgotPasswordApi,
  loginApi,
  registerCustomerAccountApi,
  warmUpAuthServerApi,
} from '../api';

const REMEMBER_USER_KEY = 'winmart_remembered_username';

const BENEFIT_ITEMS = [
  {
    key: 'variety',
    label: 'Sản phẩm\nđa dạng',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="9" cy="20" r="1.5" fill="#FFFFFF" stroke="none" />
        <circle cx="18" cy="20" r="1.5" fill="#FFFFFF" stroke="none" />
        <path d="M3 4h2l2.3 10.2a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L20.5 7H6.2" />
      </svg>
    ),
  },
  {
    key: 'quality',
    label: 'Chất lượng\nđảm bảo',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3l7 3v5c0 4.5-3 8.2-7 9.8C8 19.2 5 15.5 5 11V6l7-3Z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
  {
    key: 'fast',
    label: 'Giao hàng\nnhanh chóng',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="6" width="13" height="10" rx="2" />
        <path d="M15 9h4l3 3v4h-7V9Z" />
        <circle cx="7" cy="18" r="1.8" />
        <circle cx="18" cy="18" r="1.8" />
      </svg>
    ),
  },
  {
    key: 'promo',
    label: 'Nhiều ưu đãi\nhấp dẫn',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="8" width="18" height="4" rx="1" />
        <path d="M5 12v8h14v-8" />
        <path d="M12 8v12" />
        <path d="M12 8H8.5a2 2 0 1 1 0-4C10.5 4 12 8 12 8Z" />
        <path d="M12 8h3.5a2 2 0 1 0 0-4C13.5 4 12 8 12 8Z" />
      </svg>
    ),
  },
];

export default function Login({ onLoginSuccess, onBackToCustomer, lockMessage = '' }) {
  const [authTab, setAuthTab] = useState('LOGIN'); // 'LOGIN' | 'REGISTER'

  useEffect(() => {
    warmUpAuthServerApi();
  }, []);

  const [tenTK, setTenTK] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_USER_KEY) || '';
    } catch {
      return '';
    }
  });
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_USER_KEY));
    } catch {
      return false;
    }
  });
  const [matKhau, setMatKhau] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [headerSearch, setHeaderSearch] = useState('');
  const [error, setError] = useState('');
  const [googleNotice, setGoogleNotice] = useState('');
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
    setGoogleNotice('');
    setSubmitting(true);
    try {
      const user = await loginApi(target, pwd);
      try {
        if (rememberMe) localStorage.setItem(REMEMBER_USER_KEY, target);
        else localStorage.removeItem(REMEMBER_USER_KEY);
      } catch {}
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

  const returnToStorefront = () => {
    if (typeof onBackToCustomer === 'function') onBackToCustomer();
  };

  return (
    <div className="wm-login-page">
      <style>{`
        .wm-login-page {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          background: #EFF6FF;
          font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
        }
        .wm-login-topbar {
          background: linear-gradient(90deg, #D5141D 0%, #E3181F 55%, #C8121B 100%);
          color: #FFFFFF;
          height: 62px;
          padding: 0 24px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          box-shadow: 0 2px 10px rgba(185, 28, 28, 0.2);
          position: relative;
          z-index: 20;
        }
        .wm-login-topbar-inner {
          width: 100%;
          max-width: 1320px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
        }
        .wm-login-brand-btn {
          background: transparent;
          border: none;
          color: #FFFFFF;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          padding: 0;
          flex-shrink: 0;
        }
        .wm-login-search {
          flex: 1 1 320px;
          max-width: 440px;
          height: 40px;
          background: #FFFFFF;
          border-radius: 999px;
          padding: 0 16px;
          display: flex;
          align-items: center;
          gap: 10px;
          box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.06);
        }
        .wm-login-search input {
          border: none !important;
          outline: none !important;
          background: transparent !important;
          flex: 1;
          min-width: 0;
          font-size: 13.5px;
          color: #1F2937;
        }
        .wm-login-nav-right {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-shrink: 0;
        }
        .wm-login-loc-pill {
          background: rgba(0, 0, 0, 0.22);
          color: #FFFFFF;
          border: 1px solid rgba(255, 255, 255, 0.16);
          border-radius: 10px;
          padding: 5px 12px;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          cursor: pointer;
          text-align: left;
        }
        .wm-login-cart-btn {
          background: transparent;
          border: none;
          color: #FFFFFF;
          font-size: 13px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          white-space: nowrap;
        }
        .wm-login-active-pill {
          background: rgba(255, 255, 255, 0.12);
          border: 1.5px solid rgba(255, 255, 255, 0.85);
          color: #FFFFFF;
          border-radius: 999px;
          padding: 6px 16px;
          font-size: 13px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          cursor: pointer;
          white-space: nowrap;
        }
        .wm-login-stage {
          flex: 1;
          position: relative;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          background-image: linear-gradient(90deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 55%, rgba(255,255,255,0.18) 100%), url('/images/ui/login-bg-scene.jpg');
          background-size: cover;
          background-position: center bottom;
          overflow: hidden;
        }
        .wm-login-stage-grid {
          width: 100%;
          max-width: 1320px;
          margin: 0 auto;
          padding: 26px 28px 18px;
          flex: 1;
          display: grid;
          grid-template-columns: minmax(0, 1.18fr) minmax(340px, 420px);
          gap: 28px;
          align-items: center;
          position: relative;
          z-index: 2;
        }
        .wm-login-hero-copy {
          align-self: flex-start;
          padding-top: 8px;
          padding-left: 16px;
          max-width: 560px;
        }
        .wm-login-hero-title {
          font-size: clamp(32px, 3.8vw, 48px);
          font-weight: 900;
          color: #E3181F;
          line-height: 1.08;
          letter-spacing: -0.6px;
          text-shadow: 0 3px 0 #FFFFFF, 0 6px 16px rgba(255, 255, 255, 0.9);
          margin: 0;
        }
        .wm-login-hero-sub {
          font-size: clamp(24px, 3vw, 36px);
          font-weight: 800;
          font-style: italic;
          color: #D5141D;
          text-shadow: 0 2px 0 #FFFFFF, 0 4px 12px rgba(255, 255, 255, 0.85);
          margin: 2px 0 4px;
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        .wm-login-hero-tagline {
          margin-top: 6px;
          font-size: 16px;
          font-weight: 700;
          color: #1E293B;
          text-shadow: 0 1px 6px rgba(255, 255, 255, 0.95);
        }
        .wm-login-card {
          background: rgba(255, 255, 255, 0.97);
          backdrop-filter: blur(8px);
          border-radius: 22px;
          padding: 26px 28px 22px;
          box-shadow: 0 22px 50px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(255, 255, 255, 0.85);
          width: 100%;
        }
        .wm-login-tabbar {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 6px;
          background: #F3F4F6;
          padding: 4px;
          border-radius: 10px;
          margin-bottom: 14px;
        }
        .wm-login-tabbtn {
          height: 34px;
          border-radius: 8px;
          border: none;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .wm-login-input-wrap {
          position: relative;
          margin-bottom: 12px;
        }
        .wm-login-input-icon {
          position: absolute;
          left: 13px;
          top: 50%;
          transform: translateY(-50%);
          color: #6B7280;
          display: inline-flex;
          pointer-events: none;
        }
        .wm-login-input {
          width: 100%;
          height: 44px;
          border: 1.5px solid #E5E7EB;
          border-radius: 10px;
          padding: 8px 14px 8px 40px;
          font-size: 13.5px;
          color: #111827;
          background: #FFFFFF;
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .wm-login-input:focus {
          outline: none;
          border-color: #E3181F;
          box-shadow: 0 0 0 3px rgba(227, 24, 31, 0.12);
        }
        .wm-login-submit {
          width: 100%;
          height: 45px;
          border: none;
          border-radius: 10px;
          background: linear-gradient(90deg, #D5141D 0%, #E3181F 100%);
          color: #FFFFFF;
          font-size: 15px;
          font-weight: 800;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          box-shadow: 0 8px 18px rgba(211, 47, 47, 0.28);
        }
        .wm-login-submit:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }
        .wm-login-google-btn {
          width: 100%;
          height: 42px;
          border: 1.5px solid #E5E7EB;
          border-radius: 10px;
          background: #FFFFFF;
          color: #1F2937;
          font-size: 13.5px;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
        }
        .wm-login-google-btn:hover {
          background: #F9FAFB;
          border-color: #D1D5DB;
        }
        .wm-login-wave-footer {
          position: relative;
          z-index: 3;
          background: linear-gradient(180deg, rgba(254, 247, 232, 0.97) 0%, #FDF2DA 80%, #D81820 80%, #C41018 100%);
          border-top: 2px solid rgba(253, 224, 71, 0.45);
          padding: 12px 28px 22px;
        }
        .wm-login-wave-inner {
          max-width: 1320px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          flex-wrap: wrap;
        }
        .wm-login-benefits {
          display: flex;
          align-items: center;
          gap: 26px;
          flex-wrap: wrap;
        }
        .wm-login-benefit-item {
          display: inline-flex;
          align-items: center;
          gap: 10px;
        }
        .wm-login-benefit-circle {
          width: 40px;
          height: 40px;
          border-radius: 999px;
          background: #E3181F;
          border: 3px solid #FEE2E2;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 10px rgba(211, 47, 47, 0.25);
          flex-shrink: 0;
        }
        @media (max-width: 960px) {
          .wm-login-stage-grid { grid-template-columns: 1fr; padding: 20px 16px; }
          .wm-login-hero-copy { padding-left: 0; text-align: center; margin: 0 auto; }
          .wm-login-card { max-width: 430px; margin: 0 auto; }
          .wm-login-loc-pill { display: none; }
        }
        @media (max-width: 640px) {
          .wm-login-search { display: none; }
          .wm-login-benefits { gap: 14px; }
        }
      `}</style>

      <header className="wm-login-topbar">
        <div className="wm-login-topbar-inner">
          <button type="button" className="wm-login-brand-btn" onClick={returnToStorefront} aria-label="Về trang chủ WinMart">
            <svg width="138" height="36" viewBox="0 0 162 42" fill="none" aria-hidden="true">
              <text x="0" y="30" fill="#FFFFFF" fontSize="31" fontWeight="900" fontFamily="Arial, Helvetica, sans-serif" letterSpacing="-0.7">
                WinMart
              </text>
              <circle cx="131" cy="11" r="4.5" stroke="#FFFFFF" strokeWidth="1.2" fill="none" />
              <text x="128.5" y="13.5" fill="#FFFFFF" fontSize="6" fontWeight="700" fontFamily="Arial">R</text>
            </svg>
          </button>

          <form
            className="wm-login-search"
            onSubmit={(e) => {
              e.preventDefault();
              returnToStorefront();
            }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <line x1="16.5" y1="16.5" x2="21" y2="21" />
            </svg>
            <input
              value={headerSearch}
              onChange={(e) => setHeaderSearch(e.target.value)}
              placeholder="Tìm kiếm sản phẩm, danh mục..."
            />
          </form>

          <div className="wm-login-nav-right">
            <button type="button" className="wm-login-loc-pill" onClick={returnToStorefront}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" />
                <circle cx="12" cy="11" r="2.2" />
              </svg>
              <span style={{ lineHeight: 1.2 }}>
                <b style={{ display: 'block', fontSize: '12px' }}>Giao Hàng</b>
                <span style={{ fontSize: '10.5px', opacity: 0.88 }}>Chọn khu vực giao hàng</span>
              </span>
            </button>

            <button type="button" className="wm-login-cart-btn" onClick={returnToStorefront}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="9" cy="20" r="1.4" fill="#FFFFFF" stroke="none" />
                <circle cx="18" cy="20" r="1.4" fill="#FFFFFF" stroke="none" />
                <path d="M3 4h2l2.2 10.5a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L20.5 7H6.2" />
              </svg>
              <span>Giỏ hàng</span>
            </button>

            <span className="wm-login-active-pill">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                <circle cx="12" cy="8.5" r="4" />
                <path d="M4.5 20c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6" />
              </svg>
              <span>Đăng nhập</span>
            </span>
          </div>
        </div>
      </header>

      <div className="wm-login-stage">
        <div className="wm-login-stage-grid">
          <div className="wm-login-hero-copy">
            <div className="wm-login-hero-title">WinMart</div>
            <div className="wm-login-hero-sub">
              <span>Tươi ngon mỗi ngày</span>
              <svg width="30" height="28" viewBox="0 0 24 24" fill="none" stroke="#E3181F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 20.5s-7-4.5-9-9a5 5 0 0 1 9-4 5 5 0 0 1 9 4c-2 4.5-9 9-9 9Z" />
              </svg>
            </div>
            <svg width="290" height="16" viewBox="0 0 290 16" fill="none" aria-hidden="true" style={{ display: 'block', marginTop: '-2px' }}>
              <path d="M4 12 Q 145 1 286 8" stroke="#FBBF24" strokeWidth="4.5" strokeLinecap="round" />
            </svg>
            <div className="wm-login-hero-tagline">
              Mua sắm dễ dàng &nbsp;•&nbsp; Sống tiện lợi hơn
            </div>
          </div>

          <div className="wm-login-card">
            <div style={{ textAlign: 'center', marginBottom: '12px' }}>
              <div style={{ display: 'inline-flex', alignItems: 'flex-start', gap: '2px', color: '#E3181F', fontWeight: 900, fontSize: '30px', letterSpacing: '-0.8px', lineHeight: 1 }}>
                <span>WinMart</span>
                <span style={{ fontSize: '10px', marginTop: '3px', fontWeight: 800 }}>®</span>
              </div>
              <h1 style={{ fontSize: '21px', fontWeight: 800, color: '#111827', margin: '6px 0 3px' }}>
                {authTab === 'LOGIN' ? 'Đăng nhập tài khoản' : 'Đăng ký hội viên WinMart'}
              </h1>
              <p style={{ fontSize: '12.5px', color: '#6B7280', margin: 0 }}>
                {authTab === 'LOGIN'
                  ? 'Bắt đầu quản lý cửa hàng hoặc mua sắm ngay hôm nay!'
                  : 'Tạo tài khoản khách hàng WinX để tích & đổi điểm mua hàng'}
              </p>
            </div>

            <div className="wm-login-tabbar">
              <button
                type="button"
                className="wm-login-tabbtn"
                onClick={() => { setError(''); setGoogleNotice(''); setAuthTab('LOGIN'); }}
                style={{
                  background: authTab === 'LOGIN' ? '#FFFFFF' : 'transparent',
                  color: authTab === 'LOGIN' ? '#D32F2F' : '#4B5563',
                  boxShadow: authTab === 'LOGIN' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                className="wm-login-tabbtn"
                onClick={() => { setError(''); setGoogleNotice(''); setShowForgot(false); setAuthTab('REGISTER'); }}
                style={{
                  background: authTab === 'REGISTER' ? '#FFFFFF' : 'transparent',
                  color: authTab === 'REGISTER' ? '#D32F2F' : '#4B5563',
                  boxShadow: authTab === 'REGISTER' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                }}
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
                  borderRadius: '8px',
                  padding: '8px 10px',
                  fontSize: '12px',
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
                <div className="wm-login-input-wrap">
                  <span className="wm-login-input-icon">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
                    </svg>
                  </span>
                  <input
                    id="login-username"
                    className="wm-login-input"
                    value={tenTK}
                    onChange={(e) => setTenTK(e.target.value)}
                    placeholder="Tên đăng nhập (SĐT hoặc tài khoản)"
                    aria-label="Tên tài khoản hoặc SĐT"
                    autoComplete="username"
                    required
                  />
                </div>

                <div className="wm-login-input-wrap">
                  <span className="wm-login-input-icon">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="4" y="11" width="16" height="10" rx="2" />
                      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                    </svg>
                  </span>
                  <input
                    id="login-password"
                    className="wm-login-input"
                    style={{ paddingRight: '44px' }}
                    type={showPassword ? 'text' : 'password'}
                    value={matKhau}
                    onChange={(e) => setMatKhau(e.target.value)}
                    placeholder="Mật khẩu"
                    aria-label="Mật khẩu"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      color: '#6B7280',
                      cursor: 'pointer',
                      padding: '4px',
                      display: 'inline-flex',
                    }}
                  >
                    {showPassword ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M9.9 4.2A10.6 10.6 0 0 1 12 4c6.5 0 10 8 10 8a18 18 0 0 1-3.2 4.4" />
                        <path d="M6.6 6.6A17.7 17.7 0 0 0 2 12s3.5 8 10 8a9.8 9.8 0 0 0 5.4-1.6" />
                        <line x1="2" y1="2" x2="22" y2="22" />
                      </svg>
                    )}
                  </button>
                </div>

                {error && (
                  <div
                    role="alert"
                    style={{
                      background: '#FEF2F2',
                      border: '1px solid #FECACA',
                      borderRadius: '8px',
                      padding: '8px 10px',
                      color: '#B91C1C',
                      marginBottom: '10px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                    }}
                  >
                    {error}
                  </div>
                )}

                <button type="submit" className="wm-login-submit" disabled={submitting}>
                  <span>{submitting ? 'Đang xác thực...' : 'Đăng nhập'}</span>
                  {!submitting && (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <line x1="5" y1="12" x2="19" y2="12" />
                      <polyline points="13 6 19 12 13 18" />
                    </svg>
                  )}
                </button>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', fontSize: '12.5px' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#374151', cursor: 'pointer', fontWeight: 500 }}>
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      style={{ width: '15px', height: '15px', accentColor: '#D32F2F' }}
                    />
                    <span>Ghi nhớ đăng nhập</span>
                  </label>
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
                      fontWeight: 700,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                      padding: 0,
                    }}
                  >
                    Quên mật khẩu?
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '14px 0' }}>
                  <div style={{ flex: 1, height: '1px', background: '#E5E7EB' }} />
                  <span style={{ fontSize: '12px', color: '#6B7280', fontWeight: 500 }}>Hoặc</span>
                  <div style={{ flex: 1, height: '1px', background: '#E5E7EB' }} />
                </div>

                <button
                  type="button"
                  className="wm-login-google-btn"
                  onClick={() =>
                    setGoogleNotice('Hệ thống sử dụng tài khoản nội bộ & hội viên WinMart. Vui lòng nhập Tên đăng nhập và Mật khẩu phía trên.')
                  }
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z" />
                    <path fill="#FBBC05" d="M5.84 14.09A6.97 6.97 0 0 1 5.48 12c0-.73.13-1.44.36-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.77.43 3.45 1.18 4.93l3.66-2.84Z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z" />
                  </svg>
                  <span>Đăng nhập bằng Google</span>
                </button>

                {googleNotice && (
                  <div style={{ marginTop: '8px', background: '#FFF5F5', border: '1px solid #FECACA', color: '#991B1B', borderRadius: '8px', padding: '7px 10px', fontSize: '12px' }}>
                    {googleNotice}
                  </div>
                )}
              </form>
            ) : (
              <form onSubmit={handleRegisterCustomer}>
                <div className="wm-login-input-wrap">
                  <span className="wm-login-input-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92Z" />
                    </svg>
                  </span>
                  <input
                    id="reg-phone"
                    className="wm-login-input"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="Số điện thoại *"
                    required
                  />
                </div>

                <div className="wm-login-input-wrap">
                  <span className="wm-login-input-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
                    </svg>
                  </span>
                  <input
                    id="reg-name"
                    className="wm-login-input"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Họ và tên *"
                    required
                  />
                </div>

                <div className="wm-login-input-wrap">
                  <span className="wm-login-input-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 21v-2a4 4 0 0 0-3-3.87" />
                      <path d="M4 21v-2a4 4 0 0 1 3-3.87" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                  </span>
                  <input
                    id="reg-username"
                    className="wm-login-input"
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="Tên tài khoản (tùy chọn, mặc định SĐT)"
                  />
                </div>

                <div className="wm-login-input-wrap">
                  <span className="wm-login-input-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="4" y="11" width="16" height="10" rx="2" />
                      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                    </svg>
                  </span>
                  <input
                    id="reg-pwd"
                    className="wm-login-input"
                    style={{ paddingRight: '46px' }}
                    type={showRegPwd ? 'text' : 'password'}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Mật khẩu mới (>= 6 ký tự) *"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPwd((v) => !v)}
                    style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: '#6B7280', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    {showRegPwd ? 'Ẩn' : 'Hiện'}
                  </button>
                </div>

                <div className="wm-login-input-wrap">
                  <span className="wm-login-input-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m9 12 2 2 4-4" />
                      <rect x="4" y="11" width="16" height="10" rx="2" />
                      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                    </svg>
                  </span>
                  <input
                    id="reg-confirm"
                    className="wm-login-input"
                    type={showRegPwd ? 'text' : 'password'}
                    value={regConfirm}
                    onChange={(e) => setRegConfirm(e.target.value)}
                    placeholder="Xác nhận mật khẩu *"
                    required
                  />
                </div>

                {error && (
                  <div role="alert" style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 10px', color: '#B91C1C', marginBottom: '10px', fontSize: '12.5px', fontWeight: 600 }}>
                    {error}
                  </div>
                )}

                <button type="submit" className="wm-login-submit" disabled={submitting}>
                  <span>{submitting ? 'Đang tạo tài khoản...' : 'Đăng ký hội viên'}</span>
                </button>
              </form>
            )}

            {showForgot && (
              <form
                onSubmit={handleForgotSubmit}
                style={{
                  marginTop: '12px',
                  padding: '12px',
                  background: '#FFF5F5',
                  border: '1px solid #FECACA',
                  borderRadius: '10px',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#991B1B', marginBottom: '6px' }}>
                  Yêu cầu cấp lại mật khẩu
                </div>
                <input
                  value={forgotTenTK}
                  onChange={(e) => setForgotTenTK(e.target.value)}
                  placeholder="Nhập tên tài khoản"
                  style={{ width: '100%', marginBottom: '8px', padding: '7px 10px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '12.5px' }}
                />
                <input
                  value={forgotReason}
                  onChange={(e) => setForgotReason(e.target.value)}
                  placeholder="Ghi chú lý do (không bắt buộc)"
                  style={{ width: '100%', marginBottom: '8px', padding: '7px 10px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '12.5px' }}
                />
                {forgotMsg.text && (
                  <div style={{ fontSize: '12px', marginBottom: '8px', color: forgotMsg.type === 'error' ? '#B91C1C' : '#166534', fontWeight: 600 }}>
                    {forgotMsg.text}
                  </div>
                )}
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn-outline" style={{ padding: '4px 10px', fontSize: '12px', minHeight: 'auto' }} onClick={() => setShowForgot(false)}>Đóng</button>
                  <button type="submit" className="btn-red" disabled={sendingForgot} style={{ padding: '4px 12px', fontSize: '12px', minHeight: 'auto' }}>
                    {sendingForgot ? 'Đang gửi...' : 'Gửi yêu cầu'}
                  </button>
                </div>
              </form>
            )}

            {typeof onBackToCustomer === 'function' && (
              <div style={{ marginTop: '12px', textAlign: 'center' }}>
                <button
                  type="button"
                  onClick={returnToStorefront}
                  style={{ background: 'transparent', border: 'none', color: '#4B5563', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
                >
                  ← Quay lại trang mua sắm WinMart
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="wm-login-wave-footer">
          <div className="wm-login-wave-inner">
            <div className="wm-login-benefits">
              {BENEFIT_ITEMS.map((b) => (
                <div key={b.key} className="wm-login-benefit-item">
                  <div className="wm-login-benefit-circle">{b.icon}</div>
                  <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#1F2937', lineHeight: 1.2, whiteSpace: 'pre-line' }}>
                    {b.label}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ textAlign: 'right', lineHeight: 1.15 }}>
              <div style={{ fontSize: '20px', fontWeight: 900, color: '#E3181F', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span>WinMart</span>
                <span style={{ color: '#E3181F' }}>♥</span>
              </div>
              <div style={{ fontSize: '14.5px', fontWeight: 800, fontStyle: 'italic', color: '#B91C1C' }}>
                Luôn bên bạn!
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
