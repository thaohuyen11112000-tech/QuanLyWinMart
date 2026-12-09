import { useState } from 'react';
import { loginApi } from '../api';

export default function Login({ onLoginSuccess }) {
  const [tenTK, setTenTK] = useState('thu.ntm_cht');
  const [error, setError] = useState('');

  const handleLogin = async (acc) => {
    const target = (acc || tenTK).trim();
    if (!target) return setError('Vui lòng nhập tên tài khoản!');
    try {
      const user = await loginApi(target);
      localStorage.setItem('winmart_user', JSON.stringify(user));
      onLoginSuccess(user);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fdf2f2' }}>
      <div className="card" style={{ width: '400px', borderTop: '6px solid #D32F2F' }}>
        <h2 style={{ color: '#D32F2F', textAlign: 'center', marginBottom: '16px' }}>WINMART POS & MANAGEMENT</h2>
        <form onSubmit={(e) => { e.preventDefault(); handleLogin(); }}>
          <input
            value={tenTK}
            onChange={(e) => setTenTK(e.target.value)}
            placeholder="Tên tài khoản (thu.ntm_cht / thanh.hnt_ft)"
            style={{ width: '100%', marginBottom: '12px' }}
          />
          {error && <p style={{ color: '#b91c1c', marginBottom: '10px', fontSize: '13px' }}>{error}</p>}
          <button type="submit" className="btn-red" style={{ width: '100%' }}>ĐĂNG NHẬP</button>
        </form>
        <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
          <button type="button" className="btn-outline" style={{ flex: 1, fontSize: '12px' }} onClick={() => handleLogin('thu.ntm_cht')}>
            Demo Cửa hàng trưởng
          </button>
          <button type="button" className="btn-outline" style={{ flex: 1, fontSize: '12px' }} onClick={() => handleLogin('thanh.hnt_ft')}>
            Demo Thu ngân
          </button>
        </div>
      </div>
    </div>
  );
}
