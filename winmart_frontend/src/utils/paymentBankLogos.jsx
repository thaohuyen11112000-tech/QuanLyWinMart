const BANK_META = {
  vietcombank: { abbr: 'VCB', bg: '#ECFDF5', fg: '#007A33', accent: '#16A34A', shape: 'leaf' },
  vietinbank: { abbr: 'CTG', bg: '#EFF6FF', fg: '#005BAA', accent: '#D32F2F', shape: 'coin' },
  bidv: { abbr: 'BIDV', bg: '#F0FDFA', fg: '#00524C', accent: '#F59E0B', shape: 'star' },
  agribank: { abbr: 'AGRI', bg: '#FFF1F2', fg: '#AE1C3E', accent: '#15803D', shape: 'coin' },
  sacombank: { abbr: 'STB', bg: '#EFF6FF', fg: '#00529C', accent: '#F59E0B', shape: 'bars' },
  techcombank: { abbr: 'TCB', bg: '#FEF2F2', fg: '#D32F2F', accent: '#111827', shape: 'diamond' },
  acb: { abbr: 'ACB', bg: '#EFF6FF', fg: '#0056A6', accent: '#0284C7', shape: 'hex' },
  vpbank: { abbr: 'VPB', bg: '#ECFDF5', fg: '#008749', accent: '#D32F2F', shape: 'leaf' },
  'vikki digital bank': { abbr: 'VIKKI', bg: '#FDF2F8', fg: '#BE185D', accent: '#7C3AED', shape: 'bolt' },
  'vikki bank': { abbr: 'VIKKI', bg: '#FDF2F8', fg: '#BE185D', accent: '#7C3AED', shape: 'bolt' },
  eximbank: { abbr: 'EIB', bg: '#EFF6FF', fg: '#0284C7', accent: '#0F172A', shape: 'bars' },
  tpbank: { abbr: 'TPB', bg: '#F5F3FF', fg: '#6D28D9', accent: '#F59E0B', shape: 'triangle' },
  ncb: { abbr: 'NCB', bg: '#FEF2F2', fg: '#D32F2F', accent: '#0284C7', shape: 'hex' },
  msb: { abbr: 'MSB', bg: '#FFF7ED', fg: '#EA580C', accent: '#111827', shape: 'triangle' },
  hdbank: { abbr: 'HDB', bg: '#FEF2F2', fg: '#D32F2F', accent: '#F59E0B', shape: 'hex' },
  'nam a bank': { abbr: 'NAB', bg: '#FFFBEB', fg: '#B45309', accent: '#0284C7', shape: 'star' },
  ocb: { abbr: 'OCB', bg: '#F0FDF4', fg: '#16A34A', accent: '#F59E0B', shape: 'coin' },
  scb: { abbr: 'SCB', bg: '#EFF6FF', fg: '#1D4ED8', accent: '#D32F2F', shape: 'bars' },
  ivb: { abbr: 'IVB', bg: '#EFF6FF', fg: '#0369A1', accent: '#F59E0B', shape: 'shield' },
  abbank: { abbr: 'ABB', bg: '#ECFDF5', fg: '#047857', accent: '#0284C7', shape: 'triangle' },
  mb: { abbr: 'MB', bg: '#EFF6FF', fg: '#1E3A8A', accent: '#DC2626', shape: 'star' },
  shb: { abbr: 'SHB', bg: '#FFF7ED', fg: '#C2410C', accent: '#0284C7', shape: 'diamond' },
  vib: { abbr: 'VIB', bg: '#EFF6FF', fg: '#0369A1', accent: '#F59E0B', shape: 'bars' },
  'bac a bank': { abbr: 'BAB', bg: '#FFFBEB', fg: '#B45309', accent: '#16A34A', shape: 'leaf' },
  'viet a bank': { abbr: 'VAB', bg: '#EFF6FF', fg: '#1D4ED8', accent: '#F59E0B', shape: 'shield' },
  vietbank: { abbr: 'VB', bg: '#FEF2F2', fg: '#B91C1C', accent: '#F59E0B', shape: 'shield' },
  'bvbank ngan hang ban viet': { abbr: 'BVB', bg: '#EFF6FF', fg: '#0284C7', accent: '#D32F2F', shape: 'bars' },
  bvbank: { abbr: 'BVB', bg: '#EFF6FF', fg: '#0284C7', accent: '#D32F2F', shape: 'bars' },
  seabank: { abbr: 'SEA', bg: '#FEF2F2', fg: '#D32F2F', accent: '#F97316', shape: 'wave' },
  'woori bank': { abbr: 'WOORI', bg: '#EFF6FF', fg: '#0284C7', accent: '#1E3A8A', shape: 'coin' },
  pvcombank: { abbr: 'PVC', bg: '#FFFBEB', fg: '#B45309', accent: '#0284C7', shape: 'diamond' },
  saigonbank: { abbr: 'SGB', bg: '#EFF6FF', fg: '#005BAA', accent: '#16A34A', shape: 'hex' },
  lpbank: { abbr: 'LPB', bg: '#FFFBEB', fg: '#B45309', accent: '#D97706', shape: 'coin' },
  kienlongbank: { abbr: 'KLB', bg: '#FEF2F2', fg: '#B91C1C', accent: '#0F172A', shape: 'shield' },
  'baoviet bank': { abbr: 'BV', bg: '#EFF6FF', fg: '#0369A1', accent: '#F59E0B', shape: 'shield' },
  'public bank': { abbr: 'PB', bg: '#FEF2F2', fg: '#B91C1C', accent: '#111827', shape: 'hex' },
  pgbank: { abbr: 'PGB', bg: '#FFF7ED', fg: '#EA580C', accent: '#0284C7', shape: 'bars' },
  vrb: { abbr: 'VRB', bg: '#EFF6FF', fg: '#1E40AF', accent: '#DC2626', shape: 'shield' },
  gpbank: { abbr: 'GPB', bg: '#ECFDF5', fg: '#047857', accent: '#0284C7', shape: 'coin' },
  'shinhan bank': { abbr: 'SHIN', bg: '#EFF6FF', fg: '#0046FF', accent: '#F59E0B', shape: 'coin' },
  'mirae asset finance company': { abbr: 'MAFC', bg: '#FFF7ED', fg: '#C2410C', accent: '#1E3A8A', shape: 'bars' },
  vietcredit: { abbr: 'VC', bg: '#FEF2F2', fg: '#D32F2F', accent: '#16A34A', shape: 'card' },
  bidc: { abbr: 'BIDC', bg: '#F0FDFA', fg: '#0F766E', accent: '#F59E0B', shape: 'shield' },
  'co opbank': { abbr: 'COOP', bg: '#F0FDF4', fg: '#15803D', accent: '#F59E0B', shape: 'coin' },
  cb: { abbr: 'CB', bg: '#EFF6FF', fg: '#1D4ED8', accent: '#16A34A', shape: 'shield' },
  'vnpay app': { abbr: 'VNPAY', bg: '#FEF2F2', fg: '#D32F2F', accent: '#0284C7', shape: 'qr' },
  'vi vnpay': { abbr: 'VNPAY', bg: '#FEF2F2', fg: '#D32F2F', accent: '#0284C7', shape: 'wallet' },
  'vietqr global': { abbr: 'VQR', bg: '#FEF2F2', fg: '#D32F2F', accent: '#0284C7', shape: 'qr' },
  'viettel money': { abbr: 'VT', bg: '#FFF1F2', fg: '#EE0033', accent: '#B91C1C', shape: 'wallet' },
  zalopay: { abbr: 'ZP', bg: '#EFF6FF', fg: '#0068FF', accent: '#00B4FF', shape: 'wallet' },
  shopeepay: { abbr: 'SPay', bg: '#FFF7ED', fg: '#EE4D2D', accent: '#F97316', shape: 'wallet' },
  cake: { abbr: 'CAKE', bg: '#FDF2F8', fg: '#DB2777', accent: '#F59E0B', shape: 'coin' },
  timo: { abbr: 'Timo', bg: '#F5F3FF', fg: '#7C3AED', accent: '#F59E0B', shape: 'bolt' },
  liobank: { abbr: 'LIO', bg: '#F5F3FF', fg: '#6D28D9', accent: '#EC4899', shape: 'bolt' },
  mbv: { abbr: 'MBV', bg: '#EFF6FF', fg: '#1E40AF', accent: '#16A34A', shape: 'star' },
  vinid: { abbr: 'VinID', bg: '#FEF2F2', fg: '#D32F2F', accent: '#111827', shape: 'wallet' },
  vimass: { abbr: 'VIM', bg: '#EFF6FF', fg: '#0369A1', accent: '#D32F2F', shape: 'wallet' },
  'vtc pay': { abbr: 'VTC', bg: '#EFF6FF', fg: '#0284C7', accent: '#1E3A8A', shape: 'wallet' },
  baokim: { abbr: 'BK', bg: '#ECFDF5', fg: '#059669', accent: '#F59E0B', shape: 'wallet' },
  payme: { abbr: 'PM', bg: '#F0FDF4', fg: '#16A34A', accent: '#0284C7', shape: 'wallet' },
  ting: { abbr: 'TING', bg: '#FFF7ED', fg: '#EA580C', accent: '#D32F2F', shape: 'bolt' },
  'vnpt money': { abbr: 'VNPT', bg: '#EFF6FF', fg: '#0066B3', accent: '#0284C7', shape: 'wallet' },
  appota: { abbr: 'APP', bg: '#F0FDF4', fg: '#15803D', accent: '#0F172A', shape: 'wallet' },
  '9pay': { abbr: '9PAY', bg: '#ECFDF5', fg: '#047857', accent: '#10B981', shape: 'wallet' },
  'mobifone money': { abbr: 'MBF', bg: '#EFF6FF', fg: '#005BAA', accent: '#D32F2F', shape: 'wallet' },
  vinpay: { abbr: 'VIN', bg: '#FEF2F2', fg: '#D32F2F', accent: '#B71C1C', shape: 'wallet' },
};

