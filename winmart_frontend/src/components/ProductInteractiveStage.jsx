import { useEffect, useRef, useState } from 'react';
import { resolveProductMeta } from '../data/productCatalogMeta.js';

const W = 420, PAGE = 12;
const SPEED = { thin: 0.006, medium: 0.004, thick: 0.0022 };
const clamp = (v) => Math.max(0, Math.min(1, v));
const cell = (i) => ({ x: 20 + (i % 4) * 97, y: 40 + Math.floor(i / 4) * 118, w: 88, h: 104 });
const hasImg = (img) => Boolean(img && img.complete && img.naturalWidth > 0);

function normalizeStageSrc(src) {
  if (!src) return '';
  const s = String(src).trim();
  if (!s || s.startsWith('blob:')) return '';
  if (/^(https?:\/\/|data:image\/)/i.test(s)) return s;
  if (s.startsWith('/public/')) return s.replace(/^\/public/, '');
  if (s.startsWith('/')) return s;
  return `/images/products/${s}`;
}

function shadeHex(hex, factor = 0.72) {
  const clean = String(hex || '').trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#991B1B';
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

function buildEffectiveMeta(product) {
  const base = resolveProductMeta(product);
  const rawPack = Number(product?.PackCount ?? product?.packCount ?? 0);
  const packCount = rawPack > 0 ? Math.min(200, Math.floor(rawPack)) : base.packaging.packCount;
  const unitLabel = product?.DonVi || base.packaging.unitLabel || 'gói';

  const rawLiquid = product?.LiquidColor ?? product?.liquidColor ?? '';
  const hasLiquid = typeof rawLiquid === 'string' && rawLiquid.trim().length > 0;
  const colorHex = hasLiquid ? rawLiquid.trim() : base.visualSpec.colorHex;
  const rimHex = hasLiquid ? shadeHex(colorHex, 0.68) : base.visualSpec.rimHex;

  const pkgType = String(product?.PackageType || '').toLowerCase();
  let productType = base.productType;
  if (hasLiquid && (pkgType === 'can' || pkgType === 'bottle' || pkgType === 'carton')) {
    productType = 'liquid_pour';
  } else if (packCount > 1 && base.productType === 'view_only') {
    productType = 'multi_pack_snack';
  }

  return {
    ...base,
    productType,
    packaging: {
      ...base.packaging,
      packCount,
      unitLabel,
    },
    visualSpec: {
      ...base.visualSpec,
      colorHex,
      rimHex,
    },
  };
}

function useImage(src) {
  const [img, setImg] = useState(null);
  useEffect(() => {
    setImg(null);
    const resolved = normalizeStageSrc(src);
    if (!resolved) return;
    let live = true;
    const i = new Image();
    i.onload = () => live && i.naturalWidth > 0 && setImg(i);
    i.onerror = () => {
      if (!live) return;
      if (!resolved.endsWith('/default-product.png')) {
        const fb = new Image();
        fb.onload = () => live && fb.naturalWidth > 0 && setImg(fb);
        fb.onerror = () => live && setImg(null);
        fb.src = '/images/products/default-product.png';
      } else {
        setImg(null);
      }
    };
    i.src = resolved;
    return () => { live = false; };
  }, [src]);
  return img;
}

function box(c, x, y, w, h, fill, r = 10) {
  c.fillStyle = fill;
  c.beginPath();
  if (typeof c.roundRect === 'function') c.roundRect(x, y, w, h, r);
  else c.rect(x, y, w, h);
  c.fill();
}
function oval(c, x, y, rx, ry, fill) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}
function label(c, t, x, y, color = '#4B5563', size = 13) {
  c.fillStyle = color;
  c.font = `600 ${size}px sans-serif`;
  c.textAlign = 'center';
  c.fillText(t, x, y);
}

function photo(c, img, x, y, w, h) {
  if (!hasImg(img)) {
    box(c, x, y, w, h, '#FEF2F2', 8);
    label(c, 'Ảnh sản phẩm', x + w / 2, y + h / 2, '#991B1B', 11);
    return;
  }
  const k = Math.min(w / img.width, h / img.height);
  c.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k);
}

