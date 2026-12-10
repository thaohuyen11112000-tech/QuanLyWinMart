const BASE_URL = 'https://quanlywinmart.onrender.com';

async function request(endpoint, options = {}) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      typeof data?.detail === 'string'
        ? data.detail
        : JSON.stringify(data?.detail || data || { status: res.status });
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

export const getSuppliersApi = () => request('/api/warehouse/suppliers');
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

export const getReportSummaryApi = () => request('/api/reports/summary');