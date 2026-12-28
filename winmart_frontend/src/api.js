import { loadMovementLedgerLocal } from './utils/ledgerStorage.js';
import { getAllLotsFromProducts } from './utils/inventoryLedger.js';

const RAW_BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) ||
  'https://quanlywinmart.onrender.com';

const BASE_URL = String(RAW_BASE_URL).replace(/\/+$/, '');
const DEFAULT_TIMEOUT_MS = 20000;
const AUTH_TOKEN_KEY = 'winmart_auth_token';

export function getAuthToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Bỏ qua nếu môi trường chặn localStorage
  }
}

export function clearAuthToken() {
  setAuthToken('');
}

async function request(endpoint, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT_MS);

  const method = String(options.method || 'GET').toUpperCase();
  const token = getAuthToken();
  const hasBody = options.body !== undefined && options.body !== null;

  const headers = {
    ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  let res;
  try {
    res = await fetch(`${BASE_URL}${normalizedEndpoint}`, {
      ...options,
      method,
      headers,
      signal: options.signal || controller.signal,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    if (err?.name === 'AbortError') {
      throw new Error('Máy chủ WinMart API phản hồi quá lâu. Vui lòng thử lại.');
    }
    throw new Error(
      'Không thể kết nối tới máy chủ WinMart API. Vui lòng kiểm tra mạng hoặc thử lại sau vài giây.'
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const rawText = await res.text();
  let data = {};
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { detail: rawText };
    }
  }

  if (!res.ok) {
    let errMsg = `Lỗi máy chủ (${res.status})`;
    if (typeof data?.detail === 'string') {
      errMsg = data.detail;
    } else if (Array.isArray(data?.detail)) {
      errMsg = data.detail.map((d) => d?.msg || JSON.stringify(d)).join('; ');
    } else if (data?.detail || data?.message) {
      errMsg = JSON.stringify(data.detail || data.message);
    }
    const err = new Error(errMsg);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const loginApi = (TenTK) =>
  request('/api/login', { method: 'POST', body: JSON.stringify({ TenTK }) });

export const getPosProductsApi = () => request('/api/pos/products');
export const getCustomerByPhoneApi = (sdt) =>
  request(`/api/pos/customers/${encodeURIComponent(sdt)}`);
export const registerCustomerApi = (payload) =>
  request('/api/pos/customers', { method: 'POST', body: JSON.stringify(payload) });

export const getRecentInvoicesApi = () => request('/api/pos/invoices');
export const searchInvoicesApi = (query) =>
  request(`/api/pos/invoices/search?q=${encodeURIComponent(query)}`);
export const getInvoiceDetailApi = (maHD) =>
  request(`/api/pos/invoices/${encodeURIComponent(maHD)}`);
export const checkoutApi = (payload) =>
  request('/api/pos/checkout', { method: 'POST', body: JSON.stringify(payload) });

export const getShiftExpectedCashApi = (maNV) =>
  request(`/api/pos/shift-expected${maNV ? `?ma_nv=${encodeURIComponent(maNV)}` : ''}`);
export const closeShiftApi = (payload) =>
  request('/api/pos/close-shift', { method: 'POST', body: JSON.stringify(payload) });

export const getCategoriesApi = () => request('/api/warehouse/categories');
export const getWarehouseProductsApi = () => request('/api/warehouse/products');
export const createProductApi = (payload) =>
  request('/api/warehouse/products', { method: 'POST', body: JSON.stringify(payload) });
export const updateProductApi = (maSP, payload) =>
  request(`/api/warehouse/products/${encodeURIComponent(maSP)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
export const deleteProductApi = (maSP) =>
  request(`/api/warehouse/products/${encodeURIComponent(maSP)}`, {
    method: 'DELETE',
  });

export const getSuppliersApi = () => request('/api/warehouse/suppliers');
export const getWarehouseHistoryApi = () => request('/api/warehouse/history');
export const importWarehouseApi = (payload) =>
  request('/api/warehouse/import', { method: 'POST', body: JSON.stringify(payload) });
export const disposeWarehouseApi = (payload) =>
  request('/api/warehouse/dispose', { method: 'POST', body: JSON.stringify(payload) });

export const getStaffApi = () => request('/api/manager/staff');
export const createStaffApi = (payload) =>
  request('/api/manager/staff', { method: 'POST', body: JSON.stringify(payload) });
export const assignShiftApi = (payload) =>
  request('/api/manager/shifts', { method: 'POST', body: JSON.stringify(payload) });

export const getPromotionsApi = () => request('/api/manager/promotions');
export const createPromotionApi = (payload) =>
  request('/api/manager/promotions', { method: 'POST', body: JSON.stringify(payload) });
export const attachPromotionProductApi = (maKM, payload) =>
  request(`/api/manager/promotions/${encodeURIComponent(maKM)}/products`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const getReportSummaryApi = () => request('/api/reports/summary');
export const getReportDrilldownApi = ({ ngay, maNV } = {}) => {
  const qs = new URLSearchParams();
  if (ngay) qs.set('ngay', ngay);
  if (maNV) qs.set('ma_nv', maNV);
  const query = qs.toString();
  return request(`/api/reports/drilldown${query ? `?${query}` : ''}`);
};

const isRouteUnavailableError = (err) =>
  err?.status === 404 || err?.status === 405 || /\((404|405)\)|Not Found/i.test(String(err?.message || ''));

const shiftIsoDateDays = (isoDate, deltaDays) => {
  const base = new Date(String(isoDate || '').slice(0, 10) || Date.now());
  if (Number.isNaN(base.getTime())) return String(isoDate || '').slice(0, 10);
  base.setDate(base.getDate() + deltaDays);
  return base.toISOString().slice(0, 10);
};

export const bulkUpdateWarehouseApi = async (payload, fallbackProducts = []) => {
  try {
    return await request('/api/warehouse/bulk-update', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!isRouteUnavailableError(err) || !Array.isArray(fallbackProducts) || fallbackProducts.length === 0) {
      throw err;
    }
    let updatedCount = 0;
    const errors = [];
    for (const sp of fallbackProducts) {
      let nextPrice = Number(sp.GiaBan || 0);
      if (payload.PriceMode && payload.PriceValue !== undefined && payload.PriceValue !== null) {
        const val = Number(payload.PriceValue);
        if (payload.PriceMode === 'SET') nextPrice = val;
        else if (payload.PriceMode === 'PERCENT') nextPrice = Math.round(nextPrice * (1 + val / 100));
        else if (payload.PriceMode === 'DELTA') nextPrice = Math.round(nextPrice + val);
      }
      if (nextPrice < Number(sp.GiaNhap || 0)) {
        errors.push(`${sp.MaSP}: giá mới < giá nhập`);
        continue;
      }
      let nextStock = Number(sp.SoLuongTonKho || 0);
      if (payload.StockMode && payload.StockValue !== undefined && payload.StockValue !== null) {
        const sval = Number(payload.StockValue);
        if (payload.StockMode === 'SET') nextStock = sval;
        else if (payload.StockMode === 'DELTA') nextStock = nextStock + sval;
      }
      if (nextStock < 0) {
        errors.push(`${sp.MaSP}: tồn kho âm`);
        continue;
      }
      let nextHsd = String(sp.HSD || '').slice(0, 10);
      if (payload.HsdMode && payload.HsdValue) {
        if (payload.HsdMode === 'SET') nextHsd = String(payload.HsdValue).slice(0, 10);
        else if (payload.HsdMode === 'SHIFT_DAYS') nextHsd = shiftIsoDateDays(nextHsd, Number(payload.HsdValue) || 0);
      }
      await updateProductApi(sp.MaSP, {
        TenSP: sp.TenSP,
        MaLoai: sp.MaLoai,
        MaNCC: sp.MaNCC,
        HSD: nextHsd,
        GiaNhap: Number(sp.GiaNhap || 0),
        GiaBan: nextPrice,
        DonVi: sp.DonVi || 'SP',
        SoLuongTonKho: nextStock,
      });
      updatedCount += 1;
    }
    if (updatedCount === 0 && errors.length > 0) {
      throw new Error(errors.slice(0, 3).join('; '));
    }
    return {
      message: `Đã cập nhật hàng loạt ${updatedCount} sản phẩm${errors.length ? ` (bỏ qua ${errors.length} SP lỗi ràng buộc)` : ''}.`,
      updatedCount,
    };
  }
};

export const applyPromotionCategoryApi = async (maKM, payload, fallbackProducts = [], promoMeta = {}) => {
  try {
    return await request(`/api/manager/promotions/${encodeURIComponent(maKM)}/apply-category`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!isRouteUnavailableError(err) || !Array.isArray(fallbackProducts) || fallbackProducts.length === 0) {
      throw err;
    }
    let appliedCount = 0;
    const pct = Number(payload.GiamPhanTram ?? promoMeta.MucGiam ?? 10);
    const loaiKm = String(promoMeta.LoaiKM || 'Giảm theo phần trăm').toLowerCase();
    for (const sp of fallbackProducts) {
      const giaBan = Number(sp.GiaBan || 0);
      const giaNhap = Number(sp.GiaNhap || 0);
      if (giaBan <= 0) continue;
      let giaKm = payload.GiaKM ? Number(payload.GiaKM) : 0;
      if (!giaKm) {
        giaKm = loaiKm.includes('tiền') || loaiKm.includes('tien')
          ? Math.round(giaBan - pct)
          : Math.round(giaBan * (1 - pct / 100));
      }
      giaKm = Math.max(Math.max(100, giaNhap), giaKm);
      if (giaKm >= giaBan) continue;
      try {
        await attachPromotionProductApi(maKM, { MaSP: sp.MaSP, GiaKM: giaKm });
        appliedCount += 1;
      } catch {
        // Bỏ qua SP đã gắn sẵn trong CTKM
      }
    }
    return {
      message: `Đã áp dụng khuyến mãi ${maKM} cho ${appliedCount} sản phẩm trong nhóm.`,
      appliedCount,
    };
  }
};

const EINVOICE_CACHE_KEY = 'winmart_einvoice_details_v1';
const PRICE_HISTORY_CACHE_KEY = 'winmart_price_history_v1';
const LOYALTY_LEDGER_CACHE_KEY = 'winmart_loyalty_ledger_v1';

export function cacheEInvoiceMeta(invoice) {
  if (!invoice || !invoice.MaHD) return;
  try {
    const raw = localStorage.getItem(EINVOICE_CACHE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[invoice.MaHD] = { ...map[invoice.MaHD], ...invoice };
    const entries = Object.entries(map).slice(-60);
    localStorage.setItem(EINVOICE_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Bỏ qua lỗi lưu trữ cục bộ
  }
}

export function getCachedEInvoiceMeta(maHD) {
  if (!maHD) return null;
  try {
    const raw = localStorage.getItem(EINVOICE_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    return map[maHD] || null;
  } catch {
    return null;
  }
}

export function recordLocalPriceHistory(entries = []) {
  if (!Array.isArray(entries) || entries.length === 0) return;
  try {
    const raw = localStorage.getItem(PRICE_HISTORY_CACHE_KEY);
    const prev = raw ? JSON.parse(raw) : [];
    const next = [...entries, ...(Array.isArray(prev) ? prev : [])].slice(0, 80);
    localStorage.setItem(PRICE_HISTORY_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Bỏ qua
  }
}

export function recordLocalLoyaltyTx(tx) {
  if (!tx || !tx.customer_code) return;
  try {
    const raw = localStorage.getItem(LOYALTY_LEDGER_CACHE_KEY);
    const prev = raw ? JSON.parse(raw) : [];
    const idKey = tx.idempotency_key || `${tx.tx_type}:${tx.invoice_code}:${Date.now()}`;
    const list = Array.isArray(prev) ? prev : [];
    if (list.some((item) => item.idempotency_key === idKey)) return;
    const next = [{ ...tx, idempotency_key: idKey, created_at: new Date().toISOString() }, ...list].slice(0, 100);
    localStorage.setItem(LOYALTY_LEDGER_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Bỏ qua
  }
}

export const getRetailLotsApi = async (fallbackProducts = []) => {
  const localLots = getAllLotsFromProducts(fallbackProducts);
  try {
    const serverLots = await request('/api/retail/lots');
    if (!Array.isArray(serverLots) || serverLots.length === 0) return localLots;
    const seenCodes = new Set(localLots.map((l) => String(l.lot_code || '').toUpperCase()));
    const extraServer = serverLots.filter((s) => !seenCodes.has(String(s.lot_code || '').toUpperCase()));
    return [...extraServer, ...localLots];
  } catch (err) {
    if (!isRouteUnavailableError(err)) throw err;
    return localLots;
  }
};

export const getInventoryMovementsApi = async ({ productCode = '', movementType = 'ALL' } = {}) => {
  const local = loadMovementLedgerLocal();
  const filterLocal = (rows) =>
    rows.filter((m) => {
      if (productCode && String(m.product_code || '').toUpperCase() !== productCode.toUpperCase()) return false;
      if (movementType && movementType !== 'ALL' && String(m.movement_type || '').toUpperCase() !== movementType.toUpperCase()) {
        return false;
      }
      return true;
    });

  try {
    const qs = new URLSearchParams();
    if (productCode) qs.set('product_code', productCode);
    if (movementType && movementType !== 'ALL') qs.set('movement_type', movementType);
    const q = qs.toString();
    const serverRows = await request(`/api/retail/movements${q ? `?${q}` : ''}`);
    if (!Array.isArray(serverRows) || serverRows.length === 0) return filterLocal(local);
    const seen = new Set(local.map((m) => m.movement_code));
    const merged = [...local, ...serverRows.filter((s) => !seen.has(s.movement_code))].sort((a, b) =>
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );
    return filterLocal(merged);
  } catch (err) {
    if (!isRouteUnavailableError(err)) throw err;
    return filterLocal(local);
  }
};

export const postInventoryMovementApi = async (payload) => {
  try {
    return await request('/api/retail/movements', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!isRouteUnavailableError(err)) throw err;
    return null;
  }
};

export const getPriceHistoryApi = async (productCode = '') => {
  try {
    const qs = productCode ? `?product_code=${encodeURIComponent(productCode)}` : '';
    return await request(`/api/retail/pricing/history${qs}`);
  } catch (err) {
    if (!isRouteUnavailableError(err)) throw err;
    try {
      const raw = localStorage.getItem(PRICE_HISTORY_CACHE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) return [];
      return productCode ? list.filter((i) => i.product_code === productCode) : list;
    } catch {
      return [];
    }
  }
};

export const bulkUpdateScopedPriceApi = async (payload, fallbackProducts = []) => {
  try {
    return await request('/api/retail/pricing/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!isRouteUnavailableError(err)) throw err;
    const res = await bulkUpdateWarehouseApi(
      {
        MaLoai: payload.scope_type === 'category' ? payload.scope_value : undefined,
        MaSPs: payload.scope_type === 'product' ? [payload.scope_value] : undefined,
        PriceMode: payload.price_mode,
        PriceValue: payload.price_value,
      },
      fallbackProducts
    );
    const hist = (fallbackProducts || []).map((sp) => {
      const oldP = Number(sp.GiaBan || 0);
      let newP = oldP;
      if (payload.price_mode === 'SET') newP = Number(payload.price_value);
      else if (payload.price_mode === 'PERCENT') newP = Math.round(oldP * (1 + Number(payload.price_value) / 100));
      else newP = Math.round(oldP + Number(payload.price_value));
      return {
        product_code: sp.MaSP,
        old_price: oldP,
        new_price: newP,
        change_reason: payload.change_reason || 'Cập nhật hàng loạt',
        scope_type: payload.scope_type,
        scope_value: payload.scope_value,
        changed_by: payload.changed_by || 'MANAGER',
        changed_at: new Date().toISOString(),
      };
    });
    recordLocalPriceHistory(hist);
    return res;
  }
};

export const getRetailChartsApi = async () => {
  try {
    return await request('/api/retail/reports/charts');
  } catch {
    return null;
  }
};

export const getLoyaltyLedgerApi = async (customerCode) => {
  try {
    return await request(`/api/retail/loyalty/${encodeURIComponent(customerCode)}/ledger`);
  } catch (err) {
    if (!isRouteUnavailableError(err)) throw err;
    try {
      const raw = localStorage.getItem(LOYALTY_LEDGER_CACHE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return {
        account: { customer_code: customerCode },
        transactions: Array.isArray(list) ? list.filter((t) => t.customer_code === customerCode) : [],
      };
    } catch {
      return { account: { customer_code: customerCode }, transactions: [] };
    }
  }
};

export const cancelRetailInvoiceApi = async (invoiceCode, reason = 'Hủy đơn hàng') => {
  try {
    return await request(`/api/retail/invoices/${encodeURIComponent(invoiceCode)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  } catch (err) {
    if (!isRouteUnavailableError(err)) throw err;
    const cached = getCachedEInvoiceMeta(invoiceCode) || {};
    cacheEInvoiceMeta({
      MaHD: invoiceCode,
      ...cached,
      status: 'cancelled',
      TrangThaiThanhToan: 'Đã hủy & Hoàn tiền',
      cancel_reason: reason,
    });
    if (cached.MaKH && (cached.DiemSuDung > 0 || cached.DiemCong > 0)) {
      if (cached.DiemSuDung > 0) {
        recordLocalLoyaltyTx({
          customer_code: cached.MaKH,
          invoice_code: invoiceCode,
          tx_type: 'REFUND',
          points_delta: Number(cached.DiemSuDung),
          vnd_equivalent: Number(cached.TienGiamTuDiem || 0),
          balance_after: Number(cached.DiemTruoc || 0),
          idempotency_key: `REFUND:${invoiceCode}`,
          note: `Hoàn điểm hủy đơn ${invoiceCode}`,
        });
      }
    }
    return {
      message: `Đã đánh dấu hủy hóa đơn ${invoiceCode} trên giao diện cục bộ (chờ đồng bộ máy chủ).`,
      invoice_code: invoiceCode,
      status: 'cancelled',
    };
  }
};