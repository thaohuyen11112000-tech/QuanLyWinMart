import { useState } from 'react';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const formatCompactVnd = (val) => {
  const num = Number(val) || 0;
  if (num >= 1000000) return `${(num / 1000000).toFixed(1).replace(/\.0$/, '')}tr`;
  if (num >= 1000) return `${Math.round(num / 1000)}k`;
  return `${num}đ`;
};

const PALETTE = ['#D32F2F', '#EF4444', '#F97316', '#2563EB', '#059669', '#7C3AED'];

export default function RevenueCharts({
  dailyRows = [],
  topProducts = [],
  paymentRows = [],
  categoryRows = [],
  shiftRows = [],
  retailCharts = null,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const retailDaily = Array.isArray(retailCharts?.daily) ? retailCharts.daily : [];
  const sourceDaily = retailDaily.length > 0 ? retailDaily : dailyRows;

  const chartDays = [...sourceDaily]
    .slice(0, 12)
    .reverse()
    .map((d) => {
      const orders = Number(pick(d, 'completed_orders', 'SoHoaDon', 'sohoadon') ?? 0);
      const revenue = Number(pick(d, 'revenue', 'DoanhThu', 'doanhthu', 'DoanhThuNgay', 'doanhthungay') ?? 0);
      const cancelledOrders = Number(pick(d, 'cancelled_orders') ?? 0);
      const aov = Number(pick(d, 'avg_order_value') ?? (orders > 0 ? Math.round(revenue / orders) : 0));
      return {
        day: String(pick(d, 'day', 'Ngay', 'ngay') ?? '').slice(0, 10),
        orders,
        cancelledOrders,
        aov,
        revenue,
      };
    });

  const kpis = retailCharts?.kpis || null;
  const totalOrdersCount = chartDays.reduce((s, d) => s + d.orders, 0);
  const totalRevSum = chartDays.reduce((s, d) => s + d.revenue, 0);
  const avgOrderValue = Number(
    kpis?.avg_order_value ?? (totalOrdersCount > 0 ? Math.round(totalRevSum / totalOrdersCount) : 0)
  );
  const cancelledOrdersTotal = Number(kpis?.cancelled_orders ?? chartDays.reduce((s, d) => s + d.cancelledOrders, 0));
  const cancelledAmountTotal = Number(kpis?.cancelled_amount ?? 0);

  const maxDailyRev = Math.max(1, ...chartDays.map((d) => d.revenue));
  const avgDailyRev =
    chartDays.length > 0
      ? Math.round(chartDays.reduce((s, d) => s + d.revenue, 0) / chartDays.length)
      : 0;

  const paymentItems =
    paymentRows.length > 0
      ? paymentRows.map((p, idx) => ({
          label: String(pick(p, 'HinhThucThanhToan', 'hinhthucthanhtoan') ?? 'Khác'),
          orders: Number(pick(p, 'SoHoaDon', 'sohoadon') ?? 0),
          revenue: Number(pick(p, 'DoanhThu', 'doanhthu') ?? 0),
          color: PALETTE[idx % PALETTE.length],
        }))
      : shiftRows.slice(0, 5).map((ca, idx) => ({
          label: `${pick(ca, 'TenCa', 'tenca') || 'Ca'} (${pick(ca, 'TenNhanVien', 'tennhanvien', 'MaNV') || ''})`,
          orders: 0,
          revenue: Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0),
          color: PALETTE[idx % PALETTE.length],
        }));

  const totalPaymentRev = Math.max(1, paymentItems.reduce((s, i) => s + i.revenue, 0));

  const topItems = topProducts.slice(0, 6).map((sp) => ({
    code: String(pick(sp, 'MaSP', 'masp') ?? ''),
    name: String(pick(sp, 'TenSP', 'tensp') ?? pick(sp, 'MaSP', 'masp') ?? ''),
    qty: Number(pick(sp, 'SoLuongBan', 'soluongban', 'TongSoLuongBan', 'tongsoluongban') ?? 0),
    revenue: Number(pick(sp, 'DoanhThu', 'doanhthu', 'DoanhThuSP', 'doanhthusp') ?? 0),
  }));
  const maxTopRev = Math.max(1, ...topItems.map((i) => i.revenue));

  const catItems = categoryRows.slice(0, 6).map((c) => ({
    name: String(pick(c, 'TenLoai', 'tenloai', 'MaLoai') ?? 'Khác'),
    qty: Number(pick(c, 'SoLuongBan', 'soluongban') ?? 0),
    revenue: Number(pick(c, 'DoanhThu', 'doanhthu') ?? 0),
  }));
  const maxCatRev = Math.max(1, ...catItems.map((i) => i.revenue));

  const svgW = 560;
  const svgH = 210;
  const padL = 48;
  const padR = 16;
  const padT = 22;
  const padB = 34;
  const innerW = svgW - padL - padR;
  const innerH = svgH - padT - padB;
  const avgY = padT + innerH - (avgDailyRev / maxDailyRev) * innerH;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
      <style>{`
        .rev-charts-grid { display: grid; grid-template-columns: 1.45fr 1fr; gap: 12px; }
        .rev-chart-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px; padding: 14px; }
        .rev-chart-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
        .rev-chart-title { font-size: 13.5px; font-weight: 800; color: #111827; }
        .rev-bar-track { height: 9px; border-radius: 999px; background: #F3F4F6; overflow: hidden; margin-top: 4px; }
        .rev-bar-fill { height: 100%; border-radius: 999px; transition: width 0.25s ease; }
        @media (max-width: 900px) { .rev-charts-grid { grid-template-columns: 1fr; } }
      `}</style>

      <div className="rev-charts-grid">
        <div className="rev-chart-card">
          <div className="rev-chart-head">
            <div>
              <div className="rev-chart-title">Biểu đồ doanh thu theo ngày</div>
              <div style={{ fontSize: '12px', color: '#6B7280' }}>
                TB ngày: <b style={{ color: '#D32F2F' }}>{avgDailyRev.toLocaleString()}đ</b> · Giá trị TB/đơn (AOV): <b style={{ color: '#111827' }}>{avgOrderValue.toLocaleString()}đ</b> · Hoàn/Hủy: <b style={{ color: '#991B1B' }}>{cancelledOrdersTotal} đơn ({cancelledAmountTotal.toLocaleString()}đ)</b>
              </div>
            </div>
            {hoveredIdx !== null && chartDays[hoveredIdx] && (
              <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', color: '#991B1B', borderRadius: '6px', padding: '4px 9px', fontSize: '12px', fontWeight: 700 }}>
                {chartDays[hoveredIdx].day}: {chartDays[hoveredIdx].revenue.toLocaleString()}đ ({chartDays[hoveredIdx].orders} HĐ · TB {chartDays[hoveredIdx].aov.toLocaleString()}đ)
              </div>
            )}
          </div>

          {chartDays.length === 0 ? (
            <div style={{ padding: '36px 12px', textAlign: 'center', color: '#6B7280', fontSize: '13px' }}>
              Chưa có dữ liệu doanh thu theo ngày để vẽ biểu đồ.
            </div>
          ) : (
            <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Biểu đồ doanh thu theo ngày">
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padT + innerH - ratio * innerH;
                return (
                  <g key={ratio}>
                    <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#F3F4F6" strokeWidth="1" />
                    <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#6B7280">
                      {formatCompactVnd(Math.round(maxDailyRev * ratio))}
                    </text>
                  </g>
                );
              })}

              <line x1={padL} y1={avgY} x2={svgW - padR} y2={avgY} stroke="#FCA5A5" strokeDasharray="4 4" strokeWidth="1.2" />

              {chartDays.map((d, idx) => {
                const slotW = innerW / chartDays.length;
                const barW = Math.min(36, Math.max(12, slotW * 0.58));
                const barH = Math.max(4, (d.revenue / maxDailyRev) * innerH);
                const x = padL + idx * slotW + (slotW - barW) / 2;
                const y = padT + innerH - barH;
                const active = hoveredIdx === idx;
                return (
                  <g
                    key={d.day || idx}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx="4"
                      fill={active ? '#B71C1C' : '#D32F2F'}
                      opacity={hoveredIdx === null || active ? 1 : 0.65}
                    />
                    <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#374151">
                      {formatCompactVnd(d.revenue)}
                    </text>
                    <text x={x + barW / 2} y={svgH - 12} textAnchor="middle" fontSize="9.5" fill="#4B5563">
                      {d.day.slice(5)}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        <div className="rev-chart-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="rev-chart-head" style={{ marginBottom: 0 }}>
            <div>
              <div className="rev-chart-title">
                {paymentRows.length > 0 ? 'Cơ cấu theo hình thức thanh toán' : 'Cơ cấu doanh thu theo ca'}
              </div>
              <div style={{ fontSize: '12px', color: '#6B7280' }}>Tỷ trọng đóng góp tổng doanh thu</div>
            </div>
          </div>

          {paymentItems.length === 0 ? (
            <div style={{ padding: '24px 8px', textAlign: 'center', color: '#6B7280', fontSize: '13px' }}>
              Chưa có dữ liệu phân bổ thanh toán.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {paymentItems.map((item) => {
                const pct = Math.round((item.revenue / totalPaymentRev) * 100);
                return (
                  <div key={item.label}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', gap: '8px' }}>
                      <span style={{ fontWeight: 700, color: '#1F2937' }}>{item.label}</span>
                      <span style={{ color: '#374151', whiteSpace: 'nowrap' }}>
                        <b>{item.revenue.toLocaleString()}đ</b> ({pct}%{item.orders ? ` · ${item.orders} HĐ` : ''})
                      </span>
                    </div>
                    <div className="rev-bar-track">
                      <div className="rev-bar-fill" style={{ width: `${Math.max(4, pct)}%`, background: item.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="rev-charts-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div className="rev-chart-card">
          <div className="rev-chart-head">
            <div className="rev-chart-title">Top sản phẩm bán chạy</div>
            <span style={{ fontSize: '11.5px', color: '#6B7280' }}>Theo doanh thu &amp; số lượng</span>
          </div>
          {topItems.length === 0 ? (
            <div style={{ padding: '16px', textAlign: 'center', color: '#6B7280', fontSize: '13px' }}>Chưa có dữ liệu sản phẩm bán chạy.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              {topItems.map((item, idx) => {
                const widthPct = Math.round((item.revenue / maxTopRev) * 100);
                return (
                  <div key={`${item.code}-${idx}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', gap: '8px' }}>
                      <span style={{ fontWeight: 600, color: '#111827' }}>{idx + 1}. {item.name}</span>
                      <span style={{ color: '#D32F2F', fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {item.revenue.toLocaleString()}đ · SL {item.qty}
                      </span>
                    </div>
                    <div className="rev-bar-track">
                      <div className="rev-bar-fill" style={{ width: `${Math.max(5, widthPct)}%`, background: idx === 0 ? '#B71C1C' : '#EF4444' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rev-chart-card">
          <div className="rev-chart-head">
            <div className="rev-chart-title">Doanh thu theo loại sản phẩm</div>
            <span style={{ fontSize: '11.5px', color: '#6B7280' }}>Nhóm hàng đóng góp doanh số</span>
          </div>
          {catItems.length === 0 ? (
            <div style={{ padding: '16px', textAlign: 'center', color: '#6B7280', fontSize: '13px' }}>Chưa có doanh thu theo nhóm sản phẩm.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              {catItems.map((item, idx) => {
                const widthPct = Math.round((item.revenue / maxCatRev) * 100);
                return (
                  <div key={`${item.name}-${idx}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', gap: '8px' }}>
                      <span style={{ fontWeight: 600, color: '#111827' }}>{item.name}</span>
                      <span style={{ color: '#1F2937', fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {item.revenue.toLocaleString()}đ · SL {item.qty}
                      </span>
                    </div>
                    <div className="rev-bar-track">
                      <div className="rev-bar-fill" style={{ width: `${Math.max(5, widthPct)}%`, background: PALETTE[idx % PALETTE.length] }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
