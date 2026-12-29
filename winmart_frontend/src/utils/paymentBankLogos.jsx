import { useEffect, useState } from 'react';

const BANK_ASSET_MAP = {
  vietcombank: { src: '/banks/vietcombank.png', abbr: 'VCB' },
  vietinbank: { src: '/banks/vietinbank.png', abbr: 'CTG' },
  bidv: { src: '/banks/bidv.png', abbr: 'BIDV' },
  agribank: { src: '/banks/agribank.png', abbr: 'AGRI' },
  sacombank: { src: '/banks/sacombank.png', abbr: 'STB' },
  techcombank: { src: '/banks/techcombank.png', abbr: 'TCB' },
  acb: { src: '/banks/acb.png', abbr: 'ACB' },
  vpbank: { src: '/banks/vpbank.png', abbr: 'VPB' },
  'vikki digital bank': { src: '/banks/vikki.png', abbr: 'VIKKI' },
  'vikki bank': { src: '/banks/vikki.png', abbr: 'VIKKI' },
  eximbank: { src: '/banks/eximbank.png', abbr: 'EIB' },
  tpbank: { src: '/banks/tpbank.png', abbr: 'TPB' },
  ncb: { src: '/banks/ncb.png', abbr: 'NCB' },
  msb: { src: '/banks/msb.png', abbr: 'MSB' },
  hdbank: { src: '/banks/hdbank.png', abbr: 'HDB' },
  'nam a bank': { src: '/banks/nam-a-bank.png', abbr: 'NAB' },
  ocb: { src: '/banks/ocb.png', abbr: 'OCB' },
  scb: { src: '/banks/scb.png', abbr: 'SCB' },
  ivb: { src: '/banks/ivb.png', abbr: 'IVB' },
  abbank: { src: '/banks/abbank.png', abbr: 'ABB' },
  mb: { src: '/banks/mb.png', abbr: 'MB' },
  shb: { src: '/banks/shb.png', abbr: 'SHB' },
  vib: { src: '/banks/vib.png', abbr: 'VIB' },
  'bac a bank': { src: '/banks/bac-a-bank.png', abbr: 'BAB' },
  'viet a bank': { src: '/banks/viet-a-bank.png', abbr: 'VAB' },
  vietbank: { src: '/banks/vietbank.png', abbr: 'VB' },
  'bvbank ngan hang ban viet': { src: '/banks/bvbank.png', abbr: 'BVB' },
  bvbank: { src: '/banks/bvbank.png', abbr: 'BVB' },
  seabank: { src: '/banks/seabank.png', abbr: 'SEA' },
  'woori bank': { src: '/banks/woori-bank.png', abbr: 'WOORI' },
  pvcombank: { src: '/banks/pvcombank.png', abbr: 'PVC' },
  saigonbank: { src: '/banks/saigonbank.png', abbr: 'SGB' },
  lpbank: { src: '/banks/lpbank.png', abbr: 'LPB' },
  kienlongbank: { src: '/banks/kienlongbank.png', abbr: 'KLB' },
  'baoviet bank': { src: '/banks/baoviet-bank.png', abbr: 'BV' },
  'public bank': { src: '/banks/public-bank.png', abbr: 'PBVN' },
  pgbank: { src: '/banks/pgbank.png', abbr: 'PGB' },
  vrb: { src: '/banks/vrb.png', abbr: 'VRB' },
  gpbank: { src: '/banks/gpbank.png', abbr: 'GPB' },
  'shinhan bank': { src: '/banks/shinhan-bank.png', abbr: 'SHIN' },
  'mirae asset finance company': { src: '/banks/mafc.png', abbr: 'MAFC' },
  vietcredit: { src: null, abbr: 'VCRD' },
  bidc: { src: '/banks/bidc.png', abbr: 'BIDC' },
  'co opbank': { src: '/banks/co-opbank.png', abbr: 'COOP' },
  cb: { src: '/banks/cb.png', abbr: 'CB' },
  vnpay: { src: '/banks/vnpay.png', abbr: 'VNPAY' },
  'vnpay app': { src: '/banks/vnpay.png', abbr: 'VNPAY' },
  'vi vnpay': { src: '/banks/vnpay.png', abbr: 'VNPAY' },
  'vietqr global': { src: '/banks/vietqr.svg', abbr: 'VQR' },
  vietqr: { src: '/banks/vietqr.svg', abbr: 'VQR' },
  'viettel money': { src: '/banks/viettel-money.png', abbr: 'VT' },
  momo: { src: '/banks/momo.png', abbr: 'MOMO' },
  zalopay: { src: '/banks/zalopay.png', abbr: 'ZLP' },
  shopeepay: { src: null, abbr: 'SPAY' },
  cake: { src: '/banks/cake.png', abbr: 'CAKE' },
  timo: { src: '/banks/timo.png', abbr: 'TIMO' },
  liobank: { src: null, abbr: 'LIO' },
  mbv: { src: '/banks/mbv.png', abbr: 'MBV' },
  vinid: { src: null, abbr: 'VinID' },
  vimass: { src: null, abbr: 'VIM' },
  'vtc pay': { src: null, abbr: 'VTC' },
  baokim: { src: '/banks/baokim.png', abbr: 'BK' },
  payme: { src: null, abbr: 'PM' },
  ting: { src: null, abbr: 'TING' },
  'vnpt money': { src: '/banks/vnpt-money.png', abbr: 'VNPT' },
  appota: { src: null, abbr: 'APP' },
  '9pay': { src: null, abbr: '9PAY' },
  'mobifone money': { src: null, abbr: 'MBF' },
  visa: { src: '/banks/visa.svg', abbr: 'VISA' },
  mastercard: { src: '/banks/mastercard.svg', abbr: 'MC' },
  jcb: { src: '/banks/jcb.svg', abbr: 'JCB' },
  amex: { src: '/banks/amex.svg', abbr: 'AMEX' },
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
  if (BANK_ASSET_MAP[key]) return BANK_ASSET_MAP[key];
  const words = String(name || 'BK')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const abbr =
    words.length >= 2
      ? words.slice(0, 3).map((w) => w[0]).join('').toUpperCase()
      : String(words[0] || 'BANK').slice(0, 4).toUpperCase();
  return { src: null, abbr };
}

