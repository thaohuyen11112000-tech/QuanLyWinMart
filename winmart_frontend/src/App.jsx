import { useState } from 'react';
import Login from './pages/Login.jsx';
import PosPage from './pages/PosPage.jsx';
import WarehousePage from './pages/WarehousePage.jsx';
import ReportPage from './pages/ReportPage.jsx';

export default function App() {
  const [user, setUser] = useState(() => {
    const s = localStorage.getItem('winmart_user');
    return s ? JSON.parse(s) : null;
  });
  const [tab, setTab] = useState('pos');

  if (!user) return <Login onLoginSuccess={setUser} />;
  const isManager = (user.ChucVu || '').toLowerCase().includes('cửa hàng trưởng');

  return (
    <div>
      <header className="navbar">
        <div className="navbar-brand">WINMART POS & MANAGEMENT</div>
        <div className="nav-links">
          <button type="button" className={`nav-btn ${tab === 'pos' ? 'active' : ''}`} onClick={() => setTab('pos')}>
            1. Bán hàng POS
          </button>
          <button type="button" className={`nav-btn ${tab === 'warehouse' ? 'active' : ''}`} onClick={() => setTab('warehouse')}>
            2. Quản lý Kho & Cận date
          </button>
          {isManager && (
            <button type="button" className={`nav-btn ${tab === 'report' ? 'active' : ''}`} onClick={() => setTab('report')}>
              3. Thống kê Doanh thu
            </button>
          )}
        </div>
        <div>
          <span><b>{user.HoTen}</b> ({user.ChucVu})</span>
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
      </main>
    </div>
  );
}