const foldKey = (name) =>
  String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function getBankMeta(name) {
  const key = foldKey(name);
  if (BANK_META[key]) return BANK_META[key];
  const words = String(name || 'BK')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const abbr =
    words.length >= 2
      ? words.slice(0, 3).map((w) => w[0]).join('').toUpperCase()
      : String(words[0] || 'BANK').slice(0, 4).toUpperCase();
  return { abbr, bg: '#FFF5F5', fg: '#B71C1C', accent: '#D32F2F', shape: 'shield' };
}

export function BrandVectorMark({ name, size = 24 }) {
  const key = foldKey(name);
  if (key === 'visa') {
    return (
      <svg width={size * 1.7} height={size} viewBox="0 0 54 24" aria-hidden="true">
        <rect width="54" height="24" rx="4" fill="#1A1F71" />
        <text x="27" y="16.5" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="900" fontFamily="Arial, sans-serif" letterSpacing="1">
          VISA
        </text>
      </svg>
    );
  }
  if (key === 'mastercard') {
    return (
      <svg width={size * 1.5} height={size} viewBox="0 0 42 24" aria-hidden="true">
        <rect width="42" height="24" rx="4" fill="#0F172A" />
        <circle cx="16.5" cy="12" r="7" fill="#EB001B" />
        <circle cx="25.5" cy="12" r="7" fill="#F79E1B" fillOpacity="0.9" />
      </svg>
    );
  }
  if (key === 'jcb') {
    return (
      <svg width={size * 1.5} height={size} viewBox="0 0 42 24" aria-hidden="true">
        <rect x="2" y="2" width="12" height="20" rx="3" fill="#0E4C96" />
        <rect x="15" y="2" width="12" height="20" rx="3" fill="#D32F2F" />
        <rect x="28" y="2" width="12" height="20" rx="3" fill="#15803D" />
        <text x="21" y="15.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="900" fontFamily="Arial, sans-serif">
          JCB
        </text>
      </svg>
    );
  }
  if (key === 'amex') {
    return (
      <svg width={size * 1.5} height={size} viewBox="0 0 44 24" aria-hidden="true">
        <rect width="44" height="24" rx="4" fill="#006FCF" />
        <text x="22" y="15.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="900" fontFamily="Arial, sans-serif">
          AMEX
        </text>
      </svg>
    );
  }

  const meta = getBankMeta(name);
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect width="28" height="28" rx="7" fill={meta.bg} stroke={meta.fg} strokeOpacity="0.22" strokeWidth="1" />
      {meta.shape === 'diamond' && (
        <>
          <polygon points="14,4 22,12 14,20 6,12" fill={meta.fg} />
          <polygon points="14,8.5 17.5,12 14,15.5 10.5,12" fill="#FFFFFF" />
        </>
      )}
      {meta.shape === 'triangle' && (
        <polygon points="14,5 23,21 5,21" fill="none" stroke={meta.fg} strokeWidth="2.4" strokeLinejoin="round" />
      )}
      {meta.shape === 'star' && (
        <polygon
          points="14,4 16.8,10.2 23.5,11 18.4,15.6 19.8,22.2 14,18.8 8.2,22.2 9.6,15.6 4.5,11 11.2,10.2"
          fill={meta.fg}
        />
      )}
      {meta.shape === 'leaf' && (
        <>
          <path d="M7 18C7 10 13 6 21 6c0 8-4 14-12 14z" fill={meta.fg} opacity="0.9" />
          <path d="M8 19l9-9" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {meta.shape === 'coin' && (
        <>
          <circle cx="14" cy="14" r="8.5" fill="none" stroke={meta.fg} strokeWidth="2.2" />
          <rect x="11.2" y="11.2" width="5.6" height="5.6" rx="1" fill={meta.accent} />
        </>
      )}
      {meta.shape === 'hex' && (
        <polygon points="14,4.5 22,9 22,19 14,23.5 6,19 6,9" fill="none" stroke={meta.fg} strokeWidth="2.2" />
      )}
      {meta.shape === 'bars' && (
        <>
          <rect x="6" y="7" width="16" height="3.2" rx="1.6" fill={meta.fg} />
          <rect x="6" y="12.4" width="12" height="3.2" rx="1.6" fill={meta.accent} />
          <rect x="6" y="17.8" width="16" height="3.2" rx="1.6" fill={meta.fg} />
        </>
      )}
      {meta.shape === 'qr' && (
        <>
          <rect x="6" y="6" width="6" height="6" rx="1" fill="none" stroke={meta.fg} strokeWidth="1.8" />
          <rect x="16" y="6" width="6" height="6" rx="1" fill="none" stroke={meta.accent} strokeWidth="1.8" />
          <rect x="6" y="16" width="6" height="6" rx="1" fill="none" stroke={meta.accent} strokeWidth="1.8" />
          <rect x="16" y="16" width="6" height="6" rx="1" fill={meta.fg} />
        </>
      )}
      {meta.shape === 'wallet' && (
        <>
          <rect x="5.5" y="8" width="17" height="12" rx="3" fill={meta.fg} />
          <rect x="15.5" y="12" width="7" height="4" rx="1.5" fill="#FFFFFF" />
          <circle cx="17.5" cy="14" r="1" fill={meta.accent} />
        </>
      )}
      {meta.shape === 'bolt' && (
        <polygon points="15.5,4.5 8,15 13.5,15 12.2,23.5 20,12.5 14.5,12.5" fill={meta.fg} />
      )}
      {meta.shape === 'wave' && (
        <>
          <path d="M5.5 11.5c2.5-3 5.5-3 8.5 0s6 3 8.5 0" fill="none" stroke={meta.fg} strokeWidth="2.3" strokeLinecap="round" />
          <path d="M5.5 17c2.5-3 5.5-3 8.5 0s6 3 8.5 0" fill="none" stroke={meta.accent} strokeWidth="2.3" strokeLinecap="round" />
        </>
      )}
      {(meta.shape === 'shield' || meta.shape === 'card') && (
        <>
          <path d="M14 5l8 3.2v5.5c0 4.8-3.3 8.3-8 9.8-4.7-1.5-8-5-8-9.8V8.2L14 5z" fill={meta.fg} opacity="0.16" stroke={meta.fg} strokeWidth="1.8" />
          <text x="14" y="17" textAnchor="middle" fill={meta.fg} fontSize="7.2" fontWeight="900" fontFamily="Arial, sans-serif">
            {meta.abbr.slice(0, 3)}
          </text>
        </>
      )}
    </svg>
  );
}

export function BankLogoBadge({ name, compact = false, showLabel = true }) {
  const meta = getBankMeta(name);
  const size = compact ? 20 : 24;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: compact ? '5px' : '7px', minWidth: 0 }}>
      <BrandVectorMark name={name} size={size} />
      {showLabel && (
        <span
          style={{
            fontSize: compact ? '10.5px' : '11.5px',
            fontWeight: 700,
            color: '#1E293B',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            lineHeight: 1.2,
          }}
        >
          {name || meta.abbr}
        </span>
      )}
    </span>
  );
}
