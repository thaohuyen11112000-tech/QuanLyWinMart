import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export const VIETQR_CONFIG_KEY = 'winmart_vietqr_receiver_v1';

export const DEFAULT_VIETQR_RECEIVER = {
  bankBin: '970415',
  bankName: 'VietinBank',
  accountNo: '108866889999',
  accountName: 'WINMART STORE HUE',
};

export const VIETQR_BANK_OPTIONS = [
  { bin: '970415', name: 'VietinBank' },
  { bin: '970436', name: 'Vietcombank' },
  { bin: '970418', name: 'BIDV' },
  { bin: '970422', name: 'MB Bank' },
  { bin: '970407', name: 'Techcombank' },
  { bin: '970416', name: 'ACB' },
  { bin: '970432', name: 'VPBank' },
  { bin: '970423', name: 'TPBank' },
  { bin: '970405', name: 'Agribank' },
];

export function getVietQrReceiverConfig() {
  try {
    const raw = localStorage.getItem(VIETQR_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_VIETQR_RECEIVER };
    const parsed = JSON.parse(raw);
    return {
      bankBin: String(parsed?.bankBin || DEFAULT_VIETQR_RECEIVER.bankBin).replace(/\D/g, '').slice(0, 6) || '970415',
      bankName: String(parsed?.bankName || DEFAULT_VIETQR_RECEIVER.bankName).trim() || 'VietinBank',
      accountNo: String(parsed?.accountNo || DEFAULT_VIETQR_RECEIVER.accountNo).replace(/[^A-Za-z0-9]/g, '').slice(0, 19) || '108866889999',
      accountName: String(parsed?.accountName || DEFAULT_VIETQR_RECEIVER.accountName).trim() || 'WINMART STORE HUE',
    };
  } catch {
    return { ...DEFAULT_VIETQR_RECEIVER };
  }
}

export function saveVietQrReceiverConfig(next) {
  const clean = {
    bankBin: String(next?.bankBin || DEFAULT_VIETQR_RECEIVER.bankBin).replace(/\D/g, '').slice(0, 6) || '970415',
    bankName: String(next?.bankName || DEFAULT_VIETQR_RECEIVER.bankName).trim() || 'VietinBank',
    accountNo: String(next?.accountNo || DEFAULT_VIETQR_RECEIVER.accountNo).replace(/[^A-Za-z0-9]/g, '').slice(0, 19) || '108866889999',
    accountName: String(next?.accountName || DEFAULT_VIETQR_RECEIVER.accountName).trim() || 'WINMART STORE HUE',
  };
  try {
    localStorage.setItem(VIETQR_CONFIG_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
  return clean;
}

const tlv = (tag, value) => {
  const val = String(value ?? '');
  const len = String(val.length).padStart(2, '0');
  return `${tag}${len}${val}`;
};

// CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) chuẩn EMVCo / NAPAS 247 VietQR
export const crc16CcittFalse = (str) => {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i += 1) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

const toSafeAsciiNote = (raw) =>
  String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 \-_.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50);

/**
 * Sinh chuỗi dữ liệu thanh toán chuẩn EMVCo NAPAS 247 (VietQR)
 * Quét được trực tiếp bởi app Ngân hàng Việt Nam (VCB, BIDV, VietinBank, MB, Techcombank, VNPAY...)
 */
export const buildVietQrEmvPayload = ({
  bankBin,
  accountNo,
  amount = 0,
  addInfo = '',
} = {}) => {
  const cfg = getVietQrReceiverConfig();
  const cleanBin = String(bankBin || cfg.bankBin || '970415').replace(/\D/g, '').slice(0, 6);
  const cleanAcc = String(accountNo || cfg.accountNo || '108866889999').replace(/[^A-Za-z0-9]/g, '').slice(0, 19);
  const safeAmount = Math.max(0, Math.round(Number(amount) || 0));
  const cleanNote = toSafeAsciiNote(addInfo);

  const bankOrg = tlv('00', cleanBin) + tlv('01', cleanAcc);
  const merchantInfo = tlv('00', 'A000000727') + tlv('01', bankOrg) + tlv('02', 'QRIBFTTA');

  let payload = '';
  payload += tlv('00', '01'); // Payload Format Indicator
  payload += tlv('01', safeAmount > 0 ? '12' : '11'); // Dynamic vs Static QR
  payload += tlv('38', merchantInfo); // NAPAS IBFT 247 Consumer Account Info
  payload += tlv('53', '704'); // VND currency ISO 4217
  if (safeAmount > 0) {
    payload += tlv('54', String(safeAmount));
  }
  payload += tlv('58', 'VN'); // Country Code
  if (cleanNote) {
    payload += tlv('62', tlv('08', cleanNote));
  }

  const bodyForCrc = `${payload}6304`;
  return `${bodyForCrc}${crc16CcittFalse(bodyForCrc)}`;
};

/**
 * Render mã QR chuẩn ISO/IEC 18004 (ECC-M, quiet zone 4 modules, tương phản đen-trắng 100%)
 */
export function ScannableQrCode({ value, size = 176, alt = 'Mã QR', className = '', style = {} }) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    const text = String(value || 'WINMART');
    QRCode.toDataURL(text, {
      errorCorrectionLevel: 'M',
      margin: 4,
      width: Math.max(360, size * 3),
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        role="img"
        aria-label={alt}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          background: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '11px',
          color: '#6B7280',
          ...style,
        }}
      >
        Đang tạo QR...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      width={size}
      height={size}
      data-qr-payload={String(value || '')}
      className={className}
      style={{
        display: 'block',
        width: `${size}px`,
        height: `${size}px`,
        objectFit: 'contain',
        background: '#FFFFFF',
        imageRendering: 'pixelated',
        ...style,
      }}
    />
  );
}