function drawItem(c, r, meta, imgs, index, unitLabel) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  if (hasImg(imgs.item)) {
    photo(c, imgs.item, r.x, r.y, r.w, r.h);
    return;
  }
  const spec = meta.visualSpec || {};
  box(c, r.x + 4, r.y + 8, r.w - 8, r.h - 16, '#FFFBEB', 8);
  c.strokeStyle = '#E5E7EB';
  c.strokeRect(r.x + 4, r.y + 8, r.w - 8, r.h - 16);

  if (spec.innerItemType === 'noodle') {
    c.strokeStyle = '#E3B23C'; c.lineWidth = 3;
    for (let i = -3; i <= 3; i++) {
      c.beginPath();
      c.moveTo(cx - 28, cy + i * 7);
      c.bezierCurveTo(cx - 8, cy + i * 7 - 10, cx + 8, cy + i * 7 + 10, cx + 28, cy + i * 7);
      c.stroke();
    }
  } else if (spec.innerItemType === 'pie') {
    oval(c, cx, cy - 8, 28, 12, '#5C2C16');
    box(c, cx - 26, cy - 8, 52, 9, spec.fillingColorHex || '#FFF8EE', 3);
    oval(c, cx, cy + 6, 28, 11, '#4A2210');
  } else if (spec.innerItemType === 'cake') {
    box(c, cx - 28, cy - 18, 56, 28, '#F4C542', 6);
    box(c, cx - 24, cy - 5, 48, 8, spec.fillingColorHex || '#F6CF5B', 2);
  } else if (hasImg(imgs.outer)) {
    c.save();
    c.beginPath();
    if (typeof c.roundRect === 'function') c.roundRect(r.x + 8, r.y + 12, r.w - 16, r.h - 38, 6);
    else c.rect(r.x + 8, r.y + 12, r.w - 16, r.h - 38);
    c.clip();
    photo(c, imgs.outer, r.x + 8, r.y + 12, r.w - 16, r.h - 38);
    c.restore();
  }
  label(c, `${unitLabel} ${index + 1}`, cx, r.y + r.h - 12, '#374151', 11);
}

function drawSnack(c, s, meta, imgs) {
  const { packCount: n, unitLabel } = meta.packaging;
  if (!s.opened) {
    const gap = s.tear * 70;
    [-1, 1].forEach((side) => {
      c.save(); c.translate(side * gap, 0); c.beginPath(); c.rect(side < 0 ? 0 : W / 2, 0, W / 2, W); c.clip();
      photo(c, imgs.outer, 60, 70, 300, 300); c.restore();
    });
    c.setLineDash([8, 6]); c.strokeStyle = '#C61C1C'; c.lineWidth = 3; c.beginPath(); c.moveTo(50, 45); c.lineTo(370, 45); c.stroke(); c.setLineDash([]);
    oval(c, 50 + s.tear * 320, 45, 13, 13, '#C61C1C');
    return label(c, 'Kéo chấm đỏ sang phải để xé', 210, 405);
  }
  const start = s.page * PAGE;
  for (let i = start; i < Math.min(n, start + PAGE); i++) {
    const r = cell(i - start);
    if (s.packs.has(i)) drawItem(c, r, meta, imgs, i, unitLabel);
    else if (hasImg(imgs.inner)) photo(c, imgs.inner, r.x, r.y, r.w, r.h);
    else {
      box(c, r.x, r.y, r.w, r.h, '#C61C1C');
      box(c, r.x, r.y, r.w, 10, '#F4B740', 3);
      label(c, `${unitLabel} ${i + 1}`, r.x + 44, r.y + 60, '#fff');
    }
  }
  label(c, `Đã mở ${s.packs.size}/${n} · chạm hoặc vuốt từng ${unitLabel}`, 210, 405);
}

