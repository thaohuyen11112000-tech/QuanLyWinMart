import { mergeCatalogPreservingExisting } from './mergeCatalog.js';
import { resolveCanonicalCategory } from './categoryCanonicalizer.js';

const STORAGE_KEY = 'winmart_shared_catalog_v2';
const CHANNEL_NAME = 'winmart_catalog_sync_channel';
const LOCAL_EVENT = 'winmart:catalog-updated';

let broadcastChannel = null;

function getChannel() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!broadcastChannel) {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
  }
  return broadcastChannel;
}

function normalizeProductKey(p) {
  return String(p?.MaSP || p?.Barcode || p?.MaVach || p?.id || '')
    .trim()
    .toUpperCase();
}

export function loadSharedCatalog(fallbackProducts = []) {
  const mergedDefault = mergeCatalogPreservingExisting(fallbackProducts);

  if (typeof window === 'undefined') {
    return mergedDefault;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(mergedDefault));
      return mergedDefault;
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return mergedDefault;
    }

    // Giữ mọi chỉnh sửa từ Nhân viên / Cửa hàng trưởng, đồng thời giữ đủ toàn bộ nền catalog
    const byKey = new Map();
    for (const item of mergedDefault) {
      const k = normalizeProductKey(item);
      if (k) byKey.set(k, item);
    }
    for (const item of parsed) {
      const k = normalizeProductKey(item);
      if (k) {
        const prev = byKey.get(k) || {};
        const mergedTenSP = item?.TenSP || prev?.TenSP || '';
        const mergedNhom = item?.NhomBaoQuan || prev?.NhomBaoQuan || '';
        byKey.set(k, {
          ...prev,
          ...item,
          TenLoai: resolveCanonicalCategory(
            item?.TenLoai || prev?.TenLoai || '',
            mergedTenSP,
            mergedNhom
          ),
          UpdatedAt: item?.UpdatedAt || prev?.UpdatedAt || Date.now(),
        });
      }
    }

    return Array.from(byKey.values());
  } catch {
    return mergedDefault;
  }
}

export function saveSharedCatalog(products, sourceRole = 'system') {
  const list = Array.isArray(products) ? products : [];
  const stamp = Date.now();

  const stamped = list.map((p) => ({
    ...p,
    TenLoai: resolveCanonicalCategory(
      p?.TenLoai ?? p?.tenloai ?? '',
      p?.TenSP ?? p?.tensp ?? '',
      p?.NhomBaoQuan ?? p?.nhombaoquan ?? ''
    ),
    LastEditedBy: p?.LastEditedBy || sourceRole,
    UpdatedAt: p?.UpdatedAt || stamp,
  }));

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stamped));
    } catch {
      // Bỏ qua nếu vượt quota storage
    }

    window.dispatchEvent(
      new CustomEvent(LOCAL_EVENT, {
        detail: { products: stamped, sourceRole, updatedAt: stamp },
      })
    );

    const ch = getChannel();
    if (ch) {
      ch.postMessage({ products: stamped, sourceRole, updatedAt: stamp });
    }
  }

  return stamped;
}

export function upsertSharedProduct(product, sourceRole = 'staff') {
  const current = loadSharedCatalog([]);
  const targetKey = normalizeProductKey(product);
  const stamp = Date.now();

  const updatedProduct = {
    ...product,
    LastEditedBy: sourceRole,
    UpdatedAt: stamp,
  };

  let found = false;
  const next = current.map((item) => {
    if (normalizeProductKey(item) === targetKey) {
      found = true;
      return { ...item, ...updatedProduct };
    }
    return item;
  });

  if (!found) {
    next.unshift(updatedProduct);
  }

  return saveSharedCatalog(next, sourceRole);
}

export function subscribeSharedCatalog(onChange) {
  if (typeof window === 'undefined' || typeof onChange !== 'function') {
    return () => {};
  }

  const handleLocalEvent = (e) => {
    const products = e?.detail?.products;
    if (Array.isArray(products)) {
      onChange(products, e.detail);
    }
  };

  const handleStorageEvent = (e) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (Array.isArray(parsed)) {
          onChange(parsed, { sourceRole: 'other-tab' });
        }
      } catch {
        // Bỏ qua JSON lỗi
      }
    }
  };

  const ch = getChannel();
  const handleChannelMessage = (event) => {
    const products = event?.data?.products;
    if (Array.isArray(products)) {
      onChange(products, event.data);
    }
  };

  window.addEventListener(LOCAL_EVENT, handleLocalEvent);
  window.addEventListener('storage', handleStorageEvent);
  if (ch) {
    ch.addEventListener('message', handleChannelMessage);
  }

  return () => {
    window.removeEventListener(LOCAL_EVENT, handleLocalEvent);
    window.removeEventListener('storage', handleStorageEvent);
    if (ch) {
      ch.removeEventListener('message', handleChannelMessage);
    }
  };
}