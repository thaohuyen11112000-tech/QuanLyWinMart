import { useEffect, useState } from 'react';
import { getReportSummaryApi } from '../api';

export default function ReportPage() {
  const [r, setR] = useState(null);

  useEffect(() => {
    getReportSummaryApi().then(setR).catch(console.error);
  }, []);

  if (!r) return <div className="card">Đang tải báo cáo...</div>;
  const shifts = r.DoanhThuTheoCa ?? r.doanh_thu_theo_ca ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px' }}>
        <div className="card">
          <div>TỔNG DOANH THU</div>
          <b style={{ fontSize: '24px', color: '#D32F2F' }}>{Number(r.TongDoanhThu ?? r.tong_doanh_thu ?? 0).toLocaleString()}đ</b>
        </div>
        <div className="card">
          <div>TỔNG HÓA ĐƠN</div>
          <b style={{ fontSize: '24px', color: '#16a34a' }}>{r.TongHoaDon ?? r.tong_hoa_don ?? 0}</b>
        </div>
        <div className="card">
          <div>MẶT HÀNG CẬN DATE</div>
          <b style={{ fontSize: '24px', color: '#d97706' }}>{r.SoMatHangCanDate ?? r.so_mat_hang_can_date ?? 0}</b>
        </div>
      </div>

      <div className="card">
        <h3 style={{ color: '#D32F2F' }}>DOANH THU THEO CA</h3>
        <table>
          <thead>
            <tr><th>Tên ca</th><th>Nhân viên</th><th>Tiền két đầu ca</th><th>Doanh thu thực tế</th></tr>
          </thead>
          <tbody>
            {shifts.map((c, i) => (
              <tr key={i}>
                <td>{c.TenCa || c.MaCa}</td>
                <td>{c.HoTen || c.MaNV}</td>
                <td>{(c.TienKetDauCa ?? 500000).toLocaleString()}đ</td>
                <td><b>{(c.DoanhThuThucTe ?? c.TongTienCa ?? 0).toLocaleString()}đ</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
