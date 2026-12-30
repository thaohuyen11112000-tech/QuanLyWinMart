import { useEffect, useState } from 'react';
import loginBgWinmart from '../assets/login-bg-winmart.png';
import WinMartLogo from '../components/WinMartLogo.jsx';
import {
  forgotPasswordApi,
  loginApi,
  registerCustomerAccountApi,
  resetPasswordViaSmsApi,
  sendSmsOtpApi,
  verifySmsOtpLoginApi,
  warmUpAuthServerApi,
} from '../api';

const REMEMBER_USER_KEY = 'winmart_remembered_username';

const BENEFIT_ITEMS = [
  {
    key: 'variety',
    label: 'Sản phẩm\nđa dạng',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#DF1A22" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="9.5" cy="19.5" r="1.5" fill="#DF1A22" stroke="none" />
        <circle cx="17.5" cy="19.5" r="1.5" fill="#DF1A22" stroke="none" />
        <path d="M3 4.5h2.2l2.1 9.8a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20.3 7.5H6.4" />
        <path d="M9 10.5h7.5" />
      </svg>
    ),
  },
  {
    key: 'quality',
    label: 'Chất lượng\nđảm bảo',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="#DF1A22" aria-hidden="true">
        <path d="M12 2.5l7 3v5.2c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V5.5l7-3Z" />
        <path d="m9.2 12 2 2 3.8-4" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    key: 'fast',
    label: 'Giao hàng\nnhanh chóng',
    icon: (
      <svg width="21" height="21" viewBox="0 0 24 24" fill="#DF1A22" aria-hidden="true">
        <rect x="2" y="6.5" width="13" height="9" rx="1.8" />
        <path d="M15 9.2h4l2.8 2.9v3.4H15V9.2Z" />
        <circle cx="7" cy="18" r="2" fill="#FFFFFF" stroke="#DF1A22" strokeWidth="1.8" />
        <circle cx="18" cy="18" r="2" fill="#FFFFFF" stroke="#DF1A22" strokeWidth="1.8" />
      </svg>
    ),
  },
  {
    key: 'promo',
    label: 'Nhiều ưu đãi\nhấp dẫn',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#DF1A22" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="8.5" width="18" height="3.8" rx="1" fill="#DF1A22" />
        <path d="M5 12.3v7.7h14v-7.7" fill="#DF1A22" />
        <path d="M12 8.5V20" stroke="#FFFFFF" strokeWidth="2" />
        <path d="M12 8.5H8.5a2 2 0 1 1 0-4C10.5 4.5 12 8.5 12 8.5Z" />
        <path d="M12 8.5h3.5a2 2 0 1 0 0-4C13.5 4.5 12 8.5 12 8.5Z" />
      </svg>
    ),
  },
];

