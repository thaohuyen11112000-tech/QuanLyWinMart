import { useState } from 'react';
import WarehousePage from './pages/WarehousePage';
import ManagerPage from './pages/ManagerPage';
// Giữ nguyên các import POS / Báo cáo hiện có của bạn...

export default function App() {
  // Đổi giá trị mặc định tùy theo trang đầu tiên bạn muốn mở: 'POS' | 'WAREHOUSE' | 'MANAGER'
  const [activeTab, setActiveTab] = useState('MANAGER');

  return (
    <div style={{ padding: '16px', maxWidth: '1280px', margin: '0 auto' }}>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <button
          type="button"
          className={activeTab === 'WAREHOUSE' ? 'btn-red' : 'btn-outline'}
          onClick={() => setActiveTab('WAREHOUSE')}
        >
          Kho & Sản phẩm
        </button>

        <button
          type="button"
          className={activeTab === 'MANAGER' ? 'btn-red' : 'btn-outline'}
          onClick={() => setActiveTab('MANAGER')}
        >
          Cửa hàng trưởng (Nhân sự / KM / Thống kê)
        </button>

        {/* Giữ nguyên các nút tab khác của bạn (POS, Báo cáo...) */}
      </div>

      {activeTab === 'WAREHOUSE' && <WarehousePage />}
      {activeTab === 'MANAGER' && <ManagerPage />}
      {/* Giữ nguyên phần render các tab khác của bạn */}
    </div>
  );
}