import { useEffect, useMemo, useState } from 'react';
import { DetailModal } from './HierarchyUi.jsx';
import { BankLogoBadge, BrandVectorMark } from '../utils/paymentBankLogos.jsx';
import {
  ScannableQrCode,
  VIETQR_BANK_OPTIONS,
  buildVietQrEmvPayload,
  getVietQrReceiverConfig,
  saveVietQrReceiverConfig,
} from '../utils/qrCodeHelper.jsx';

const DOMESTIC_BANKS = [
  'Vietcombank', 'VietinBank', 'BIDV', 'AGRIBANK',
  'SACOMBANK', 'TECHCOMBANK', 'ACB', 'VPBank',
  'Vikki Digital Bank', 'EXIMBANK', 'TPBank', 'NCB',
  'MSB', 'HDBank', 'NAM A BANK', 'OCB',
  'SCB', 'IVB', 'ABBank', 'MB',
  'SHB', 'VIB', 'BAC A BANK', 'VIET A BANK',
  'VIETBANK', 'BVBank Ngân hàng Bản Việt', 'SeABank', 'WOORI BANK',
  'PVcomBank', 'SAIGONBANK', 'LPBank', 'KienlongBank',
  'BAOVIET Bank', 'PUBLIC BANK', 'PGBank', 'VRB',
  'GPBANK', 'Shinhan Bank', 'MIRAE ASSET Finance Company', 'VietCredit',
];

const VNPAY_PROMO_UNITS = Array.from(new Set([
  'Vietcombank', 'BIDV', 'VietinBank', 'AGRIBANK', 'Ví VNPAY', 'ABBank', 'BAOVIET Bank', 'HDBank',
  'SCB', 'BIDC', 'VIET A BANK', 'EXIMBANK', 'Co-opBank', 'VIETBANK', 'PUBLIC BANK', 'SAIGONBANK',
  'viettel money',
]));

const VNPAY_OTHER_UNITS = Array.from(new Set([
  'VIETQR Global', 'TECHCOMBANK', 'MB', 'VPBank', 'VIB', 'SACOMBANK', 'TPBank', 'MSB',
  'ACB', 'SHB', 'OCB', 'NCB', 'BVBank', 'BAC A BANK', 'KienlongBank', 'PVcomBank',
  'WOORI BANK', 'LPBank', 'IVB', 'CB', 'PGBank', 'SeABank', 'Shinhan Bank',
  'NAM A BANK', 'CAKE', 'timo', 'Liobank', 'MBV', 'Vikki Bank', 'VinID', 'VIMASS',
  'VTC PAY', 'baokim', 'PayME', 'ting', 'VNPT MONEY', 'APPOTA', '9PAY', 'MobiFone Money',
  'Zalopay', 'ShopeePay',
]));

const INTL_CARDS = [
  { id: 'VISA', label: 'VISA', color: '#1A1F71', bg: '#EFF6FF' },
  { id: 'Mastercard', label: 'Mastercard', color: '#EA580C', bg: '#FFF7ED' },
  { id: 'JCB', label: 'JCB', color: '#15803D', bg: '#F0FDF4' },
  { id: 'AMEX', label: 'AMEX', color: '#0369A1', bg: '#F0F9FF' },
];

const initialScreenForOption = (preselected) => {
  if (preselected === 'VNPAY_QR') return 'VNPAY_QR';
  if (preselected === 'APP_VNPAY') return 'APP_VNPAY';
  return 'METHOD_LIST';
};

