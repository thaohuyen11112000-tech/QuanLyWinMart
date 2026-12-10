import { useEffect, useState } from 'react';
import { getReportSummaryApi } from '../api';

export default function ReportPage() {
  const [r, setR] = useState(null);

  useEffect(() => {
    getReportSummaryApi().then(setR).catch(console.error);
  }, []);

  if (!r) return <div className="card">Đang tải báo cáo...</div>;

  const shifts =
    r.DanhSachCa ??
    r.danhsachca ??
    r.DoanhThuTheoCa ??
    r.doanh_thu_theo_ca ??
    [];

  const tongDoanhThu = Number(
    r.TongDoanhThu ?? r.tongdoanhthu ?? r.tong_doanh_thu ?? 0
  );
  const tongHoaDon = Number(
    r.TongSoHoaDon ?? r.tongsohoadon ?? r.TongHoaDon ?? r.tong_hoa_don ?? 0
  );
  const soCanDate = Number(
    r.SoHangCanDate ?? r.sohangcandate ?? r.SoMatHangCanDate ?? r.so_mat_hang_can_date ?? 0
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px' }}>
        <div className="card">
          <div>TỔNG DOANH THU</div>
          <b style={{ fontSize: '24px', color: '#D32F2F' }}>
            {tongDoanhThu.toLocaleString()}đ
          </b>
        </div>
        <div className="card">
          <div>TỔNG HÓA ĐƠN</div>
          <b style={{ fontSize: '24px', color: '#16a34a' }}>{tongHoaDon}</b>
        </div>
        <div className="card">
          <div>MẶT HÀNG CẬN DATE</div>
          <b style={{ fontSize: '24px', color: '#d97706' }}>{soCanDate}</b>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ color: '#D32F2F' }}>DOANH THU THEO CA</h3>
          <span style={{ fontSize: '12px', color: '#666' }}>
            Dữ liệu chốt ca từ bảng CALAMVIEC
          </span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Tên ca</th>
              <th>Nhân viên</th>
              <th>Tiền két đầu ca</th>
              <th>Doanh thu thực tế</th>
            </tr>
          </thead>
          <tbody>
            {shifts.map((c, i) => {
              const tenCa = c.TenCa ?? c.tenca ?? c.MaCa ?? c.maca ?? '-';
              const nhanVien =
                c.TenNhanVien ??
                c.tennhanvien ??
                c.HoTen ??
                c.hoten ??
                c.MaNV ??
                c.manv ??
                '-';
              const tienKet = Number(c.TienKetDauCa ?? c.tienketdauca ?? 500000);
              const doanhThuCa = Number(
                c.DoanhThuTienMatThucTe ??
                  c.doanhthutienmatthucte ??
                  c.DoanhThuThucTe ??
                  c.doanhthuthucte ??
                  c.TongTienCa ??
                  0
              );

              return (
                <tr key={c.MaCa ?? c.maca ?? i}>
                  <td>{tenCa}</td>
                  <td>{nhanVien}</td>
                  <td>{tienKet.toLocaleString()}đ</td>
                  <td>
                    <b>{doanhThuCa.toLocaleString()}đ</b>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}