function drawPour(c, s, meta, imgs, powder) {
  const v = meta.visualSpec, a = s.tilt * 1.9;
  const mouth = { x: 200, y: 130 };
  c.save(); c.translate(mouth.x, mouth.y); c.rotate(a); photo(c, imgs.outer, -90, -5, 110, 190); c.restore();
  oval(c, 250, 345, 125, 42, '#D7DCE3'); box(c, 135, 345, 230, 30, '#D7DCE3', 24); oval(c, 250, 340, 112, 33, '#FBFCFD');
  const f = s.level;
  if (f > 0 && !powder) {
    c.save(); c.globalAlpha = v.opacity;
    const g = c.createRadialGradient(250, 342, 4, 250, 342, 105);
    g.addColorStop(0, v.colorHex); g.addColorStop(1, v.rimHex);
    oval(c, 250, 342, 30 + 75 * f, 8 + 22 * f, g); c.restore();
    oval(c, 222, 334, 22 * f, 4 * f, 'rgba(255,255,255,.5)');
  }
  if (f > 0 && powder) {
    const h = (s.sifted ? 45 : 85) * f, half = (s.sifted ? 105 : 75) * Math.sqrt(f);
    const g = c.createLinearGradient(250 - half, 0, 250 + half, 0);
    g.addColorStop(0, v.powderColorHex); g.addColorStop(1, v.shadeHex);
    c.fillStyle = g; c.beginPath(); c.moveTo(250 - half, 348); c.quadraticCurveTo(250, 348 - h * 2, 250 + half, 348); c.quadraticCurveTo(250, 366, 250 - half, 348); c.fill();
  }
  if (s.flowing) {
    if (powder) for (let i = 0; i < 40; i++) oval(c, mouth.x + 30 + Math.random() * 22, mouth.y + Math.random() * 200, 3 - 2 * v.fineness, 3 - 2 * v.fineness, v.shadeHex);
    else { c.strokeStyle = v.colorHex; c.globalAlpha = v.opacity; c.lineWidth = { thin: 5, medium: 8, thick: 13 }[v.viscosity]; c.beginPath(); c.moveTo(mouth.x, mouth.y); c.quadraticCurveTo(248, mouth.y + 20, 250, 338); c.stroke(); c.globalAlpha = 1; }
  }
  label(c, f >= 1 ? 'Đã đổ xong' : 'Giữ và kéo sang phải để nghiêng', 210, 405);
}

function drawView(c, s, imgs) {
  c.save(); c.translate(210, 200); c.rotate(s.angle); c.scale(s.zoom, s.zoom); photo(c, imgs.outer, -150, -150, 300, 300); c.restore();
  label(c, 'Kéo ngang để xoay', 210, 405);
}

const fresh = () => ({ tear: 0, opened: false, packs: new Set(), page: 0, tilt: 0, level: 0, flowing: false, sifted: false, zoom: 1, angle: 0 });