export default function VnpayGatewayModal({
  amount = 0,
  orderCode = '',
  initialOption,
  subOption,
  onSuccessPayment,
  onSuccess,
  onCancel,
}) {
  const effectiveOption = initialOption || subOption || 'CHOOSE';
  const [screen, setScreen] = useState(() => initialScreenForOption(effectiveOption));
  const [expandedGroup, setExpandedGroup] = useState(() => {
    if (effectiveOption === 'DOMESTIC_BANK') return 'DOMESTIC_BANK';
    if (effectiveOption === 'INTL_CARD') return 'INTL_CARD';
    return '';
  });
  const [bankQuery, setBankQuery] = useState('');
  const [selectedBank, setSelectedBank] = useState('');
  const [selectedCardBrand, setSelectedCardBrand] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [cardDate, setCardDate] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardError, setCardError] = useState('');
  const [showGuide, setShowGuide] = useState(false);
  const [remainSec, setRemainSec] = useState(900); // 15:00 theo VNPAY thật
  const [checkingMsg, setCheckingMsg] = useState('');
  const [receiverCfg, setReceiverCfg] = useState(() => getVietQrReceiverConfig());
  const [showQrCfg, setShowQrCfg] = useState(false);
  const [cfgBin, setCfgBin] = useState(() => getVietQrReceiverConfig().bankBin);
  const [cfgAcc, setCfgAcc] = useState(() => getVietQrReceiverConfig().accountNo);
  const [cfgName, setCfgName] = useState(() => getVietQrReceiverConfig().accountName);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemainSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const filteredBanks = useMemo(() => {
    const q = bankQuery.trim().toLowerCase();
    if (!q) return DOMESTIC_BANKS;
    return DOMESTIC_BANKS.filter((b) => b.toLowerCase().includes(q));
  }, [bankQuery]);

  const mm = String(Math.floor(remainSec / 60)).padStart(2, '0');
  const ss = String(remainSec % 60).padStart(2, '0');
  const safeAmount = Math.max(0, Math.round(Number(amount) || 0));
  const safeOrderCode = orderCode || `1798${String(Date.now()).slice(-9)}`;
  const vietQrPayload = buildVietQrEmvPayload({
    bankBin: receiverCfg.bankBin,
    accountNo: receiverCfg.accountNo,
    amount: safeAmount,
    addInfo: `VNPAY ${safeOrderCode}`,
  });

  const handleSaveReceiverCfg = (e) => {
    e.preventDefault();
    const meta = VIETQR_BANK_OPTIONS.find((b) => b.bin === cfgBin) || VIETQR_BANK_OPTIONS[0];
    const saved = saveVietQrReceiverConfig({
      bankBin: cfgBin,
      bankName: meta.name,
      accountNo: cfgAcc,
      accountName: cfgName,
    });
    setReceiverCfg(saved);
    setShowQrCfg(false);
  };

  const handleBack = () => {
    setCardError('');
    setCheckingMsg('');
    if (screen === 'METHOD_LIST') {
      onCancel?.();
    } else {
      setScreen('METHOD_LIST');
    }
  };

  const OrderInfoPanel = () => (
    <div style={{ background: '#FFF5F5', borderRadius: '8px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '11px', fontSize: '13px', border: '1px solid #FECACA' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', paddingBottom: '10px', borderBottom: '1px solid #FECACA' }}>
        <span style={{ fontSize: '15.5px', fontWeight: 700, color: '#991B1B' }}>Thông tin đơn hàng</span>
        <span style={{ fontSize: '11px', fontWeight: 800, color: '#B45309', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '999px', padding: '2px 8px', whiteSpace: 'nowrap' }}>
          Chờ thanh toán
        </span>
      </div>
      <div>
        <div style={{ color: '#64748B', fontSize: '12px' }}>Số tiền thanh toán</div>
        <div style={{ color: '#D32F2F', fontSize: '21px', fontWeight: 800, marginTop: '2px' }}>
          {safeAmount.toLocaleString()} <sup style={{ fontSize: '11px' }}>VND</sup>
        </div>
      </div>
      <div>
        <div style={{ color: '#64748B', fontSize: '12px' }}>Giá trị đơn hàng</div>
        <div style={{ color: '#1E293B', fontWeight: 700 }}>{safeAmount.toLocaleString()} <sup style={{ fontSize: '10px' }}>VND</sup></div>
      </div>
      <div>
        <div style={{ color: '#64748B', fontSize: '12px' }}>Phí giao dịch</div>
        <div style={{ color: '#1E293B', fontWeight: 700 }}>0 <sup style={{ fontSize: '10px' }}>VND</sup></div>
      </div>
      <div>
        <div style={{ color: '#64748B', fontSize: '12px' }}>Mã đơn hàng / Hóa đơn</div>
        <div style={{ color: '#1E293B', fontWeight: 700 }}>{safeOrderCode}</div>
      </div>
      <div>
        <div style={{ color: '#64748B', fontSize: '12px' }}>Nội dung chuyển khoản</div>
        <div style={{ color: '#B71C1C', fontWeight: 800 }}>VNPAY {safeOrderCode}</div>
      </div>
      <div>
        <div style={{ color: '#64748B', fontSize: '12px' }}>Nhà cung cấp</div>
        <div style={{ color: '#1E293B', fontWeight: 700, lineHeight: 1.4 }}>
          CÔNG TY CỔ PHẦN DỊCH VỤ THƯƠNG MẠI TỔNG HỢP WINCOMMERCE
        </div>
      </div>
    </div>
  );

  const handleCompletePayment = (methodLabel, bankLabel = '') => {
    const resolvedBank = bankLabel || selectedBank || selectedCardBrand || 'VietinBank';
    onSuccessPayment?.({
      methodLabel,
      orderCode: safeOrderCode,
      bankName: resolvedBank,
      transferContent: `VNPAY ${safeOrderCode}`,
    });
    onSuccess?.(methodLabel);
  };

  const handleCardFormSubmit = (e, label) => {
    e.preventDefault();
    if (!cardNumber.trim() || !cardHolder.trim() || !cardDate.trim()) {
      setCardError('Vui lòng nhập đầy đủ Số thẻ / Tài khoản, Tên chủ thẻ và Ngày phát hành / Hết hạn.');
      return;
    }
    if (screen === 'INTL_CARD_FORM' && !cardCvv.trim()) {
      setCardError('Vui lòng nhập mã bảo mật CVV/CVC.');
      return;
    }
    handleCompletePayment(label);
  };

  return (
    <DetailModal
      title="CỔNG THANH TOÁN VNPAY QR"
      subtitle={
        screen === 'METHOD_LIST'
          ? 'Chọn phương thức thanh toán trực tuyến'
          : screen === 'VNPAY_QR'
          ? 'Quét mã qua App Ngân hàng/ Ví điện tử'
          : screen === 'APP_VNPAY'
          ? 'Quét mã qua App VNPAY'
          : screen === 'BANK_CARD_FORM'
          ? `Thẻ nội địa và tài khoản ngân hàng · ${selectedBank}`
          : `Thẻ thanh toán quốc tế · ${selectedCardBrand}`
      }
      width={screen === 'VNPAY_QR' || screen === 'APP_VNPAY' ? '880px' : '680px'}
      onClose={onCancel}
    >
      <style>{`
        .vp-topbar { display: flex; justify-content: space-between; align-items: center; padding-bottom: 10px; border-bottom: 1px solid #E5E7EB; margin-bottom: 12px; gap: 10px; flex-wrap: wrap; }
        .vp-back-btn { background: transparent; border: none; color: #1F2937; font-size: 13px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 4px 0; }
        .vp-brand { display: inline-flex; align-items: center; gap: 6px; font-weight: 900; font-size: 14px; }
        .vp-opt-card { border: 1px solid #E5E7EB; border-radius: 8px; background: #FFFFFF; padding: 14px 16px; display: flex; justify-content: space-between; align-items: center; gap: 12px; cursor: pointer; transition: border-color .15s, background .15s; text-align: left; width: 100%; }
        .vp-opt-card:hover { border-color: #D32F2F; background: #FFF5F5; }
        .vp-bank-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 10px; max-height: 290px; overflow-y: auto; padding-right: 2px; }
        .vp-bank-tile { border: 1px solid #E2E8F0; background: #FFFFFF; border-radius: 7px; padding: 8px; cursor: pointer; text-align: left; min-height: 44px; display: flex; align-items: center; justify-content: flex-start; transition: border-color .15s, background .15s; }
        .vp-bank-tile:hover { border-color: #D32F2F; background: #FFF5F5; }
        .vp-intl-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 12px; padding-top: 12px; border-top: 1px dashed #FECACA; }
        .vp-qr-grid { display: grid; grid-template-columns: 270px 1fr; gap: 18px; align-items: start; }
        .vp-partners-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; margin-top: 8px; }
        .vp-partner-chip { border: 1px solid #E2E8F0; border-radius: 6px; background: #FFFFFF; padding: 6px 7px; display: flex; align-items: center; min-width: 0; }
        .vp-qr-frame { border: 2px solid #D32F2F; border-radius: 10px; padding: 12px 18px; display: inline-flex; flex-direction: column; align-items: center; background: #FFFFFF; }
        @media (max-width: 760px) {
          .vp-bank-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .vp-intl-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .vp-qr-grid { grid-template-columns: 1fr; }
          .vp-partners-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>

      <div className="vp-topbar">
        <button type="button" className="vp-back-btn" onClick={handleBack}>
          <span>&larr;</span>
          <span>Quay lại</span>
        </button>

        <div className="vp-brand">
          <BrandVectorMark name="VNPAY" size={24} width={72} />
        </div>

        {screen === 'METHOD_LIST' ? (
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#374151', border: '1px solid #E5E7EB', borderRadius: '6px', padding: '3px 8px', background: '#F9FAFB' }}>
            Vi
          </span>
        ) : (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#475569' }}>
            <span>Giao dịch hết hạn sau</span>
            <span style={{ background: '#1E293B', color: '#FFFFFF', borderRadius: '4px', padding: '3px 6px', fontWeight: 800 }}>{mm}</span>
            <b>:</b>
            <span style={{ background: '#1E293B', color: '#FFFFFF', borderRadius: '4px', padding: '3px 6px', fontWeight: 800 }}>{ss}</span>
          </div>
        )}
      </div>

      {screen === 'METHOD_LIST' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ textAlign: 'center', fontSize: '18px', fontWeight: 700, color: '#1F2937', marginBottom: '4px' }}>
            Chọn phương thức thanh toán
          </div>

          {/* 1. App Ngân hàng và Ví điện tử (VNPAY QR) */}
          <button
            type="button"
            className="vp-opt-card"
            onClick={() => setScreen('VNPAY_QR')}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <BrandVectorMark name="VIETQR Global" size={26} />
              <div style={{ fontSize: '14px', fontWeight: 600, color: '#111827' }}>
                App Ngân hàng và Ví điện tử (<b style={{ color: '#D32F2F' }}>VN</b><b style={{ color: '#0284C7' }}>PAY</b><sup style={{ color: '#D32F2F' }}>QR</sup>)
              </div>
            </div>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#B71C1C', border: '1px solid #FECACA', background: '#FFF5F5', borderRadius: '6px', padding: '4px 8px', whiteSpace: 'nowrap' }}>
              VNPAY QR
            </span>
          </button>

          {/* 2. Thẻ nội địa và tài khoản ngân hàng (mở accordion tìm kiếm + 40 ngân hàng) */}
          <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', background: '#FFFFFF', padding: '14px 16px' }}>
            <button
              type="button"
              onClick={() => setExpandedGroup((g) => (g === 'DOMESTIC_BANK' ? '' : 'DOMESTIC_BANK'))}
              style={{ width: '100%', background: 'transparent', border: 'none', padding: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', textAlign: 'left' }}
            >
              <span style={{ fontSize: '14px', fontWeight: 600, color: '#111827' }}>
                Thẻ nội địa và tài khoản ngân hàng
              </span>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#0369A1', border: '1px solid #CBD5E1', background: '#F8FAFC', borderRadius: '6px', padding: '4px 8px', whiteSpace: 'nowrap' }}>
                ATM / BANK ({DOMESTIC_BANKS.length})
              </span>
            </button>

            {expandedGroup === 'DOMESTIC_BANK' && (
              <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #F1F5F9' }}>
                <input
                  value={bankQuery}
                  onChange={(e) => setBankQuery(e.target.value)}
                  placeholder="Tìm kiếm..."
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '13px' }}
                />
                <div className="vp-bank-grid">
                  {filteredBanks.map((bank) => (
                    <button
                      key={bank}
                      type="button"
                      className="vp-bank-tile"
                      title={bank}
                      onClick={() => {
                        setSelectedBank(bank);
                        setCardError('');
                        setScreen('BANK_CARD_FORM');
                      }}
                    >
                      <BankLogoBadge name={bank} compact />
                    </button>
                  ))}
                  {filteredBanks.length === 0 && (
                    <div style={{ gridColumn: '1 / -1', textAlign: 'center', fontSize: '12.5px', color: '#64748B', padding: '14px' }}>
                      Không tìm thấy ngân hàng phù hợp.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 3. Thẻ thanh toán quốc tế (VISA, Mastercard, JCB, AMEX) */}
          <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', background: '#FFFFFF', padding: '14px 16px' }}>
            <button
              type="button"
              onClick={() => setExpandedGroup((g) => (g === 'INTL_CARD' ? '' : 'INTL_CARD'))}
              style={{ width: '100%', background: 'transparent', border: 'none', padding: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', textAlign: 'left' }}
            >
              <span style={{ fontSize: '14px', fontWeight: 600, color: '#111827' }}>
                Thẻ thanh toán quốc tế
              </span>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#0369A1', border: '1px solid #CBD5E1', background: '#F8FAFC', borderRadius: '6px', padding: '4px 8px', whiteSpace: 'nowrap' }}>
                VISA / MC / JCB / AMEX
              </span>
            </button>

            {expandedGroup === 'INTL_CARD' && (
              <div className="vp-intl-grid">
                {INTL_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setSelectedCardBrand(card.label);
                      setCardError('');
                      setScreen('INTL_CARD_FORM');
                    }}
                    style={{
                      border: '1px solid #E2E8F0',
                      background: '#FFFFFF',
                      borderRadius: '8px',
                      padding: '10px 8px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      fontWeight: 800,
                      fontSize: '12px',
                      color: card.color,
                    }}
                  >
                    <BrandVectorMark name={card.label} size={28} width={68} />
                    <span>{card.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 4. App VNPAY */}
          <button
            type="button"
            className="vp-opt-card"
            onClick={() => setScreen('APP_VNPAY')}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <BrandVectorMark name="Ví VNPAY" size={26} width={52} />
              <div style={{ fontSize: '14px', fontWeight: 600, color: '#111827' }}>
                App <b style={{ color: '#D32F2F' }}>VN</b><b style={{ color: '#0284C7' }}>PAY</b>
              </div>
            </div>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#D32F2F', border: '1px solid #FECACA', background: '#FFF5F5', borderRadius: '6px', padding: '4px 8px', whiteSpace: 'nowrap' }}>
              VNPAY APP
            </span>
          </button>

          <div style={{ marginTop: '6px', paddingTop: '10px', borderTop: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '12px', color: '#64748B' }}>
            <span>hotrovnpay@vnpay.vn</span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', fontWeight: 700, fontSize: '11px' }}>
              <span style={{ padding: '2px 7px', borderRadius: '4px', background: '#EFF6FF', color: '#1D4ED8' }}>secure GlobalSign</span>
              <span style={{ padding: '2px 7px', borderRadius: '4px', background: '#FEF3C7', color: '#B45309' }}>PCI DSS COMPLIANT</span>
            </div>
          </div>
          <div style={{ textAlign: 'center', fontSize: '11.5px', color: '#64748B' }}>Phát triển bởi VNPAY © 2026</div>
        </div>
      )}

      {(screen === 'VNPAY_QR' || screen === 'APP_VNPAY') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '6px', padding: '10px 12px', fontSize: '12px', color: '#92400E', lineHeight: 1.5 }}>
            Quý khách vui lòng không tắt trình duyệt cho đến khi nhận được kết quả giao dịch trên website. Trường hợp đã thanh toán nhưng chưa nhận kết quả giao dịch, vui lòng bấm{' '}
            <button
              type="button"
              onClick={() => setCheckingMsg('Hệ thống đã ghi nhận yêu cầu kiểm tra kết quả. Bạn có thể bấm "Xác nhận đã thanh toán" sau khi quét mã.')}
              style={{ background: 'transparent', border: 'none', padding: 0, textDecoration: 'underline', color: '#B45309', fontWeight: 700, cursor: 'pointer' }}
            >
              "Tại đây"
            </button>{' '}
            để nhận kết quả. Xin cảm ơn!
          </div>

          {checkingMsg && (
            <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1E40AF', borderRadius: '6px', padding: '8px 10px', fontSize: '12px', fontWeight: 600 }}>
              {checkingMsg}
            </div>
          )}

          <div className="vp-qr-grid">
            <OrderInfoPanel />

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', textAlign: 'center' }}>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#1E293B' }}>
                {screen === 'APP_VNPAY' ? 'Quét mã qua App VNPAY' : 'Quét mã qua App Ngân hàng/ Ví điện tử'}
              </div>

              <button
                type="button"
                onClick={() => setShowGuide((g) => !g)}
                style={{ background: 'transparent', border: 'none', color: '#0284C7', fontSize: '12.5px', fontWeight: 600, textDecoration: 'underline', cursor: 'pointer', padding: 0 }}
              >
                Hướng dẫn thanh toán
              </button>

              {showGuide && (
                <div style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '9px 12px', fontSize: '12px', color: '#334155', textAlign: 'left', lineHeight: 1.5, maxWidth: '340px' }}>
                  <div>1. Mở ứng dụng Ngân hàng hoặc Ví VNPAY trên điện thoại.</div>
                  <div>2. Chọn tính năng Quét mã QR và hướng camera vào mã VNPAY-QR bên dưới.</div>
                  <div>3. Kiểm tra số tiền <b>{safeAmount.toLocaleString()} VND</b> và xác nhận thanh toán.</div>
                </div>
              )}

              <div className="vp-qr-frame">
                <div style={{ fontSize: '13px', fontWeight: 900, marginBottom: '6px' }}>
                  <span style={{ color: '#D32F2F' }}>VN</span>
                  <span style={{ color: '#0284C7' }}>PAY</span>
                  <sup style={{ color: '#D32F2F' }}>QR</sup>
                </div>
                <ScannableQrCode value={vietQrPayload} size={196} alt="Mã VNPAY-QR chuẩn VietQR" />
                <div style={{ fontSize: '11px', color: '#475569', marginTop: '6px', fontWeight: 600 }}>
                  NAPAS 247 · {receiverCfg.bankName} · {receiverCfg.accountNo}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                  <span style={{ fontSize: '12px', fontStyle: 'italic', color: '#0284C7', fontWeight: 700 }}>
                    Scan to Pay
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowQrCfg((v) => !v)}
                    style={{ background: '#FFF5F5', border: '1px solid #FECACA', color: '#B71C1C', borderRadius: '999px', padding: '2px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    {showQrCfg ? 'Đóng' : 'Đổi STK nhận QR'}
                  </button>
                </div>
                {showQrCfg && (
                  <form onSubmit={handleSaveReceiverCfg} style={{ marginTop: '8px', width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', textAlign: 'left' }}>
                    <select value={cfgBin} onChange={(e) => setCfgBin(e.target.value)} style={{ fontSize: '11.5px', padding: '4px 6px' }}>
                      {VIETQR_BANK_OPTIONS.map((b) => <option key={b.bin} value={b.bin}>{b.name}</option>)}
                    </select>
                    <input value={cfgAcc} onChange={(e) => setCfgAcc(e.target.value)} placeholder="STK thật" style={{ fontSize: '11.5px', padding: '4px 6px' }} required />
                    <input value={cfgName} onChange={(e) => setCfgName(e.target.value)} placeholder="Tên chủ TK" style={{ gridColumn: '1 / -1', fontSize: '11.5px', padding: '4px 6px' }} required />
                    <button type="submit" style={{ gridColumn: '1 / -1', background: '#D32F2F', color: '#fff', border: 'none', borderRadius: '6px', padding: '5px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}>
                      Cập nhật QR thanh toán
                    </button>
                  </form>
                )}
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={onCancel}
                  style={{ border: '1px solid #CBD5E1', background: '#F1F5F9', color: '#334155', borderRadius: '6px', padding: '9px 18px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Hủy thanh toán
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleCompletePayment(
                      screen === 'APP_VNPAY' ? 'Thanh toán trực tuyến - App VNPAY' : 'Thanh toán trực tuyến - App Ngân hàng/Ví điện tử (VNPAY-QR)'
                    )
                  }
                  style={{ border: 'none', background: '#D32F2F', color: '#FFFFFF', borderRadius: '6px', padding: '9px 18px', fontSize: '13px', fontWeight: 800, cursor: 'pointer' }}
                >
                  Xác nhận đã thanh toán
                </button>
              </div>
            </div>
          </div>

          {screen === 'VNPAY_QR' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '4px' }}>
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                  Danh sách đơn vị hỗ trợ thanh toán có áp dụng khuyến mãi
                </div>
                <div className="vp-partners-grid">
                  {VNPAY_PROMO_UNITS.map((u) => (
                    <div key={`promo-${u}`} className="vp-partner-chip" title={u}>
                      <BankLogoBadge name={u} compact />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                  Danh sách đơn vị khác hỗ trợ thanh toán <b style={{ color: '#D32F2F' }}>VN</b><b style={{ color: '#0284C7' }}>PAY</b><sup style={{ color: '#D32F2F' }}>QR</sup>
                </div>
                <div className="vp-partners-grid">
                  {VNPAY_OTHER_UNITS.map((u) => (
                    <div key={`other-${u}`} className="vp-partner-chip" title={u}>
                      <BankLogoBadge name={u} compact />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid #F1F5F9', fontSize: '12px', color: '#64748B', flexWrap: 'wrap', gap: '8px' }}>
            <span>hotrovnpay@vnpay.vn</span>
            <span>Phát triển bởi VNPAY © 2026</span>
          </div>
        </div>
      )}

      {(screen === 'BANK_CARD_FORM' || screen === 'INTL_CARD_FORM') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="vp-qr-grid">
            <OrderInfoPanel />

            <form
              onSubmit={(e) =>
                handleCardFormSubmit(
                  e,
                  screen === 'BANK_CARD_FORM'
                    ? `Thanh toán trực tuyến - Thẻ nội địa (${selectedBank})`
                    : `Thanh toán trực tuyến - Thẻ quốc tế (${selectedCardBrand})`
                )
              }
              style={{ border: '1px solid #E2E8F0', borderRadius: '8px', padding: '14px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}
            >
              <div style={{ fontSize: '15px', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <BrandVectorMark name={screen === 'BANK_CARD_FORM' ? selectedBank : selectedCardBrand} size={26} />
                <span>
                  {screen === 'BANK_CARD_FORM'
                    ? `Thẻ nội địa / Tài khoản ${selectedBank}`
                    : `Thẻ thanh toán quốc tế ${selectedCardBrand}`}
                </span>
              </div>

              {cardError && (
                <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', borderRadius: '6px', padding: '8px 10px', fontSize: '12px', fontWeight: 600 }}>
                  {cardError}
                </div>
              )}

              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                {screen === 'BANK_CARD_FORM' ? 'Số thẻ / Số tài khoản *' : 'Số thẻ quốc tế *'}
                <input
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  placeholder={screen === 'BANK_CARD_FORM' ? 'VD: 9704 0000 0000 0000' : 'VD: 4123 4567 8901 2345'}
                  style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #CBD5E1' }}
                />
              </label>

              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                Tên chủ thẻ (không dấu) *
                <input
                  value={cardHolder}
                  onChange={(e) => setCardHolder(e.target.value)}
                  placeholder="NGUYEN VAN A"
                  style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #CBD5E1' }}
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: screen === 'INTL_CARD_FORM' ? '1fr 1fr' : '1fr', gap: '8px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                  {screen === 'BANK_CARD_FORM' ? 'Ngày phát hành (MM/YY) *' : 'Ngày hết hạn (MM/YY) *'}
                  <input
                    value={cardDate}
                    onChange={(e) => setCardDate(e.target.value)}
                    placeholder="MM/YY"
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #CBD5E1' }}
                  />
                </label>

                {screen === 'INTL_CARD_FORM' && (
                  <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                    Mã CVV/CVC *
                    <input
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      placeholder="3–4 chữ số"
                      style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #CBD5E1' }}
                    />
                  </label>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button type="button" onClick={onCancel} style={{ border: '1px solid #CBD5E1', background: '#F1F5F9', color: '#334155', borderRadius: '6px', padding: '8px 14px', fontWeight: 700, cursor: 'pointer' }}>
                  Hủy thanh toán
                </button>
                <button type="submit" style={{ border: 'none', background: '#D32F2F', color: '#FFFFFF', borderRadius: '6px', padding: '8px 16px', fontWeight: 800, cursor: 'pointer' }}>
                  Thanh toán {safeAmount.toLocaleString()} VND
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DetailModal>
  );
}
