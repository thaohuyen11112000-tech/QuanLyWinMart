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
    throw new Error(errMsg);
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