function Stage({ product, imageSrc }) {
  const meta = buildEffectiveMeta(product);
  const { productType: type, packaging, assets } = meta;
  const n = packaging.packCount;
  const outerSrc = imageSrc || assets.outerImage || product?.HinhAnh || product?.imageUrl || product?.image || '';
  const imgs = {
    outer: useImage(outerSrc),
    inner: useImage(assets.innerPackImage),
    item: useImage(assets.itemTextureImage),
  };
  const isSnack = (type === 'multi_pack_snack' || type === 'single_pack_snack') && n > 0;
  const isPour = type === 'liquid_pour' || type === 'powder_pour';
  const canInteract = true;

  const [photoMode, setPhotoMode] = useState(false);
  const [, render] = useState(0);
  const state = useRef(fresh()), drag = useRef(null), canvas = useRef(null), paint = useRef(null);
  const s = state.current;
  const interactive = canInteract && !photoMode;
  const refresh = () => render((v) => v + 1);

  paint.current = () => {
    const c = canvas.current.getContext('2d');
    c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, W, W);
    if (!interactive) return drawView(c, s, imgs);
    if (isSnack) return drawSnack(c, s, meta, imgs);
    s.flowing = s.tilt > 0.45 && s.level < 1;
    if (s.flowing) {
      s.level = clamp(s.level + (SPEED[meta.visualSpec.viscosity] || 0.004));
      if (s.level === 1) refresh();
    }
    drawPour(c, s, meta, imgs, type === 'powder_pour');
  };
  useEffect(() => {
    let id;
    const loop = () => { paint.current(); id = requestAnimationFrame(loop); };
    loop();
    return () => cancelAnimationFrame(id);
  }, []);

  const point = (e) => { const r = canvas.current.getBoundingClientRect(); return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * W) / r.height }; };
  const openOuter = () => { s.tear = 1; s.opened = true; refresh(); };
  const openPack = (i) => { s.packs.add(i); refresh(); };
  const hit = (p) => {
    for (let k = 0; k < PAGE; k++) {
      const r = cell(k), i = s.page * PAGE + k;
      if (i < n && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) openPack(i);
    }
  };
  const down = (e) => { canvas.current.setPointerCapture(e.pointerId); drag.current = { ...point(e), angle: s.angle }; if (interactive && isSnack && s.opened) hit(drag.current); };
  const move = (e) => {
    if (!drag.current) return;
    const p = point(e), dx = p.x - drag.current.x;
    if (!interactive) s.angle = drag.current.angle + dx / 120;
    else if (isPour) s.tilt = clamp(dx / 150);
    else if (s.opened) hit(p);
    else { s.tear = clamp(dx / 280); if (s.tear >= 0.85) openOuter(); }
  };
  const up = () => { drag.current = null; s.tilt = 0; if (!s.opened) s.tear = 0; };

  const step = () => {
    if (isPour) { s.tilt = s.tilt ? 0 : 1; return refresh(); }
    if (!s.opened) return openOuter();
    for (let i = 0; i < n; i++) if (!s.packs.has(i)) { s.page = Math.floor(i / PAGE); return openPack(i); }
  };
  const reset = () => { state.current = fresh(); refresh(); };
  const btn = (text, onClick) => <button type="button" onClick={onClick} style={{ padding: '7px 12px', border: '1px solid #D1D5DB', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>{text}</button>;

  return (
    <div>
      <canvas ref={canvas} width={W * 2} height={W * 2} role="img" aria-label={`Mô phỏng ${product.TenSP}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        style={{ width: '100%', aspectRatio: '1', touchAction: 'none', cursor: 'grab', border: '1px solid #ECECEC', borderRadius: 6 }} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
        {interactive && btn(isPour ? (s.tilt ? 'Dừng rót' : 'Đổ giúp tôi') : s.opened ? 'Mở tiếp' : 'Xé giúp tôi', step)}
        {interactive && btn('Làm lại', reset)}
        {interactive && type === 'powder_pour' && s.level > 0 && btn(s.sifted ? 'Vun lại' : 'Rây bột', () => { s.sifted = !s.sifted; refresh(); })}
        {interactive && s.opened && n > PAGE && btn(`Trang ${s.page + 1}/${Math.ceil(n / PAGE)}`, () => { s.page = (s.page + 1) % Math.ceil(n / PAGE); refresh(); })}
        {!interactive && btn('Thu nhỏ', () => { s.zoom = Math.max(0.6, s.zoom - 0.25); })}
        {!interactive && btn('Phóng to', () => { s.zoom = Math.min(2.5, s.zoom + 0.25); })}
        {canInteract && btn(photoMode ? 'Tương tác' : 'Xem ảnh', () => { reset(); setPhotoMode(!photoMode); })}
      </div>
      <p style={{ fontSize: 12, color: '#6B7280', textAlign: 'center', marginTop: 6 }}>
        {product?.MoTa ? `${product.MoTa} · ` : ''}
        {packaging.sourceNote}. Áp dụng cho mọi sản phẩm.
      </p>
    </div>
  );
}

export default function ProductInteractiveStage(props) {
  return <Stage key={`${props.product?.MaSP}-${props.imageSrc}`} {...props} />;
}