function HeroSloganSvg() {
  return (
    <svg
      className="wm-login-hero-svg"
      viewBox="0 0 610 192"
      fill="none"
      role="img"
      aria-label="WinMart Tươi ngon thượng hạng - Mua sắm dễ dàng, Sống tiện lợi hơn"
    >
      <g transform="rotate(-2.4 300 95)">
        {/* Yellow burst rays top-left */}
        <line x1="94" y1="30" x2="66" y2="16" stroke="#FBBF24" strokeWidth="6.5" strokeLinecap="round" />
        <line x1="112" y1="18" x2="100" y2="3" stroke="#FBBF24" strokeWidth="6.5" strokeLinecap="round" />
        <line x1="87" y1="50" x2="58" y2="55" stroke="#FBBF24" strokeWidth="6.5" strokeLinecap="round" />

        {/* Line 1: WinMart® matching shared WinMartLogo geometry + crisp white sticker outline */}
        <g transform="translate(136, 4) scale(1.26)">
          <path
            d="M11 10.5C13.6 9.9 15.8 11.4 16.7 14.3L22.3 32.1L27.9 16.6C28.8 14.1 30.8 12.8 33.1 12.8C35.4 12.8 37.3 14.1 38.2 16.6L43.5 32.1L49.4 13.7C50.2 11.1 52.3 9.7 54.8 10.3C57.2 10.9 58.6 13.1 57.8 15.8L48.7 41.4C47.7 44.1 45.6 45.4 43.2 45.4C40.7 45.4 38.7 44 37.7 41.3L33 27.9L28 41.3C27 44 25 45.4 22.5 45.4C20.1 45.4 18 44.1 17 41.4L8.2 16.3C7.3 13.7 8.6 11.1 11 10.5Z"
            fill="#DF1A22"
            stroke="#FFFFFF"
            strokeWidth="10"
            strokeLinejoin="round"
            strokeLinecap="round"
            paintOrder="stroke fill"
          />
          <text
            x="61"
            y="40.5"
            fill="#DF1A22"
            stroke="#FFFFFF"
            strokeWidth="10"
            strokeLinejoin="round"
            strokeLinecap="round"
            paintOrder="stroke fill"
            fontSize="35.5"
            fontWeight="900"
            fontFamily="'Nunito', 'Quicksand', 'Segoe UI Rounded', 'Arial Rounded MT Bold', 'Segoe UI', Arial, sans-serif"
            letterSpacing="-0.8"
          >
            inMart
          </text>
          <text
            x="176"
            y="19"
            fill="#DF1A22"
            stroke="#FFFFFF"
            strokeWidth="4.5"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            fontSize="13.5"
            fontWeight="800"
            fontFamily="'Segoe UI', Arial, sans-serif"
          >
            ®
          </text>
        </g>

        {/* Line 2: Tươi ngon thượng hạng + hand-drawn red heart */}
        <text
          x="266"
          y="116"
          textAnchor="middle"
          fill="#D8161E"
          stroke="#FFFFFF"
          strokeWidth="11"
          strokeLinejoin="round"
          strokeLinecap="round"
          paintOrder="stroke fill"
          fontSize="38"
          fontWeight="900"
          fontStyle="italic"
          fontFamily="'Nunito', 'Segoe UI', Georgia, sans-serif"
        >
          Tươi ngon thượng hạng
        </text>

        {/* Hand-drawn outline heart */}
        <g transform="translate(498, 82) rotate(8)">
          <path
            d="M19 32 C8.5 23.5 2 17 2 10 C2 5 6 1.5 10.8 1.5 C14 1.5 16.8 3.2 19 6.2 C21.2 3.2 24 1.5 27.2 1.5 C32 1.5 36 5 36 10 C36 17 29.5 23.5 19 32 Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="8.5"
            strokeLinejoin="round"
          />
          <path
            d="M19 32 C8.5 23.5 2 17 2 10 C2 5 6 1.5 10.8 1.5 C14 1.5 16.8 3.2 19 6.2 C21.2 3.2 24 1.5 27.2 1.5 C32 1.5 36 5 36 10 C36 17 29.5 23.5 19 32 Z"
            fill="none"
            stroke="#DF1A22"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </g>

        {/* Curved golden yellow brush underline */}
        <path
          d="M84 139 Q 282 122 492 137"
          stroke="#FBBF24"
          strokeWidth="6.5"
          strokeLinecap="round"
          fill="none"
        />

        {/* Subtitle */}
        <text
          x="290"
          y="169"
          textAnchor="middle"
          fill="#1E293B"
          stroke="#FFFFFF"
          strokeWidth="5"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          fontSize="17.5"
          fontWeight="800"
          fontStyle="italic"
          fontFamily="'Segoe UI', Arial, sans-serif"
        >
          Mua sắm dễ dàng  •  Sống tiện lợi hơn
        </text>
      </g>
    </svg>
  );
}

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
  const [useSmsLogin, setUseSmsLogin] = useState(false);
  const [smsOtp, setSmsOtp] = useState('');
  const [smsCooldown, setSmsCooldown] = useState(0);
  const [sendingSms, setSendingSms] = useState(false);
  const [smsBanner, setSmsBanner] = useState(null); // { ok, phone, demoOtp, text, channel }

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
  const [regSmsOtp, setRegSmsOtp] = useState('');
  const [showRegPwd, setShowRegPwd] = useState(false);

  const [showForgot, setShowForgot] = useState(false);
  const [forgotTenTK, setForgotTenTK] = useState('');
  const [forgotReason, setForgotReason] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPwd, setForgotNewPwd] = useState('');
  const [forgotMsg, setForgotMsg] = useState({ type: '', text: '' });
  const [sendingForgot, setSendingForgot] = useState(false);

  useEffect(() => {
    if (smsCooldown <= 0) return undefined;
    const t = setTimeout(() => setSmsCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [smsCooldown]);

  const handleSendSmsOtp = async (purpose, targetInput) => {
    const cleanTarget = String(targetInput || '').trim();
    if (!cleanTarget) {
      setError(
        purpose === 'REGISTER'
          ? 'Vui lòng nhập số điện thoại trước khi bấm Gửi mã SMS.'
          : 'Vui lòng nhập SĐT hoặc tên tài khoản trước khi gửi mã xác thực SMS.'
      );
      return;
    }
    setError('');
    setGoogleNotice('');
    setSendingSms(true);
    try {
      const res = await sendSmsOtpApi({ target: cleanTarget, purpose });
      setSmsCooldown(Number(res?.cooldown || 25));
      setSmsBanner({
        ok: true,
        phone: res?.phone || cleanTarget,
        demoOtp: res?.demo_otp || '',
        channel: res?.channel || 'SMS',
        text: res?.message || `Đã gửi mã xác thực 6 số qua SMS tới ${res?.phone || cleanTarget}.`,
      });
    } catch (err) {
      setSmsBanner(null);
      setError(String(err?.message || 'Không thể gửi mã xác thực SMS.'));
    } finally {
      setSendingSms(false);
    }
  };

  const handleLogin = async () => {
    const target = tenTK.trim();
    const pwd = matKhau;
    const otp = smsOtp.replace(/\D/g, '');
    if (!target) {
      setError('Vui lòng nhập tên tài khoản hoặc số điện thoại!');
      return;
    }
    if (!pwd && otp.length !== 6) {
      setError('Vui lòng nhập mật khẩu hoặc gửi & nhập mã xác thực SMS (6 số)!');
      return;
    }
    setError('');
    setGoogleNotice('');
    setSubmitting(true);
    try {
      const user =
        otp.length > 0
          ? await verifySmsOtpLoginApi({ target, code: otp, MatKhau: pwd })
          : await loginApi(target, pwd);
      try {
        if (rememberMe) localStorage.setItem(REMEMBER_USER_KEY, target);
        else localStorage.removeItem(REMEMBER_USER_KEY);
      } catch {}
      localStorage.setItem('winmart_user', JSON.stringify(user));
      onLoginSuccess(user);
    } catch (e) {
      setError(String(e?.message || 'Tên tài khoản, mật khẩu hoặc mã xác thực SMS không chính xác.'));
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
        otp_code: regSmsOtp.replace(/\D/g, ''),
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
      setForgotMsg({ type: 'error', text: 'Vui lòng nhập tên tài khoản hoặc SĐT cần cấp lại.' });
      return;
    }
    setSendingForgot(true);
    setForgotMsg({ type: '', text: '' });
    try {
      const cleanOtp = forgotOtp.replace(/\D/g, '');
      if (cleanOtp.length === 6 && forgotNewPwd) {
        const res = await resetPasswordViaSmsApi({
          target,
          code: cleanOtp,
          new_password: forgotNewPwd,
          confirm_password: forgotNewPwd,
        });
        setForgotMsg({ type: 'ok', text: res?.message || 'Đặt lại mật khẩu thành công qua SMS OTP.' });
        setForgotOtp('');
        setForgotNewPwd('');
      } else {
        const res = await forgotPasswordApi(target, forgotReason);
        setForgotMsg({
          type: 'ok',
          text: res?.message || 'Yêu cầu cấp lại mật khẩu đã được gửi tới Cửa hàng trưởng.',
        });
        setForgotReason('');
      }
    } catch (err) {
      setForgotMsg({ type: 'error', text: err?.message || 'Không thể xử lý yêu cầu cấp lại mật khẩu.' });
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
          background: #E8F4FD;
          font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
          position: relative;
          isolation: isolate;
        }
        .wm-login-page::before,
        .wm-login-page::after,
        .wm-login-stage::before,
        .wm-login-stage::after {
          content: none !important;
          display: none !important;
        }
        .wm-login-topbar {
          background: linear-gradient(90deg, #CC121B 0%, #DF1A22 50%, #C8121B 100%);
          color: #FFFFFF;
          height: 60px;
          padding: 0 28px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          box-shadow: 0 2px 12px rgba(165, 16, 24, 0.25);
          position: relative;
          z-index: 20;
        }
        .wm-login-topbar-inner {
          width: 100%;
          max-width: 1360px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 18px;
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
          flex: 1 1 360px;
          max-width: 500px;
          height: 39px;
          background: #FFFFFF;
          border-radius: 999px;
          padding: 0 16px;
          display: flex;
          align-items: center;
          gap: 10px;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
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
        .wm-login-search input::placeholder {
          color: #6B7280;
        }
        .wm-login-nav-right {
          display: flex;
          align-items: center;
          gap: 14px;
          flex-shrink: 0;
        }
        .wm-login-loc-btn {
          background: transparent;
          color: #FFFFFF;
          border: none;
          padding: 4px 14px 4px 4px;
          border-right: 1px solid rgba(255, 255, 255, 0.32);
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          cursor: pointer;
          text-align: left;
          white-space: nowrap;
        }
        .wm-login-cart-btn {
          background: transparent;
          border: none;
          color: #FFFFFF;
          font-size: 13px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          cursor: pointer;
          white-space: nowrap;
          padding: 4px 6px;
        }
        .wm-login-active-pill {
          background: rgba(255, 255, 255, 0.1);
          border: 1.5px solid rgba(255, 255, 255, 0.88);
          color: #FFFFFF;
          border-radius: 999px;
          height: 36px;
          padding: 0 18px 0 13px;
          font-size: 13px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          white-space: nowrap;
          box-sizing: border-box;
        }
        .wm-login-stage {
          flex: 1;
          position: relative;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          background-color: #DCEEFF;
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
          filter: none;
          backdrop-filter: none;
          -webkit-backdrop-filter: none;
          transform: none;
          overflow-x: hidden;
          overflow-y: visible;
        }
        .wm-login-stage-grid {
          width: 100%;
          max-width: 1380px;
          margin: 0 auto;
          padding: 18px 5% 18px 4%;
          flex: 1;
          display: grid;
          grid-template-columns: minmax(0, 1.3fr) minmax(410px, 448px);
          gap: 28px;
          align-items: center;
          position: relative;
          z-index: 2;
        }
        .wm-login-hero-copy {
          align-self: flex-start;
          padding-top: 2px;
          padding-left: 4.5%;
          max-width: 590px;
          text-align: center;
          transform: none;
          filter: none;
          user-select: none;
        }
        .wm-login-hero-svg {
          width: 100%;
          max-width: 545px;
          height: auto;
          display: block;
          margin: 0 auto;
          filter: none;
        }
        .wm-login-card {
          position: relative;
          z-index: 5;
          isolation: isolate;
          background: #FFFFFF;
          opacity: 1;
          filter: none;
          backdrop-filter: none;
          -webkit-backdrop-filter: none;
          border-radius: 22px;
          padding: 30px 34px 28px;
          box-shadow: 0 20px 48px rgba(15, 23, 42, 0.15);
          border: 1px solid #F1F5F9;
          width: 100%;
          box-sizing: border-box;
        }
        .wm-login-card-close {
          position: absolute;
          top: 14px;
          right: 14px;
          width: 28px;
          height: 28px;
          border-radius: 999px;
          border: none;
          background: transparent;
          color: #9CA3AF;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease;
        }
        .wm-login-card-close:hover {
          background: #F3F4F6;
          color: #DF1A22;
        }
        .wm-login-input-wrap {
          position: relative;
          margin-bottom: 13px;
        }
        .wm-login-input-icon {
          position: absolute;
          left: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: #6B7280;
          display: inline-flex;
          pointer-events: none;
        }
        .wm-login-input {
          width: 100%;
          height: 46px;
          border: 1px solid #E5E7EB;
          border-radius: 10px;
          padding: 8px 14px 8px 42px;
          font-size: 13.5px;
          color: #111827;
          background-color: #FFFFFF !important;
          background: #FFFFFF !important;
          box-sizing: border-box;
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .wm-login-input:-webkit-autofill,
        .wm-login-input:-webkit-autofill:hover,
        .wm-login-input:-webkit-autofill:focus,
        .wm-login-input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 1000px #FFFFFF inset !important;
          box-shadow: 0 0 0 1000px #FFFFFF inset !important;
          -webkit-text-fill-color: #111827 !important;
          caret-color: #111827;
          transition: background-color 99999s ease-in-out 0s;
        }
        .wm-login-input::placeholder {
          color: #6B7280;
        }
        .wm-login-input:focus {
          outline: none;
          border-color: #DF1A22;
          box-shadow: 0 0 0 3px rgba(223, 26, 34, 0.12);
        }
        .wm-login-sms-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 10px;
        }
        .wm-login-sms-send-btn {
          height: 43px;
          padding: 0 12px;
          border-radius: 10px;
          border: 1.5px solid #FCA5A5;
          background: #FFF5F5;
          color: #C8121B;
          font-size: 12.5px;
          font-weight: 700;
          white-space: nowrap;
          cursor: pointer;
          flex-shrink: 0;
          transition: all 0.15s ease;
        }
        .wm-login-sms-send-btn:hover:not(:disabled) {
          background: #FEE2E2;
          border-color: #DF1A22;
        }
        .wm-login-sms-send-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .wm-login-sms-toast {
          background: #ECFDF5;
          border: 1px solid #A7F3D0;
          color: #065F46;
          border-radius: 9px;
          padding: 8px 10px;
          font-size: 12px;
          margin-bottom: 10px;
          line-height: 1.4;
        }
        .wm-login-submit {
          width: 100%;
          height: 44px;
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
          transition: filter 0.15s ease;
        }
        .wm-login-submit:hover:not(:disabled) {
          filter: brightness(1.04);
        }
        .wm-login-submit:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }
        .wm-login-google-btn {
          width: 100%;
          height: 44px;
          border: 1.5px solid #D1D5DB;
          border-radius: 10px;
          background: #FFFFFF !important;
          color: #1F2937 !important;
          opacity: 1 !important;
          filter: none !important;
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
          border-color: #9CA3AF;
        }
        .wm-login-wave-footer {
          position: relative;
          z-index: 3;
          padding: 32px 32px 26px;
          margin-top: -8px;
          flex-shrink: 0;
        }
        .wm-login-wave-bg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          pointer-events: none;
          z-index: 0;
        }
        .wm-login-wave-inner {
          position: relative;
          z-index: 2;
          max-width: 1360px;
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
          gap: 28px;
          flex-wrap: wrap;
        }
        .wm-login-benefit-item {
          display: inline-flex;
          align-items: center;
          gap: 10px;
        }
        .wm-login-benefit-circle {
          width: 44px;
          height: 44px;
          border-radius: 999px;
          background: #FDE5E6;
          border: 2px solid #FECACA;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 10px rgba(211, 47, 47, 0.14);
          flex-shrink: 0;
        }
        .wm-login-signature {
          text-align: center;
          line-height: 1.1;
          transform: rotate(-3.5deg);
          padding-right: 48px;
          padding-bottom: 14px;
        }
        @media (max-width: 980px) {
          .wm-login-stage { background-position: center; }
          .wm-login-stage-grid { grid-template-columns: 1fr; padding: 14px 16px 26px; gap: 10px; }
          .wm-login-hero-copy { padding-left: 0; margin: 0 auto; max-width: 480px; }
          .wm-login-card { max-width: 430px; margin: 0 auto; }
          .wm-login-loc-btn { display: none; }
          .wm-login-signature { padding-right: 0; }
        }
        @media (max-width: 640px) {
          .wm-login-topbar { padding: 0 14px; }
          .wm-login-search { display: none; }
          .wm-login-benefits { gap: 14px; }
          .wm-login-wave-footer { padding: 24px 16px 24px; }
        }
      `}</style>

      <header className="wm-login-topbar">
        <div className="wm-login-topbar-inner">
          <button
            type="button"
            className="wm-login-brand-btn"
            onClick={returnToStorefront}
            aria-label="Về trang chủ WinMart"
          >
            <WinMartLogo color="#FFFFFF" width={144} height={36} />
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
            <button type="button" className="wm-login-loc-btn" onClick={returnToStorefront} title="Quay lại cửa hàng WinMart">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z" />
              </svg>
              <span style={{ lineHeight: 1.25, whiteSpace: 'nowrap' }}>
                <b style={{ display: 'block', fontSize: '12px', fontWeight: 700 }}>Giao Hàng</b>
                <span style={{ fontSize: '10.5px', opacity: 0.94 }}>Phường Tràng Tiền, Quận Hoàn Kiếm...</span>
              </span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginLeft: '2px', opacity: 0.92 }}>
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            <button type="button" className="wm-login-cart-btn" onClick={returnToStorefront} title="Quay lại giỏ hàng WinMart">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="9.5" cy="19.5" r="1.4" fill="#FFFFFF" stroke="none" />
                <circle cx="17.5" cy="19.5" r="1.4" fill="#FFFFFF" stroke="none" />
                <path d="M3 4.5h2.1l2.1 9.8a1 1 0 0 0 1 .8h9.4a1 1 0 0 0 1-.8l1.6-6.8H6.3" />
              </svg>
              <span>Giỏ hàng (0)</span>
            </button>

            <span className="wm-login-active-pill">
              <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="10.5" fill="#FFFFFF" />
                <circle cx="12" cy="9.2" r="3.1" fill="#D5141D" />
                <path d="M6.8 17.5c1.1-2.4 3-3.6 5.2-3.6s4.1 1.2 5.2 3.6a8.2 8.2 0 0 1-10.4 0Z" fill="#D5141D" />
              </svg>
              <span>Đăng nhập</span>
            </span>
          </div>
        </div>
      </header>

      <div
        className="wm-login-stage"
        style={{ backgroundImage: `url(${loginBgWinmart})` }}
      >
        <div className="wm-login-stage-grid">
          <div className="wm-login-hero-copy">
            <HeroSloganSvg />
          </div>

          <div className="wm-login-card">
            {typeof onBackToCustomer === 'function' && (
              <button
                type="button"
                className="wm-login-card-close"
                onClick={returnToStorefront}
                aria-label="Quay lại cửa hàng WinMart"
                title="Quay lại cửa hàng WinMart"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            )}

            <div style={{ textAlign: 'center', marginBottom: '18px' }}>
              <div style={{ display: 'inline-flex', justifyContent: 'center', marginBottom: '4px' }}>
                <WinMartLogo color="#DF1A22" regColor="#DF1A22" width={144} height={36} />
              </div>
              <h1 style={{ fontSize: '23px', fontWeight: 800, color: '#1F2937', margin: '4px 0 4px' }}>
                {authTab === 'LOGIN' ? 'Đăng nhập tài khoản' : 'Đăng ký hội viên WinMart'}
              </h1>
              <p style={{ fontSize: '13px', color: '#4B5563', margin: 0 }}>
                {authTab === 'LOGIN'
                  ? 'Bắt đầu quản lý cửa hàng của bạn ngay hôm nay!'
                  : 'Tạo tài khoản khách hàng WinX & xác thực qua SMS'}
              </p>
              <div
                aria-hidden="true"
                style={{
                  width: '46px',
                  height: '3px',
                  borderRadius: '999px',
                  background: '#DF1A22',
                  margin: '10px auto 0',
                }}
              />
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
                  marginBottom: '10px',
                }}
              >
                {lockMessage}
              </div>
            )}

            {smsBanner && (
              <div className="wm-login-sms-toast" role="status">
                <div style={{ fontWeight: 700 }}>{smsBanner.text}</div>
                {smsBanner.demoOtp && (
                  <div style={{ marginTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <span>
                      Tin nhắn SMS ({smsBanner.phone}): Mã OTP <b style={{ fontSize: '13px', letterSpacing: '0.6px' }}>{smsBanner.demoOtp}</b>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (authTab === 'LOGIN') setSmsOtp(smsBanner.demoOtp);
                        else setRegSmsOtp(smsBanner.demoOtp);
                      }}
                      style={{
                        background: '#065F46',
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: '6px',
                        padding: '3px 8px',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Điền mã OTP
                    </button>
                  </div>
                )}
              </div>
            )}

            {authTab === 'LOGIN' ? (
              <form
                autoComplete="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleLogin();
                }}
              >
                <div className="wm-login-input-wrap">
                  <span className="wm-login-input-icon">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
                    </svg>
                  </span>
                  <input
                    id="login-username"
                    name="wm_login_user"
                    className="wm-login-input"
                    value={tenTK}
                    onChange={(e) => setTenTK(e.target.value)}
                    placeholder="Tên đăng nhập (SĐT hoặc Email)"
                    aria-label="Tên đăng nhập (SĐT hoặc Email)"
                    autoComplete="off"
                    required
                  />
                </div>

                <div className="wm-login-input-wrap">
                  <span className="wm-login-input-icon">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="4" y="11" width="16" height="10" rx="2" />
                      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                    </svg>
                  </span>
                  <input
                    id="login-password"
                    name="wm_login_pass"
                    className="wm-login-input"
                    style={{ paddingRight: '44px' }}
                    type={showPassword ? 'text' : 'password'}
                    value={matKhau}
                    onChange={(e) => setMatKhau(e.target.value)}
                    placeholder="Mật khẩu"
                    aria-label="Mật khẩu"
                    autoComplete="off"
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

                {/* Mã xác thực SMS (mở gọn khi chọn xác thực SMS OTP) */}
                {useSmsLogin && (
                  <div className="wm-login-sms-row">
                    <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                      <span className="wm-login-input-icon">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                        </svg>
                      </span>
                      <input
                        id="login-sms-otp"
                        className="wm-login-input"
                        value={smsOtp}
                        onChange={(e) => setSmsOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Mã xác thực SMS (6 số)"
                        aria-label="Mã xác thực SMS"
                        inputMode="numeric"
                        maxLength={6}
                      />
                    </div>
                    <button
                      type="button"
                      className="wm-login-sms-send-btn"
                      disabled={sendingSms || smsCooldown > 0}
                      onClick={() => handleSendSmsOtp('LOGIN', tenTK)}
                    >
                      {sendingSms ? 'Đang gửi...' : smsCooldown > 0 ? `Gửi lại (${smsCooldown}s)` : 'Gửi mã SMS'}
                    </button>
                  </div>
                )}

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

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '13px', fontSize: '12.5px', gap: '8px', flexWrap: 'wrap' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', color: '#374151', cursor: 'pointer', fontWeight: 500 }}>
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      style={{ width: '15px', height: '15px', accentColor: '#DF1A22' }}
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
                      color: '#DF1A22',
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

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '15px 0 14px' }}>
                  <div style={{ flex: 1, height: '1px', background: '#E5E7EB' }} />
                  <span style={{ fontSize: '12.5px', color: '#6B7280', fontWeight: 500 }}>Hoặc</span>
                  <div style={{ flex: 1, height: '1px', background: '#E5E7EB' }} />
                </div>

                <button
                  type="button"
                  className="wm-login-google-btn"
                  style={{ height: '44px' }}
                  onClick={() =>
                    setGoogleNotice('Bạn có thể nhập SĐT & xác thực bằng mã SMS OTP, hoặc đăng ký tài khoản hội viên WinMart.')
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
                  <div style={{ marginTop: '10px', background: '#FFF5F5', border: '1px solid #FECACA', color: '#991B1B', borderRadius: '8px', padding: '8px 10px', fontSize: '12px' }}>
                    <div>{googleNotice}</div>
                    <div style={{ display: 'flex', gap: '12px', marginTop: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setUseSmsLogin((v) => !v)}
                        style={{ background: 'transparent', border: 'none', color: '#B91C1C', fontSize: '12px', fontWeight: 700, cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                      >
                        {useSmsLogin ? 'Ẩn đăng nhập SMS OTP' : 'Đăng nhập bằng SMS OTP'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setError(''); setGoogleNotice(''); setShowForgot(false); setAuthTab('REGISTER'); }}
                        style={{ background: 'transparent', border: 'none', color: '#DF1A22', fontSize: '12px', fontWeight: 700, cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                      >
                        Đăng ký hội viên WinMart
                      </button>
                    </div>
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

                <div className="wm-login-sms-row">
                  <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                    <span className="wm-login-input-icon">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                    </span>
                    <input
                      id="reg-sms-otp"
                      className="wm-login-input"
                      value={regSmsOtp}
                      onChange={(e) => setRegSmsOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Mã xác thực SMS (6 số)"
                      inputMode="numeric"
                      maxLength={6}
                    />
                  </div>
                  <button
                    type="button"
                    className="wm-login-sms-send-btn"
                    disabled={sendingSms || smsCooldown > 0}
                    onClick={() => handleSendSmsOtp('REGISTER', regPhone)}
                  >
                    {sendingSms ? 'Đang gửi...' : smsCooldown > 0 ? `Gửi lại (${smsCooldown}s)` : 'Gửi mã SMS'}
                  </button>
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
                <div style={{ textAlign: 'center', marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => { setError(''); setAuthTab('LOGIN'); }}
                    style={{ background: 'transparent', border: 'none', color: '#DF1A22', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    ← Quay lại Đăng nhập
                  </button>
                </div>
              </form>
            )}

            {showForgot && (
              <form
                onSubmit={handleForgotSubmit}
                style={{
                  marginTop: '10px',
                  padding: '11px',
                  background: '#FFF5F5',
                  border: '1px solid #FECACA',
                  borderRadius: '10px',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#991B1B', marginBottom: '6px' }}>
                  Khôi phục mật khẩu (SMS OTP hoặc gửi Cửa hàng trưởng)
                </div>
                <div style={{ display: 'flex', gap: '6px', marginBottom: '6px' }}>
                  <input
                    value={forgotTenTK}
                    onChange={(e) => setForgotTenTK(e.target.value)}
                    placeholder="Nhập tên tài khoản hoặc SĐT"
                    style={{ flex: 1, padding: '6px 9px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '12px', background: '#FFFFFF' }}
                  />
                  <button
                    type="button"
                    disabled={sendingSms || smsCooldown > 0}
                    onClick={() => handleSendSmsOtp('RESET', forgotTenTK || tenTK)}
                    style={{ padding: '5px 9px', borderRadius: '8px', border: '1px solid #FCA5A5', background: '#FFFFFF', color: '#C8121B', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    {smsCooldown > 0 ? `${smsCooldown}s` : 'Gửi OTP SMS'}
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '6px' }}>
                  <input
                    value={forgotOtp}
                    onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Mã OTP (nếu đổi ngay)"
                    style={{ padding: '6px 9px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '12px', background: '#FFFFFF' }}
                  />
                  <input
                    type="password"
                    value={forgotNewPwd}
                    onChange={(e) => setForgotNewPwd(e.target.value)}
                    placeholder="Mật khẩu mới (nếu có OTP)"
                    style={{ padding: '6px 9px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '12px', background: '#FFFFFF' }}
                  />
                </div>
                <input
                  value={forgotReason}
                  onChange={(e) => setForgotReason(e.target.value)}
                  placeholder="Hoặc ghi chú gửi Cửa hàng trưởng"
                  style={{ width: '100%', marginBottom: '6px', padding: '6px 9px', border: '1px solid #D1D5DB', borderRadius: '8px', fontSize: '12px', background: '#FFFFFF' }}
                />
                {forgotMsg.text && (
                  <div style={{ fontSize: '12px', marginBottom: '6px', color: forgotMsg.type === 'error' ? '#B91C1C' : '#166534', fontWeight: 600 }}>
                    {forgotMsg.text}
                  </div>
                )}
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn-outline" style={{ padding: '4px 10px', fontSize: '12px', minHeight: 'auto' }} onClick={() => setShowForgot(false)}>Đóng</button>
                  <button type="submit" className="btn-red" disabled={sendingForgot} style={{ padding: '4px 12px', fontSize: '12px', minHeight: 'auto' }}>
                    {sendingForgot ? 'Đang xử lý...' : forgotOtp.length === 6 ? 'Đặt lại mật khẩu' : 'Gửi yêu cầu'}
                  </button>
                </div>
              </form>
            )}

            {authTab !== 'LOGIN' && typeof onBackToCustomer === 'function' && (
              <div style={{ marginTop: '8px', textAlign: 'center' }}>
                <button
                  type="button"
                  onClick={returnToStorefront}
                  style={{ background: 'transparent', border: 'none', color: '#6B7280', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                >
                  ← Quay lại trang mua sắm WinMart
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="wm-login-wave-footer">
          <svg
            className="wm-login-wave-bg"
            viewBox="0 0 1440 150"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {/* Cream layer */}
            <path
              d="M0,18 C240,-6 470,42 740,34 C1020,25 1230,4 1440,22 L1440,150 L0,150 Z"
              fill="#FAF1DE"
            />
            {/* Golden yellow middle wave */}
            <path
              d="M0,130 C320,110 680,144 1040,126 C1220,118 1350,108 1440,98 L1440,150 L0,150 Z"
              fill="#F6B933"
            />
            {/* WinMart crimson bottom wave */}
            <path
              d="M0,139 C360,124 740,148 1090,134 C1250,126 1365,118 1440,110 L1440,150 L0,150 Z"
              fill="#D8161E"
            />
          </svg>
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

            <div className="wm-login-signature">
              <div style={{ fontSize: '21px', fontWeight: 900, fontStyle: 'italic', color: '#DF1A22', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span>WinMart</span>
                <svg width="20" height="19" viewBox="0 0 24 24" fill="none" stroke="#DF1A22" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 20.5s-7-4.5-9-9a5 5 0 0 1 9-4 5 5 0 0 1 9 4c-2 4.5-9 9-9 9Z" />
                </svg>
              </div>
              <div style={{ fontSize: '16px', fontWeight: 900, fontStyle: 'italic', color: '#111827', marginTop: '1px' }}>
                Luôn bên bạn!
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
