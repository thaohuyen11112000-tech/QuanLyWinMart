const BASE_URL = 'https://quanlywinmart.onrender.com';

async function request(endpoint, options = {}) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Lỗi HTTP ${res.status}`);
  return data;
}

export const loginApi = (TenTK) =>
  request('/api/login', { method: 'POST', body: JSON.stringify({ TenTK }) });

export const getPosProductsApi = () => request('/api/pos/products');

export const getCustomerByPhoneApi = (sdt) =>
  request(`/api/pos/customers/${encodeURIComponent(sdt)}`);

export const checkoutApi = (payload) =>
  request('/api/pos/checkout', { method: 'POST', body: JSON.stringify(payload) });

export const getWarehouseProductsApi = () => request('/api/warehouse/products');

export const importWarehouseApi = (payload) =>
  request('/api/warehouse/import', { method: 'POST', body: JSON.stringify(payload) });

export const disposeWarehouseApi = (payload) =>
  request('/api/warehouse/dispose', { method: 'POST', body: JSON.stringify(payload) });

export const getReportSummaryApi = () => request('/api/reports/summary');
