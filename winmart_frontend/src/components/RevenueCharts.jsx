import { useMemo, useState } from 'react';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const formatCompactVnd = (val) => {
  const num = Number(val) || 0;
  if (num >= 1000000000) return `${(num / 1000000000).toFixed(1).replace(/\.0$/, '')}tỷ`;
  if (num >= 1000000) return `${(num / 1000000).toFixed(1).replace(/\.0$/, '')}tr`;
  if (num >= 1000) return `${Math.round(num / 1000)}k`;
  return `${num}đ`;
};

const PALETTE = ['#D32F2F', '#2563EB', '#059669', '#F59E0B', '#7C3AED', '#0891B2', '#EF4444'];

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeDonutArc(cx, cy, outerR, innerR, startAngle, endAngle) {
  const span = endAngle - startAngle;
  if (span >= 359.99) {
    return [
      `M ${cx} ${cy - outerR}`,
      `A ${outerR} ${outerR} 0 1 1 ${cx - 0.01} ${cy - outerR}`,
      `L ${cx - 0.01} ${cy - innerR}`,
      `A ${innerR} ${innerR} 0 1 0 ${cx} ${cy - innerR}`,
      'Z',
    ].join(' ');
  }
  const p1 = polarToCartesian(cx, cy, outerR, endAngle);
  const p2 = polarToCartesian(cx, cy, outerR, startAngle);
  const p3 = polarToCartesian(cx, cy, innerR, startAngle);
  const p4 = polarToCartesian(cx, cy, innerR, endAngle);
  const largeArc = span > 180 ? 1 : 0;
  return [
    `M ${p1.x} ${p1.y}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 0 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 1 ${p4.x} ${p4.y}`,
    'Z',
  ].join(' ');
}

