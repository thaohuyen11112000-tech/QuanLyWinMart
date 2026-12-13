import { useState } from 'react';
import { loginApi } from '../api';

export default function Login({ onLoginSuccess }) {
  const [tenTK, setTenTK] = useState('thu.ntm_cht');
  const [error, setError] = useState('');

  const handleLogin = async (acc) => {
    const target = (acc || tenTK).trim();
    if (!target) return setError('Vui lòng nhập tên tài khoản!');
    setError('');
    try {
      const user = await loginApi(target);
      localStorage.setItem('winmart_user', JSON.stringify(user));
      onLoginSuccess(user);
    } catch (e) {
      setError(e.message);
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
          maxWidth: '400px',
          paddingTop: '24px',
          boxShadow: 'inset 0 6px 0 #D32F2F, 0 1px 4px rgba(0, 0, 0, 0.08)',
          overflow: 'hidden',
        }}
      >
        <h2
          style={{
            color: '#D32F2F',
            textAlign: 'center',
            marginBottom: '18px',
            fontSize: '20px',
          }}
        >
          WINMART POS & MANAGEMENT
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLogin();
          }}
        >
          <label htmlFor="login-username">Tên tài khoản</label>
          <input
            id="login-username"
            value={tenTK}
            onChange={(e) => setTenTK(e.target.value)}
            placeholder="Tên tài khoản (thu.ntm_cht / thanh.hnt_ft)"
            style={{
              width: '100%',
              marginBottom: '12px',
              minHeight: '42px',
            }}
          />
          {error && (
            <p
              role="alert"
              style={{
                color: '#b91c1c',
                marginBottom: '10px',
                fontSize: '13px',
              }}
            >
              {error}
            </p>
          )}
          <button
            type="submit"
            className="btn-red"
            style={{ width: '100%', minHeight: '44px' }}
          >
            ĐĂNG NHẬP
          </button>
        </form>
        <div style={{ display: 'flex', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-outline"
            style={{ flex: '1 1 140px', fontSize: '12px', minHeight: '44px' }}
            onClick={() => handleLogin('thu.ntm_cht')}
          >
            Demo Cửa hàng trưởng
          </button>
          <button
            type="button"
            className="btn-outline"
            style={{ flex: '1 1 140px', fontSize: '12px', minHeight: '44px' }}
            onClick={() => handleLogin('thanh.hnt_ft')}
          >
            Demo Thu ngân
          </button>
        </div>
      </div>
    </div>
  );
}