export function BrandVectorMark({ name, size = 24, width }) {
  const meta = getBankMeta(name);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [meta.src]);

  const boxWidth = width || Math.round(size * 1.45);

  if (!meta.src || failed) {
    return (
      <span
        aria-label={name || meta.abbr}
        style={{
          width: `${boxWidth}px`,
          height: `${size}px`,
          borderRadius: '4px',
          background: '#F3F4F6',
          border: '1px solid #E5E7EB',
          color: '#374151',
          fontSize: '9.5px',
          fontWeight: 800,
          letterSpacing: '0.02em',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          padding: '0 3px',
        }}
      >
        {meta.abbr}
      </span>
    );
  }

  return (
    <span
      style={{
        width: `${boxWidth}px`,
        height: `${size}px`,
        borderRadius: '4px',
        background: '#FFFFFF',
        border: '1px solid #F1F5F9',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2px 3px',
        flexShrink: 0,
        overflow: 'hidden',
      }}
    >
      <img
        src={meta.src}
        alt={`Logo ${name || meta.abbr}`}
        onError={() => setFailed(true)}
        style={{
          maxWidth: '100%',
          maxHeight: '100%',
          width: 'auto',
          height: 'auto',
          objectFit: 'contain',
          display: 'block',
        }}
      />
    </span>
  );
}

export function BankLogoBadge({ name, compact = false, showLabel = true }) {
  const meta = getBankMeta(name);
  const size = compact ? 22 : 26;
  const width = compact ? 34 : 40;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: compact ? '6px' : '8px', minWidth: 0 }}>
      <BrandVectorMark name={name} size={size} width={width} />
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
