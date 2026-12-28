export const INVENTORY_LEDGER_KEY = 'winmart_inventory_movements_v1';
export const INVENTORY_LEDGER_UPDATED_EVENT = 'winmart:inventory-ledger-updated';

export function loadMovementLedgerLocal() {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(INVENTORY_LEDGER_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMovementLedgerLocal(entries = []) {
  if (typeof window === 'undefined') return entries;
  try {
    window.localStorage.setItem(INVENTORY_LEDGER_KEY, JSON.stringify(entries.slice(0, 500)));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(INVENTORY_LEDGER_UPDATED_EVENT, { detail: entries }));
  return entries;
}
