import { useRef, useState } from 'react';
import { DetailModal } from './HierarchyUi.jsx';
import { BankLogoBadge } from '../utils/paymentBankLogos.jsx';
import { buildInvoiceLookupUrl } from '../utils/winmartIntelligenceEngine.js';
import {
  ScannableQrCode,
  VIETQR_BANK_OPTIONS,
  buildVietQrEmvPayload,
  getVietQrReceiverConfig,
  saveVietQrReceiverConfig,
} from '../utils/qrCodeHelper.jsx';

const pick = (obj, ...keys) => {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
};

const DEFAULT_BANK = {
  BankBin: '970415',
  BankName: 'VietinBank',
  AccountNo: '108866889999',
  AccountName: 'WINMART STORE HUE',
};

export default function EInvoiceModal({ invoice, onClose, onCancelInvoice, onConfirmPayment }) {
  const [forceShowQr, setForceShowQr] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingPay, setConfirmingPay] = useState(false);
  const [receiverCfg, setReceiverCfg] = useState(() => getVietQrReceiverConfig());
  const [showQrConfig, setShowQrConfig] = useState(false);
  const [cfgBin, setCfgBin] = useState(() => getVietQrReceiverConfig().bankBin);
  const [cfgAcc, setCfgAcc] = useState(() => getVietQrReceiverConfig().accountNo);
  const [cfgName, setCfgName] = useState(() => getVietQrReceiverConfig().accountName);
  const receiptRootRef = useRef(null);

  if (!invoice) return null;

  const invStatusRaw = String(pick(invoice, 'status', 'TrangThai') ?? '').toLowerCase();
  const trangThaiTT = String(pick(invoice, 'TrangThaiThanhToan', 'trangthaithanhtoan') ?? 'Đã thanh toán');
  const isCancelled = invStatusRaw === 'cancelled' || /đã hủy|hủy giao dịch/i.test(trangThaiTT);
  const isPendingPayment = !isCancelled && /chờ/i.test(trangThaiTT);

  const maHD = String(pick(invoice, 'MaHD', 'mahd') ?? 'HD-TAM');
  const ngayTaoRaw = pick(invoice, 'NgayTao', 'ngaytao');
  const ngayTao = ngayTaoRaw ? new Date(ngayTaoRaw).toLocaleString('vi-VN') : new Date().toLocaleString('vi-VN');
  const httt = String(pick(invoice, 'HinhThucThanhToan', 'hinhthucthanhtoan') ?? 'Tiền mặt');
  const kenhBan = String(pick(invoice, 'KenhBanHang', 'kenhbanhang') ?? 'Tại quầy');
  const diaChiGiao = String(pick(invoice, 'DiaChiGiaoHang', 'diachigiaohang') ?? '').trim();
  const donViVC = String(pick(invoice, 'DonViVanChuyen', 'donvivanchuyen') ?? '').trim();
  const thoiGianGiao = String(pick(invoice, 'ThoiGianGiaoHang', 'thoigiangiaohang') ?? '').trim();
  const tenNV = String(pick(invoice, 'TenNhanVien', 'tennhanvien', 'MaNV', 'manv') ?? 'Thu ngân WinMart');
  const maCa = String(pick(invoice, 'MaCa', 'maca') ?? '').trim();
  const tienKhachDua = Number(pick(invoice, 'TienKhachDua', 'tienkhachdua') ?? 0);
  const tienThoiLai = Number(pick(invoice, 'TienThoiLai', 'tienthoilai') ?? Math.max(0, tienKhachDua - Number(pick(invoice, 'TongTien', 'tongtien') ?? 0)));
  const maKH = String(pick(invoice, 'MaKH', 'makh') ?? '').trim();
  const tenKH = String(pick(invoice, 'TenKH', 'tenkh') ?? '').trim();

  const items = Array.isArray(invoice.items) ? invoice.items : [];
  const tongTien = Number(pick(invoice, 'TongTien', 'tongtien') ?? 0);
  const giamGia = Number(pick(invoice, 'SoTienGiamGia', 'sotiengiamgia') ?? 0);
  const phiVanChuyen = Number(pick(invoice, 'PhiVanChuyen', 'phivanchuyen', 'shippingFee') ?? 0);
  const giamVoucher = Number(pick(invoice, 'GiamVoucher', 'giamvoucher') ?? 0);
  const diemSuDung = Number(pick(invoice, 'DiemSuDung', 'diemsudung') ?? 0);
  const tienGiamTuDiem = Number(pick(invoice, 'TienGiamTuDiem', 'tiengiamtudiem') ?? (diemSuDung * 100));
  const diemCong = Number(pick(invoice, 'DiemCong', 'diemcong') ?? (maKH ? Math.floor(tongTien / 10000) : 0));
  const diemConLai = pick(invoice, 'DiemConLai', 'diemconlai');
  const giamGiaHang = Math.max(0, giamGia - tienGiamTuDiem);

  const receiverName = String(pick(invoice, 'NguoiNhan', 'nguoinhan', 'customer_name_snapshot') ?? '').trim();
  const receiverPhone = String(pick(invoice, 'SDTNhanHang', 'sdtnhanhang', 'customer_phone_snapshot') ?? '').trim();
  const orderNote = String(pick(invoice, 'GhiChu', 'ghichu') ?? '').trim();
  const vatCompany = pick(invoice, 'ThongTinHoaDonDo', 'thongtinhoadondo') || null;

  const computedItemsTotal = items.reduce((s, it) => {
    const qty = Number(pick(it, 'SoLuong', 'soluong', 'qty') ?? 0);
    const price = Number(pick(it, 'DonGia', 'dongia', 'GiaBan') ?? 0);
    const line = Number(pick(it, 'ThanhTien', 'thanhtien') ?? qty * price);
    return s + line;
  }, 0);
  const tamTinh = Number(pick(invoice, 'TamTinh', 'tamtinh') ?? (computedItemsTotal > 0 ? computedItemsTotal : Math.max(0, tongTien + giamGia - phiVanChuyen)));

  const isTransferOrQr = /qr|chuyển khoản|ck|trực tuyến|online|vnpay/i.test(httt);
  const showQrSection = isTransferOrQr || forceShowQr;
  const activeBankBin = invoice?.BankInfo?.BankBin || receiverCfg.bankBin || DEFAULT_BANK.BankBin;
  const activeBankName = invoice?.BankInfo?.BankName || receiverCfg.bankName || DEFAULT_BANK.BankName;
  const activeAccountNo = invoice?.BankInfo?.AccountNo || receiverCfg.accountNo || DEFAULT_BANK.AccountNo;
  const activeAccountName = invoice?.BankInfo?.AccountName || receiverCfg.accountName || DEFAULT_BANK.AccountName;
  const transferContent = invoice?.BankInfo?.Content || `WINMART ${maHD}`;
  const vietQrPayload = buildVietQrEmvPayload({
    bankBin: activeBankBin,
    accountNo: activeAccountNo,
    amount: tongTien,
    addInfo: transferContent,
  });
  const isOnlineOrder = /online/i.test(kenhBan) || Boolean(diaChiGiao);
  const lookupInfo = buildInvoiceLookupUrl(maHD);
  const allocatedLots = Array.isArray(invoice?.AllocatedLots) ? invoice.AllocatedLots : [];
  const appliedPromos = Array.isArray(invoice?.AppliedPromotions) ? invoice.AppliedPromotions : [];
  const [copiedLookup, setCopiedLookup] = useState(false);

  const handleSaveQrConfig = (e) => {
    e.preventDefault();
    const bankMeta = VIETQR_BANK_OPTIONS.find((b) => b.bin === cfgBin) || VIETQR_BANK_OPTIONS[0];
    const saved = saveVietQrReceiverConfig({
      bankBin: cfgBin,
      bankName: bankMeta.name,
      accountNo: cfgAcc,
      accountName: cfgName,
    });
    setReceiverCfg(saved);
    setShowQrConfig(false);
  };

  // In hóa đơn gọn đúng 1 trang (cách ly khỏi 1.000+ thẻ sản phẩm phía sau modal)
  const handlePrintInvoice = () => {
    const node = receiptRootRef.current;
    if (!node) {
      window.print();
      return;
    }
    const clone = node.cloneNode(true);
    clone.querySelectorAll('.no-print, button').forEach((el) => el.remove());

    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    doc.open();
    doc.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Hóa đơn WinMart #${maHD}</title>
  <style>
    @page { size: A4; margin: 10mm; }
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { margin: 0; padding: 0; color: #111827; font-size: 12.5px; background: #fff; }
    .einv-wrap { display: flex; flex-direction: column; gap: 10px; max-width: 720px; margin: 0 auto; }
    .einv-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border: 1px solid #FECACA; background: #FFF5F5; border-radius: 8px; padding: 10px 12px; }
    .einv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .einv-box { background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 6px; padding: 8px 10px; line-height: 1.5; }
    .einv-table-wrap { border: 1px solid #E5E7EB; border-radius: 6px; overflow: hidden; }
    .einv-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .einv-table th { background: #F3F4F6; color: #374151; font-weight: 700; padding: 6px 8px; text-align: left; }
    .einv-table td { border-top: 1px solid #F3F4F6; padding: 6px 8px; }
    .einv-qr-card { display: flex; gap: 12px; align-items: center; border: 1px dashed #DC2626; background: #FFFFFF; border-radius: 8px; padding: 10px; break-inside: avoid; }
    img { max-width: 100%; }
  </style>
</head>
<body>${clone.outerHTML}</body>
</html>`);
    doc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1200);
      }
    };
    setTimeout(triggerPrint, 250);
  };

  const handleCopyLookupLink = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(lookupInfo.url).then(() => {
        setCopiedLookup(true);
        setTimeout(() => setCopiedLookup(false), 1800);
      }).catch(() => {});
    }
  };

  const handleCopyTransferNote = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(transferContent).then(() => {
        setCopiedNote(true);
        setTimeout(() => setCopiedNote(false), 1800);
      }).catch(() => {});
    }
  };

  return (
    <DetailModal
      title={`HÓA ĐƠN ĐIỆN TỬ #${maHD}`}
      subtitle={`Xuất lúc ${ngayTao} · Kênh: ${kenhBan}`}
      width="720px"
      onClose={onClose}
    >
      <style>{`
        .einv-wrap { display: flex; flex-direction: column; gap: 12px; color: #111827; font-size: 13px; }
        .einv-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; border: 1px solid #FECACA; background: #FFF5F5; border-radius: 10px; padding: 12px 14px; }
        .einv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .einv-box { background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px; padding: 10px 12px; line-height: 1.65; }
        .einv-table-wrap { border: 1px solid #E5E7EB; border-radius: 8px; overflow-x: auto; }
        .einv-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
        .einv-table th { background: #F3F4F6; color: #374151; font-weight: 700; padding: 8px 10px; text-align: left; }
        .einv-table td { border-top: 1px solid #F3F4F6; padding: 8px 10px; }
        .einv-qr-card { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; border: 1px dashed #DC2626; background: #FFFFFF; border-radius: 10px; padding: 12px; }
        @media (max-width: 640px) { .einv-grid { grid-template-columns: 1fr; } }
        @media print { .btn-outline, .btn-red, .no-print { display: none !important; } }
      `}</style>

      <div className="einv-wrap" ref={receiptRootRef}>
        <div className="einv-head">
          <div>
            <div style={{ fontSize: '15px', fontWeight: 900, color: '#B71C1C' }}>SIÊU THỊ WINMART · HÓA ĐƠN BÁN LẺ ĐIỆN TỬ</div>
            <div style={{ fontSize: '12px', color: '#4B5563' }}>Mã số thuế: 0104918404 · Đơn vị phát hành: WinMart Store</div>
            <div style={{ fontSize: '12px', color: '#4B5563' }}>Thu ngân lập: <b>{tenNV}</b>{maCa ? ` · Ca: ${maCa}` : ''}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ display: 'inline-block', padding: '3px 9px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, background: isCancelled ? '#FEE2E2' : isOnlineOrder ? '#EFF6FF' : '#DCFCE7', color: isCancelled ? '#991B1B' : isOnlineOrder ? '#1D4ED8' : '#166534' }}>
              {isCancelled ? 'ĐÃ HỦY / HOÀN TIỀN' : `${kenhBan} · ${trangThaiTT}`}
            </div>
            <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '4px' }}>Thanh toán: <b>{httt}</b></div>
          </div>
        </div>

        <div className="einv-grid">
          <div className="einv-box">
            <div style={{ fontWeight: 700, color: '#B71C1C', marginBottom: '4px' }}>Thông tin khách hàng &amp; Điểm thưởng</div>
            <div>Khách hàng: <b>{maKH ? `${tenKH || 'Hội viên WinClub'} (${maKH})` : 'Khách lẻ tại quầy'}</b></div>
            {maKH ? (
              <>
                <div>Điểm đã dùng trừ tiền: <b style={{ color: '#B71C1C' }}>-{diemSuDung.toLocaleString()} điểm (-{tienGiamTuDiem.toLocaleString()}đ)</b></div>
                <div>Điểm tích lũy mới: <b style={{ color: '#166534' }}>+{diemCong.toLocaleString()} điểm</b>{diemConLai !== undefined && diemConLai !== null ? ` · Sau GD: ${Number(diemConLai).toLocaleString()} điểm` : ''}</div>
              </>
            ) : (
              <div style={{ color: '#6B7280', fontSize: '12px' }}>Chưa gắn thẻ hội viên WinClub (1 điểm = 100đ khi đổi điểm, 10.000đ = +1 điểm).</div>
            )}
          </div>

          <div className="einv-box">
            <div style={{ fontWeight: 700, color: '#B71C1C', marginBottom: '4px' }}>Hình thức nhận &amp; Giao vận</div>
            {isOnlineOrder ? (
              <>
                {(receiverName || receiverPhone) && (
                  <div>Người nhận: <b>{receiverName || 'Khách hàng'}</b>{receiverPhone ? ` · SĐT: ${receiverPhone}` : ''}</div>
                )}
                <div>Địa điểm giao hàng: <b>{diaChiGiao || 'Chưa cập nhật địa chỉ'}</b></div>
                <div>
                  Cửa hàng giao: <b>{donViVC || 'Siêu thị WinMart'}</b> · Thời gian: <b>{thoiGianGiao || 'Theo khung giờ'}</b>
                  {diaChiGiao && (
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(donViVC || 'WinMart')}&destination=${encodeURIComponent(diaChiGiao)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ marginLeft: '8px', color: '#D32F2F', fontWeight: 700, fontSize: '11.5px', textDecoration: 'none' }}
                    >
                      Bản đồ Google Maps ↗
                    </a>
                  )}
                </div>
                {orderNote && <div>Ghi chú: <b>{orderNote}</b></div>}
              </>
            ) : (
              <>
                <div>Kênh phục vụ: <b>Mua trực tiếp tại quầy WinMart</b></div>
                <div>Đơn vị giao nhận: <b>{donViVC || 'Khách nhận trực tiếp tại quầy'}</b></div>
                <div>Thời gian bàn giao: <b>{thoiGianGiao || ngayTao}</b></div>
              </>
            )}
            {vatCompany && vatCompany.type === 'business' && (
              <div style={{ marginTop: '4px', paddingTop: '4px', borderTop: '1px dashed #D1D5DB', fontSize: '12px' }}>
                Hóa đơn DN: <b>{vatCompany.companyName}</b> · MST: <b>{vatCompany.taxCode || '-'}</b> · Email: {vatCompany.email}
              </div>
            )}
          </div>
        </div>

        <div className="einv-table-wrap">
          <table className="einv-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }}>#</th>
                <th>Sản phẩm</th>
                <th style={{ textAlign: 'center' }}>SL</th>
                <th style={{ textAlign: 'right' }}>Đơn giá</th>
                <th style={{ textAlign: 'right' }}>Thành tiền</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: '#6B7280', padding: '14px' }}>
                    Hóa đơn đã lưu tổng giá trị trên hệ thống (chi tiết mặt hàng chưa đồng bộ cục bộ).
                  </td>
                </tr>
              ) : (
                items.map((it, idx) => {
                  const qty = Number(pick(it, 'SoLuong', 'soluong', 'qty') ?? 0);
                  const price = Number(pick(it, 'DonGia', 'dongia', 'GiaBan') ?? 0);
                  const lineTotal = Number(pick(it, 'ThanhTien', 'thanhtien') ?? qty * price);
                  return (
                    <tr key={`${pick(it, 'MaSP', 'masp') || idx}-${idx}`}>
                      <td>{idx + 1}</td>
                      <td>
                        <b>{pick(it, 'TenSP', 'tensp') || pick(it, 'MaSP', 'masp')}</b>
                        <div style={{ fontSize: '11px', color: '#6B7280' }}>{pick(it, 'MaSP', 'masp')} · {pick(it, 'DonVi', 'donvi') || 'SP'}</div>
                      </td>
                      <td style={{ textAlign: 'center' }}>{qty}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{price.toLocaleString()}đ</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>{lineTotal.toLocaleString()}đ</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="einv-box" style={{ background: '#FFFFFF' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
            <span style={{ color: '#4B5563' }}>Tổng tiền hàng (đã gồm VAT):</span>
            <b>{tamTinh.toLocaleString()}đ</b>
          </div>
          {isOnlineOrder && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{ color: '#4B5563' }}>Phí vận chuyển:</span>
              <b>{phiVanChuyen > 0 ? `${phiVanChuyen.toLocaleString()}đ` : '0đ (Miễn phí)'}</b>
            </div>
          )}
          {giamGiaHang > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{ color: '#4B5563' }}>{giamVoucher > 0 ? 'Khuyến mại / Voucher & Hạng:' : 'Ưu đãi hạng hội viên / CTKM:'}</span>
              <b style={{ color: '#B71C1C' }}>-{giamGiaHang.toLocaleString()}đ</b>
            </div>
          )}
          {tienGiamTuDiem > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{ color: '#4B5563' }}>
                Trừ điểm tích lũy ({diemSuDung.toLocaleString()} điểm{diemSuDung > 0 ? ` × ${Math.round(tienGiamTuDiem / diemSuDung).toLocaleString()}đ` : ''}):
              </span>
              <b style={{ color: '#B71C1C' }}>-{tienGiamTuDiem.toLocaleString()}đ</b>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px', marginTop: '6px', borderTop: '1px solid #E5E7EB', fontSize: '15px' }}>
            <b style={{ color: '#111827' }}>TỔNG THANH TOÁN:</b>
            <b style={{ color: '#D32F2F', fontSize: '18px' }}>{tongTien.toLocaleString()}đ</b>
          </div>
          {tienKhachDua > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '12.5px', color: '#374151' }}>
              <span>Tiền khách đưa: <b>{tienKhachDua.toLocaleString()}đ</b></span>
              <span>Tiền thối lại: <b style={{ color: '#166534' }}>{Math.max(0, tienThoiLai).toLocaleString()}đ</b></span>
            </div>
          )}
        </div>

        {showQrSection && (
          <div className="einv-qr-card">
            <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '8px', background: '#FFFFFF', flexShrink: 0 }}>
              <ScannableQrCode value={vietQrPayload} size={172} alt={`QR VietQR thanh toán ${maHD}`} />
            </div>
            <div style={{ flex: 1, minWidth: '220px', lineHeight: 1.7 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ fontWeight: 800, color: '#D32F2F', marginBottom: '2px' }}>QUÉT MÃ QR CHUYỂN KHOẢN VIETQR</div>
                <button type="button" className="btn-outline no-print" style={{ padding: '2px 8px', fontSize: '11px' }} onClick={() => setShowQrConfig((v) => !v)}>
                  {showQrConfig ? 'Đóng cấu hình TK' : 'Đổi TK nhận VietQR'}
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span>Ngân hàng:</span>
                <BankLogoBadge name={activeBankName} compact />
                <span>· STK: <b>{activeAccountNo}</b></span>
              </div>
              <div>Chủ tài khoản: <b>{activeAccountName}</b></div>
              <div>Số tiền: <b style={{ color: '#D32F2F' }}>{tongTien.toLocaleString()}đ</b> · Trạng thái: <b style={{ color: isPendingPayment ? '#B45309' : '#166534' }}>{trangThaiTT}</b></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span>Nội dung CK: <b>{transferContent}</b></span>
                <button type="button" className="btn-outline no-print" style={{ padding: '2px 8px', fontSize: '11.5px' }} onClick={handleCopyTransferNote}>
                  {copiedNote ? 'Đã sao chép' : 'Sao chép ND'}
                </button>
              </div>
              {showQrConfig && (
                <form onSubmit={handleSaveQrConfig} className="no-print" style={{ marginTop: '8px', padding: '8px 10px', borderRadius: '8px', background: '#FFF5F5', border: '1px solid #FECACA', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  <select value={cfgBin} onChange={(e) => setCfgBin(e.target.value)} style={{ fontSize: '12px', padding: '5px 7px' }}>
                    {VIETQR_BANK_OPTIONS.map((b) => <option key={b.bin} value={b.bin}>{b.name} ({b.bin})</option>)}
                  </select>
                  <input value={cfgAcc} onChange={(e) => setCfgAcc(e.target.value)} placeholder="Số tài khoản thật" style={{ fontSize: '12px', padding: '5px 7px' }} required />
                  <input value={cfgName} onChange={(e) => setCfgName(e.target.value)} placeholder="Tên chủ tài khoản" style={{ gridColumn: '1 / -1', fontSize: '12px', padding: '5px 7px' }} required />
                  <button type="submit" className="btn-red" style={{ gridColumn: '1 / -1', padding: '5px 10px', fontSize: '12px' }}>Áp dụng &amp; tạo lại mã QR</button>
                </form>
              )}
            </div>
          </div>
        )}

        {appliedPromos.length > 0 && (
          <div className="einv-box" style={{ background: '#FFF5F5', borderColor: '#FECACA', fontSize: '12px' }}>
            <div style={{ fontWeight: 700, color: '#B71C1C', marginBottom: '3px' }}>Khuyến mãi &amp; Voucher đã áp dụng:</div>
            {appliedPromos.map((pr, idx) => (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span>• {pr.title || pr.promoCode}</span>
                <b>{Number(pr.discountVnd || 0) > 0 ? `-${Number(pr.discountVnd).toLocaleString()}đ` : 'Quà tặng kèm'}</b>
              </div>
            ))}
          </div>
        )}

        {allocatedLots.length > 0 && (
          <div className="einv-box" style={{ fontSize: '11.5px', color: '#4B5563' }}>
            <b style={{ color: '#111827' }}>Lô hàng đã xuất theo FEFO:</b>{' '}
            {allocatedLots.map((l) => `${l.lot_code} (${l.qty_taken} · HSD ${String(l.expires_at || '').slice(0, 10)})`).join(', ')}
          </div>
        )}

        {/* Mục 8.3: Mã QR tra cứu hóa đơn ngẫu nhiên bảo mật (chỉ chứa token xác thực, không nhúng PII) */}
        <div className="einv-box" style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', background: '#FFFFFF' }}>
          <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '8px', background: '#FFFFFF', flexShrink: 0 }}>
            <ScannableQrCode value={lookupInfo.url} size={172} alt={`QR tra cứu hóa đơn ${maHD}`} />
          </div>
          <div style={{ flex: 1, minWidth: '220px', lineHeight: 1.6 }}>
            <div style={{ fontWeight: 800, color: '#D32F2F', fontSize: '13px' }}>MÃ QR TRA CỨU HÓA ĐƠN ĐIỆN TỬ</div>
            <div style={{ fontSize: '12px', color: '#374151' }}>
              Mã xác thực tra cứu: <b style={{ color: '#111827' }}>{lookupInfo.token}</b>
            </div>
            <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '2px' }}>
              QR chỉ chứa đường dẫn mã tra cứu ngẫu nhiên có kiểm soát quyền truy cập (không nhúng trực tiếp thông tin cá nhân).
            </div>
            <div className="no-print" style={{ marginTop: '6px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" className="btn-outline" style={{ padding: '3px 9px', fontSize: '11.5px' }} onClick={handleCopyLookupLink}>
                {copiedLookup ? 'Đã sao chép link QR' : 'Sao chép link tra cứu QR'}
              </button>
              <a
                href={lookupInfo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline"
                style={{ padding: '3px 9px', fontSize: '11.5px', textDecoration: 'none' }}
              >
                Mở link tra cứu QR ↗
              </a>
            </div>
          </div>
        </div>

        <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', paddingTop: '4px' }}>
          {!isTransferOrQr ? (
            <button type="button" className="btn-outline" style={{ fontSize: '12.5px' }} onClick={() => setForceShowQr((v) => !v)}>
              {forceShowQr ? 'Ẩn mã QR chuyển khoản' : 'Hiện mã QR chuyển khoản'}
            </button>
          ) : (
            <span style={{ fontSize: '12px', color: '#6B7280' }}>Quét mã QR bằng ứng dụng ngân hàng để thanh toán chính xác số tiền.</span>
          )}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {onConfirmPayment && isPendingPayment && (
              <button
                type="button"
                className="btn-red"
                disabled={confirmingPay}
                onClick={async () => {
                  setConfirmingPay(true);
                  try {
                    await onConfirmPayment(maHD);
                  } finally {
                    setConfirmingPay(false);
                  }
                }}
              >
                {confirmingPay ? 'Đang xác nhận...' : 'Xác nhận đã thanh toán'}
              </button>
            )}
            {onCancelInvoice && !isCancelled && (
              <button
                type="button"
                className="btn-outline"
                style={{ borderColor: '#DC2626', color: '#DC2626' }}
                disabled={cancelling}
                onClick={async () => {
                  const reason = window.prompt(`Nhập lý do hủy hóa đơn #${maHD} (sẽ hoàn tồn kho FEFO & hoàn điểm):`, 'Khách yêu cầu hủy / trả hàng');
                  if (reason === null) return;
                  setCancelling(true);
                  try {
                    await onCancelInvoice(maHD, reason || 'Hủy đơn hàng');
                  } finally {
                    setCancelling(false);
                  }
                }}
              >
                {cancelling ? 'Đang hủy...' : 'Hủy đơn & Hoàn điểm/kho'}
              </button>
            )}
            <button type="button" className="btn-outline" onClick={handlePrintInvoice}>Xuất PDF / In hóa đơn</button>
            <button type="button" className="btn-red" onClick={onClose}>Đóng</button>
          </div>
        </div>
      </div>
    </DetailModal>
  );
}
