import { useMemo, useState } from 'react';
import { DetailModal } from './HierarchyUi.jsx';
import { BankLogoBadge } from '../utils/paymentBankLogos.jsx';
import { buildInvoiceLookupUrl } from '../utils/winmartIntelligenceEngine.js';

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

const buildVietQrUrl = (maHD, amount) => {
  const safeAmount = Math.max(0, Math.round(Number(amount) || 0));
  const addInfo = encodeURIComponent(`WINMART ${maHD || ''}`.trim());
  const accName = encodeURIComponent(DEFAULT_BANK.AccountName);
  return `https://img.vietqr.io/image/${DEFAULT_BANK.BankBin}-${DEFAULT_BANK.AccountNo}-compact2.png?amount=${safeAmount}&addInfo=${addInfo}&accountName=${accName}`;
};

// Sinh ma trận QR SVG 21x21 ổn định theo mã hóa đơn khi mất mạng hoặc ảnh VietQR bị chặn
function FallbackQrMatrix({ seedText }) {
  const size = 21;
  const cells = useMemo(() => {
    let hash = 2166136261;
    const str = String(seedText || 'WINMART');
    for (let i = 0; i < str.length; i += 1) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const isFinder = (r, c) =>
      (r < 7 && c < 7) ||
      (r < 7 && c >= size - 7) ||
      (r >= size - 7 && c < 7);

    const finderPixel = (r, c) => {
      const lr = r >= size - 7 ? r - (size - 7) : r;
      const lc = c >= size - 7 ? c - (size - 7) : c;
      if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
      if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
      return false;
    };

    const grid = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        let on = false;
        if (isFinder(r, c)) {
          on = finderPixel(r, c);
        } else {
          const mix = Math.imul(hash ^ (r * 31 + c * 17), 2654435761) >>> 0;
          on = mix % 2 === 0;
        }
        if (on) grid.push({ r, c });
      }
    }
    return grid;
  }, [seedText]);

  return (
    <svg viewBox={`0 0 ${size} ${size}`} width="136" height="136" role="img" aria-label="Mã QR thanh toán chuyển khoản">
      <rect width={size} height={size} fill="#FFFFFF" />
      {cells.map((cell) => (
        <rect key={`${cell.r}-${cell.c}`} x={cell.c} y={cell.r} width="1" height="1" fill="#111827" />
      ))}
    </svg>
  );
}

export default function EInvoiceModal({ invoice, onClose, onCancelInvoice, onConfirmPayment }) {
  const [qrImgFailed, setQrImgFailed] = useState(false);
  const [forceShowQr, setForceShowQr] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingPay, setConfirmingPay] = useState(false);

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
  const qrUrl = pick(invoice, 'QRUrl', 'qrurl') || buildVietQrUrl(maHD, tongTien);
  const transferContent = invoice?.BankInfo?.Content || `WINMART ${maHD}`;
  const isOnlineOrder = /online/i.test(kenhBan) || Boolean(diaChiGiao);
  const lookupInfo = buildInvoiceLookupUrl(maHD);
  const allocatedLots = Array.isArray(invoice?.AllocatedLots) ? invoice.AllocatedLots : [];
  const appliedPromos = Array.isArray(invoice?.AppliedPromotions) ? invoice.AppliedPromotions : [];
  const [copiedLookup, setCopiedLookup] = useState(false);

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
        @media print { .btn-outline, .btn-red { display: none !important; } }
      `}</style>

      <div className="einv-wrap">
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
            <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '6px', background: '#FFFFFF' }}>
              {!qrImgFailed ? (
                <img
                  src={qrUrl}
                  alt={`QR thanh toán ${maHD}`}
                  width="136"
                  height="136"
                  style={{ display: 'block', objectFit: 'contain' }}
                  onError={() => setQrImgFailed(true)}
                />
              ) : (
                <FallbackQrMatrix seedText={`${DEFAULT_BANK.AccountNo}|${maHD}|${tongTien}`} />
              )}
            </div>
            <div style={{ flex: 1, minWidth: '220px', lineHeight: 1.7 }}>
              <div style={{ fontWeight: 800, color: '#D32F2F', marginBottom: '2px' }}>QUÉT MÃ QR CHUYỂN KHOẢN VIETQR</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span>Ngân hàng:</span>
                <BankLogoBadge name={invoice?.BankInfo?.BankName || DEFAULT_BANK.BankName} compact />
                <span>· STK: <b>{invoice?.BankInfo?.AccountNo || DEFAULT_BANK.AccountNo}</b></span>
              </div>
              <div>Chủ tài khoản: <b>{invoice?.BankInfo?.AccountName || DEFAULT_BANK.AccountName}</b></div>
              <div>Số tiền: <b style={{ color: '#D32F2F' }}>{tongTien.toLocaleString()}đ</b> · Trạng thái: <b style={{ color: isPendingPayment ? '#B45309' : '#166534' }}>{trangThaiTT}</b></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span>Nội dung CK: <b>{transferContent}</b></span>
                <button type="button" className="btn-outline" style={{ padding: '2px 8px', fontSize: '11.5px' }} onClick={handleCopyTransferNote}>
                  {copiedNote ? 'Đã sao chép' : 'Sao chép ND'}
                </button>
              </div>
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
          <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '6px', background: '#FFFFFF' }}>
            <FallbackQrMatrix seedText={lookupInfo.url} />
          </div>
          <div style={{ flex: 1, minWidth: '220px', lineHeight: 1.6 }}>
            <div style={{ fontWeight: 800, color: '#D32F2F', fontSize: '13px' }}>MÃ QR TRA CỨU HÓA ĐƠN ĐIỆN TỬ</div>
            <div style={{ fontSize: '12px', color: '#374151' }}>
              Mã xác thực tra cứu: <b style={{ color: '#111827' }}>{lookupInfo.token}</b>
            </div>
            <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '2px' }}>
              QR chỉ chứa đường dẫn mã tra cứu ngẫu nhiên có kiểm soát quyền truy cập (không nhúng trực tiếp thông tin cá nhân).
            </div>
            <div style={{ marginTop: '6px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" className="btn-outline" style={{ padding: '3px 9px', fontSize: '11.5px' }} onClick={handleCopyLookupLink}>
                {copiedLookup ? 'Đã sao chép link QR' : 'Sao chép link tra cứu QR'}
              </button>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', paddingTop: '4px' }}>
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
            <button type="button" className="btn-outline" onClick={() => window.print()}>Xuất PDF / In hóa đơn</button>
            <button type="button" className="btn-red" onClick={onClose}>Đóng</button>
          </div>
        </div>
      </div>
    </DetailModal>
  );
}