function LineOrBarSeriesChart({
  title,
  subtitle,
  items = [],
  mode = 'BAR',
  onModeChange,
  valueLabel = 'Doanh thu',
  xAxisLabel = 'Thời gian',
  yAxisLabel = 'Doanh thu (VNĐ)',
  emptyText = 'Chưa có dữ liệu để vẽ biểu đồ.',
  ariaLabel,
  secondaryLineKey = '',
  secondaryLabel = '',
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const safeItems = items;
  const maxVal = Math.max(
    1,
    ...safeItems.map((d) => Math.max(Number(d.value || 0), Number(secondaryLineKey ? d[secondaryLineKey] || 0 : 0)))
  );
  const avgVal =
    safeItems.length > 0
      ? Math.round(safeItems.reduce((s, d) => s + Number(d.value || 0), 0) / safeItems.length)
      : 0;

  const svgW = 600;
  const svgH = 264;
  const padL = 64;
  const padR = 24;
  const padT = 42;
  const padB = 50;
  const innerW = svgW - padL - padR;
  const innerH = svgH - padT - padB;
  const avgY = padT + innerH - (avgVal / maxVal) * innerH;

  const points = safeItems.map((d, idx) => {
    const slotW = innerW / Math.max(1, safeItems.length);
    const cx = padL + idx * slotW + slotW / 2;
    const cy = padT + innerH - (Number(d.value || 0) / maxVal) * innerH;
    const cy2 = secondaryLineKey
      ? padT + innerH - (Number(d[secondaryLineKey] || 0) / maxVal) * innerH
      : null;
    return { cx, cy, cy2, slotW, item: d, idx };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.cx} ${p.cy}`).join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].cx} ${padT + innerH} L ${points[0].cx} ${padT + innerH} Z`
      : '';
  const secondaryPath =
    secondaryLineKey && points.length > 0
      ? points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.cx} ${p.cy2}`).join(' ')
      : '';

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="rev-chart-card" style={{ position: 'relative' }}>
      <div className="rev-chart-head">
        <div>
          <div className="rev-chart-title">{title}</div>
          <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '2px' }}>{subtitle}</div>
        </div>
        <div style={{ display: 'flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={mode === 'BAR' ? 'btn-red' : 'btn-outline'}
            style={{ padding: '4px 9px', fontSize: '11.5px', minHeight: 'auto' }}
            onClick={() => onModeChange('BAR')}
          >
            Biểu đồ cột
          </button>
          <button
            type="button"
            className={mode === 'LINE' ? 'btn-red' : 'btn-outline'}
            style={{ padding: '4px 9px', fontSize: '11.5px', minHeight: 'auto' }}
            onClick={() => onModeChange('LINE')}
          >
            Đoạn thẳng
          </button>
        </div>
      </div>

      {safeItems.length === 0 ? (
        <div style={{ padding: '36px 12px', textAlign: 'center', color: '#6B7280', fontSize: '13px' }}>
          {emptyText}
        </div>
      ) : (
        <div style={{ position: 'relative' }}>
          {hovered && (
            <div className="rev-tooltip-banner" role="status">
              <b>{hovered.item.fullLabel || hovered.item.label}</b> · {valueLabel}:{' '}
              <b style={{ color: '#B91C1C' }}>{Number(hovered.item.value || 0).toLocaleString()}đ</b>
              {hovered.item.meta ? ` · ${hovered.item.meta}` : ''}
            </div>
          )}

          <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={ariaLabel || title}>
            <defs>
              <marker id="axis-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M 0 0 L 6 3 L 0 6 Z" fill="#374151" />
              </marker>
            </defs>

            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = padT + innerH - ratio * innerH;
              return (
                <g key={ratio}>
                  {ratio > 0 && (
                    <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#F3F4F6" strokeWidth="1" />
                  )}
                  <line x1={padL - 4} y1={y} x2={padL} y2={y} stroke="#374151" strokeWidth="1.2" />
                  <text x={padL - 7} y={y + 3.5} textAnchor="end" fontSize="10" fill="#4B5563" fontWeight="600">
                    {formatCompactVnd(Math.round(maxVal * ratio))}
                  </text>
                </g>
              );
            })}

            {/* Trục dọc và Trục ngang */}
            <line x1={padL} y1={padT + innerH} x2={padL} y2={padT - 12} stroke="#374151" strokeWidth="1.5" markerEnd="url(#axis-arrow)" />
            <line x1={padL} y1={padT + innerH} x2={svgW - padR + 10} y2={padT + innerH} stroke="#374151" strokeWidth="1.5" markerEnd="url(#axis-arrow)" />
            <text x={padL + 4} y={13} textAnchor="start" fontSize="10" fontWeight="700" fill="#374151">
              {yAxisLabel}
            </text>
            <text x={padL + innerW / 2} y={svgH - 5} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#374151">
              {xAxisLabel}
            </text>

            <line x1={padL} y1={avgY} x2={svgW - padR} y2={avgY} stroke="#FCA5A5" strokeDasharray="4 4" strokeWidth="1.4" />
            <rect x={svgW - padR - 64} y={avgY - 14} width="64" height="12" rx="3" fill="rgba(255,255,255,0.9)" />
            <text x={svgW - padR - 2} y={avgY - 5} textAnchor="end" fontSize="9.5" fontWeight="700" fill="#B91C1C">
              TB: {formatCompactVnd(avgVal)}
            </text>

            {mode === 'LINE' && areaPath && (
              <>
                <path d={areaPath} fill="#D32F2F" opacity="0.11" />
                <path d={linePath} fill="none" stroke="#D32F2F" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
              </>
            )}

            {secondaryPath && mode === 'LINE' && (
              <path d={secondaryPath} fill="none" stroke="#2563EB" strokeWidth="1.8" strokeDasharray="4 3" />
            )}

            {points.map(({ cx, cy, cy2, slotW, item, idx }) => {
              const active = hoveredIdx === idx;
              const barW = Math.min(34, Math.max(10, slotW * (secondaryLineKey ? 0.36 : 0.56)));
              const barH = Math.max(3, (Number(item.value || 0) / maxVal) * innerH);
              const barY = padT + innerH - barH;
              const secH = secondaryLineKey
                ? Math.max(3, (Number(item[secondaryLineKey] || 0) / maxVal) * innerH)
                : 0;
              return (
                <g
                  key={`${item.label}-${idx}`}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  <rect
                    x={padL + idx * slotW}
                    y={padT}
                    width={slotW}
                    height={innerH + 18}
                    fill="transparent"
                  />
                  {mode === 'BAR' ? (
                    <>
                      {secondaryLineKey && (
                        <rect
                          x={cx - barW - 1}
                          y={padT + innerH - secH}
                          width={barW}
                          height={secH}
                          rx="3"
                          fill="#93C5FD"
                          opacity={hoveredIdx === null || active ? 0.9 : 0.5}
                        />
                      )}
                      <rect
                        x={secondaryLineKey ? cx + 1 : cx - barW / 2}
                        y={barY}
                        width={barW}
                        height={barH}
                        rx="4"
                        fill={active ? '#B71C1C' : '#D32F2F'}
                        opacity={hoveredIdx === null || active ? 1 : 0.65}
                      />
                      <text
                        x={secondaryLineKey ? cx + 1 + barW / 2 : cx}
                        y={Math.max(11, barY - 4)}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="700"
                        fill="#374151"
                      >
                        {formatCompactVnd(item.value)}
                      </text>
                    </>
                  ) : (
                    <>
                      {active && (
                        <line x1={cx} y1={padT} x2={cx} y2={padT + innerH} stroke="#FECACA" strokeDasharray="3 3" strokeWidth="1.2" />
                      )}
                      {secondaryLineKey && cy2 !== null && (
                        <circle cx={cx} cy={cy2} r={active ? 4.5 : 3} fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.2" />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={active ? 6 : 4}
                        fill={active ? '#B71C1C' : '#D32F2F'}
                        stroke="#FFFFFF"
                        strokeWidth="1.8"
                      />
                      <text x={cx} y={Math.max(15, cy - 8)} textAnchor="middle" fontSize="9" fontWeight="700" fill="#374151">
                        {formatCompactVnd(item.value)}
                      </text>
                    </>
                  )}
                  <line x1={cx} y1={padT + innerH} x2={cx} y2={padT + innerH + 4} stroke="#374151" strokeWidth="1.2" />
                  <text
                    x={cx}
                    y={padT + innerH + 17}
                    textAnchor="middle"
                    fontSize={points.length > 8 ? '8.2' : '9.5'}
                    fill={active ? '#B71C1C' : '#374151'}
                    fontWeight={active ? '700' : '600'}
                  >
                    {item.shortLabel || item.label}
                  </text>
                </g>
              );
            })}
          </svg>

          {secondaryLineKey && (
            <div style={{ display: 'flex', gap: '12px', fontSize: '11.5px', color: '#4B5563', marginTop: '4px' }}>
              <span><b style={{ color: '#D32F2F' }}>■</b> {valueLabel}</span>
              <span><b style={{ color: '#2563EB' }}>■</b> {secondaryLabel}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function InteractiveDonutChart({
  title,
  subtitle,
  items = [],
  centerLabel = 'Tổng',
  centerValueText,
  emptyText = 'Chưa có dữ liệu phân bổ.',
  unitFormatter = (v) => `${Number(v || 0).toLocaleString()}đ`,
  headerAction = null,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const total = Math.max(
    0,
    items.reduce((s, it) => s + Math.max(0, Number(it.value || 0)), 0)
  );
  const safeTotal = Math.max(1, total);

  let currentAngle = 0;
  const slices = items.map((item, idx) => {
    const val = Math.max(0, Number(item.value || 0));
    const pct = total > 0 ? Math.round((val / total) * 1000) / 10 : 0;
    const sweep = total > 0 ? (val / safeTotal) * 360 : 0;
    const startAngle = currentAngle;
    const endAngle = currentAngle + sweep;
    currentAngle = endAngle;
    return {
      ...item,
      idx,
      val,
      pct,
      color: item.color || PALETTE[idx % PALETTE.length],
      path: sweep > 0 ? describeDonutArc(92, 92, 76, 46, startAngle, endAngle) : '',
    };
  });

  const activeSlice = hoveredIdx !== null ? slices[hoveredIdx] : null;

  return (
    <div className="rev-chart-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div className="rev-chart-head" style={{ marginBottom: 0 }}>
        <div>
          <div className="rev-chart-title">{title}</div>
          <div style={{ fontSize: '12px', color: '#6B7280' }}>{subtitle}</div>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          {headerAction}
          {activeSlice && (
            <div className="rev-tooltip-inline">
              <b>{activeSlice.label}</b>: {unitFormatter(activeSlice.val)} ({activeSlice.pct}%)
            </div>
          )}
        </div>
      </div>

      {items.length === 0 || total <= 0 ? (
        <div style={{ padding: '24px 8px', textAlign: 'center', color: '#6B7280', fontSize: '13px' }}>
          {emptyText}
        </div>
      ) : (
        <div className="rev-donut-layout">
          <svg viewBox="0 0 184 184" className="rev-donut-svg" role="img" aria-label={title}>
            {slices.map((s) =>
              s.path ? (
                <path
                  key={`${s.label}-${s.idx}`}
                  d={s.path}
                  fill={s.color}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  opacity={hoveredIdx === null || hoveredIdx === s.idx ? 1 : 0.45}
                  style={{ cursor: 'pointer', transition: 'opacity 0.15s ease' }}
                  onMouseEnter={() => setHoveredIdx(s.idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              ) : null
            )}
            <text x="92" y="85" textAnchor="middle" fontSize="10.5" fill="#6B7280" fontWeight="600">
              {activeSlice ? activeSlice.label.slice(0, 14) : centerLabel}
            </text>
            <text x="92" y="103" textAnchor="middle" fontSize="13.5" fill="#111827" fontWeight="800">
              {activeSlice ? `${activeSlice.pct}%` : centerValueText || unitFormatter(total)}
            </text>
          </svg>

          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '7px' }}>
            {slices.map((s) => (
              <div
                key={`${s.label}-${s.idx}`}
                onMouseEnter={() => setHoveredIdx(s.idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '4px 7px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  background: hoveredIdx === s.idx ? '#FFF5F5' : 'transparent',
                  fontSize: '12px',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: s.color, flexShrink: 0 }} />
                  <span style={{ fontWeight: 700, color: '#1F2937', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.label}
                  </span>
                </span>
                <span style={{ whiteSpace: 'nowrap', color: '#374151' }}>
                  <b>{unitFormatter(s.val)}</b> ({s.pct}%{s.subText ? ` · ${s.subText}` : ''})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function HorizontalBarSvgChart({
  title,
  subtitle,
  items = [],
  yAxisLabel = 'Nhóm / Sản phẩm',
  xAxisLabel = 'Giá trị (VNĐ)',
  emptyText = 'Chưa có dữ liệu.',
  unitFormatter = (v) => `${Number(v || 0).toLocaleString()}đ`,
  headerAction = null,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const maxVal = Math.max(1, ...items.map((i) => Math.max(0, Number(i.value || 0))));
  const rowH = 34;
  const padT = 28;
  const padB = 42;
  const svgW = 560;
  const labelW = 168;
  const valueAreaW = 112;
  const barAreaW = svgW - labelW - valueAreaW - 18;
  const axisBottom = padT + items.length * rowH;
  const svgH = Math.max(88, axisBottom + padB);
  const hovered = hoveredIdx !== null ? items[hoveredIdx] : null;

  return (
    <div className="rev-chart-card">
      <div className="rev-chart-head">
        <div>
          <div className="rev-chart-title">{title}</div>
          <div style={{ fontSize: '12px', color: '#6B7280' }}>{subtitle}</div>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          {headerAction}
          {hovered && (
            <div className="rev-tooltip-inline">
              <b>{hovered.label}</b>: {unitFormatter(hovered.value)}{hovered.subText ? ` · ${hovered.subText}` : ''}
            </div>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div style={{ padding: '18px', textAlign: 'center', color: '#6B7280', fontSize: '13px' }}>{emptyText}</div>
      ) : (
        <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={title}>
          <defs>
            <marker id="hbar-axis-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M 0 0 L 6 3 L 0 6 Z" fill="#374151" />
            </marker>
          </defs>

          <text x={4} y={13} fontSize="10" fontWeight="700" fill="#374151">{yAxisLabel}</text>

          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const tx = labelW + ratio * barAreaW;
            return (
              <g key={ratio}>
                {ratio > 0 && (
                  <line x1={tx} y1={padT} x2={tx} y2={axisBottom} stroke="#F3F4F6" strokeDasharray="3 3" strokeWidth="1" />
                )}
                <line x1={tx} y1={axisBottom} x2={tx} y2={axisBottom + 4} stroke="#374151" strokeWidth="1.2" />
                <text x={tx} y={axisBottom + 15} textAnchor="middle" fontSize="9" fontWeight="600" fill="#4B5563">
                  {formatCompactVnd(Math.round(maxVal * ratio))}
                </text>
              </g>
            );
          })}

          {items.map((item, idx) => {
            const val = Math.max(0, Number(item.value || 0));
            const w = Math.max(6, (val / maxVal) * barAreaW);
            const y = padT + idx * rowH;
            const active = hoveredIdx === idx;
            const shortName = item.label.length > 24 ? `${item.label.slice(0, 22)}...` : item.label;
            return (
              <g
                key={`${item.label}-${idx}`}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <rect x={0} y={y} width={svgW} height={rowH - 2} rx="4" fill={active ? '#FFF5F5' : 'transparent'} />
                <text x={4} y={y + 18} fontSize="11" fontWeight={active ? '700' : '600'} fill="#111827">
                  {idx + 1}. {shortName}
                </text>
                <rect x={labelW} y={y + 7} width={barAreaW} height={14} rx="7" fill="#F3F4F6" />
                <rect
                  x={labelW}
                  y={y + 7}
                  width={w}
                  height={14}
                  rx="7"
                  fill={item.color || (idx === 0 ? '#B71C1C' : '#D32F2F')}
                  opacity={hoveredIdx === null || active ? 1 : 0.6}
                />
                <text x={svgW - 4} y={y + 18} textAnchor="end" fontSize="10.5" fontWeight="700" fill="#B71C1C">
                  {formatCompactVnd(val)}{item.compactMeta ? ` (${item.compactMeta})` : ''}
                </text>
              </g>
            );
          })}

          {/* Trục tung (Oy) & Trục hoành (Ox) cho biểu đồ cột ngang */}
          <line x1={labelW} y1={axisBottom} x2={labelW} y2={padT - 8} stroke="#374151" strokeWidth="1.4" markerEnd="url(#hbar-axis-arrow)" />
          <line x1={labelW} y1={axisBottom} x2={labelW + barAreaW + 10} y2={axisBottom} stroke="#374151" strokeWidth="1.4" markerEnd="url(#hbar-axis-arrow)" />
          <text x={labelW + barAreaW / 2} y={svgH - 6} textAnchor="middle" fontSize="10" fontWeight="700" fill="#374151">
            {xAxisLabel}
          </text>
        </svg>
      )}
    </div>
  );
}

export default function RevenueCharts({
  dailyRows = [],
  topProducts = [],
  slowProducts = [],
  paymentRows = [],
  categoryRows = [],
  shiftRows = [],
  retailCharts = null,
  reportTab = 'REVENUE_BY_DAY',
  normalizedProducts = [],
  expiredCount = 0,
  nearDateCount = 0,
}) {
  const [dailyChartMode, setDailyChartMode] = useState('BAR');
  const [shiftChartMode, setShiftChartMode] = useState('BAR');
  const [categoryChartMode, setCategoryChartMode] = useState('DONUT');

  const retailDaily = Array.isArray(retailCharts?.daily) ? retailCharts.daily : [];
  const sourceDaily = retailDaily.length > 0 ? retailDaily : dailyRows;

  const dailySeries = useMemo(() => {
    return [...sourceDaily]
      .slice(0, 14)
      .reverse()
      .map((d) => {
        const orders = Number(pick(d, 'completed_orders', 'SoHoaDon', 'sohoadon') ?? 0);
        const revenue = Number(pick(d, 'revenue', 'DoanhThu', 'doanhthu', 'DoanhThuNgay', 'doanhthungay') ?? 0);
        const aov = Number(pick(d, 'avg_order_value') ?? (orders > 0 ? Math.round(revenue / orders) : 0));
        const day = String(pick(d, 'day', 'Ngay', 'ngay') ?? '').slice(0, 10);
        return {
          label: day,
          shortLabel: day.slice(5) || day,
          fullLabel: day,
          value: revenue,
          orders,
          aov,
          meta: `${orders} HĐ · AOV ${aov.toLocaleString()}đ`,
        };
      });
  }, [sourceDaily]);

  const kpis = retailCharts?.kpis || null;
  const totalOrdersCount = dailySeries.reduce((s, d) => s + d.orders, 0);
  const totalRevSum = dailySeries.reduce((s, d) => s + d.value, 0);
  const avgDailyRev = dailySeries.length > 0 ? Math.round(totalRevSum / dailySeries.length) : 0;
  const avgOrderValue = Number(kpis?.avg_order_value ?? (totalOrdersCount > 0 ? Math.round(totalRevSum / totalOrdersCount) : 0));
  const cancelledOrdersTotal = Number(kpis?.cancelled_orders ?? 0);
  const cancelledAmountTotal = Number(kpis?.cancelled_amount ?? 0);

  const paymentSlices = useMemo(() => {
    if (paymentRows.length > 0) {
      return paymentRows.map((p, idx) => {
        const orders = Number(pick(p, 'SoHoaDon', 'sohoadon') ?? 0);
        return {
          label: String(pick(p, 'HinhThucThanhToan', 'hinhthucthanhtoan') ?? 'Khác'),
          value: Number(pick(p, 'DoanhThu', 'doanhthu') ?? 0),
          subText: `${orders} HĐ`,
          color: PALETTE[idx % PALETTE.length],
        };
      });
    }
    return shiftRows.slice(0, 6).map((ca, idx) => ({
      label: `${pick(ca, 'TenCa', 'tenca') || 'Ca'} (${pick(ca, 'TenNhanVien', 'tennhanvien', 'MaNV') || ''})`,
      value: Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0),
      subText: String(pick(ca, 'MaCa', 'maca') ?? ''),
      color: PALETTE[idx % PALETTE.length],
    }));
  }, [paymentRows, shiftRows]);

  const shiftSeries = useMemo(() => {
    return shiftRows.map((ca) => {
      const rev = Number(pick(ca, 'DoanhThuTienMatThucTe', 'doanhthutienmatthucte') ?? 0);
      const openCash = Number(pick(ca, 'TienKetDauCa', 'tienketdauca') ?? 0);
      const shiftName = String(pick(ca, 'TenCa', 'tenca') ?? pick(ca, 'MaCa', 'maca') ?? 'Ca');
      const staff = String(pick(ca, 'TenNhanVien', 'tennhanvien') ?? pick(ca, 'MaNV', 'manv') ?? '');
      const caMatch = shiftName.match(/Ca\s*\d+/i);
      const dateMatch = shiftName.match(/(\d{2}\/\d{2})/);
      const compactShift = caMatch
        ? `${caMatch[0].replace(/\s+/, '')}${dateMatch ? ` ${dateMatch[1]}` : ''}`
        : shiftName.length > 9
        ? shiftName.slice(0, 8)
        : shiftName;
      return {
        label: shiftName,
        shortLabel: compactShift,
        fullLabel: `${shiftName} (${staff})`,
        value: rev,
        openCash,
        meta: `Đầu ca: ${openCash.toLocaleString()}đ`,
      };
    });
  }, [shiftRows]);

  const topBarItems = useMemo(() => {
    const limit = reportTab === 'TOP_PRODUCTS' ? 10 : 6;
    return topProducts.slice(0, limit).map((sp, idx) => {
      const qty = Number(pick(sp, 'SoLuongBan', 'soluongban', 'TongSoLuongBan', 'tongsoluongban') ?? 0);
      const rev = Number(pick(sp, 'DoanhThu', 'doanhthu', 'DoanhThuSP', 'doanhthusp') ?? 0);
      return {
        label: String(pick(sp, 'TenSP', 'tensp') ?? pick(sp, 'MaSP', 'masp') ?? ''),
        value: rev,
        subText: `SL ${qty}`,
        compactMeta: `${qty} sp`,
        color: idx === 0 ? '#B71C1C' : PALETTE[idx % PALETTE.length],
      };
    });
  }, [topProducts, reportTab]);

  const slowBarItems = useMemo(() => {
    return slowProducts.slice(0, 10).map((sp, idx) => {
      const stock = Number(pick(sp, 'SoLuongTonKho', 'soluongtonkho') ?? 0);
      const sold = Number(pick(sp, 'SoLuongBan', 'soluongban', 'TongSoLuongBan', 'tongsoluongban') ?? 0);
      const val = Number(pick(sp, 'GiaTriTonKho', 'giatritonkho') ?? 0) || stock * Number(pick(sp, 'GiaBan', 'giaban') ?? 0);
      return {
        label: String(pick(sp, 'TenSP', 'tensp') ?? pick(sp, 'MaSP', 'masp') ?? ''),
        value: val,
        subText: `Tồn ${stock} · Bán ${sold}`,
        compactMeta: `bán ${sold}`,
        color: idx === 0 ? '#B45309' : PALETTE[(idx + 2) % PALETTE.length],
      };
    });
  }, [slowProducts]);

  const catItems = useMemo(() => {
    return categoryRows.slice(0, 7).map((c, idx) => {
      const qty = Number(pick(c, 'SoLuongBan', 'soluongban') ?? 0);
      const rev = Number(pick(c, 'DoanhThu', 'doanhthu') ?? 0);
      return {
        label: String(pick(c, 'TenLoai', 'tenloai', 'MaLoai') ?? 'Khác'),
        value: rev,
        subText: `SL ${qty}`,
        compactMeta: `${qty} sp`,
        color: PALETTE[idx % PALETTE.length],
      };
    });
  }, [categoryRows]);

  const inventoryHealthSlices = useMemo(() => {
    const outOfStock = normalizedProducts.filter((p) => p.SoLuongTonKho <= 0).length;
    const healthy = Math.max(0, normalizedProducts.length - expiredCount - nearDateCount - outOfStock);
    return [
      { label: 'Còn hạn & Đủ bán', value: healthy, subText: `${healthy} SP`, color: '#059669' },
      { label: 'Cận date (0–3 ngày)', value: nearDateCount, subText: `${nearDateCount} SP`, color: '#F59E0B' },
      { label: 'Đã quá hạn', value: expiredCount, subText: `${expiredCount} SP`, color: '#DC2626' },
      { label: 'Hết tồn kho', value: outOfStock, subText: `${outOfStock} SP`, color: '#6B7280' },
    ].filter((s) => s.value > 0);
  }, [normalizedProducts, expiredCount, nearDateCount]);

  const inventoryCategoryBars = useMemo(() => {
    const map = {};
    normalizedProducts.forEach((p) => {
      const cat = p.TenLoai || 'Chưa phân loại';
      if (!map[cat]) map[cat] = { label: cat, value: 0, qty: 0 };
      map[cat].value += Number(p.GiaTriTonKho || 0);
      map[cat].qty += Number(p.SoLuongTonKho || 0);
    });
    return Object.values(map)
      .sort((a, b) => b.value - a.value)
      .slice(0, 7)
      .map((c, idx) => ({
        label: c.label,
        value: c.value,
        subText: `Tồn ${c.qty.toLocaleString()} SP`,
        compactMeta: `${c.qty}`,
        color: PALETTE[idx % PALETTE.length],
      }));
  }, [normalizedProducts]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
      <style>{`
        .rev-charts-grid { display: grid; grid-template-columns: 1.4fr 1fr; gap: 12px; }
        .rev-charts-grid-even { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .rev-chart-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 10px; padding: 14px; }
        .rev-chart-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
        .rev-chart-title { font-size: 13.5px; font-weight: 800; color: #111827; }
        .rev-tooltip-banner { background: #FFF5F5; border: 1px solid #FECACA; color: #1F2937; border-radius: 6px; padding: 5px 10px; font-size: 12px; margin-bottom: 6px; display: inline-block; }
        .rev-tooltip-inline { background: #FFF5F5; border: 1px solid #FECACA; color: #991B1B; border-radius: 6px; padding: 3px 8px; font-size: 11.5px; }
        .rev-donut-layout { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
        .rev-donut-svg { width: 164px; height: 164px; flex-shrink: 0; }
        @media (max-width: 920px) {
          .rev-charts-grid, .rev-charts-grid-even { grid-template-columns: 1fr; }
          .rev-donut-layout { flex-direction: column; align-items: stretch; }
          .rev-donut-svg { margin: 0 auto; }
        }
      `}</style>

      {reportTab === 'REVENUE_BY_SHIFT' && (
        <div className="rev-charts-grid">
          <LineOrBarSeriesChart
            title="Biểu đồ doanh thu theo ca làm việc"
            subtitle="So sánh tiền két đầu ca và doanh thu thực tế từng ca (hover từng ca để xem chi tiết)"
            items={shiftSeries}
            mode={shiftChartMode}
            onModeChange={setShiftChartMode}
            valueLabel="Doanh thu thực tế"
            xAxisLabel="Ca làm việc"
            yAxisLabel="Doanh thu (VNĐ)"
            secondaryLineKey="openCash"
            secondaryLabel="Tiền két đầu ca"
            emptyText="Chưa có dữ liệu chốt ca để vẽ biểu đồ."
            ariaLabel="Biểu đồ doanh thu theo ca"
          />
          <InteractiveDonutChart
            title="Tỷ trọng doanh thu theo ca"
            subtitle="Đóng góp của từng ca làm việc vào tổng doanh thu"
            items={shiftSeries.map((s, idx) => ({
              label: s.fullLabel,
              value: s.value,
              subText: s.meta,
              color: PALETTE[idx % PALETTE.length],
            }))}
            centerLabel="Tổng ca"
            centerValueText={formatCompactVnd(shiftSeries.reduce((s, i) => s + i.value, 0))}
          />
        </div>
      )}

      {reportTab === 'INVENTORY_VALUE' && (
        <div className="rev-charts-grid">
          <HorizontalBarSvgChart
            title="Giá trị tồn kho theo nhóm hàng"
            subtitle="Top nhóm loại sản phẩm chiếm giá trị tồn kho cao nhất"
            items={inventoryCategoryBars}
            yAxisLabel="Loại sản phẩm"
            xAxisLabel="Giá trị tồn kho (VNĐ)"
            emptyText="Chưa có dữ liệu tồn kho theo nhóm hàng."
          />
          <InteractiveDonutChart
            title="Biểu đồ tròn Trạng thái kho & Hạn sử dụng"
            subtitle="Phân bổ tỷ trọng mặt hàng theo HSD và trạng thái tồn"
            items={inventoryHealthSlices}
            centerLabel="Tổng mặt hàng"
            centerValueText={`${normalizedProducts.length} SP`}
            unitFormatter={(v) => `${Number(v || 0).toLocaleString()} SP`}
          />
        </div>
      )}

      {reportTab === 'TOP_PRODUCTS' && (
        <div className="rev-charts-grid-even">
          <HorizontalBarSvgChart
            title="Biểu đồ Top sản phẩm bán chạy"
            subtitle="Xếp hạng theo doanh thu và số lượng bán ra"
            items={topBarItems}
            yAxisLabel="Sản phẩm"
            xAxisLabel="Doanh thu (VNĐ)"
            emptyText="Chưa có dữ liệu sản phẩm bán chạy."
          />
          <InteractiveDonutChart
            title="Tỷ trọng doanh thu theo loại sản phẩm"
            subtitle="Cơ cấu đóng góp doanh số theo nhóm hàng"
            items={catItems}
            centerLabel="Tổng nhóm"
            centerValueText={formatCompactVnd(catItems.reduce((s, i) => s + i.value, 0))}
          />
        </div>
      )}

      {reportTab === 'SLOW_PRODUCTS' && (
        <div className="rev-charts-grid-even">
          <HorizontalBarSvgChart
            title="Biểu đồ Sản phẩm bán chậm (Tồn cao · Ít giao dịch)"
            subtitle="Giá trị tồn kho bị đọng vốn của nhóm bán chậm"
            items={slowBarItems}
            yAxisLabel="Sản phẩm bán chậm"
            xAxisLabel="Giá trị tồn kho (VNĐ)"
            emptyText="Chưa có dữ liệu sản phẩm bán chậm."
          />
          <InteractiveDonutChart
            title="Phân bổ tình trạng lưu kho"
            subtitle="So sánh nhóm hàng lưu chuyển tốt với hàng cận date / tồn cao"
            items={inventoryHealthSlices}
            centerLabel="Tổng mặt hàng"
            centerValueText={`${normalizedProducts.length} SP`}
            unitFormatter={(v) => `${Number(v || 0).toLocaleString()} SP`}
          />
        </div>
      )}

      {reportTab === 'REVENUE_BY_DAY' && (
        <>
          <div className="rev-charts-grid">
            <LineOrBarSeriesChart
              title="Biểu đồ doanh thu theo ngày"
              subtitle={`TB/ngày: ${avgDailyRev.toLocaleString()}đ · AOV: ${avgOrderValue.toLocaleString()}đ · Hoàn/Hủy: ${cancelledOrdersTotal} đơn (${cancelledAmountTotal.toLocaleString()}đ)`}
              items={dailySeries}
              mode={dailyChartMode}
              onModeChange={setDailyChartMode}
              valueLabel="Doanh thu"
              xAxisLabel="Ngày bán"
              yAxisLabel="Doanh thu (VNĐ)"
              emptyText="Chưa có dữ liệu doanh thu theo ngày để vẽ biểu đồ."
              ariaLabel="Biểu đồ doanh thu theo ngày"
            />
            <InteractiveDonutChart
              title={paymentRows.length > 0 ? 'Cơ cấu theo hình thức thanh toán' : 'Cơ cấu doanh thu theo ca'}
              subtitle="Tỷ trọng % từng kênh thanh toán (hover lát cắt để xem chi tiết)"
              items={paymentSlices}
              centerLabel="Tổng thu"
              centerValueText={formatCompactVnd(paymentSlices.reduce((s, i) => s + i.value, 0))}
              emptyText="Chưa có dữ liệu phân bổ thanh toán."
            />
          </div>

          <div className="rev-charts-grid-even">
            <HorizontalBarSvgChart
              title="Top sản phẩm bán chạy"
              subtitle="Theo doanh thu & số lượng (hover để xem chi tiết)"
              items={topBarItems}
              yAxisLabel="Sản phẩm"
              xAxisLabel="Doanh thu (VNĐ)"
              emptyText="Chưa có doanh thu theo sản phẩm."
            />

            {(() => {
              const toggleAction = (
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    className={categoryChartMode === 'DONUT' ? 'btn-red' : 'btn-outline'}
                    style={{ padding: '3px 9px', fontSize: '11.5px', minHeight: 'auto' }}
                    onClick={() => setCategoryChartMode('DONUT')}
                  >
                    Biểu đồ tròn
                  </button>
                  <button
                    type="button"
                    className={categoryChartMode === 'BAR' ? 'btn-red' : 'btn-outline'}
                    style={{ padding: '3px 9px', fontSize: '11.5px', minHeight: 'auto' }}
                    onClick={() => setCategoryChartMode('BAR')}
                  >
                    Cột ngang
                  </button>
                </div>
              );
              return categoryChartMode === 'DONUT' ? (
                <InteractiveDonutChart
                  title="Doanh thu theo loại sản phẩm"
                  subtitle="Nhóm hàng đóng góp doanh số"
                  items={catItems}
                  centerLabel="Doanh số"
                  centerValueText={formatCompactVnd(catItems.reduce((s, i) => s + i.value, 0))}
                  emptyText="Chưa có doanh thu theo nhóm sản phẩm."
                  headerAction={toggleAction}
                />
              ) : (
                <HorizontalBarSvgChart
                  title="Doanh thu theo loại sản phẩm"
                  subtitle="Nhóm hàng đóng góp doanh số"
                  items={catItems}
                  emptyText="Chưa có doanh thu theo nhóm sản phẩm."
                  headerAction={toggleAction}
                />
              );
            })()}
          </div>
        </>
      )}
    </div>
  );
}
