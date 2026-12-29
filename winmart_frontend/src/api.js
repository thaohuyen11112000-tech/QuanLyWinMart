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

export const DEFAULT_DEMO_PASSWORD = 'WinMart@123';
const AUTH_LOCAL_STATE_KEY = 'winmart_auth_local_state_v1';
const USER_PREFS_PREFIX = 'winmart_user_prefs_v1_';
const DEMO_PASS_ACCOUNTS = new Set([
  'thu.ntm_cht',
  'thanh.hnt_ft',
  'an_nv01',
  'binh_nv02',
  'cuong_nv03',
  'dung_nv04',
  'dat_nv05',
]);

export const DEFAULT_USER_PREFERENCES = {
  language: 'vi-VN',
  date_format: 'DD/MM/YYYY',
  pos_scan_sound: true,
  compact_table: false,
  auto_lock_minutes: 15,
};

function readAuthLocalState() {
  try {
    const raw = localStorage.getItem(AUTH_LOCAL_STATE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      passwords: parsed.passwords || {},
      locked: parsed.locked || {},
      roles: parsed.roles || {},
      resetRequests: Array.isArray(parsed.resetRequests) ? parsed.resetRequests : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch {
    return { passwords: {}, locked: {}, roles: {}, resetRequests: [], auditLogs: [] };
  }
}

function writeAuthLocalState(state) {
  try {
    localStorage.setItem(AUTH_LOCAL_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

function pushLocalAuditLog(state, actorTenTK, actorName, targetTenTK, action, detail) {
  const entry = {
    id: Date.now() + Math.floor(Math.random() * 1000),
    actor_ten_tk: actorTenTK,
    actor_name: actorName || actorTenTK,
    target_ten_tk: targetTenTK,
    action,
    detail,
    created_at: new Date().toISOString(),
  };
  state.auditLogs = [entry, ...(state.auditLogs || [])].slice(0, 80);
}

export function getUserPreferencesLocal(tenTK) {
  const key = `${USER_PREFS_PREFIX}${String(tenTK || 'guest').trim().toLowerCase()}`;
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    return { ...DEFAULT_USER_PREFERENCES, ...(parsed || {}) };
  } catch {
    return { ...DEFAULT_USER_PREFERENCES };
  }
}

export function saveUserPreferencesLocal(tenTK, prefs) {
  const key = `${USER_PREFS_PREFIX}${String(tenTK || 'guest').trim().toLowerCase()}`;
  const clean = {
    language: prefs?.language === 'en-US' ? 'en-US' : 'vi-VN',
    date_format: prefs?.date_format === 'YYYY-MM-DD' ? 'YYYY-MM-DD' : 'DD/MM/YYYY',
    pos_scan_sound: prefs?.pos_scan_sound !== false,
    compact_table: Boolean(prefs?.compact_table),
    auto_lock_minutes: [0, 5, 15, 30, 60].includes(Number(prefs?.auto_lock_minutes))
      ? Number(prefs.auto_lock_minutes)
      : 15,
  };
  try {
    localStorage.setItem(key, JSON.stringify(clean));
  } catch {
    // ignore
  }
  return clean;
}

const THESIS_DEMO_USERS = {
  an_nv01: {
    MaNV: 'NV01',
    MaTK: 'TK01',
    TenTK: 'an_nv01',
    HoTen: 'Nguyễn Văn An',
    ChucVu: 'Cửa hàng trưởng',
    SDT: '0905111221',
    role: 'manager',
  },
  binh_nv02: {
    MaNV: 'NV02',
    MaTK: 'TK02',
    TenTK: 'binh_nv02',
    HoTen: 'Trần Thị Bình',
    ChucVu: 'Thu ngân',
    SDT: '0905111222',
    role: 'cashier',
  },
  cuong_nv03: {
    MaNV: 'NV03',
    MaTK: 'TK03',
    TenTK: 'cuong_nv03',
    HoTen: 'Lê Minh Cường',
    ChucVu: 'Nhân viên kho',
    SDT: '0905111223',
    role: 'warehouse',
  },
  dung_nv04: {
    MaNV: 'NV04',
    MaTK: 'TK04',
    TenTK: 'dung_nv04',
    HoTen: 'Phạm Thị Dung',
    ChucVu: 'Thu ngân',
    SDT: '0905111224',
    role: 'cashier',
  },
  dat_nv05: {
    MaNV: 'NV05',
    MaTK: 'TK05',
    TenTK: 'dat_nv05',
    HoTen: 'Hoàng Quốc Đạt',
    ChucVu: 'Nhân viên kho',
    SDT: '0905111225',
    role: 'warehouse',
  },
};

export const loginApi = async (TenTK, MatKhau = '') => {
  const cleanTenTK = String(TenTK || '').trim();
  const tkLower = cleanTenTK.toLowerCase();
  let res = null;
  try {
    res = await request('/api/login', {
      method: 'POST',
      body: JSON.stringify({ TenTK: cleanTenTK, MatKhau }),
    });
  } catch (err) {
    const demoProfile = THESIS_DEMO_USERS[tkLower];
    const msg = String(err?.message || '');
    const notSeededOnRemote =
      err?.status === 404 ||
      isRouteUnavailableError(err) ||
      /không tồn tại|chưa được cấu hình|kết nối/i.test(msg);
    if (!demoProfile || !notSeededOnRemote) {
      throw err;
    }
    const state = readAuthLocalState();
    if (state.locked[tkLower]) {
      throw new Error('Tài khoản hiện đang bị khóa. Vui lòng liên hệ Cửa hàng trưởng để mở khóa.');
    }
    const expectedPwd = Object.prototype.hasOwnProperty.call(state.passwords, tkLower)
      ? state.passwords[tkLower]
      : DEFAULT_DEMO_PASSWORD;
    if (!MatKhau) {
      throw new Error('Vui lòng nhập mật khẩu để đăng nhập.');
    }
    if (MatKhau !== expectedPwd) {
      throw new Error('Mật khẩu không chính xác. Vui lòng kiểm tra lại hoặc gửi yêu cầu cấp lại.');
    }
    const mergedPrefs = getUserPreferencesLocal(demoProfile.TenTK);
    pushLocalAuditLog(
      state,
      demoProfile.TenTK,
      demoProfile.HoTen,
      demoProfile.TenTK,
      'LOGIN',
      'Đăng nhập tài khoản mẫu WinMart thành công'
    );
    writeAuthLocalState(state);
    return {
      ...demoProfile,
      ChucVu: state.roles[tkLower] || demoProfile.ChucVu,
      is_active: true,
      has_password: true,
      must_change_password: false,
      preferences: mergedPrefs,
    };
  }

  if (res?.token) {
    setAuthToken(res.token);
    if (res.preferences) {
      saveUserPreferencesLocal(res.TenTK || cleanTenTK, res.preferences);
    }
    return res;
  }

  // Fallback khi backend online đang chạy bản /api/login cũ chưa trả JWT/token
  const state = readAuthLocalState();
  const tkKey = String(res?.TenTK || cleanTenTK).toLowerCase();
  if (state.locked[tkKey]) {
    throw new Error('Tài khoản hiện đang bị khóa. Vui lòng liên hệ Cửa hàng trưởng để mở khóa.');
  }
  const hasCustomPwd = Object.prototype.hasOwnProperty.call(state.passwords, tkKey);
  const expectedPwd = hasCustomPwd
    ? state.passwords[tkKey]
    : DEMO_PASS_ACCOUNTS.has(tkKey)
    ? DEFAULT_DEMO_PASSWORD
    : '';

  if (expectedPwd) {
    if (!MatKhau) {
      throw new Error('Vui lòng nhập mật khẩu để đăng nhập.');
    }
    if (MatKhau !== expectedPwd) {
      throw new Error('Mật khẩu không chính xác. Vui lòng kiểm tra lại hoặc gửi yêu cầu cấp lại.');
    }
  } else if (MatKhau) {
    throw new Error('Tài khoản cũ chưa đặt mật khẩu. Hãy để trống mật khẩu để đăng nhập lần đầu rồi cài mật khẩu mới.');
  }

  const overriddenRole = state.roles[tkKey];
  const mergedPrefs = getUserPreferencesLocal(res?.TenTK || cleanTenTK);
  pushLocalAuditLog(state, res?.TenTK || cleanTenTK, res?.HoTen || cleanTenTK, res?.TenTK || cleanTenTK, 'LOGIN', 'Đăng nhập hệ thống thành công');
  writeAuthLocalState(state);

  return {
    ...res,
    ChucVu: overriddenRole || res?.ChucVu,
    is_active: true,
    has_password: Boolean(expectedPwd),
    must_change_password: !expectedPwd,
    preferences: mergedPrefs,
  };
};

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
export const updateCategoryConfigApi = async (maLoai, payload) => {
  try {
    return await request(`/api/warehouse/categories/${encodeURIComponent(maLoai)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!isRouteUnavailableError(err)) throw err;
    return { MaLoai: maLoai, ...payload, _localOnly: true };
  }
};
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

export const getAuthMeApi = async (fallbackUser = null) => {
  const token = getAuthToken();
  if (token) {
    try {
      const me = await request('/api/auth/me');
      if (me?.preferences) {
        saveUserPreferencesLocal(me.TenTK, me.preferences);
      }
      return me;
    } catch (err) {
      if (!isRouteUnavailableError(err) && err?.status !== 401) throw err;
    }
  }
  const tenTK = String(fallbackUser?.TenTK || '').trim();
  const state = readAuthLocalState();
  const tkKey = tenTK.toLowerCase();
  return {
    ...fallbackUser,
    is_active: !state.locked[tkKey],
    has_password: Object.prototype.hasOwnProperty.call(state.passwords, tkKey) || DEMO_PASS_ACCOUNTS.has(tkKey),
    preferences: getUserPreferencesLocal(tenTK),
  };
};

export const changePasswordApi = async (payload, currentUser = null) => {
  const token = getAuthToken();
  if (token) {
    try {
      return await request('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (!isRouteUnavailableError(err)) throw err;
    }
  }
  const tenTK = String(currentUser?.TenTK || '').trim();
  const tkKey = tenTK.toLowerCase();
  const state = readAuthLocalState();
  const hasCustom = Object.prototype.hasOwnProperty.call(state.passwords, tkKey);
  const currentExpected = hasCustom
    ? state.passwords[tkKey]
    : DEMO_PASS_ACCOUNTS.has(tkKey)
    ? DEFAULT_DEMO_PASSWORD
    : '';
  if (currentExpected && payload.current_password !== currentExpected) {
    throw new Error('Mật khẩu hiện tại không đúng.');
  }
  if (payload.confirm_password !== undefined && payload.new_password !== payload.confirm_password) {
    throw new Error('Mật khẩu xác nhận không trùng khớp.');
  }
  if (!payload.new_password || payload.new_password.length < 6 || !/[A-Za-z]/.test(payload.new_password) || !/\d/.test(payload.new_password)) {
    throw new Error('Mật khẩu mới phải dài ít nhất 6 ký tự, gồm cả chữ và số.');
  }
  state.passwords[tkKey] = payload.new_password;
  pushLocalAuditLog(state, tenTK, currentUser?.HoTen, tenTK, 'CHANGE_PASSWORD', 'Người dùng tự thay đổi mật khẩu cá nhân');
  writeAuthLocalState(state);
  return { message: 'Đổi mật khẩu thành công!', has_password: true, must_change_password: false };
};

export const getAuthPreferencesApi = async (tenTK) => {
  const token = getAuthToken();
  if (token) {
    try {
      const prefs = await request('/api/auth/preferences');
      return saveUserPreferencesLocal(tenTK, prefs);
    } catch (err) {
      if (!isRouteUnavailableError(err) && err?.status !== 401) throw err;
    }
  }
  return getUserPreferencesLocal(tenTK);
};

export const saveAuthPreferencesApi = async (tenTK, prefs, currentUser = null) => {
  const savedLocal = saveUserPreferencesLocal(tenTK, prefs);
  const token = getAuthToken();
  if (token) {
    try {
      const res = await request('/api/auth/preferences', {
        method: 'PUT',
        body: JSON.stringify(savedLocal),
      });
      return saveUserPreferencesLocal(tenTK, res);
    } catch (err) {
      if (!isRouteUnavailableError(err) && err?.status !== 401) throw err;
    }
  }
  const state = readAuthLocalState();
  pushLocalAuditLog(
    state,
    tenTK,
    currentUser?.HoTen,
    tenTK,
    'PREFERENCES_UPDATE',
    `Cập nhật tùy chỉnh cá nhân (ngôn ngữ=${savedLocal.language}, thu gọn=${savedLocal.compact_table}, khóa=${savedLocal.auto_lock_minutes}p)`
  );
  writeAuthLocalState(state);
  return savedLocal;
};

export const forgotPasswordApi = async (TenTK, reason = '') => {
  try {
    return await request('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ TenTK: String(TenTK || '').trim(), reason }),
    });
  } catch (err) {
    if (!isRouteUnavailableError(err)) throw err;
    const target = String(TenTK || '').trim();
    if (!target) throw new Error('Vui lòng nhập tên tài khoản cần cấp lại mật khẩu.');
    const state = readAuthLocalState();
    state.resetRequests = [
      {
        id: Date.now(),
        ten_tk: target,
        reason: reason || 'Quên mật khẩu, đề nghị cấp lại',
        status: 'PENDING',
        created_at: new Date().toISOString(),
      },
      ...(state.resetRequests || []),
    ].slice(0, 30);
    pushLocalAuditLog(state, target, target, target, 'FORGOT_PASSWORD_REQUEST', reason || 'Yêu cầu cấp lại mật khẩu');
    writeAuthLocalState(state);
    return {
      message: 'Nếu tài khoản tồn tại trong hệ thống, yêu cầu cấp lại mật khẩu đã được chuyển tới Cửa hàng trưởng để xác nhận.',
    };
  }
};

export const getAdminAccountsApi = async () => {
  const token = getAuthToken();
  if (token) {
    try {
      return await request('/api/auth/admin/accounts');
    } catch (err) {
      if (!isRouteUnavailableError(err)) throw err;
    }
  }
  const staff = await getStaffApi().catch(() => []);
  const state = readAuthLocalState();
  return (Array.isArray(staff) ? staff : [])
    .filter((nv) => nv?.TenTK || nv?.tentk)
    .map((nv) => {
      const tenTK = String(nv.TenTK || nv.tentk || '').trim();
      const tkKey = tenTK.toLowerCase();
      const pending = (state.resetRequests || []).find((r) => r.ten_tk.toLowerCase() === tkKey && r.status === 'PENDING');
      return {
        MaNV: nv.MaNV || nv.manv || '',
        HoTen: nv.HoTen || nv.hoten || '',
        ChucVu: state.roles[tkKey] || nv.ChucVu || nv.chucvu || '',
        SDT: nv.SDT || nv.sdt || '',
        MaTK: nv.MaTK || nv.matk || '',
        TenTK: tenTK,
        HopDongLaoDong: nv.HopDongLaoDong || nv.hopdonglaodong || '',
        is_active: !state.locked[tkKey],
        has_password: Object.prototype.hasOwnProperty.call(state.passwords, tkKey) || DEMO_PASS_ACCOUNTS.has(tkKey),
        pending_reset: pending || null,
      };
    });
};

export const adminResetPasswordApi = async (ten_tk, new_password, actorUser = null) => {
  const token = getAuthToken();
  if (token) {
    try {
      return await request('/api/auth/admin/reset-password', {
        method: 'POST',
        body: JSON.stringify({ ten_tk, new_password }),
      });
    } catch (err) {
      if (!isRouteUnavailableError(err)) throw err;
    }
  }
  if (!new_password || new_password.length < 6 || !/[A-Za-z]/.test(new_password) || !/\d/.test(new_password)) {
    throw new Error('Mật khẩu mới phải dài ít nhất 6 ký tự, gồm cả chữ và số.');
  }
  const state = readAuthLocalState();
  const tkKey = String(ten_tk || '').trim().toLowerCase();
  state.passwords[tkKey] = new_password;
  state.resetRequests = (state.resetRequests || []).map((r) =>
    r.ten_tk.toLowerCase() === tkKey ? { ...r, status: 'RESOLVED' } : r
  );
  pushLocalAuditLog(state, actorUser?.TenTK || 'MANAGER', actorUser?.HoTen, ten_tk, 'ADMIN_RESET_PASSWORD', `Cửa hàng trưởng cấp/đặt lại mật khẩu mới cho ${ten_tk}`);
  writeAuthLocalState(state);
  return { message: `Đã đặt lại mật khẩu cho tài khoản ${ten_tk}.` };
};

export const adminToggleAccountStatusApi = async (ten_tk, is_active, actorUser = null) => {
  const token = getAuthToken();
  if (token) {
    try {
      return await request('/api/auth/admin/status', {
        method: 'POST',
        body: JSON.stringify({ ten_tk, is_active }),
      });
    } catch (err) {
      if (!isRouteUnavailableError(err)) throw err;
    }
  }
  const state = readAuthLocalState();
  const tkKey = String(ten_tk || '').trim().toLowerCase();
  if (actorUser?.TenTK && actorUser.TenTK.toLowerCase() === tkKey && !is_active) {
    throw new Error('Không thể tự khóa tài khoản đang đăng nhập.');
  }
  state.locked[tkKey] = !is_active;
  pushLocalAuditLog(state, actorUser?.TenTK || 'MANAGER', actorUser?.HoTen, ten_tk, 'ADMIN_TOGGLE_STATUS', `${is_active ? 'Mở khóa' : 'Tạm khóa'} tài khoản ${ten_tk}`);
  writeAuthLocalState(state);
  return { message: `Đã ${is_active ? 'kích hoạt lại' : 'tạm khóa'} tài khoản ${ten_tk}.`, is_active };
};

export const adminChangeAccountRoleApi = async (ten_tk, chuc_vu, actorUser = null) => {
  const token = getAuthToken();
  if (token) {
    try {
      return await request('/api/auth/admin/role', {
        method: 'POST',
        body: JSON.stringify({ ten_tk, chuc_vu }),
      });
    } catch (err) {
      if (!isRouteUnavailableError(err)) throw err;
    }
  }
  const state = readAuthLocalState();
  const tkKey = String(ten_tk || '').trim().toLowerCase();
  state.roles[tkKey] = chuc_vu;
  pushLocalAuditLog(state, actorUser?.TenTK || 'MANAGER', actorUser?.HoTen, ten_tk, 'ADMIN_CHANGE_ROLE', `Đổi chức vụ ${ten_tk} -> ${chuc_vu}`);
  writeAuthLocalState(state);
  return { message: `Đã cập nhật chức vụ cho ${ten_tk} thành ${chuc_vu}.`, ChucVu: chuc_vu };
};

export const getAccountAuditLogsApi = async () => {
  const token = getAuthToken();
  if (token) {
    try {
      return await request('/api/auth/admin/audit-logs');
    } catch (err) {
      if (!isRouteUnavailableError(err)) throw err;
    }
  }
  return readAuthLocalState().auditLogs || [];
};