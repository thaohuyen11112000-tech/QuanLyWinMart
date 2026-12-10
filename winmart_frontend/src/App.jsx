import { useState } from 'react';
import Login from './pages/Login.jsx';
import PosPage from './pages/PosPage.jsx';
import WarehousePage from './pages/WarehousePage.jsx';
import ReportPage from './pages/ReportPage.jsx';
import ManagerPage from './pages/ManagerPage.jsx';

export function normalizeUser(raw) {
  const u = raw?.user ?? raw?.data ?? raw ?? {};
  return {
    ...u,
    MaNV: u.MaNV ?? u.manv ?? u.ma_nv ?? '',
    HoTen: u.HoTen ?? u.hoten ?? u.ho_ten ?? '',
    ChucVu: u.ChucVu ?? u.chucvu ?? u.chuc_vu ?? '',
    TenTK: u.TenTK ?? u.tentk ?? u.ten_tk ?? '',
  };
}

export default function App() {
  const [user, setUser] = useState(() => {
    const s = localStorage.getItem('winmart_user');
    if (!s) return null;
    try {
      return normalizeUser(JSON.parse(s));
    } catch {
      return null;
    }
  });
  const [tab, setTab] = useState('pos');

  const handleLoginSuccess = (rawUser) => {
    const cleanUser = normalizeUser(rawUser);
    localStorage.setItem('winmart_user', JSON.stringify(cleanUser));
    setUser(cleanUser);
  };

  if (!user) return <Login onLoginSuccess={handleLoginSuccess} />;
  const isManager = (user.ChucVu || '').toLowerCase().includes('cửa hàng trưởng');

  return (
    <div>
      <header className="navbar">
        <div className="navbar-brand">WINMART POS & MANAGEMENT</div>
        <div className="nav-links">
          <button
            type="button"
            className={`nav-btn ${tab === 'pos' ? 'active' : ''}`}
            onClick={() => setTab('pos')}
          >
            1. Bán hàng POS
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === 'warehouse' ? 'active' : ''}`}
            onClick={() => setTab('warehouse')}
          >
            2. Quản lý Kho & Cận date
          </button>
          {isManager && (
            <>
              <button
                type="button"
                className={`nav-btn ${tab === 'report' ? 'active' : ''}`}
                onClick={() => setTab('report')}
              >
                3. Thống kê Doanh thu
              </button>
              <button
                type="button"
                className={`nav-btn ${tab === 'manager' ? 'active' : ''}`}
                onClick={() => setTab('manager')}
              >
                4. Nhân sự / Khuyến mãi / Top SP
              </button>
            </>
          )}
        </div>
        <div>
          <span>
            <b>{user.HoTen || 'Nhân viên'}</b> ({user.ChucVu || 'Chưa rõ chức vụ'})
          </span>
          <button
            type="button"
            className="logout-btn"
            onClick={() => {
              localStorage.removeItem('winmart_user');
              setUser(null);
            }}
          >
            Đăng xuất
          </button>
        </div>
      </header>
      <main className="container">
        {tab === 'pos' && <PosPage user={user} />}
        {tab === 'warehouse' && <WarehousePage user={user} />}
        {tab === 'report' && isManager && <ReportPage />}
        {tab === 'manager' && isManager && <ManagerPage user={user} />}
      </main>
    </div>
  );
}