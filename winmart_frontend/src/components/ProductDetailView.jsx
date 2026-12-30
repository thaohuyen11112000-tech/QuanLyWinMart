import { useEffect, useMemo, useState } from 'react';
import { formatDateVN } from '../utils/winmartHelpers.js';
import { resolveProductMeta } from '../data/productCatalogMeta.js';
import {
  getReviewsForProduct,
  loadCustomerOrders,
  markReviewHelpful,
  submitVerifiedReview,
} from '../utils/customerPortalStore.js';

const KNOWN_BRANDS = [
  'Nam Dương',
  'MeatDeli',
  'WinEco',
  'Kikkoman',
  'Maggi',
  'Chinsu',
  'Tam Thái Tử',
  'Oishi',
  'Orion',
  'Vinamilk',
  'TH true MILK',
  'Omachi',
  'Hảo Hảo',
];

const toImgKey = (val) =>
  String(val || '')
    .trim()
    .replace(/^\/public/, '')
    .toLowerCase();

export default function ProductDetailView({
  product,
  relatedProducts = [],
  onBack,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
  onToggleFavorite,
  isFavorite = false,
  resolveProductImageSrc,
  handleProductImgError,
}) {
  const [qty, setQty] = useState(1);
  const [activeTab, setActiveTab] = useState('info');
  const [selectedVariant, setSelectedVariant] = useState('');
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [reviews, setReviews] = useState(() => getReviewsForProduct(product?.MaSP));
  const [starFilter, setStarFilter] = useState(0);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewNotice, setReviewNotice] = useState('');

  const unitLabel = String(product?.DonVi || 'CHAI').toUpperCase();

  const gallerySources = useMemo(() => {
    if (!product) return [];

    const candidates = [];
    if (Array.isArray(product.GalleryImages) && product.GalleryImages.length > 0) {
      candidates.push(...product.GalleryImages);
    }
    if (product.raw && typeof product.raw === 'object') {
      candidates.push(product.raw);
    }
    candidates.push(product);
    if (product.HinhAnh) {
      candidates.push(product.HinhAnh);
    }

    const seen = new Set();
    const resolved = [];

    for (const entry of candidates) {
      const src =
        typeof entry === 'object'
          ? resolveProductImageSrc(entry)
          : resolveProductImageSrc(entry);
      const key = toImgKey(src);
      if (!src || (key && seen.has(key))) continue;
      if (key) seen.add(key);
      resolved.push(src);
    }

    return resolved;
  }, [product, resolveProductImageSrc]);

  useEffect(() => {
    setQty(1);
    setActiveTab('info');
    setActiveImageIdx(0);
    setSelectedVariant(unitLabel);
    setReviews(getReviewsForProduct(product?.MaSP));
    setReviewNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product?.MaSP, unitLabel]);

  const verifiedOrder = useMemo(() => {
    const code = String(product?.MaSP || '').trim().toUpperCase();
    return loadCustomerOrders().find(
      (hd) =>
        hd.OrderStatus !== 'Đã hủy' &&
        Array.isArray(hd.items) &&
        hd.items.some((it) => String(it.MaSP || '').trim().toUpperCase() === code)
    );
  }, [product?.MaSP]);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return 0;
    return Number((reviews.reduce((s, r) => s + Number(r.rating || 5), 0) / reviews.length).toFixed(1));
  }, [reviews]);

  const filteredReviews = useMemo(
    () => (starFilter === 0 ? reviews : reviews.filter((r) => Number(r.rating) === starFilter)),
    [reviews, starFilter]
  );

  const maxQty = Math.max(0, Number(product?.MaxQty ?? 0));
  const inStock = Boolean(product?.InStock && maxQty > 0);
  const barcode = product?.Barcode || product?.MaVach || product?.MaSP || '-';
  const sku = product?.SKU || product?.MaSP || '-';

  const brand = useMemo(() => {
    const explicit = String(
      product?.ThuongHieu || product?.Brand || product?.HangSX || ''
    ).trim();
    if (explicit) return explicit;
    const known = resolveProductMeta(product || {}).brand;
    if (known) return known;

    const title = String(product?.TenSP || '');
    const matched = KNOWN_BRANDS.find((b) =>
      title.toLowerCase().includes(b.toLowerCase())
    );
    return matched || 'Đang cập nhật';
  }, [product]);

  const promoText = useMemo(() => {
    if (product?.PromoText) return product.PromoText;
    if (product?.DiscountPercent > 0) {
      return `Giảm ngay ${product.DiscountPercent}% cho ${product.TenSP}`;
    }
    if (product?.HasMemberPromo && product?.GiaHoiVien > 0) {
      return `Ưu đãi Hội viên WiN: chỉ ${product.GiaHoiVien.toLocaleString()} đ / ${product.DonVi}`;
    }
    return '';
  }, [product]);

  const { packCount, unitLabel: packUnit } = resolveProductMeta(product || {}).packaging;
  const packText = packCount
    ? `${packCount} ${packCount > 1 && packUnit === 'hộp' ? 'gói/cái' : packUnit}`
    : 'Chưa rõ quy cách';

  const infoRows = useMemo(
    () => [
      { label: 'Thương hiệu', value: brand },
      { label: 'SKU', value: sku },
      { label: 'Hạn sử dụng', value: product?.HSD ? formatDateVN(String(product.HSD).slice(0, 10)) : 'Đang cập nhật' },
      { label: 'Quy cách đóng gói', value: product?.QuyCach || packText },
      { label: 'Chiều dài', value: product?.ChieuDai || 'Đang cập nhật' },
      { label: 'Chiều rộng', value: product?.ChieuRong || 'Đang cập nhật' },
      { label: 'Chiều cao', value: product?.ChieuCao || 'Đang cập nhật' },
      { label: 'Xuất Xứ', value: product?.XuatXu || 'Vietnam' },
      {
        label: 'Hướng Dẫn Sử Dụng',
        value:
          product?.HuongDanSuDung ||
          'Sử dụng trực tiếp hoặc chế biến theo hướng dẫn in trên bao bì sản phẩm.',
      },
      {
        label: 'Bảo Quản',
        value: product?.NhomBaoQuan || 'Bảo quản nơi khô ráo tránh ánh nắng mặt trời',
      },
      {
        label: 'Hạn sử dụng',
        value: product?.HSD ? formatDateVN(product.HSD) : 'Xem trên bao bì sản phẩm',
      },
      {
        label: 'Bao bì sản phẩm',
        value:
          'Có thể khác với thực tế do thay đổi bao bì và tùy vào từng đợt nhập hàng của nhà cung cấp.',
      },
    ],
    [product, brand, sku, packText]
  );

  if (!product) return null;

  const activeImageSrc =
    gallerySources[activeImageIdx] ||
    resolveProductImageSrc(product.raw || product) ||
    resolveProductImageSrc(product.HinhAnh);

  const handleStageError = (e) => {
    const img = e.currentTarget;
    const nextIdx = activeImageIdx + 1;
    if (nextIdx < gallerySources.length) {
      setActiveImageIdx(nextIdx);
      return;
    }
    if (img.dataset.fallbackApplied) return;
    img.dataset.fallbackApplied = '1';
    handleProductImgError?.(e, product.raw || product);
  };

  return (
    <div className="wm-pd-wrap">
      <style>{`
        .wm-pd-wrap { display: flex; flex-direction: column; gap: 16px; margin-top: 12px; color: #222; }
        .wm-pd-breadcrumb { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13.5px; color: #4B5563; }
        .wm-pd-breadcrumb button { background: transparent; border: none; color: #374151; font-weight: 500; cursor: pointer; padding: 0; }
        .wm-pd-breadcrumb button:hover { color: #D32F2F; text-decoration: underline; }
        .wm-pd-card { background: #FFFFFF; border: 1px solid #ECECEC; border-radius: 6px; padding: 24px; }
        .wm-pd-top-grid { display: grid; grid-template-columns: minmax(280px, 440px) minmax(0, 1fr); gap: 36px; align-items: start; }

        .wm-pd-stage { width: 100%; height: 380px; border: 1px solid #ECECEC; border-radius: 6px; background: #FFFFFF; display: flex; align-items: center; justify-content: center; padding: 16px; overflow: hidden; }
        .wm-pd-stage img { max-width: 100%; max-height: 100%; object-fit: contain; }

        .wm-pd-thumbs { display: flex; justify-content: center; gap: 10px; margin-top: 12px; }
        .wm-pd-thumb-btn { width: 68px; height: 68px; border: 1px solid #E5E7EB; border-radius: 4px; background: #FFFFFF; padding: 4px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
        .wm-pd-thumb-btn.active { border: 2px solid #D32F2F; }
        .wm-pd-thumb-btn img { max-width: 100%; max-height: 100%; object-fit: contain; }

        .wm-pd-title { font-size: 22px; font-weight: 500; color: #1F2937; margin: 0 0 6px 0; line-height: 1.35; }
        .wm-pd-barcode { font-size: 13px; color: #9CA3AF; margin-bottom: 14px; }

        .wm-pd-price-panel { background: #F5F5F5; border-radius: 4px; padding: 14px 18px; margin-bottom: 8px; }
        .wm-pd-meta-row { display: grid; grid-template-columns: 140px minmax(0, 1fr); align-items: start; gap: 12px; padding: 12px 0; border-bottom: 1px solid #F0F0F0; font-size: 13.5px; }
        .wm-pd-meta-row.no-border { border-bottom: none; }
        .wm-pd-meta-label { color: #6B7280; }
        .wm-pd-price-value { font-size: 18px; font-weight: 700; color: #D32F2F; }
        .wm-pd-vat-note { font-size: 12.5px; color: #4B5563; margin-top: 4px; }

        .wm-pd-promo-line { display: flex; align-items: center; gap: 8px; color: #EA580C; font-weight: 600; font-size: 13.5px; }
        .wm-pd-promo-line img { width: 22px; height: 22px; object-fit: contain; }

        .wm-pd-variant-btn { min-width: 68px; height: 36px; padding: 0 16px; border: 1px solid #D32F2F; background: #C61C1C; color: #FFFFFF; font-size: 13px; font-weight: 600; border-radius: 2px; cursor: pointer; text-transform: uppercase; }
        .wm-pd-variant-btn.outline { background: #FFFFFF; color: #374151; border-color: #D1D5DB; }

        .wm-pd-stepper { display: inline-flex; align-items: center; border: 1px solid #D1D5DB; border-radius: 2px; background: #FFFFFF; }
        .wm-pd-stepper button { width: 34px; height: 34px; border: none; background: #FFFFFF; color: #374151; font-size: 16px; cursor: pointer; }
        .wm-pd-stepper button:disabled { opacity: 0.4; cursor: not-allowed; }
        .wm-pd-stepper span { min-width: 36px; height: 34px; display: inline-flex; align-items: center; justify-content: center; border-left: 1px solid #D1D5DB; border-right: 1px solid #D1D5DB; font-size: 14px; font-weight: 600; }

        .wm-pd-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 22px; }
        .wm-pd-add-btn { background: #C61C1C; color: #FFFFFF; border: none; border-radius: 2px; height: 42px; padding: 0 38px; font-size: 13.5px; font-weight: 700; letter-spacing: 0.3px; cursor: pointer; text-transform: uppercase; }
        .wm-pd-add-btn:hover:not(:disabled) { background: #A81616; }
        .wm-pd-add-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        .wm-pd-fav-btn { background: #FFFFFF; color: #4B5563; border: 1px solid #D1D5DB; border-radius: 2px; height: 42px; padding: 0 18px; font-size: 13px; font-weight: 600; cursor: pointer; }
        .wm-pd-fav-btn.active { border-color: #D32F2F; color: #D32F2F; background: #FFF5F5; }

        .wm-pd-tabs-card { background: #FFFFFF; border: 1px solid #ECECEC; border-radius: 6px; overflow: hidden; }
        .wm-pd-tabs-head { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-bottom: 1px solid #E5E7EB; background: #FAFAFA; }
        .wm-pd-tab-btn { background: transparent; border: none; border-bottom: 2px solid transparent; padding: 15px 16px; font-size: 14.5px; font-weight: 700; color: #4B5563; cursor: pointer; }
        .wm-pd-tab-btn.active { background: #FFFFFF; color: #D32F2F; border-bottom-color: #D32F2F; }
        .wm-pd-tab-body { padding: 8px 20px 20px; }

        .wm-pd-spec-table { width: 100%; border-collapse: collapse; }
        .wm-pd-spec-table td { padding: 13px 12px; border-bottom: 1px solid #EBEBEB; font-size: 13.5px; color: #222; }
        .wm-pd-spec-table tr:last-child td { border-bottom: none; }
        .wm-pd-spec-table td:first-child { width: 320px; font-weight: 700; color: #1F2937; }

        .wm-pd-related-head { font-size: 18px; font-weight: 700; color: #1F2937; margin: 4px 0 12px; }
        .wm-pd-related-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
        .wm-pd-rel-card { background: #FFFFFF; border: 1px solid #ECECEC; border-radius: 6px; padding: 14px; cursor: pointer; display: flex; flex-direction: column; gap: 10px; position: relative; }
        .wm-pd-rel-card:hover { border-color: #D32F2F; }
        .wm-pd-rel-img { width: 100%; height: 170px; display: flex; align-items: center; justify-content: center; }
        .wm-pd-rel-img img { max-width: 100%; max-height: 100%; object-fit: contain; }
        .wm-pd-rel-badge { position: absolute; top: 10px; left: 10px; background: #EA580C; color: #FFFFFF; font-size: 10.5px; font-weight: 700; padding: 2px 6px; border-radius: 3px; }

        @media (max-width: 960px) {
          .wm-pd-top-grid { grid-template-columns: 1fr; gap: 20px; }
          .wm-pd-spec-table td:first-child { width: 160px; }
          .wm-pd-related-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
        @media (max-width: 560px) {
          .wm-pd-meta-row { grid-template-columns: 110px minmax(0, 1fr); }
          .wm-pd-related-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .wm-pd-add-btn { width: 100%; }
        }
      `}</style>

      <div className="wm-pd-breadcrumb">
        <button type="button" onClick={onBack}>Trang chủ</button>
        <span>/</span>
        <span>{product.TenSP}</span>
      </div>

      <div className="wm-pd-card wm-pd-top-grid">
        <div>
          <div className="wm-pd-stage">
            <img
              key={`${product.MaSP}-${activeImageIdx}`}
              src={activeImageSrc}
              alt={product.TenSP}
              referrerPolicy="no-referrer"
              onError={handleStageError}
            />
          </div>
          {gallerySources.length > 1 && (
            <div className="wm-pd-thumbs">
              {gallerySources.map((imgUrl, idx) => (
                <button
                  key={`${product.MaSP}-thumb-${idx}`}
                  type="button"
                  className={`wm-pd-thumb-btn ${activeImageIdx === idx ? 'active' : ''}`}
                  onClick={() => setActiveImageIdx(idx)}
                >
                  <img
                    src={imgUrl}
                    alt={`${product.TenSP} ${idx + 1}`}
                    onError={(e) => handleProductImgError?.(e, product.raw || product)}
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <h1 className="wm-pd-title">{product.TenSP}</h1>
          <div className="wm-pd-barcode">Barcode: {barcode}</div>

          <div className="wm-pd-price-panel">
            <div className="wm-pd-meta-row" style={{ paddingTop: 0 }}>
              <div className="wm-pd-meta-label">Giá bán lẻ</div>
              <div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' }}>
                  <span className="wm-pd-price-value">
                    {product.GiaBan > 0 ? `${product.GiaBan.toLocaleString()} đ` : 'Liên hệ'}
                  </span>
                  {product.DiscountPercent > 0 && product.GiaGoc > product.GiaBan && (
                    <span style={{ fontSize: '13.5px', color: '#9CA3AF', textDecoration: 'line-through' }}>
                      {product.GiaGoc.toLocaleString()} đ
                    </span>
                  )}
                </div>
                <div className="wm-pd-vat-note">
                  Giá sản phẩm đã gồm VAT và chưa gồm phí vận chuyển (nếu có)
                </div>
              </div>
            </div>

            <div className="wm-pd-meta-row no-border" style={{ paddingBottom: 0 }}>
              <div className="wm-pd-meta-label">Tình trạng</div>
              <div style={{ fontWeight: 500, color: inStock ? '#1F2937' : '#DC2626' }}>
                {inStock ? 'Còn hàng' : 'Tạm hết hàng'}
              </div>
            </div>
          </div>

          <div className="wm-pd-meta-row">
            <div className="wm-pd-meta-label">Vận chuyển</div>
            <div>Miễn phí giao hàng cho đơn từ 300.000đ.</div>
          </div>

          {promoText && (
            <div className="wm-pd-meta-row">
              <div className="wm-pd-meta-label">Khuyến mại</div>
              <div className="wm-pd-promo-line">
                <img
                  src={activeImageSrc}
                  alt=""
                  onError={(e) => handleProductImgError?.(e, product.raw || product)}
                />
                <span>{promoText}</span>
              </div>
            </div>
          )}

          <div className="wm-pd-meta-row no-border">
            <div className="wm-pd-meta-label" style={{ paddingTop: '8px' }}>Chọn loại</div>
            <div>
              <button
                type="button"
                className={`wm-pd-variant-btn ${selectedVariant === unitLabel ? '' : 'outline'}`}
                onClick={() => setSelectedVariant(unitLabel)}
              >
                {unitLabel}
              </button>
            </div>
          </div>

          <div className="wm-pd-meta-row no-border">
            <div className="wm-pd-meta-label" style={{ paddingTop: '8px' }}>Số lượng</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div className="wm-pd-stepper">
                <button
                  type="button"
                  disabled={!inStock || qty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                >
                  −
                </button>
                <span>{qty}</span>
                <button
                  type="button"
                  disabled={!inStock || qty >= maxQty}
                  onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                >
                  +
                </button>
              </div>
              {inStock && (
                <span style={{ fontSize: '12px', color: qty >= maxQty ? '#D32F2F' : '#6B7280', fontWeight: qty >= maxQty ? 700 : 500 }}>
                  {qty >= maxQty ? `Tối đa ${maxQty} ${product.DonVi} hiện có` : `Cửa hàng còn ${maxQty} ${product.DonVi}`}
                </span>
              )}
            </div>
          </div>

          <div className="wm-pd-actions">
            <button
              type="button"
              className="wm-pd-add-btn"
              disabled={!inStock}
              onClick={() => onAddToCart(product, qty)}
            >
              {inStock ? '🛒 Thêm vào giỏ' : 'Tạm hết hàng'}
            </button>
            {inStock && (
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '10px 16px', fontSize: '13.5px', fontWeight: 700, borderColor: '#D32F2F', color: '#D32F2F' }}
                onClick={() => (onBuyNow ? onBuyNow(product, qty) : onAddToCart(product, qty))}
              >
                Mua ngay
              </button>
            )}
            <button
              type="button"
              className={`wm-pd-fav-btn ${isFavorite ? 'active' : ''}`}
              onClick={() => onToggleFavorite(product.MaSP)}
            >
              {isFavorite ? 'Đã yêu thích' : 'Yêu thích'}
            </button>
          </div>
        </div>
      </div>

      <div className="wm-pd-tabs-card">
        <div className="wm-pd-tabs-head">
          <button
            type="button"
            className={`wm-pd-tab-btn ${activeTab === 'info' ? 'active' : ''}`}
            onClick={() => setActiveTab('info')}
          >
            Thông tin
          </button>
          <button
            type="button"
            className={`wm-pd-tab-btn ${activeTab === 'desc' ? 'active' : ''}`}
            onClick={() => setActiveTab('desc')}
          >
            Mô tả
          </button>
          <button
            type="button"
            className={`wm-pd-tab-btn ${activeTab === 'reviews' ? 'active' : ''}`}
            onClick={() => setActiveTab('reviews')}
          >
            Đánh giá ({reviews.length})
          </button>
        </div>

        <div className="wm-pd-tab-body">
          {activeTab === 'info' ? (
            <table className="wm-pd-spec-table">
              <tbody>
                {infoRows.filter((row) => {
  const lbl = String(row?.label || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const val = String(row?.value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  if (["chieu dai", "chieu rong", "chieu cao", "xuat xu"].includes(lbl)) return false;
  if (!val || val === "dang cap nhat") return false;
  return true;
}).map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    <td>{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeTab === 'reviews' ? (
            <div style={{ padding: '12px 6px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: '8px', padding: '10px 14px' }}>
                <div>
                  <b style={{ fontSize: '18px', color: '#D32F2F' }}>{reviews.length > 0 ? `${avgRating}/5 ★` : 'Chưa có đánh giá'}</b>
                  <span style={{ fontSize: '12.5px', color: '#4B5563', marginLeft: '8px' }}>({reviews.length} đánh giá xác thực)</span>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[0, 5, 4, 3, 2, 1].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStarFilter(s)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: starFilter === s ? '1px solid #D32F2F' : '1px solid #D1D5DB',
                        background: starFilter === s ? '#D32F2F' : '#FFFFFF',
                        color: starFilter === s ? '#FFFFFF' : '#374151',
                      }}
                    >
                      {s === 0 ? 'Tất cả' : `${s} ★`}
                    </button>
                  ))}
                </div>
              </div>

              {verifiedOrder ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!reviewComment.trim()) return;
                    submitVerifiedReview({
                      maSP: product.MaSP,
                      orderCode: verifiedOrder.MaHD,
                      customerName: verifiedOrder.NguoiNhan || 'Khách hàng WinMart',
                      rating: reviewRating,
                      comment: reviewComment,
                    });
                    setReviews(getReviewsForProduct(product.MaSP));
                    setReviewComment('');
                    setReviewNotice('Đã ghi nhận đánh giá xác thực từ đơn hàng #' + verifiedOrder.MaHD);
                  }}
                  style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px' }}
                >
                  <select value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))} style={{ padding: '6px 8px', border: '1px solid #D1D5DB', borderRadius: '6px' }}>
                    {[5, 4, 3, 2, 1].map((s) => <option key={s} value={s}>{s} sao</option>)}
                  </select>
                  <input value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder={`Nhận xét về ${product.TenSP} (Đơn #${verifiedOrder.MaHD})...`} style={{ flex: 1, minWidth: '200px', padding: '6px 9px', border: '1px solid #D1D5DB', borderRadius: '6px' }} />
                  <button type="submit" className="btn-red" style={{ padding: '6px 14px', fontSize: '12.5px' }}>Gửi đánh giá</button>
                </form>
              ) : (
                <div style={{ fontSize: '12.5px', color: '#6B7280', background: '#F9FAFB', borderRadius: '6px', padding: '8px 12px' }}>
                  Chỉ khách hàng đã mua sản phẩm này trên hệ thống mới có thể gửi đánh giá xác thực (đảm bảo minh bạch chất lượng).
                </div>
              )}

              {reviewNotice && <div style={{ fontSize: '12.5px', color: '#166534', fontWeight: 700 }}>{reviewNotice}</div>}

              {filteredReviews.length === 0 ? (
                <div style={{ fontSize: '13px', color: '#6B7280', padding: '8px 0' }}>Chưa có nhận xét nào ở mức sao này.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {filteredReviews.map((rv) => (
                    <div key={rv.id} style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px 12px', background: '#FFFFFF' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px' }}>
                        <span>
                          <b>{rv.customerName}</b> <span style={{ color: '#D32F2F', fontWeight: 800, marginLeft: '6px' }}>{'★'.repeat(rv.rating)}</span>
                          <span style={{ color: '#166534', fontSize: '11px', marginLeft: '6px', fontWeight: 700 }}>✓ Đã mua tại WinMart (#{rv.orderCode})</span>
                        </span>
                        <span style={{ fontSize: '11px', color: '#6B7280' }}>{new Date(rv.createdAt).toLocaleDateString('vi-VN')}</span>
                      </div>
                      <div style={{ fontSize: '13px', color: '#374151', marginTop: '4px' }}>{rv.comment}</div>
                      <button
                        type="button"
                        onClick={() => {
                          markReviewHelpful(rv.id);
                          setReviews(getReviewsForProduct(product.MaSP));
                        }}
                        style={{ marginTop: '6px', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '6px', padding: '2px 8px', fontSize: '11.5px', cursor: 'pointer', color: '#4B5563' }}
                      >
                        Hữu ích ({rv.helpfulCount || 0})
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: '14px 10px', fontSize: '14px', lineHeight: 1.75, color: '#374151' }}>
              <p style={{ marginTop: 0 }}>
                <b>{product.TenSP}</b> thuộc nhóm <b>{product.TenLoai}</b>, đang được phân phối chính hãng tại hệ thống WinMart.
              </p>
              <p style={{ marginBottom: 0 }}>
                {product.MoTa ||
                  'Sản phẩm đảm bảo nguồn gốc xuất xứ rõ ràng, kiểm định chất lượng an toàn trước khi giao đến tay khách hàng.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {relatedProducts.length > 0 && (
        <div>
          <h2 className="wm-pd-related-head">Sản phẩm liên quan</h2>
          <div className="wm-pd-related-grid">
            {relatedProducts.map((item) => (
              <div key={item.MaSP} className="wm-pd-rel-card" onClick={() => onSelectProduct(item)}>
                {item.DiscountPercent > 0 && <span className="wm-pd-rel-badge">-{item.DiscountPercent}%</span>}
                <div className="wm-pd-rel-img">
                  <img
                    src={resolveProductImageSrc(item.raw || item)}
                    alt={item.TenSP}
                    loading="lazy"
                    onError={(e) => handleProductImgError?.(e, item.raw || item)}
                  />
                </div>
                <div style={{ fontSize: '13.5px', fontWeight: 500, color: '#1F2937', lineHeight: 1.35, minHeight: '36px' }}>
                  {item.TenSP}
                </div>
                <div style={{ fontSize: '15px', fontWeight: 700, color: '#D32F2F' }}>
                  {item.GiaBan > 0 ? `${item.GiaBan.toLocaleString()} đ` : 'Liên hệ'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}