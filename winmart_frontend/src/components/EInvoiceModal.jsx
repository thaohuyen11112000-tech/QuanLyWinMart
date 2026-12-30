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
  const tienThoiLai = Number(
    pick(invoice, 'TienThoiLai', 'tienthoilai') ??
      Math.max(0, tienKhachDua - Number(pick(invoice, 'TongTien', 'tongtien') ?? 0)),
  );
  const maKH = String(pick(invoice, 'MaKH', 'makh') ?? '').trim();
  const tenKH = String(pick(invoice, 'TenKH', 'tenkh') ?? '').trim();

  const items = Array.isArray(invoice.items) ? invoice.items : [];
  const tongTien = Number(pick(invoice, 'TongTien', 'tongtien') ?? 0);
  const giamGia = Number(pick(invoice, 'SoTienGiamGia', 'sotiengiamgia') ?? 0);
  const phiVanChuyen = Number(pick(invoice, 'PhiVanChuyen', 'phivanchuyen', 'shippingFee') ?? 0);
  const giamVoucher = Number(pick(invoice, 'GiamVoucher', 'giamvoucher') ?? 0);
  const diemSuDung = Number(pick(invoice, 'DiemSuDung', 'diemsudung') ?? 0);
  const tienGiamTuDiem = Number(pick(invoice, 'TienGiamTuDiem', 'tiengiamtudiem') ?? diemSuDung * 100);
  const diemCong = Number(pick(invoice, 'DiemCong', 'diemcong') ?? (maKH ? Math.floor(tongTien / 10000) : 0));
  const diemConLai = pick(invoice, 'DiemConLai', 'diemconlai');
  const giamGiaHang = Math.max(0, giamGia - tienGiamTuDiem);

  const receiverName = String(pick(invoice, 'NguoiNhan', 'nguoinhan', 'customer_name_snapshot') ?? '').trim();
  const receiverPhone = String(
    pick(invoice, 'SDTNhanHang', 'sdtnhanhang', 'customer_phone_snapshot', 'SDT', 'sdt', 'CustomerPhone') ?? '',
  ).trim();
  const orderNote = String(pick(invoice, 'GhiChu', 'ghichu') ?? '').trim();
  const vatCompany = pick(invoice, 'ThongTinHoaDonDo', 'thongtinhoadondo') || null;

  const computedItemsTotal = items.reduce((s, it) => {
    const qty = Number(pick(it, 'SoLuong', 'soluong', 'qty') ?? 0);
    const price = Number(pick(it, 'DonGia', 'dongia', 'GiaBan') ?? 0);
    const line = Number(pick(it, 'ThanhTien', 'thanhtien') ?? qty * price);
    return s + line;
  }, 0);
  const tamTinh = Number(
    pick(invoice, 'TamTinh', 'tamtinh') ??
      (computedItemsTotal > 0 ? computedItemsTotal : Math.max(0, tongTien + giamGia - phiVanChuyen)),
  );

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

  const displayCustomerName = receiverName || tenKH || (maKH ? `Hội viên WinClub (${maKH})` : 'Khách lẻ tại quầy');
  const displayStoreName = donViVC && /winmart/i.test(donViVC) ? donViVC.toUpperCase() : 'SIÊU THỊ WINMART';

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

  // In phiếu K80 gọn đúng khổ giấy in nhiệt 80mm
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
  <title>Phiếu K80 WinMart #${maHD}</title>
  <style>
    @page { size: 80mm auto; margin: 3mm; }
    * { box-sizing: border-box; font-family: 'Consolas', 'Courier New', Arial, sans-serif; }
    body { margin: 0; padding: 0; color: #111827; font-size: 11.5px; background: #fff; }
    .k80-paper { width: 100%; max-width: 74mm; margin: 0 auto; padding: 4px 2px; border: none !important; box-shadow: none !important; }
    .k80-center { text-align: center; }
    .k80-brand { font-size: 14px; font-weight: 900; letter-spacing: 0.4px; color: #111827; }
    .k80-sub { font-size: 10.5px; color: #374151; line-height: 1.35; }
    .k80-doc-title { font-size: 11.5px; font-weight: 800; margin-top: 6px; letter-spacing: 0.3px; }
    .k80-code-box { border: 1.5px solid #111827; border-radius: 4px; padding: 6px 8px; margin: 8px 0; text-align: center; }
    .k80-code-label { font-size: 10px; font-weight: 700; color: #374151; text-transform: uppercase; }
    .k80-code-val { font-size: 17px; font-weight: 900; letter-spacing: 1px; color: #111827; }
    .k80-kv-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; line-height: 1.48; font-size: 11px; }
    .k80-kv-label { color: #4B5563; flex-shrink: 0; }
    .k80-kv-val { text-align: right; font-weight: 600; color: #111827; word-break: break-word; }
    .k80-dash { border-top: 1px dashed #9CA3AF; margin: 8px 0; }
    .k80-sec-title { font-size: 11px; font-weight: 800; text-transform: uppercase; margin-bottom: 5px; letter-spacing: 0.3px; }
    .k80-item { margin-bottom: 6px; }
    .k80-item-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; font-size: 11.5px; }
    .k80-item-name { font-weight: 700; color: #111827; flex: 1; }
    .k80-item-total { font-weight: 700; color: #111827; white-space: nowrap; }
    .k80-item-meta { font-size: 10.5px; color: #4B5563; margin-top: 1px; }
    .k80-grand-row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 14px; font-weight: 900; margin: 4px 0; }
    .k80-qr-block { text-align: center; padding-top: 4px; break-inside: avoid; }
    .k80-qr-title { font-size: 10.5px; font-weight: 800; text-transform: uppercase; margin-bottom: 6px; letter-spacing: 0.3px; }
    .k80-qr-box { display: inline-block; padding: 5px; border: 1px solid #D1D5DB; background: #fff; }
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
      navigator.clipboard
        .writeText(lookupInfo.url)
        .then(() => {
          setCopiedLookup(true);
          setTimeout(() => setCopiedLookup(false), 1800);
        })
        .catch(() => {});
    }
  };

  const handleCopyTransferNote = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard
        .writeText(transferContent)
        .then(() => {
          setCopiedNote(true);
          setTimeout(() => setCopiedNote(false), 1800);
        })
        .catch(() => {});
    }
  };

  return (
    <DetailModal
      title="Phiếu K80"
      subtitle={`Hóa đơn #${maHD} · ${kenhBan} · ${trangThaiTT}`}
      width="450px"
      onClose={onClose}
    >
      <style>{`
        .k80-modal-shell {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .k80-paper {
          background: #FFFFFF;
          border: 1px solid #D1D5DB;
          border-radius: 6px;
          padding: 18px 18px 16px;
          color: #111827;
          font-family: 'Consolas', 'SFMono-Regular', 'Segoe UI', monospace;
          font-size: 12px;
          line-height: 1.45;
          box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);
          max-width: 390px;
          width: 100%;
          margin: 0 auto;
        }
        .k80-center {
          text-align: center;
        }
        .k80-brand {
          font-size: 15.5px;
          font-weight: 900;
          letter-spacing: 0.5px;
          color: #111827;
        }
        .k80-sub {
          font-size: 11px;
          color: #4B5563;
          margin-top: 2px;
        }
        .k80-doc-title {
          font-size: 12px;
          font-weight: 800;
          color: #111827;
          margin-top: 7px;
          letter-spacing: 0.35px;
        }
        .k80-status-pill {
          display: inline-block;
          margin-top: 5px;
          padding: 2px 9px;
          border-radius: 999px;
          font-size: 10.5px;
          font-weight: 700;
        }
        .k80-code-box {
          border: 1.5px solid #1F2937;
          border-radius: 4px;
          padding: 7px 10px;
          margin: 10px 0 11px;
          text-align: center;
          background: #FFFFFF;
        }
        .k80-code-label {
          font-size: 10px;
          font-weight: 700;
          color: #4B5563;
          letter-spacing: 0.5px;
          text-transform: uppercase;
        }
        .k80-code-val {
          font-size: 18px;
          font-weight: 900;
          color: #111827;
          letter-spacing: 1px;
          margin-top: 1px;
        }
        .k80-kv-list {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .k80-kv-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 10px;
          font-size: 11.5px;
        }
        .k80-kv-label {
          color: #4B5563;
          flex-shrink: 0;
        }
        .k80-kv-val {
          text-align: right;
          font-weight: 600;
          color: #111827;
          word-break: break-word;
        }
        .k80-dash {
          border-top: 1px dashed #9CA3AF;
          margin: 10px 0;
        }
        .k80-sec-title {
          font-size: 11.5px;
          font-weight: 800;
          text-transform: uppercase;
          color: #111827;
          margin-bottom: 6px;
          letter-spacing: 0.3px;
        }
        .k80-item {
          margin-bottom: 7px;
        }
        .k80-item:last-child {
          margin-bottom: 0;
        }
        .k80-item-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 10px;
        }
        .k80-item-name {
          font-weight: 700;
          color: #111827;
          flex: 1;
        }
        .k80-item-total {
          font-weight: 700;
          color: #111827;
          white-space: nowrap;
        }
        .k80-item-meta {
          font-size: 11px;
          color: #4B5563;
          margin-top: 1px;
        }
        .k80-grand-row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 8px;
          font-size: 14.5px;
          font-weight: 900;
          color: #111827;
          margin: 5px 0 3px;
        }
        .k80-note-line {
          font-size: 11px;
          color: #374151;
          margin-top: 6px;
          line-height: 1.45;
        }
        .k80-qr-block {
          text-align: center;
          padding-top: 2px;
        }
        .k80-qr-title {
          font-size: 11px;
          font-weight: 800;
          text-transform: uppercase;
          color: #111827;
          letter-spacing: 0.4px;
          margin-bottom: 7px;
        }
        .k80-qr-box {
          display: inline-block;
          padding: 6px;
          border: 1px solid #E5E7EB;
          border-radius: 6px;
          background: #FFFFFF;
        }
        .k80-actions {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          padding-top: 4px;
        }
        @media print {
          .no-print, .btn-outline, .btn-red { display: none !important; }
        }
      `}</style>

      <div className="k80-modal-shell">
        <div className="k80-paper" ref={receiptRootRef}>
          {/* Header cửa hàng */}
          <div className="k80-center">
            <div className="k80-brand">{displayStoreName}</div>
            <div className="k80-sub">Tươi ngon thượng hạng · Giá cả hợp lý</div>
            <div className="k80-sub">MST: 0104918404 · Đơn vị phát hành: WinMart</div>
            <div className="k80-doc-title">PHIẾU HÓA ĐƠN BÁN HÀNG</div>
            {isCancelled && (
              <div className="k80-status-pill" style={{ background: '#FEE2E2', color: '#991B1B' }}>
                ĐÃ HỦY / HOÀN TIỀN
              </div>
            )}
          </div>

          {/* Box mã hóa đơn nổi bật */}
          <div className="k80-code-box">
            <div className="k80-code-label">MÃ HÓA ĐƠN</div>
            <div className="k80-code-val">{maHD}</div>
          </div>

          {/* Thông tin giao dịch */}
          <div className="k80-kv-list">
            <div className="k80-kv-row">
              <span className="k80-kv-label">Khách hàng:</span>
              <span className="k80-kv-val">{displayCustomerName}</span>
            </div>
            {receiverPhone && (
              <div className="k80-kv-row">
                <span className="k80-kv-label">Số ĐT:</span>
                <span className="k80-kv-val">{receiverPhone}</span>
              </div>
            )}
            <div className="k80-kv-row">
              <span className="k80-kv-label">Thời gian:</span>
              <span className="k80-kv-val">{ngayTao}</span>
            </div>
            <div className="k80-kv-row">
              <span className="k80-kv-label">Kênh bán:</span>
              <span className="k80-kv-val">
                {isOnlineOrder && thoiGianGiao ? `${kenhBan} (${thoiGianGiao})` : kenhBan}
              </span>
            </div>
            <div className="k80-kv-row">
              <span className="k80-kv-label">Thu ngân:</span>
              <span className="k80-kv-val">{maCa ? `${tenNV} · Ca ${maCa}` : tenNV}</span>
            </div>
            {isOnlineOrder && diaChiGiao && (
              <div className="k80-kv-row">
                <span className="k80-kv-label">Địa chỉ giao:</span>
                <span className="k80-kv-val">
                  {diaChiGiao}{' '}
                  <a
                    className="no-print"
                    href={`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(donViVC || 'WinMart')}&destination=${encodeURIComponent(diaChiGiao)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: '#D32F2F', textDecoration: 'none', marginLeft: '3px' }}
                  >
                    (Bản đồ ↗)
                  </a>
                </span>
              </div>
            )}
          </div>

          <div className="k80-dash" />

          {/* Chi tiết sản phẩm */}
          <div className="k80-sec-title">CHI TIẾT HÓA ĐƠN</div>
          {items.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#6B7280', padding: '6px 0', fontSize: '11.5px' }}>
              Hóa đơn đã lưu tổng giá trị trên hệ thống.
            </div>
          ) : (
            <div>
              {items.map((it, idx) => {
                const qty = Number(pick(it, 'SoLuong', 'soluong', 'qty') ?? 0);
                const price = Number(pick(it, 'DonGia', 'dongia', 'GiaBan') ?? 0);
                const lineTotal = Number(pick(it, 'ThanhTien', 'thanhtien') ?? qty * price);
                const itemName = pick(it, 'TenSP', 'tensp') || pick(it, 'MaSP', 'masp') || `Sản phẩm ${idx + 1}`;
                const unit = pick(it, 'DonVi', 'donvi') || 'SP';
                return (
                  <div className="k80-item" key={`${pick(it, 'MaSP', 'masp') || idx}-${idx}`}>
                    <div className="k80-item-top">
                      <span className="k80-item-name">{itemName}</span>
                      <span className="k80-item-total">{lineTotal.toLocaleString('vi-VN')}đ</span>
                    </div>
                    <div className="k80-item-meta">
                      SL: {qty} {unit} × Đơn giá: {price.toLocaleString('vi-VN')}đ
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="k80-dash" />

          {/* Tổng kết tiền & thanh toán */}
          <div className="k80-kv-list">
            <div className="k80-kv-row">
              <span className="k80-kv-label">Tạm tính ({items.length} món):</span>
              <span className="k80-kv-val">{tamTinh.toLocaleString('vi-VN')}đ</span>
            </div>
            {isOnlineOrder && (
              <div className="k80-kv-row">
                <span className="k80-kv-label">Phí giao hàng:</span>
                <span className="k80-kv-val">{phiVanChuyen > 0 ? `${phiVanChuyen.toLocaleString('vi-VN')}đ` : '0đ (Miễn phí)'}</span>
              </div>
            )}
            {giamGiaHang > 0 && (
              <div className="k80-kv-row">
                <span className="k80-kv-label">{giamVoucher > 0 ? 'Khuyến mại / Voucher:' : 'Giảm giá / KM:'}</span>
                <span className="k80-kv-val" style={{ color: '#B71C1C' }}>-{giamGiaHang.toLocaleString('vi-VN')}đ</span>
              </div>
            )}
            {tienGiamTuDiem > 0 && (
              <div className="k80-kv-row">
                <span className="k80-kv-label">Trừ điểm ({diemSuDung.toLocaleString()}đ):</span>
                <span className="k80-kv-val" style={{ color: '#B71C1C' }}>-{tienGiamTuDiem.toLocaleString('vi-VN')}đ</span>
              </div>
            )}

            <div className="k80-grand-row">
              <span>TỔNG CỘNG:</span>
              <span style={{ color: '#B71C1C' }}>{tongTien.toLocaleString('vi-VN')}đ</span>
            </div>

            <div className="k80-kv-row">
              <span className="k80-kv-label">Hình thức TT:</span>
              <span className="k80-kv-val">{httt}</span>
            </div>
            <div className="k80-kv-row">
              <span className="k80-kv-label">Thanh toán:</span>
              <span
                className="k80-kv-val"
                style={{ color: isCancelled ? '#991B1B' : isPendingPayment ? '#B45309' : '#166534' }}
              >
                {isCancelled ? 'Đã hủy' : trangThaiTT}
              </span>
            </div>
            {tienKhachDua > 0 && (
              <>
                <div className="k80-kv-row">
                  <span className="k80-kv-label">Tiền khách đưa:</span>
                  <span className="k80-kv-val">{tienKhachDua.toLocaleString('vi-VN')}đ</span>
                </div>
                <div className="k80-kv-row">
                  <span className="k80-kv-label">Tiền thối lại:</span>
                  <span className="k80-kv-val" style={{ color: '#166534' }}>{Math.max(0, tienThoiLai).toLocaleString('vi-VN')}đ</span>
                </div>
              </>
            )}
            {maKH && (
              <div className="k80-kv-row">
                <span className="k80-kv-label">Điểm WinClub:</span>
                <span className="k80-kv-val" style={{ color: '#166534' }}>
                  +{diemCong.toLocaleString('vi-VN')} điểm
                  {diemConLai !== undefined && diemConLai !== null ? ` (Còn ${Number(diemConLai).toLocaleString('vi-VN')})` : ''}
                </span>
              </div>
            )}
          </div>

          {(orderNote || appliedPromos.length > 0 || allocatedLots.length > 0 || (vatCompany && vatCompany.type === 'business')) && (
            <div className="k80-note-line">
              {orderNote && (
                <div>
                  <b>Ghi chú:</b> {orderNote}
                </div>
              )}
              {appliedPromos.length > 0 && (
                <div>
                  <b>Ưu đãi:</b> {appliedPromos.map((pr) => pr.title || pr.promoCode).join(', ')}
                </div>
              )}
              {allocatedLots.length > 0 && (
                <div>
                  <b>Lô FEFO:</b>{' '}
                  {allocatedLots.map((l) => `${l.lot_code} (${l.qty_taken}·HSD ${String(l.expires_at || '').slice(0, 10)})`).join(', ')}
                </div>
              )}
              {vatCompany && vatCompany.type === 'business' && (
                <div>
                  <b>HĐ VAT:</b> {vatCompany.companyName} · MST {vatCompany.taxCode || '-'}
                </div>
              )}
            </div>
          )}

          {/* Mã QR chuyển khoản VietQR (nếu là chuyển khoản/QR hoặc bấm hiện QR) */}
          {showQrSection && (
            <>
              <div className="k80-dash" />
              <div className="k80-qr-block">
                <div className="k80-qr-title" style={{ color: '#D32F2F' }}>QUÉT QR CHUYỂN KHOẢN VIETQR</div>
                <div className="k80-qr-box">
                  <ScannableQrCode value={vietQrPayload} size={146} alt={`QR VietQR thanh toán ${maHD}`} />
                </div>
                <div style={{ marginTop: '6px', fontSize: '11px', lineHeight: 1.5, color: '#374151' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                    <BankLogoBadge name={activeBankName} compact />
                    <span>· STK: <b>{activeAccountNo}</b></span>
                  </div>
                  <div>Chủ TK: <b>{activeAccountName}</b></div>
                  <div>Nội dung CK: <b>{transferContent}</b></div>
                </div>
                <div className="no-print" style={{ marginTop: '6px', display: 'flex', justifyContent: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <button type="button" className="btn-outline" style={{ padding: '2px 8px', fontSize: '11px' }} onClick={handleCopyTransferNote}>
                    {copiedNote ? 'Đã chép ND' : 'Sao chép ND'}
                  </button>
                  <button type="button" className="btn-outline" style={{ padding: '2px 8px', fontSize: '11px' }} onClick={() => setShowQrConfig((v) => !v)}>
                    {showQrConfig ? 'Đóng đổi TK' : 'Đổi TK nhận'}
                  </button>
                </div>
                {showQrConfig && (
                  <form
                    onSubmit={handleSaveQrConfig}
                    className="no-print"
                    style={{
                      marginTop: '8px',
                      padding: '8px',
                      borderRadius: '6px',
                      background: '#FFF5F5',
                      border: '1px solid #FECACA',
                      display: 'grid',
                      gridTemplateColumns: '1fr',
                      gap: '5px',
                      textAlign: 'left',
                    }}
                  >
                    <select value={cfgBin} onChange={(e) => setCfgBin(e.target.value)} style={{ fontSize: '11.5px', padding: '5px' }}>
                      {VIETQR_BANK_OPTIONS.map((b) => (
                        <option key={b.bin} value={b.bin}>{b.name} ({b.bin})</option>
                      ))}
                    </select>
                    <input value={cfgAcc} onChange={(e) => setCfgAcc(e.target.value)} placeholder="Số tài khoản nhận" style={{ fontSize: '11.5px', padding: '5px' }} required />
                    <input value={cfgName} onChange={(e) => setCfgName(e.target.value)} placeholder="Tên chủ tài khoản" style={{ fontSize: '11.5px', padding: '5px' }} required />
                    <button type="submit" className="btn-red" style={{ padding: '5px 8px', fontSize: '11.5px' }}>
                      Áp dụng &amp; tạo lại QR
                    </button>
                  </form>
                )}
              </div>
            </>
          )}

          <div className="k80-dash" />

          {/* Mã QR tra cứu hóa đơn luôn hiển thị ở cuối phiếu */}
          <div className="k80-qr-block">
            <div className="k80-qr-title">QUÉT QR TRA CỨU HÓA ĐƠN ĐIỆN TỬ</div>
            <div className="k80-qr-box">
              <ScannableQrCode value={lookupInfo.url} size={138} alt={`QR tra cứu hóa đơn ${maHD}`} />
            </div>
            <div style={{ fontSize: '10.5px', color: '#4B5563', marginTop: '5px' }}>
              Mã tra cứu: <b>{lookupInfo.token}</b>
            </div>
            <div style={{ fontSize: '10.5px', color: '#6B7280', marginTop: '3px', fontStyle: 'italic' }}>
              Cảm ơn Quý khách và hẹn gặp lại tại WinMart!
            </div>
            <div className="no-print" style={{ marginTop: '6px', display: 'flex', justifyContent: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" className="btn-outline" style={{ padding: '2px 8px', fontSize: '11px' }} onClick={handleCopyLookupLink}>
                {copiedLookup ? 'Đã chép link QR' : 'Sao chép link QR'}
              </button>
              <a
                href={lookupInfo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline"
                style={{ padding: '2px 8px', fontSize: '11px', textDecoration: 'none' }}
              >
                Mở link tra cứu ↗
              </a>
            </div>
          </div>
        </div>

        {/* Thanh thao tác phía dưới modal */}
        <div className="no-print k80-actions">
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {!isTransferOrQr && (
              <button type="button" className="btn-outline" style={{ fontSize: '12px', padding: '6px 10px' }} onClick={() => setForceShowQr((v) => !v)}>
                {forceShowQr ? 'Ẩn QR chuyển khoản' : 'Hiện QR chuyển khoản'}
              </button>
            )}
            {onConfirmPayment && isPendingPayment && (
              <button
                type="button"
                className="btn-red"
                style={{ fontSize: '12px', padding: '6px 10px' }}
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
                {confirmingPay ? 'Đang xác nhận...' : 'Xác nhận đã TT'}
              </button>
            )}
            {onCancelInvoice && !isCancelled && (
              <button
                type="button"
                className="btn-outline"
                style={{ borderColor: '#DC2626', color: '#DC2626', fontSize: '12px', padding: '6px 10px' }}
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
                {cancelling ? 'Đang hủy...' : 'Hủy đơn'}
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', marginLeft: 'auto' }}>
            <button type="button" className="btn-outline" onClick={onClose}>Đóng</button>
            <button type="button" className="btn-red" onClick={handlePrintInvoice}>In phiếu K80</button>
          </div>
        </div>
      </div>
    </DetailModal>
  );
}
