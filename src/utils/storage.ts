import {
  AppSyncState,
  AuthSession,
  BillingAutomationConfig,
  BusinessLine,
  Client,
  ClientServiceRequest,
  Collector,
  CollectorSettlement,
  CollectionRecord,
  Complaint,
  ComplaintStatus,
  EditRequest,
  ExpenseRecord,
  InventoryCategory,
  InventoryItem,
  InventoryLog,
  MikrotikConfig,
  MonthlySnapshot,
  NoticeTarget,
  OnlinePaymentRequest,
  PortalNotice,
  PortalPasswords,
  RouterConfig,
  UserRole,
  WebsitePackageItem,
  WebsitePosterItem,
  WebsiteSettings,
  WhatsAppConfig,
} from '../types/isp';
import {
  compareMonths,
  formatSerialToMonth,
  getCalendarCurrentMonthBn,
  getDhakaDateStr,
  getExpectedBillingMonthBn,
  getNextMonthName,
  parseMonthToSerial,
  toBanglaDigits,
} from './months';

const WIFI_STORAGE_KEYS = {
  CLIENTS: 'scn_isp_clients_v2',
  COLLECTIONS: 'scn_isp_collections_v2',
  EDIT_REQUESTS: 'scn_isp_edit_requests_v2',
  CURRENT_MONTH: 'scn_isp_current_month',
  AREAS: 'scn_isp_areas_v1',
  SUB_AREAS: 'scn_isp_subareas_v1',
  EXPENSES: 'scn_isp_expenses_v1',
  SETTLEMENTS: 'scn_isp_settlements_v1',
  SNAPSHOTS: 'scn_isp_snapshots_v1',
};

const DISH_STORAGE_KEYS = {
  CLIENTS: 'scn_dish_clients_v1',
  COLLECTIONS: 'scn_dish_collections_v1',
  EDIT_REQUESTS: 'scn_dish_edit_requests_v1',
  CURRENT_MONTH: 'scn_dish_current_month',
  AREAS: 'scn_dish_areas_v1',
  SUB_AREAS: 'scn_dish_subareas_v1',
  EXPENSES: 'scn_dish_expenses_v1',
  SETTLEMENTS: 'scn_dish_settlements_v1',
  SNAPSHOTS: 'scn_dish_snapshots_v1',
};

const SHARED_STORAGE_KEYS = {
  COMPLAINTS: 'scn_isp_complaints_v1',
  PASSWORDS: 'scn_isp_portal_passwords_v1',
  COLLECTORS: 'scn_isp_collectors_v2',
  WHATSAPP_CONFIG: 'scn_whatsapp_config_v1',
  WEBSITE_SETTINGS: 'scn_isp_website_settings_v1',
  NOTICES: 'scn_isp_notices_v1',
  INVENTORY: 'scn_isp_inventory_v1',
  INVENTORY_LOGS: 'scn_isp_inventory_logs_v1',
  MIKROTIK_CONFIG: 'scn_isp_mikrotik_config_v1',
  DUE_REMINDED: 'scn_isp_due_reminded_v1',
  AUTH_SESSION: 'scn_auth_session_v1',
  GAS_URL: 'scn_isp_gas_script_url',
  DELETED_IDS: 'scn_isp_deleted_ids_v1',
  ONLINE_PAYMENT_REQUESTS: 'scn_isp_online_payment_requests_v1',
  SERVICE_REQUESTS: 'scn_isp_service_requests_v1',
  BILLING_AUTOMATION_CONFIG: 'scn_isp_billing_automation_v1',
  LAST_BACKUP_AT: 'scn_isp_last_backup_at_v1',
};

type DeletedCategoryKey =
  | 'clients'
  | 'collections'
  | 'expenses'
  | 'settlements'
  | 'notices'
  | 'inventory'
  | 'collectors'
  | 'wifiAreas'
  | 'dishAreas'
  | 'onlinePaymentRequests'
  | 'serviceRequests';

export type DeletedIdsStore = Partial<Record<DeletedCategoryKey, string[]>>;

export function getDeletedIds(): DeletedIdsStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.DELETED_IDS);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as DeletedIdsStore;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDeletedIds(next: DeletedIdsStore): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SHARED_STORAGE_KEYS.DELETED_IDS, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function recordDeletedId(category: DeletedCategoryKey, id: string): void {
  const cleanId = String(id || '').trim();
  if (!cleanId) return;
  const current = getDeletedIds();
  const list = Array.isArray(current[category]) ? current[category] : [];
  if (!list.some((item) => item.trim().toLowerCase() === cleanId.toLowerCase())) {
    const updated = [...list, cleanId].slice(-300);
    saveDeletedIds({ ...current, [category]: updated });
  }
}

export function clearDeletedClientIds(ids: string[]): void {
  if (!ids.length) return;
  const current = getDeletedIds();
  if (!Array.isArray(current.clients) || current.clients.length === 0) return;
  const idSet = new Set(ids);
  const remaining = current.clients.filter((id) => !idSet.has(id));
  if (remaining.length !== current.clients.length) {
    saveDeletedIds({ ...current, clients: remaining });
  }
}

export function clearDeletedAreaName(areaName: string, business: BusinessLine = 'wifi'): void {
  const clean = areaName.trim().toLowerCase();
  if (!clean) return;
  const category: DeletedCategoryKey = business === 'dish' ? 'dishAreas' : 'wifiAreas';
  const current = getDeletedIds();
  const list = Array.isArray(current[category]) ? current[category] : [];
  const remaining = list.filter((item) => item.trim().toLowerCase() !== clean);
  if (remaining.length !== list.length) {
    saveDeletedIds({ ...current, [category]: remaining });
  }
}

export const SYNC_META_KEYS = {
  PENDING_PUSH: 'scn_pending_local_sync_v1',
  LAST_MUTATION_AT: 'scn_last_local_mutation_at_v1',
};

let suppressMutationTracking = false;

export function markLocalMutation(): number {
  if (suppressMutationTracking || typeof window === 'undefined') return 0;
  const now = Date.now();
  try {
    localStorage.setItem(SYNC_META_KEYS.PENDING_PUSH, '1');
    localStorage.setItem(SYNC_META_KEYS.LAST_MUTATION_AT, String(now));
  } catch {
    // ignore storage quota errors
  }
  return now;
}

export function hasPendingLocalMutation(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(SYNC_META_KEYS.PENDING_PUSH) === '1';
  } catch {
    return false;
  }
}

export function getLastLocalMutationAt(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(SYNC_META_KEYS.LAST_MUTATION_AT);
    return raw ? Number(raw) || 0 : 0;
  } catch {
    return 0;
  }
}

export function clearPendingLocalMutation(atMs?: number): void {
  if (typeof window === 'undefined') return;
  try {
    if (atMs && getLastLocalMutationAt() > atMs) {
      // A newer local mutation occurred while the push was in flight; keep dirty flag set
      return;
    }
    localStorage.removeItem(SYNC_META_KEYS.PENDING_PUSH);
  } catch {
    // ignore
  }
}

export const DEFAULT_PORTAL_PASSWORDS: PortalPasswords = {
  admin: 'admin123',
  collector_1: '1234',
  collector_2: '5678',
  technician: 'tech123',
  clientDefault: 'client123',
};

export const WIFI_PACKAGES = [
  { name: '20 Mbps', fee: 500 },
  { name: '50 Mbps', fee: 700 },
  { name: '80 Mbps', fee: 800 },
  { name: '100 Mbps', fee: 1000 },
] as const;

export const DISH_PACKAGES = [
  { name: 'ডিশ ক্যাবল টিভি (৳২০০/মাস)', fee: 200 },
] as const;

export const INITIAL_COLLECTORS: Collector[] = [
  {
    id: 'C1',
    name: 'Sidul Barua',
    phone: '01819-876543',
    pin: '1234',
    avatar: '',
    areaAssigned: 'শিলক বাজার ও কলেজ রোড',
  },
  {
    id: 'C2',
    name: 'Jabed Hossain',
    phone: '01815528967',
    pin: '5678',
    avatar: '',
    areaAssigned: 'দক্ষিণ শিলক ও পাহাড়তলী',
  },
];

export const DEFAULT_WHATSAPP_CONFIG: WhatsAppConfig = {
  businessNumber: '01815528967',
  autoSendOnPayment: true,
  includeQrNotice: true,
};

export const INITIAL_CLIENTS: Client[] = [];

export const INITIAL_COLLECTIONS: CollectionRecord[] = [];

export const INITIAL_EDIT_REQUESTS: EditRequest[] = [];

// ============== DISH (CABLE TV) SEPARATE LEDGER ==============
export const INITIAL_DISH_CLIENTS: Client[] = [];

export const INITIAL_DISH_COLLECTIONS: CollectionRecord[] = [];

export const INITIAL_DISH_EDIT_REQUESTS: EditRequest[] = [];

// ============== INITIAL COMPLAINTS ==============
export const INITIAL_COMPLAINTS: Complaint[] = [];

const CLEAN_SLATE_KEY = 'scn_clean_slate_v3';

const ROUTER_PPPOE_SYNC_V1_KEY = 'scn_router_pppoe_sync_v1';

const INITIAL_DUES_CLEARED_V1_KEY = 'scn_initial_dues_cleared_v1';

const BOX_NO_SUBAREA_SYNC_V1_KEY = 'scn_box_no_subarea_sync_v1';

export function ensureBoxNoSyncWithSubAreaOnce(): boolean {
  try {
    if (localStorage.getItem(BOX_NO_SUBAREA_SYNC_V1_KEY) === '1') return false;
    let changedAny = false;
    const now = Date.now();
    (['wifi', 'dish'] as BusinessLine[]).forEach((line) => {
      const list = getClients(line);
      if (!list.length) return;
      let lineChanged = false;
      const updated = list.map((c) => {
        const nextBox = (c.subArea || '').trim();
        if ((c.boxNo || '') !== nextBox) {
          lineChanged = true;
          return {
            ...c,
            boxNo: nextBox,
            updatedAt: now,
          };
        }
        return c;
      });
      if (lineChanged) {
        saveClients(updated, line);
        changedAny = true;
      }
    });
    localStorage.setItem(BOX_NO_SUBAREA_SYNC_V1_KEY, '1');
    return changedAny;
  } catch (e) {
    console.error('Box No / Sub-area sync migration error:', e);
    return false;
  }
}

export function ensureRouterPppoeCredentialsOnce(): void {
  try {
    if (localStorage.getItem(ROUTER_PPPOE_SYNC_V1_KEY)) return;
    const raw = localStorage.getItem(WIFI_STORAGE_KEYS.CLIENTS);
    if (raw) {
      const list: Client[] = JSON.parse(raw);
      let changed = false;
      const updated = list.map((c) => {
        const pppoe = (c.pppoeUsername || '').trim();
        if (!pppoe) return c;
        const r = c.router || {
          ip: '192.168.0.1',
          username: pppoe,
          password: pppoe,
          wifiSsid: '',
          model: 'General Router',
        };
        const curUser = (r.username || '').trim();
        const curPass = (r.password || '').trim();
        const nextUser = !curUser || curUser === 'admin' ? pppoe : curUser;
        const nextPass = !curPass || curPass === 'admin@scn2026' || curPass === 'admin' ? pppoe : curPass;
        if (nextUser !== r.username || nextPass !== r.password) {
          changed = true;
          return {
            ...c,
            router: {
              ...r,
              username: nextUser,
              password: nextPass,
            },
          };
        }
        return c;
      });
      if (changed) {
        localStorage.setItem(WIFI_STORAGE_KEYS.CLIENTS, JSON.stringify(updated));
      }
    }
    localStorage.setItem(ROUTER_PPPOE_SYNC_V1_KEY, '1');
  } catch (e) {
    console.error('Router PPPoE credential migration error:', e);
  }
}

export function ensureCleanSlateOnce(): void {
  try {
    if (!localStorage.getItem(CLEAN_SLATE_KEY)) {
      if (localStorage.getItem(WIFI_STORAGE_KEYS.CLIENTS) === null) localStorage.setItem(WIFI_STORAGE_KEYS.CLIENTS, '[]');
      if (localStorage.getItem(WIFI_STORAGE_KEYS.COLLECTIONS) === null) localStorage.setItem(WIFI_STORAGE_KEYS.COLLECTIONS, '[]');
      if (localStorage.getItem(WIFI_STORAGE_KEYS.EDIT_REQUESTS) === null) localStorage.setItem(WIFI_STORAGE_KEYS.EDIT_REQUESTS, '[]');
      if (localStorage.getItem(DISH_STORAGE_KEYS.CLIENTS) === null) localStorage.setItem(DISH_STORAGE_KEYS.CLIENTS, '[]');
      if (localStorage.getItem(DISH_STORAGE_KEYS.COLLECTIONS) === null) localStorage.setItem(DISH_STORAGE_KEYS.COLLECTIONS, '[]');
      if (localStorage.getItem(DISH_STORAGE_KEYS.EDIT_REQUESTS) === null) localStorage.setItem(DISH_STORAGE_KEYS.EDIT_REQUESTS, '[]');
      if (localStorage.getItem(SHARED_STORAGE_KEYS.COMPLAINTS) === null) localStorage.setItem(SHARED_STORAGE_KEYS.COMPLAINTS, '[]');
      localStorage.setItem(CLEAN_SLATE_KEY, '1');
    }
    ensureRouterPppoeCredentialsOnce();
    ensureBoxNoSyncWithSubAreaOnce();
  } catch (e) {
    console.error('Clean slate migration error:', e);
  }
}

function getKeys(business: BusinessLine) {
  return business === 'dish' ? DISH_STORAGE_KEYS : WIFI_STORAGE_KEYS;
}

// ============== CLIENTS ==============
export function getClients(business: BusinessLine = 'wifi'): Client[] {
  const keys = getKeys(business);
  const defaults = business === 'dish' ? INITIAL_DISH_CLIENTS : INITIAL_CLIENTS;
  try {
    const raw = localStorage.getItem(keys.CLIENTS);
    if (!raw) {
      localStorage.setItem(keys.CLIENTS, JSON.stringify(defaults));
      return defaults;
    }
    return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to parse clients from storage', e);
    return defaults;
  }
}

export function saveClients(clients: Client[], business: BusinessLine = 'wifi'): void {
  const keys = getKeys(business);
  localStorage.setItem(keys.CLIENTS, JSON.stringify(clients));
  if (!suppressMutationTracking && clients.length > 0) {
    clearDeletedClientIds(clients.map((c) => c.id));
  }
  markLocalMutation();
}

export function generateNextClientId(
  clientList: Client[],
  business: BusinessLine = 'wifi'
): string {
  const prefix = business === 'dish' ? 'DISH' : 'SCN';
  const existingIds = new Set(clientList.map((c) => String(c.id || '').trim().toUpperCase()));
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  clientList.forEach((c) => {
    const m = String(c.id || '').trim().match(regex);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  });
  let candidateNum = Math.max(maxNum + 1, clientList.length + 1);
  let candidateId = `${prefix}-${String(candidateNum).padStart(4, '0')}`;
  while (existingIds.has(candidateId.toUpperCase())) {
    candidateNum++;
    candidateId = `${prefix}-${String(candidateNum).padStart(4, '0')}`;
  }
  return candidateId;
}

export function deleteClientById(clientId: string, business: BusinessLine = 'wifi'): Client[] {
  const list = getClients(business);
  const remaining = list.filter((c) => c.id !== clientId);
  recordDeletedId('clients', clientId);
  const resequenced = resequenceClientsByArea(remaining, getAreas(business));
  saveClients(resequenced, business);
  return resequenced;
}

export function clearAllClients(business: BusinessLine = 'wifi'): void {
  saveClients([], business);
}

// ============== COLLECTIONS ==============
export function getCollections(business: BusinessLine = 'wifi'): CollectionRecord[] {
  const keys = getKeys(business);
  const defaults = business === 'dish' ? INITIAL_DISH_COLLECTIONS : INITIAL_COLLECTIONS;
  try {
    const raw = localStorage.getItem(keys.COLLECTIONS);
    if (!raw) {
      localStorage.setItem(keys.COLLECTIONS, JSON.stringify(defaults));
      return defaults;
    }
    return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to parse collections from storage', e);
    return defaults;
  }
}

export function saveCollections(collections: CollectionRecord[], business: BusinessLine = 'wifi'): void {
  const keys = getKeys(business);
  localStorage.setItem(keys.COLLECTIONS, JSON.stringify(collections));
  markLocalMutation();
}

// ============== EDIT REQUESTS ==============
export function getEditRequests(business: BusinessLine = 'wifi'): EditRequest[] {
  const keys = getKeys(business);
  const defaults = business === 'dish' ? INITIAL_DISH_EDIT_REQUESTS : INITIAL_EDIT_REQUESTS;
  try {
    const raw = localStorage.getItem(keys.EDIT_REQUESTS);
    if (!raw) {
      localStorage.setItem(keys.EDIT_REQUESTS, JSON.stringify(defaults));
      return defaults;
    }
    return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to parse edit requests from storage', e);
    return defaults;
  }
}

export function saveEditRequests(requests: EditRequest[], business: BusinessLine = 'wifi'): void {
  const keys = getKeys(business);
  localStorage.setItem(keys.EDIT_REQUESTS, JSON.stringify(requests));
  markLocalMutation();
}

// ============== CURRENT MONTH ==============
export function getCurrentMonth(business: BusinessLine = 'wifi'): string {
  const expectedMonth = getExpectedBillingMonthBn(business);
  const stored = localStorage.getItem(getKeys(business).CURRENT_MONTH);
  if (stored && stored.trim()) {
    const cmp = compareMonths(stored, expectedMonth);
    if (cmp !== null && cmp > 0) {
      // Never allow an unstarted future billing month to stay selected
      localStorage.setItem(getKeys(business).CURRENT_MONTH, expectedMonth);
      return expectedMonth;
    }
    return stored;
  }
  return expectedMonth;
}

export function setCurrentMonth(month: string, business: BusinessLine = 'wifi'): void {
  const keys = getKeys(business);
  localStorage.setItem(keys.CURRENT_MONTH, month);
  markLocalMutation();
}

export function getClientDiscountAmount(client: Client): number {
  const raw = Math.max(0, Number(client.monthlyDiscount || 0));
  const fee = Math.max(0, Number(client.monthlyFee || 0));
  return Math.min(raw, fee);
}

export function getEffectiveMonthlyBill(client: Client): number {
  if (client.status !== 'active') return 0;
  return Math.max(0, Number(client.monthlyFee || 0) - getClientDiscountAmount(client));
}

export function isClientCoveredByPaidUntil(client: Client, month: string): boolean {
  if (!client.paidUntilMonth) return false;
  const cmp = compareMonths(month, client.paidUntilMonth);
  return cmp !== null && cmp <= 0;
}

export function getEffectiveMonthlyBillForMonth(client: Client, month: string): number {
  const coveredByUntil = isClientCoveredByPaidUntil(client, month);
  let base =
    coveredByUntil && (client.paidThisMonth || 0) === 0
      ? 0
      : getEffectiveMonthlyBill(client);
  if (client.billingExemptMonth === month) {
    const exemptAmt =
      typeof client.billingExemptAmount === 'number'
        ? Math.max(0, client.billingExemptAmount)
        : base;
    base = Math.max(0, base - exemptAmt);
  }
  return base;
}

export function getClientTotalDue(client: Client, month?: string): number {
  const activeMonth = month || getCurrentMonth(client.businessLine || 'wifi');
  const effectiveMonthly = getEffectiveMonthlyBillForMonth(client, activeMonth);
  const totalOwed = (client.previousDue || 0) + effectiveMonthly;
  const totalCredits = (client.paidThisMonth || 0) + Math.max(0, client.advanceBalance || 0);
  return Math.max(0, totalOwed - totalCredits);
}

export function getClientAdvanceBalance(client: Client, month?: string): number {
  const activeMonth = month || getCurrentMonth(client.businessLine || 'wifi');
  const priorAdv = Math.max(0, client.advanceBalance || 0);
  const paidUntilComp = client.paidUntilMonth
    ? compareMonths(client.paidUntilMonth, activeMonth)
    : null;
  if (paidUntilComp !== null && paidUntilComp > 0) {
    return priorAdv;
  }
  const effectiveMonthly = getEffectiveMonthlyBillForMonth(client, activeMonth);
  const totalOwed = (client.previousDue || 0) + effectiveMonthly;
  const totalCredits = (client.paidThisMonth || 0) + priorAdv;
  return Math.max(0, totalCredits - totalOwed);
}

export function getClientDueMonthsCount(client: Client, month?: string): number {
  const totalDue = getClientTotalDue(client, month);
  if (totalDue <= 0) return 0;
  const discount = getClientDiscountAmount(client);
  const rawRate = Math.max(0, Number(client.monthlyFee || 0) - discount);
  const monthlyRate = rawRate > 0 ? rawRate : client.businessLine === 'dish' ? 200 : 500;
  if (totalDue >= monthlyRate * 2) {
    return Math.max(2, Math.floor(totalDue / monthlyRate));
  }
  return 1;
}

export function isClientTwoOrMoreMonthsDue(client: Client, month?: string): boolean {
  return getClientDueMonthsCount(client, month) >= 2;
}

export function clearClientDuesForMonth(clientList: Client[], month: string): Client[] {
  return clientList.map((client) => {
    const coveredByUntil = isClientCoveredByPaidUntil(client, month);
    const baseEffective =
      coveredByUntil && (client.paidThisMonth || 0) === 0
        ? 0
        : getEffectiveMonthlyBill(client);
    const unpaidCurrent = Math.max(
      0,
      baseEffective - (client.paidThisMonth || 0) - Math.max(0, client.advanceBalance || 0)
    );
    return {
      ...client,
      previousDue: 0,
      ...(unpaidCurrent > 0
        ? {
            billingExemptMonth: month,
            billingExemptAmount: unpaidCurrent,
          }
        : {
            billingExemptMonth: client.billingExemptMonth === month ? undefined : client.billingExemptMonth,
            billingExemptAmount: client.billingExemptMonth === month ? undefined : client.billingExemptAmount,
          }),
    };
  });
}

export function clearAllDuesForBusinessLine(business: BusinessLine = 'wifi'): Client[] {
  const month = getCurrentMonth(business);
  const updated = clearClientDuesForMonth(getClients(business), month);
  saveClients(updated, business);
  return updated;
}

export function ensureInitialDuesClearedOnce(): boolean {
  try {
    if (localStorage.getItem(INITIAL_DUES_CLEARED_V1_KEY) === '1') return false;
    const hasExistingCollections =
      getCollections('wifi').length > 0 || getCollections('dish').length > 0;
    if (hasExistingCollections) {
      localStorage.setItem(INITIAL_DUES_CLEARED_V1_KEY, '1');
      return false;
    }
    (['wifi', 'dish'] as BusinessLine[]).forEach((line) => {
      const existing = getClients(line);
      if (existing.length > 0) {
        const month = getCurrentMonth(line);
        saveClients(clearClientDuesForMonth(existing, month), line);
      }
    });
    localStorage.setItem(INITIAL_DUES_CLEARED_V1_KEY, '1');
    return true;
  } catch (e) {
    console.error('Initial due clear migration error:', e);
    return false;
  }
}

export function updateClientDiscount(
  clientId: string,
  discount: number,
  discountNote?: string,
  business: BusinessLine = 'wifi'
): { clients: Client[]; updatedClient?: Client } {
  const list = getClients(business);
  let updatedClient: Client | undefined;
  const updatedList = list.map((c) => {
    if (c.id !== clientId) return c;
    const clampedDiscount = Math.max(0, Math.min(Math.round(discount || 0), c.monthlyFee || 0));
    const next: Client = {
      ...c,
      monthlyDiscount: clampedDiscount,
      discountNote: clampedDiscount > 0 ? discountNote?.trim() || undefined : undefined,
      currentMonthBill:
        c.status === 'active' ? Math.max(0, (c.monthlyFee || 0) - clampedDiscount) : 0,
      updatedAt: Date.now(),
    };
    updatedClient = next;
    return next;
  });
  saveClients(updatedList, business);
  return { clients: updatedList, updatedClient };
}

// Check if a client has already been collected this month by anyone (within that business line)
export function getClientMonthlyCollection(
  clientId: string,
  month: string,
  business: BusinessLine = 'wifi'
): CollectionRecord | undefined {
  const collections = getCollections(business);
  return collections.find((c) => c.clientId === clientId && c.month === month && c.status !== 'edit_requested');
}

export function isClientCoveredByAdvance(client: Client, month: string): boolean {
  if ((client.previousDue || 0) > 0) return false;
  if (isClientCoveredByPaidUntil(client, month)) return true;
  if (
    client.billingExemptMonth === month &&
    getEffectiveMonthlyBillForMonth(client, month) <= (client.paidThisMonth || 0)
  ) {
    return true;
  }
  const priorAdv = Math.max(0, client.advanceBalance || 0);
  if (priorAdv <= 0) return false;
  const totalOwed = getEffectiveMonthlyBillForMonth(client, month);
  return (client.paidThisMonth || 0) === 0 && totalOwed > 0 && priorAdv >= totalOwed;
}

// Record a new collection for a specific business line
export function recordCollection(
  data: {
    clientId: string;
    collectorId: string;
    collectorName: string;
    amount: number;
    month: string;
    method: 'Cash' | 'bKash' | 'Nagad' | 'Bank';
    transactionId?: string;
    paidUntilMonth?: string;
    settleRemainingDue?: boolean;
    notes?: string;
  },
  business: BusinessLine = 'wifi'
): { success: boolean; message: string; receipt?: CollectionRecord } {
  const clients = getClients(business);
  const clientIndex = clients.findIndex((c) => c.id === data.clientId);
  if (clientIndex === -1) {
    return { success: false, message: 'গ্রাহক খুঁজে পাওয়া যায়নি!' };
  }

  const client = { ...clients[clientIndex] };

  if (client.status !== 'active') {
    return {
      success: false,
      message: `${client.clientName}-এর সংযোগ বর্তমানে OFF রয়েছে। আগে লাইন ON করুন, তারপর বিল কালেকশন করা যাবে।`,
    };
  }

  const existing = getClientMonthlyCollection(client.id, data.month, business);
  if (existing) {
    return {
      success: false,
      message: `সাবধান! ${client.clientName}-এর এই মাসের (${data.month}) বিল ইতিমধ্যে ${existing.collectorName} সংগ্রহ করেছেন (রিসিপ্ট: ${existing.id})। এক মাসে দুইবার কালেকশন করা যাবে না।`,
    };
  }

  if (isClientCoveredByAdvance(client, data.month)) {
    const coverMsg = client.paidUntilMonth
      ? `এই গ্রাহকের বিল ইতিমধ্যে ${client.paidUntilMonth} পর্যন্ত অগ্রিম পরিশোধিত আছে!`
      : `এই গ্রাহকের অগ্রিম জমার টাকা (৳${client.advanceBalance || 0}) থেকে এই মাসের বিল ইতিমধ্যে সমন্বিত হয়েছে!`;
    return {
      success: false,
      message: coverMsg,
    };
  }

  const effectiveMonthlyBill = getEffectiveMonthlyBillForMonth(client, data.month);
  const discountApplied = client.status === 'active' ? getClientDiscountAmount(client) : 0;
  const feeBeforeDiscount = client.status === 'active' ? client.monthlyFee || 0 : 0;
  const priorAdvance = Math.max(0, client.advanceBalance || 0);
  const owedBeforeAdvance = (client.previousDue || 0) + effectiveMonthlyBill;
  const unpaidBeforeAdvance = Math.max(0, owedBeforeAdvance - (client.paidThisMonth || 0));
  const advanceUsed = Math.min(priorAdvance, unpaidBeforeAdvance);
  const totalCurrentDue = Math.max(0, unpaidBeforeAdvance - priorAdvance);

  const prevDueOwed = client.previousDue || 0;
  const availableAfterPrevDue = data.amount + priorAdvance - prevDueOwed;
  const shouldApplyDishBundle =
    business === 'dish' && !data.paidUntilMonth?.trim() && availableAfterPrevDue >= 500;
  const dishBundleCount = shouldApplyDishBundle ? Math.floor(availableAfterPrevDue / 500) : 0;
  const autoDishPaidUntil = shouldApplyDishBundle
    ? getNextMonthName(data.month, dishBundleCount * 3 - 1)
    : undefined;
  const dishBundleRemainder = shouldApplyDishBundle
    ? Math.max(0, availableAfterPrevDue - dishBundleCount * 500)
    : 0;

  const paidUntilMonth = data.paidUntilMonth?.trim() || autoDishPaidUntil || undefined;
  const paidUntilComparison = paidUntilMonth ? compareMonths(paidUntilMonth, data.month) : null;
  const isFuturePaidUntil = paidUntilComparison !== null && paidUntilComparison > 0;
  const isSettledFull = Boolean(data.settleRemainingDue) || isFuturePaidUntil || shouldApplyDishBundle;

  const remainingDue = isSettledFull ? 0 : Math.max(0, totalCurrentDue - data.amount);
  const newAdvanceBalance = shouldApplyDishBundle
    ? dishBundleRemainder
    : isFuturePaidUntil
    ? Math.max(0, priorAdvance - advanceUsed)
    : Math.max(0, data.amount - totalCurrentDue) + Math.max(0, priorAdvance - advanceUsed);

  const bundleNote = shouldApplyDishBundle
    ? `${dishBundleCount * 3} মাস প্যাকেজ (৳${dishBundleCount * 500} অফার)`
    : '';
  const resolvedNotes = shouldApplyDishBundle
    ? data.notes?.trim()
      ? data.notes.includes('প্যাকেজ')
        ? data.notes.trim()
        : `${data.notes.trim()} • ${bundleNote}`
      : bundleNote
    : data.notes;

  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const prefix = business === 'dish' ? 'DRCP' : 'RCP';
  const receiptId = `${prefix}-${dateStr}-${randomSuffix}`;

  const newRecord: CollectionRecord = {
    id: receiptId,
    businessLine: business,
    clientId: client.id,
    clientName: client.clientName,
    pppoeUsername: client.pppoeUsername,
    collectorId: data.collectorId,
    collectorName: data.collectorName,
    amount: data.amount,
    month: data.month,
    date: new Date().toISOString(),
    method: data.method,
    transactionId: data.transactionId,
    monthlyFeeAtPayment: feeBeforeDiscount,
    discountAtPayment: discountApplied,
    previousDueBeforePayment: client.previousDue || 0,
    previousDueAtPayment: totalCurrentDue,
    advanceUsedAtPayment: advanceUsed > 0 ? advanceUsed : undefined,
    newDueRemaining: remainingDue,
    newAdvanceBalance: newAdvanceBalance > 0 ? newAdvanceBalance : undefined,
    status: 'completed',
    paidUntilMonth,
    settledWithDiscount: (isSettledFull && totalCurrentDue > data.amount) || shouldApplyDishBundle,
    notes: resolvedNotes,
  };

  if (isSettledFull) {
    client.previousDue = 0;
  }
  if (shouldApplyDishBundle) {
    client.advanceBalance = dishBundleRemainder;
  }
  client.currentMonthBill = effectiveMonthlyBill;
  client.paidThisMonth = (client.paidThisMonth || 0) + data.amount;
  client.lastPaymentDate = new Date().toISOString().slice(0, 10);
  client.lastPaymentCollector = data.collectorName;
  if (paidUntilMonth && (isFuturePaidUntil || remainingDue === 0)) {
    client.paidUntilMonth = paidUntilMonth;
  }
  client.updatedAt = Date.now();

  clients[clientIndex] = client;
  saveClients(clients, business);

  const collections = getCollections(business);
  collections.unshift(newRecord);
  saveCollections(collections, business);

  return { success: true, message: 'বিল সফলভাবে জমা হয়েছে!', receipt: newRecord };
}

export function updateCollectionRecord(
  data: {
    receiptId: string;
    newAmount: number;
    method?: 'Cash' | 'bKash' | 'Nagad' | 'Bank';
    transactionId?: string;
    paidUntilMonth?: string;
    settleRemainingDue?: boolean;
    notes?: string;
    collectorId?: string;
    collectorName?: string;
  },
  business: BusinessLine = 'wifi'
): { success: boolean; message: string; receipt?: CollectionRecord } {
  const collections = getCollections(business);
  const colIndex = collections.findIndex((c) => c.id === data.receiptId);
  if (colIndex === -1) {
    return { success: false, message: 'রশিদ খুঁজে পাওয়া যায়নি!' };
  }

  const oldRecord = collections[colIndex];
  const newAmount = Number(data.newAmount);
  if (isNaN(newAmount) || newAmount <= 0) {
    return { success: false, message: 'সঠিক টাকার পরিমাণ দিন (ন্যূনতম ১ টাকা)।' };
  }

  const clients = getClients(business);
  const clientIndex = clients.findIndex((c) => c.id === oldRecord.clientId);
  const diff = newAmount - oldRecord.amount;

  const prevDueAtOld = oldRecord.previousDueBeforePayment ?? 0;
  const availableDishEdit = newAmount - prevDueAtOld;
  const shouldAutoDishBundleEdit =
    business === 'dish' &&
    data.paidUntilMonth === undefined &&
    !oldRecord.paidUntilMonth &&
    availableDishEdit >= 500;
  const editBundleCount = shouldAutoDishBundleEdit ? Math.floor(availableDishEdit / 500) : 0;

  const paidUntilMonth =
    data.paidUntilMonth !== undefined
      ? data.paidUntilMonth.trim() || undefined
      : shouldAutoDishBundleEdit
      ? getNextMonthName(oldRecord.month, editBundleCount * 3 - 1)
      : oldRecord.paidUntilMonth;
  const paidUntilComparison = paidUntilMonth ? compareMonths(paidUntilMonth, oldRecord.month) : null;
  const isFuturePaidUntil = paidUntilComparison !== null && paidUntilComparison > 0;
  const isSettledFull = Boolean(data.settleRemainingDue) || isFuturePaidUntil || shouldAutoDishBundleEdit;

  const totalDueAtPayment = oldRecord.previousDueAtPayment ?? oldRecord.amount;
  const newDueRemaining = isSettledFull ? 0 : Math.max(0, totalDueAtPayment - newAmount);
  const newAdvanceBalance = shouldAutoDishBundleEdit
    ? Math.max(0, availableDishEdit - editBundleCount * 500)
    : isFuturePaidUntil
    ? 0
    : Math.max(0, newAmount - totalDueAtPayment);

  const nextCollectorId = data.collectorId?.trim() || oldRecord.collectorId;
  const nextCollectorName = data.collectorName?.trim() || oldRecord.collectorName;

  const updatedRecord: CollectionRecord = {
    ...oldRecord,
    amount: newAmount,
    method: data.method || oldRecord.method,
    collectorId: nextCollectorId,
    collectorName: nextCollectorName,
    transactionId:
      data.transactionId !== undefined
        ? data.transactionId.trim() || undefined
        : oldRecord.transactionId,
    paidUntilMonth,
    settledWithDiscount: (isSettledFull && totalDueAtPayment > newAmount) || shouldAutoDishBundleEdit,
    notes: data.notes !== undefined ? data.notes.trim() || undefined : oldRecord.notes,
    newDueRemaining,
    newAdvanceBalance: newAdvanceBalance > 0 ? newAdvanceBalance : undefined,
    status: 'edited',
  };

  collections[colIndex] = updatedRecord;
  saveCollections(collections, business);

  if (clientIndex !== -1) {
    const client = { ...clients[clientIndex] };
    client.paidThisMonth = Math.max(0, (client.paidThisMonth || 0) + diff);
    if (isSettledFull) {
      client.previousDue = 0;
    } else if (
      oldRecord.settledWithDiscount &&
      oldRecord.previousDueBeforePayment !== undefined &&
      client.previousDue === 0
    ) {
      client.previousDue = oldRecord.previousDueBeforePayment;
    }
    if (data.paidUntilMonth !== undefined) {
      client.paidUntilMonth = paidUntilMonth;
    }
    if (nextCollectorName && collections[0]?.id === updatedRecord.id) {
      client.lastPaymentCollector = nextCollectorName;
    }
    client.updatedAt = Date.now();
    clients[clientIndex] = client;
    saveClients(clients, business);
  }

  return {
    success: true,
    message: `রশিদ #${updatedRecord.id} সফলভাবে সংশোধন করা হয়েছে (নতুন পরিমাণ: ৳${newAmount})।`,
    receipt: updatedRecord,
  };
}

export function deleteCollectionRecord(
  receiptId: string,
  business: BusinessLine = 'wifi'
): { success: boolean; message: string; deletedRecord?: CollectionRecord } {
  const collections = getCollections(business);
  const target = collections.find((c) => c.id === receiptId);
  if (!target) {
    return { success: false, message: 'ডিলিট করার মতো রশিদ খুঁজে পাওয়া যায়নি।' };
  }

  const remainingCollections = collections.filter((c) => c.id !== receiptId);
  recordDeletedId('collections', receiptId);
  saveCollections(remainingCollections, business);

  const editRequests = getEditRequests(business).filter((r) => r.receiptId !== receiptId);
  saveEditRequests(editRequests, business);

  const clients = getClients(business);
  const clientIndex = clients.findIndex((c) => c.id === target.clientId);
  if (clientIndex !== -1) {
    const client = { ...clients[clientIndex] };
    const effectiveBill = getEffectiveMonthlyBill(client);
    const activeMonth = getCurrentMonth(business);
    const isAdminLedgerEntry = Boolean(
      target.notes?.includes('অ্যাডমিন প্যানেল এন্ট্রি') ||
        target.notes?.includes('আগের হিসাব')
    );

    if (target.month === activeMonth || (client.paidThisMonth || 0) >= target.amount) {
      client.paidThisMonth = Math.max(0, (client.paidThisMonth || 0) - target.amount);
    }

    if (isAdminLedgerEntry && target.previousDueBeforePayment !== undefined) {
      client.previousDue = target.previousDueBeforePayment;
      client.advanceBalance = 0;
    } else if (
      target.previousDueBeforePayment !== undefined &&
      target.settledWithDiscount &&
      client.previousDue === 0
    ) {
      client.previousDue = target.previousDueBeforePayment;
    } else if (
      target.settledWithDiscount &&
      client.previousDue === 0 &&
      target.previousDueAtPayment > effectiveBill
    ) {
      client.previousDue = Math.max(0, target.previousDueAtPayment - effectiveBill);
    }

    if (target.paidUntilMonth && client.paidUntilMonth === target.paidUntilMonth) {
      client.paidUntilMonth = undefined;
    }

    const latestRemainingForClient = remainingCollections.find((c) => c.clientId === client.id);
    if (latestRemainingForClient) {
      client.lastPaymentDate = latestRemainingForClient.date.slice(0, 10);
      client.lastPaymentCollector = latestRemainingForClient.collectorName;
      if (!client.paidUntilMonth && latestRemainingForClient.paidUntilMonth) {
        client.paidUntilMonth = latestRemainingForClient.paidUntilMonth;
      }
    } else {
      client.lastPaymentDate = undefined;
      client.lastPaymentCollector = undefined;
    }

    client.currentMonthBill = getEffectiveMonthlyBillForMonth(client, activeMonth);
    client.updatedAt = Date.now();
    clients[clientIndex] = client;
    saveClients(clients, business);
  }

  return {
    success: true,
    message: `${target.clientName}-এর কালেকশন এন্ট্রি (${target.id}, ৳${target.amount}) রিসেট / ডিলিট করা হয়েছে।`,
    deletedRecord: target,
  };
}

export function resetClientMonthlyCollection(
  clientId: string,
  month: string,
  business: BusinessLine = 'wifi',
  options?: { includeAllMonths?: boolean }
): {
  success: boolean;
  message: string;
  deletedCount: number;
  removedAmount: number;
  updatedClient?: Client;
} {
  const clients = getClients(business);
  const clientIndex = clients.findIndex((c) => c.id === clientId);
  if (clientIndex === -1) {
    return { success: false, message: 'গ্রাহক খুঁজে পাওয়া যায়নি।', deletedCount: 0, removedAmount: 0 };
  }

  const client = { ...clients[clientIndex] };
  const collections = getCollections(business);
  const targetReceipts = collections
    .filter((c) =>
      options?.includeAllMonths
        ? c.clientId === clientId
        : c.clientId === clientId && c.month === month
    )
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

  if (
    targetReceipts.length === 0 &&
    (client.paidThisMonth || 0) <= 0 &&
    !client.paidUntilMonth
  ) {
    return {
      success: false,
      message: `${client.clientName}-এর রিসেট করার মতো কোনো কালেকশন এন্ট্রি নেই।`,
      deletedCount: 0,
      removedAmount: 0,
    };
  }

  const targetIds = new Set(targetReceipts.map((r) => r.id));
  const remainingCollections = collections.filter((c) => !targetIds.has(c.id));
  targetReceipts.forEach((r) => recordDeletedId('collections', r.id));
  saveCollections(remainingCollections, business);

  const editRequests = getEditRequests(business).filter((req) => !targetIds.has(req.receiptId));
  saveEditRequests(editRequests, business);

  const removedAmount = targetReceipts.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const earliest = targetReceipts[0];

  client.paidThisMonth = 0;
  client.advanceBalance = 0;

  if (earliest) {
    const anyAdminLedger = targetReceipts.some(
      (r) =>
        r.notes?.includes('অ্যাডমিন প্যানেল এন্ট্রি') || r.notes?.includes('আগের হিসাব')
    );
    const anySettledDiscount = targetReceipts.some((r) => r.settledWithDiscount || r.paidUntilMonth);
    if (
      earliest.previousDueBeforePayment !== undefined &&
      (anyAdminLedger || (anySettledDiscount && (client.previousDue || 0) === 0))
    ) {
      client.previousDue = earliest.previousDueBeforePayment;
    }
    if (
      client.paidUntilMonth &&
      (options?.includeAllMonths ||
        targetReceipts.some((r) => r.paidUntilMonth && r.paidUntilMonth === client.paidUntilMonth))
    ) {
      client.paidUntilMonth = undefined;
    }
  } else if (options?.includeAllMonths) {
    client.paidUntilMonth = undefined;
  }

  if (options?.includeAllMonths) {
    client.billingLedgerNote = undefined;
  }

  const effectiveBill = getEffectiveMonthlyBillForMonth(client, month);
  client.currentMonthBill = effectiveBill;

  const prevReceipt = remainingCollections.find((c) => c.clientId === clientId);
  if (prevReceipt) {
    client.lastPaymentDate = prevReceipt.date.slice(0, 10);
    client.lastPaymentCollector = prevReceipt.collectorName;
  } else {
    client.lastPaymentDate = undefined;
    client.lastPaymentCollector = undefined;
  }

  client.updatedAt = Date.now();
  clients[clientIndex] = client;
  saveClients(clients, business);

  return {
    success: true,
    message: `${client.clientName}-এর কালেকশন এন্ট্রি রিসেট হয়েছে (${targetReceipts.length}টি রশিদ বাদ, ৳${removedAmount || 0})।`,
    deletedCount: targetReceipts.length,
    removedAmount,
    updatedClient: client,
  };
}

export function resetCollectionsBatch(
  receiptIds: string[],
  business: BusinessLine = 'wifi'
): { success: boolean; message: string; deletedCount: number; totalRemovedAmount: number } {
  const uniqueIds = Array.from(new Set(receiptIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    return {
      success: false,
      message: 'রিসেট করার মতো কোনো কালেকশন এন্ট্রি পাওয়া যায়নি।',
      deletedCount: 0,
      totalRemovedAmount: 0,
    };
  }

  let deletedCount = 0;
  let totalRemovedAmount = 0;
  for (const id of uniqueIds) {
    const res = deleteCollectionRecord(id, business);
    if (res.success && res.deletedRecord) {
      deletedCount++;
      totalRemovedAmount += Number(res.deletedRecord.amount) || 0;
    }
  }

  return {
    success: deletedCount > 0,
    message:
      deletedCount > 0
        ? `${deletedCount}টি কালেকশন এন্ট্রি (মোট ৳${totalRemovedAmount.toLocaleString()}) রিসেট করা হয়েছে।`
        : 'কোনো কালেকশন এন্ট্রি রিসেট করা যায়নি।',
    deletedCount,
    totalRemovedAmount,
  };
}

export type MonthLedgerCellState = 'paid' | 'on' | 'off';

export interface AdminClientLedgerInput {
  clientId: string;
  businessLine: BusinessLine;
  activeMonth: string;
  startMonth: string;
  monthStates: Record<string, MonthLedgerCellState>;
  paidUntilMonth?: string;
  paymentAmount: number;
  collectorId: string;
  collectorName: string;
  paymentMethod: 'Cash' | 'bKash' | 'Nagad' | 'Bank';
  transactionId?: string;
  recordAsCurrentMonth: boolean;
  paymentDate?: string;
  notes?: string;
  assignedCollectorId?: string;
}

export interface ClientMonthLedgerPreview {
  orderedMonths: string[];
  effectiveStates: Record<string, MonthLedgerCellState>;
  offMonths: string[];
  pastUnpaidOnMonths: string[];
  paidMonths: string[];
  currentMonthState: MonthLedgerCellState;
  netMonthly: number;
  pastUnpaidDue: number;
  currentMonthBillPreview: number;
  expectedRemainingDue: number;
  computedPreviousDue: number;
  computedPaidThisMonth: number;
  computedAdvanceBalance: number;
  billingLedgerNote: string;
}

export function computeClientMonthLedgerPreview(
  client: Client,
  params: {
    activeMonth: string;
    startMonth: string;
    monthStates: Record<string, MonthLedgerCellState>;
    paidUntilMonth?: string;
    paymentAmount: number;
    recordAsCurrentMonth: boolean;
  }
): ClientMonthLedgerPreview {
  const netMonthly = Math.max(0, (client.monthlyFee || 0) - getClientDiscountAmount(client));
  const activeSerial = parseMonthToSerial(params.activeMonth) ?? 2026 * 12 + 10;
  const rawStartSerial = parseMonthToSerial(params.startMonth) ?? activeSerial;
  const startSerial = Math.min(rawStartSerial, activeSerial);
  const cleanPaidUntil = params.paidUntilMonth?.trim() || '';
  const paidUntilSerial = cleanPaidUntil ? parseMonthToSerial(cleanPaidUntil) : null;
  const maxSerial = Math.max(activeSerial, paidUntilSerial ?? activeSerial);

  const orderedMonths: string[] = [];
  const effectiveStates: Record<string, MonthLedgerCellState> = {};

  for (let s = startSerial; s <= maxSerial; s++) {
    const label = formatSerialToMonth(s);
    orderedMonths.push(label);
    const raw = params.monthStates[label] || 'on';
    if (raw === 'off') {
      effectiveStates[label] = 'off';
    } else if (paidUntilSerial !== null && s <= paidUntilSerial) {
      effectiveStates[label] = 'paid';
    } else {
      effectiveStates[label] = raw;
    }
  }

  const offMonths = orderedMonths.filter((m) => effectiveStates[m] === 'off');
  const paidMonths = orderedMonths.filter((m) => effectiveStates[m] === 'paid');
  const pastUnpaidOnMonths = orderedMonths.filter((m) => {
    const s = parseMonthToSerial(m);
    return s !== null && s < activeSerial && effectiveStates[m] === 'on';
  });
  const currentMonthState: MonthLedgerCellState = effectiveStates[params.activeMonth] || 'on';

  const pastUnpaidDue = pastUnpaidOnMonths.length * netMonthly;
  const currentMonthBillPreview = currentMonthState === 'on' ? netMonthly : 0;
  const baseExpectedDue = pastUnpaidDue + currentMonthBillPreview;

  const cleanPayment = Math.max(0, Math.round(params.paymentAmount || 0));
  const existingPaidThisMonth = Math.max(0, client.paidThisMonth || 0);

  let computedPreviousDue = pastUnpaidDue;
  let computedPaidThisMonth = existingPaidThisMonth;
  let computedAdvanceBalance = 0;
  let expectedRemainingDue = baseExpectedDue;

  if (cleanPayment > 0) {
    if (paidUntilSerial !== null) {
      if (params.recordAsCurrentMonth) {
        const totalPaidNow = existingPaidThisMonth + cleanPayment;
        computedPaidThisMonth = totalPaidNow;
        if (paidUntilSerial < activeSerial) {
          computedPreviousDue = pastUnpaidDue + cleanPayment;
        } else if (paidUntilSerial === activeSerial) {
          const curBill = currentMonthState === 'off' ? 0 : netMonthly;
          computedPreviousDue = pastUnpaidDue + Math.max(0, totalPaidNow - curBill);
        } else {
          computedPreviousDue = pastUnpaidDue;
        }
      } else {
        computedPreviousDue = pastUnpaidDue;
      }
      expectedRemainingDue = baseExpectedDue;
    } else if (params.recordAsCurrentMonth) {
      const totalPaidNow = existingPaidThisMonth + cleanPayment;
      computedPaidThisMonth = totalPaidNow;
      computedPreviousDue = pastUnpaidDue;
      const totalOwedBeforeCredit = pastUnpaidDue + currentMonthBillPreview;
      computedAdvanceBalance = Math.max(0, totalPaidNow - totalOwedBeforeCredit);
      expectedRemainingDue = Math.max(0, totalOwedBeforeCredit - totalPaidNow);
    } else {
      const settledPast = Math.min(pastUnpaidDue, cleanPayment);
      const excessAfterPast = Math.max(0, cleanPayment - pastUnpaidDue);
      computedPreviousDue = Math.max(0, pastUnpaidDue - settledPast);
      expectedRemainingDue = Math.max(0, baseExpectedDue - cleanPayment);
      computedAdvanceBalance = Math.max(0, excessAfterPast - currentMonthBillPreview);
    }
  }

  const shortMonth = (m: string): string => {
    const parts = m.split(' ');
    if (parts.length >= 2) {
      return `${parts[0]}'${parts[1].slice(-2)}`;
    }
    return m;
  };

  const noteParts: string[] = [];
  if (cleanPaidUntil) {
    noteParts.push(`${shortMonth(cleanPaidUntil)} পর্যন্ত পেইড`);
  } else if (paidMonths.length > 0) {
    noteParts.push(`${shortMonth(paidMonths[paidMonths.length - 1])} পেইড`);
  } else {
    noteParts.push(`${shortMonth(params.startMonth)} থেকে হিসাব`);
  }
  if (offMonths.length > 0) {
    noteParts.push(`OFF: ${offMonths.map(shortMonth).join(', ')}`);
  }
  if (pastUnpaidOnMonths.length > 0) {
    noteParts.push(
      `পূর্ব বকেয়া (${toBanglaDigits(pastUnpaidOnMonths.length)} মাস): ${pastUnpaidOnMonths
        .map(shortMonth)
        .join(', ')}`
    );
  }
  if (cleanPayment > 0) {
    noteParts.push(`জমা: ৳${cleanPayment}`);
  }

  return {
    orderedMonths,
    effectiveStates,
    offMonths,
    pastUnpaidOnMonths,
    paidMonths,
    currentMonthState,
    netMonthly,
    pastUnpaidDue,
    currentMonthBillPreview,
    expectedRemainingDue,
    computedPreviousDue,
    computedPaidThisMonth,
    computedAdvanceBalance,
    billingLedgerNote: noteParts.join(' · '),
  };
}

export function applyAdminClientLedgerAndPayment(
  input: AdminClientLedgerInput
): {
  success: boolean;
  message: string;
  updatedClient?: Client;
  receipt?: CollectionRecord;
} {
  const business = input.businessLine;
  const clients = getClients(business);
  const clientIndex = clients.findIndex((c) => c.id === input.clientId);
  if (clientIndex === -1) {
    return { success: false, message: 'গ্রাহক খুঁজে পাওয়া যায়নি!' };
  }

  const client = { ...clients[clientIndex] };
  const preview = computeClientMonthLedgerPreview(client, {
    activeMonth: input.activeMonth,
    startMonth: input.startMonth,
    monthStates: input.monthStates,
    paidUntilMonth: input.paidUntilMonth,
    paymentAmount: input.paymentAmount,
    recordAsCurrentMonth: input.recordAsCurrentMonth,
  });

  const cleanPaidUntil = input.paidUntilMonth?.trim() || '';
  const cleanPayment = Math.max(0, Math.round(input.paymentAmount || 0));
  const nextStatus = preview.currentMonthState === 'off' ? 'inactive' : 'active';

  client.status = nextStatus;
  client.inactiveReason =
    nextStatus === 'inactive'
      ? client.inactiveReason || 'মাসিক হিসাবে বন্ধ (OFF)'
      : undefined;
  client.previousDue = preview.computedPreviousDue;
  client.paidThisMonth = preview.computedPaidThisMonth;
  client.advanceBalance = preview.computedAdvanceBalance;
  client.paidUntilMonth = cleanPaidUntil || undefined;
  client.billingStartMonth = input.startMonth;
  client.billingOffMonths = preview.offMonths.length > 0 ? preview.offMonths : undefined;
  client.billingLedgerNote = preview.billingLedgerNote;

  if (input.assignedCollectorId?.trim()) {
    client.assignedCollectorId = input.assignedCollectorId.trim();
  }

  if (nextStatus === 'inactive') {
    client.currentMonthBill = 0;
  } else if (preview.currentMonthState === 'paid' && client.paidThisMonth === 0) {
    client.currentMonthBill = 0;
  } else {
    client.currentMonthBill = preview.netMonthly;
  }

  client.billingExemptMonth = undefined;
  client.billingExemptAmount = undefined;

  let createdReceipt: CollectionRecord | undefined;

  if (cleanPayment > 0) {
    const activeSerial = parseMonthToSerial(input.activeMonth) ?? 2026 * 12 + 10;
    const paidUntilSerial = cleanPaidUntil ? parseMonthToSerial(cleanPaidUntil) : null;
    const targetReceiptMonth = input.recordAsCurrentMonth
      ? input.activeMonth
      : cleanPaidUntil && paidUntilSerial !== null && paidUntilSerial < activeSerial
      ? cleanPaidUntil
      : getNextMonthName(input.activeMonth, -1);

    const todayDhaka = getDhakaDateStr();
    const parsedDate =
      !input.paymentDate || input.paymentDate === todayDhaka
        ? new Date().toISOString()
        : /^\d{4}-\d{2}-\d{2}$/.test(input.paymentDate)
        ? `${input.paymentDate}T12:00:00+06:00`
        : new Date().toISOString();

    const dateStr = parsedDate.slice(0, 10).replace(/-/g, '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const prefix = business === 'dish' ? 'DRCP' : 'RCP';
    const receiptId = `${prefix}-${dateStr}-${randomSuffix}`;

    const receiptNotes = [
      input.notes?.trim() || '',
      !input.recordAsCurrentMonth ? 'আগের হিসাব / ওপেনিং পেমেন্ট' : 'অ্যাডমিন প্যানেল এন্ট্রি',
      preview.billingLedgerNote,
    ]
      .filter(Boolean)
      .join(' • ');

    createdReceipt = {
      id: receiptId,
      businessLine: business,
      clientId: client.id,
      clientName: client.clientName,
      pppoeUsername: client.pppoeUsername,
      collectorId: input.collectorId || 'ADMIN',
      collectorName: input.collectorName || 'Admin',
      amount: cleanPayment,
      month: targetReceiptMonth,
      date: parsedDate,
      method: input.paymentMethod || 'Cash',
      transactionId: input.transactionId?.trim() || undefined,
      monthlyFeeAtPayment: client.monthlyFee || 0,
      discountAtPayment: getClientDiscountAmount(client),
      previousDueBeforePayment: preview.pastUnpaidDue,
      previousDueAtPayment: preview.pastUnpaidDue + preview.currentMonthBillPreview,
      newDueRemaining: preview.expectedRemainingDue,
      newAdvanceBalance:
        preview.computedAdvanceBalance > 0 ? preview.computedAdvanceBalance : undefined,
      status: 'completed',
      paidUntilMonth: cleanPaidUntil || undefined,
      settledWithDiscount: Boolean(cleanPaidUntil),
      notes: receiptNotes,
    };

    client.lastPaymentDate = parsedDate.slice(0, 10);
    client.lastPaymentCollector = input.collectorName || 'Admin';

    const collections = getCollections(business);
    collections.unshift(createdReceipt);
    saveCollections(collections, business);
  }

  client.updatedAt = Date.now();
  clients[clientIndex] = client;
  saveClients(clients, business);

  return {
    success: true,
    message:
      cleanPayment > 0
        ? `${client.clientName}-এর হিসাব ও ৳${cleanPayment} পেমেন্ট (${input.collectorName}) সংরক্ষিত হয়েছে!`
        : `${client.clientName}-এর মাসভিত্তিক হিসাব সংরক্ষিত হয়েছে (মোট বকেয়া: ৳${preview.expectedRemainingDue})।`,
    updatedClient: client,
    receipt: createdReceipt,
  };
}

// Next Month Auto-Due + Auto-Advance Rollover Logic per business line
export function advanceToNextMonth(
  newMonthName: string,
  business: BusinessLine = 'wifi'
): { updatedCount: number } {
  const prevMonthName = getCurrentMonth(business);
  const clients = getClients(business);
  const collections = getCollections(business);
  const expenses = getExpenses(business);

  // Save complete historical snapshot of prevMonthName before resetting paidThisMonth
  upsertMonthlySnapshot(
    buildMonthlySnapshot(prevMonthName, business, clients, collections, expenses),
    business
  );

  let updatedCount = 0;

  const updatedClients = clients.map((client) => {
    const effectiveCurrentBill = getEffectiveMonthlyBillForMonth(client, prevMonthName);
    const priorAdvance = Math.max(0, client.advanceBalance || 0);
    const paidFuturePeriodThisMonth =
      Boolean(client.paidUntilMonth) &&
      (compareMonths(client.paidUntilMonth, prevMonthName) ?? 0) > 0 &&
      (client.paidThisMonth || 0) > 0;

    const advComp = client.paidUntilMonth ? compareMonths(newMonthName, client.paidUntilMonth) : null;
    const stillCoveredByUntil = advComp !== null && advComp <= 0;

    updatedCount++;
    if (stillCoveredByUntil) {
      return {
        ...client,
        previousDue: 0,
        currentMonthBill: 0,
        paidThisMonth: 0,
        advanceBalance: priorAdvance,
        billingExemptMonth: undefined,
        billingExemptAmount: undefined,
        lastPaymentDate: undefined,
        lastPaymentCollector: undefined,
        paidUntilMonth: client.paidUntilMonth,
        updatedAt: Date.now(),
      };
    }

    const owedBeforeRollover = (client.previousDue || 0) + effectiveCurrentBill;
    const availableCredits =
      (paidFuturePeriodThisMonth ? effectiveCurrentBill : client.paidThisMonth || 0) + priorAdvance;
    const netBalance = availableCredits - owedBeforeRollover;

    const unpaidCarryOver = netBalance < 0 ? Math.abs(netBalance) : 0;
    const nextAdvanceBalance = netBalance > 0 ? netBalance : 0;
    const newCurrentBill = getEffectiveMonthlyBill(client);

    return {
      ...client,
      previousDue: unpaidCarryOver,
      currentMonthBill: newCurrentBill,
      paidThisMonth: 0,
      advanceBalance: nextAdvanceBalance,
      billingExemptMonth: undefined,
      billingExemptAmount: undefined,
      lastPaymentDate: undefined,
      lastPaymentCollector: undefined,
      paidUntilMonth: advComp !== null && advComp > 0 ? undefined : client.paidUntilMonth,
      updatedAt: Date.now(),
    };
  });

  saveClients(updatedClients, business);
  setCurrentMonth(newMonthName, business);
  return { updatedCount };
}

export function autoRolloverIfNewMonth(
  business: BusinessLine = 'wifi',
  now: Date = new Date()
): { rolledOver: boolean; fromMonth: string; toMonth: string; steps: number; clampedBack?: boolean } {
  const expectedMonth = getExpectedBillingMonthBn(business, now);
  const rawStored = localStorage.getItem(getKeys(business).CURRENT_MONTH);
  const startMonth = rawStored && rawStored.trim() ? rawStored : expectedMonth;
  let activeMonth = startMonth;
  let steps = 0;

  const initialCmp = compareMonths(expectedMonth, startMonth);
  if (initialCmp !== null && initialCmp < 0) {
    // Active billing month was ahead of schedule -> snap back to expected billing month
    setCurrentMonth(expectedMonth, business);
    return {
      rolledOver: true,
      fromMonth: startMonth,
      toMonth: expectedMonth,
      steps: 1,
      clampedBack: true,
    };
  }

  while (steps < 24) {
    const cmp = compareMonths(expectedMonth, activeMonth);
    if (cmp === null || cmp <= 0) break;
    const nextMonth = getNextMonthName(activeMonth, 1);
    advanceToNextMonth(nextMonth, business);
    activeMonth = nextMonth;
    steps++;
  }

  return {
    rolledOver: steps > 0,
    fromMonth: startMonth,
    toMonth: activeMonth,
    steps,
  };
}

// ============== COMPLAINTS (SHARED ACROSS ALL PORTALS) ==============
export function getComplaints(): Complaint[] {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.COMPLAINTS);
    if (!raw) {
      localStorage.setItem(SHARED_STORAGE_KEYS.COMPLAINTS, JSON.stringify(INITIAL_COMPLAINTS));
      return INITIAL_COMPLAINTS;
    }
    return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to parse complaints from storage', e);
    return INITIAL_COMPLAINTS;
  }
}

export function saveComplaints(complaints: Complaint[]): void {
  localStorage.setItem(SHARED_STORAGE_KEYS.COMPLAINTS, JSON.stringify(complaints));
  markLocalMutation();
}

export function createComplaint(data: {
  businessLine: BusinessLine;
  client: Client;
  title: string;
  description: string;
  priority: 'normal' | 'urgent';
  submittedByRole: UserRole;
  submittedByName: string;
}): Complaint {
  const now = new Date().toISOString();
  const id = `CMP-${Math.floor(1000 + Math.random() * 9000)}`;
  const newComplaint: Complaint = {
    id,
    businessLine: data.businessLine,
    clientId: data.client.id,
    clientName: data.client.clientName,
    pppoeUsername: data.client.pppoeUsername,
    mobile: data.client.mobile,
    area: data.client.area,
    address: data.client.address,
    boxNo: data.client.boxNo,
    title: data.title.trim(),
    description: data.description.trim(),
    priority: data.priority,
    submittedByRole: data.submittedByRole,
    submittedByName: data.submittedByName,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
    comments: [
      {
        id: `CMT-${Date.now()}`,
        authorRole: data.submittedByRole,
        authorName: data.submittedByName,
        text: data.description.trim(),
        createdAt: now,
        type: 'complaint',
      },
    ],
  };

  const list = [newComplaint, ...getComplaints()];
  saveComplaints(list);
  return newComplaint;
}

export function updateComplaintStatus(
  complaintId: string,
  status: ComplaintStatus,
  actorRole: UserRole,
  actorName: string,
  note?: string
): Complaint[] {
  const now = new Date().toISOString();
  const list = getComplaints().map((c) => {
    if (c.id !== complaintId) return c;
    const updatedComments = [...(c.comments || [])];
    if (note && note.trim()) {
      updatedComments.push({
        id: `CMT-${Date.now()}`,
        authorRole: actorRole,
        authorName: actorName,
        text: note.trim(),
        createdAt: now,
        type: status === 'solved' ? 'resolution' : 'note',
      });
    } else if (status === 'solved') {
      updatedComments.push({
        id: `CMT-${Date.now()}`,
        authorRole: actorRole,
        authorName: actorName,
        text: 'সমস্যা সমাধান সম্পন্ন (Solved / Completed) করা হয়েছে।',
        createdAt: now,
        type: 'resolution',
      });
    }

    return {
      ...c,
      status,
      updatedAt: now,
      solvedAt: status === 'solved' ? now : c.solvedAt,
      solvedBy: status === 'solved' ? actorName : c.solvedBy,
      resolutionNote: status === 'solved' && note?.trim() ? note.trim() : c.resolutionNote,
      comments: updatedComments,
    };
  });

  saveComplaints(list);
  return list;
}

export function addComplaintNotSolvedComment(
  complaintId: string,
  authorName: string,
  commentText: string
): Complaint[] {
  const now = new Date().toISOString();
  const list = getComplaints().map((c) => {
    if (c.id !== complaintId) return c;
    return {
      ...c,
      status: 'not_solved' as ComplaintStatus,
      updatedAt: now,
      comments: [
        ...(c.comments || []),
        {
          id: `CMT-${Date.now()}`,
          authorRole: 'client' as UserRole,
          authorName,
          text: commentText.trim(),
          createdAt: now,
          type: 'not_solved_feedback' as const,
        },
      ],
    };
  });

  saveComplaints(list);
  return list;
}

// ============== PORTAL PASSWORDS ==============
export function getPortalPasswords(): PortalPasswords {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.PASSWORDS);
    if (!raw) {
      localStorage.setItem(SHARED_STORAGE_KEYS.PASSWORDS, JSON.stringify(DEFAULT_PORTAL_PASSWORDS));
      return DEFAULT_PORTAL_PASSWORDS;
    }
    return { ...DEFAULT_PORTAL_PASSWORDS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PORTAL_PASSWORDS;
  }
}

export function savePortalPasswords(passwords: PortalPasswords): void {
  localStorage.setItem(SHARED_STORAGE_KEYS.PASSWORDS, JSON.stringify(passwords));
  // Keep C1 & C2 collector pins synced
  const collectors = getCollectors();
  let changed = false;
  const updated = collectors.map((col, idx) => {
    if ((col.id === 'C1' || idx === 0) && passwords.collector_1 && col.pin !== passwords.collector_1) {
      changed = true;
      return { ...col, pin: passwords.collector_1 };
    }
    if ((col.id === 'C2' || idx === 1) && passwords.collector_2 && col.pin !== passwords.collector_2) {
      changed = true;
      return { ...col, pin: passwords.collector_2 };
    }
    return col;
  });
  if (changed) {
    localStorage.setItem(SHARED_STORAGE_KEYS.COLLECTORS, JSON.stringify(updated));
  }
  markLocalMutation();
}

// ============== DYNAMIC COLLECTORS ==============
export function getCollectors(): Collector[] {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.COLLECTORS);
    if (!raw) {
      localStorage.setItem(SHARED_STORAGE_KEYS.COLLECTORS, JSON.stringify(INITIAL_COLLECTORS));
      return INITIAL_COLLECTORS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    return INITIAL_COLLECTORS;
  } catch {
    return INITIAL_COLLECTORS;
  }
}

export function saveCollectors(list: Collector[]): Collector[] {
  const clean = list.length > 0 ? list : INITIAL_COLLECTORS;
  localStorage.setItem(SHARED_STORAGE_KEYS.COLLECTORS, JSON.stringify(clean));

  // Sync C1/C2 pins with PortalPasswords
  const passwords = getPortalPasswords();
  const c1 = clean.find((c) => c.id === 'C1') || clean[0];
  const c2 = clean.find((c) => c.id === 'C2') || clean[1];
  const nextPasswords: PortalPasswords = {
    ...passwords,
    collector_1: c1?.pin || passwords.collector_1,
    collector_2: c2?.pin || passwords.collector_2,
  };
  localStorage.setItem(SHARED_STORAGE_KEYS.PASSWORDS, JSON.stringify(nextPasswords));
  markLocalMutation();
  return clean;
}

export function addCollector(data: {
  name: string;
  phone: string;
  pin: string;
  areaAssigned: string;
}): Collector[] {
  const existing = getCollectors();
  let nextNum = existing.length + 1;
  let newId = `C${nextNum}`;
  const usedIds = new Set(existing.map((c) => c.id));
  while (usedIds.has(newId)) {
    nextNum++;
    newId = `C${nextNum}`;
  }
  const newCollector: Collector = {
    id: newId,
    name: data.name.trim(),
    phone: data.phone.trim() || '-',
    pin: data.pin.trim() || '1234',
    avatar: '',
    areaAssigned: data.areaAssigned.trim() || 'সকল এলাকা',
  };
  return saveCollectors([...existing, newCollector]);
}

export function updateCollector(updated: Collector): Collector[] {
  const existing = getCollectors();
  const list = existing.map((c) => (c.id === updated.id ? { ...c, ...updated } : c));
  return saveCollectors(list);
}

export function deleteCollector(collectorId: string): Collector[] {
  const existing = getCollectors();
  if (existing.length <= 1) return existing;
  recordDeletedId('collectors', collectorId);
  return saveCollectors(existing.filter((c) => c.id !== collectorId));
}

// ============== WHATSAPP CONFIG ==============
export function getWhatsAppConfig(): WhatsAppConfig {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.WHATSAPP_CONFIG);
    if (!raw) {
      localStorage.setItem(SHARED_STORAGE_KEYS.WHATSAPP_CONFIG, JSON.stringify(DEFAULT_WHATSAPP_CONFIG));
      return DEFAULT_WHATSAPP_CONFIG;
    }
    return { ...DEFAULT_WHATSAPP_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_WHATSAPP_CONFIG;
  }
}

export function saveWhatsAppConfig(cfg: WhatsAppConfig): WhatsAppConfig {
  const clean: WhatsAppConfig = {
    businessNumber: cfg.businessNumber.trim() || '01815528967',
    autoSendOnPayment: Boolean(cfg.autoSendOnPayment),
    includeQrNotice: Boolean(cfg.includeQrNotice),
  };
  localStorage.setItem(SHARED_STORAGE_KEYS.WHATSAPP_CONFIG, JSON.stringify(clean));
  markLocalMutation();
  return clean;
}

// ============== WEBSITE SETTINGS (PUBLIC ISP HOMEPAGE) ==============
export const DEFAULT_FACEBOOK_URL = 'https://www.facebook.com/sctv2jabed';

export const DEFAULT_WEBSITE_PACKAGES: WebsitePackageItem[] = [
  {
    id: 'wifi-20',
    line: 'wifi',
    category: 'home',
    name: WIFI_PACKAGES[0].name,
    speedLabel: '20 Mbps',
    fee: WIFI_PACKAGES[0].fee,
    summary: 'নিয়মিত ব্রাউজিং, অনলাইন ক্লাস, ফেসবুক ও ইউটিউব দেখার জন্য সাশ্রয়ী প্যাকেজ।',
    highlights: [
      'আনলিমিটেড অপটিক্যাল ফাইবার ডেটা',
      'হাই-স্পিড BDIX, YouTube ও Facebook ক্যাশ',
      'ফ্রি FTP মুভি ও লাইভ টিভি সার্ভার অ্যাক্সেস',
    ],
  },
  {
    id: 'wifi-50',
    line: 'wifi',
    category: 'home',
    name: WIFI_PACKAGES[1].name,
    speedLabel: '50 Mbps',
    fee: WIFI_PACKAGES[1].fee,
    summary: 'পরিবারের সবার মোবাইল, স্মার্ট টিভি ও ওয়ার্ক-ফ্রম-হোমের জন্য সবচেয়ে জনপ্রিয় প্যাকেজ।',
    highlights: [
      'একাধিক ডিভাইসে বাফার-মুক্ত 4K স্ট্রিমিং',
      'লো-পিং গেমিং ও হাই-স্পিড BDIX কানেক্টিভিটি',
      'বিনামূল্যে রাউটার কনফিগারেশন ও দ্রুত সাপোর্ট',
    ],
    featured: true,
    offerNote: 'সর্বাধিক জনপ্রিয়',
  },
  {
    id: 'wifi-80',
    line: 'wifi',
    category: 'heavy',
    name: WIFI_PACKAGES[2].name,
    speedLabel: '80 Mbps',
    fee: WIFI_PACKAGES[2].fee,
    summary: 'হেভি ইউজার, ফ্রিল্যান্সিং, দোকান ও স্মার্ট টিভির জন্য দ্রুতগতির ফাইবার লিংক।',
    highlights: [
      'বড় ফাইল আপলোড ও ডাউনলোডে স্থির স্পিড',
      'মাল্টি-ইউজার পরিবার ও ছোট অফিসের উপযোগী',
      'প্রায়োরিটি লোকাল টেকনিশিয়ান সাপোর্ট',
    ],
  },
  {
    id: 'wifi-100',
    line: 'wifi',
    category: 'heavy',
    name: WIFI_PACKAGES[3].name,
    speedLabel: '100 Mbps',
    fee: WIFI_PACKAGES[3].fee,
    summary: 'গেমিং, লাইভ স্ট্রিমিং, অফিস ও বড় বাড়ির জন্য সর্বোচ্চ স্পিডের প্রিমিয়াম লাইন।',
    highlights: [
      '১০০ Mbps আনলিমিটেড ফুল-ফাইবার ব্যান্ডউইথ',
      'স্মুথ ভিডিও কলিং, CCTV ও POS কানেক্টিভিটি',
      'ফ্রি FTP মুভি, CTGFun লাইভ টিভি ও ডেডিকেটেড সাপোর্ট',
    ],
  },
  {
    id: 'dish-basic',
    line: 'dish',
    category: 'dish',
    name: DISH_PACKAGES[0].name,
    speedLabel: 'Digital TV',
    fee: DISH_PACKAGES[0].fee,
    summary: 'পরিষ্কার ডিজিটাল সিগন্যালে দেশি-বিদেশি সংবাদ, নাটক, খেলা ও বিনোদন চ্যানেল।',
    highlights: [
      'একসাথে ৳৫০০ জমা করলে ৩ মাস Paid অফার',
      'শিলকের প্রতিটি এলাকায় স্থায়ী কেবল লাইন',
      'দ্রুত লাইন মেরামত ও সহজ মাসিক বিল',
    ],
    offerNote: '৳৫০০ জমায় ৩ মাস Paid',
  },
];

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettings = {
  companyName: 'Shilok Cable Network',
  taglineBn: 'সবার জন্য ইন্টারনেট',
  heroEyebrow: 'শিলক, রাঙ্গুনিয়া, চট্টগ্রাম · ফাইবার ব্রডব্যান্ড ও ডিজিটাল কেবল টিভি',
  heroTitle: 'দ্রুতগতির ফাইবার ইন্টারনেট ও নির্ভরযোগ্য কেবল নেটওয়ার্ক',
  heroSubtitle:
    'ঘর, অফিস ও দোকানের জন্য নিরবচ্ছিন্ন অপটিক্যাল ফাইবার ব্রডব্যান্ড, ফ্রি BDIX ও FTP মুভি সার্ভার, ডিজিটাল ডিশ টিভি এবং রাঙ্গুনিয়ায় দ্রুত স্থানীয় টেকনিশিয়ান সাপোর্ট।',
  heroBannerTag: 'ডিশ ও ফাইবার কম্বো সেবা',
  heroBannerTitle: '২০ Mbps থেকে ১০০ Mbps আনলিমিটেড প্ল্যান',
  heroBannerPrice: '৳500 / মাস থেকে শুরু',
  hotlineNumber: '',
  paymentNumber: '',
  officeAddress: 'Jabed Telecom, শিলক বাজার, রাঙ্গুনিয়া, চট্টগ্রাম',
  supportHours: 'প্রতিদিন সকাল ৮:০০ থেকে রাত ১০:০০ (জরুরি ফাইবার সাপোর্ট চালু)',
  websiteUrl: '',
  facebookUrl: DEFAULT_FACEBOOK_URL,
  ftpMovieUrl: 'https://ctgmovies.com/movies',
  ftpTvPortalUrl: 'https://ftp.ctgfun.com/',
  ftpTvApkUrl: 'https://ftp.ctgfun.com/Others/LIVE.apk',
  offerEyebrow: '০১. বিশেষ অফার ও রাউটার সহায়তা',
  offerTitle: 'ডিশ ৩ মাসের অফার এবং নতুন সংযোগে সহজ রাউটার সেটআপ',
  offerDescription:
    'ডিশ কেবল টিভিতে একসাথে ৳৫০০ জমা করলে পরপর ৩ মাস (মাসিক ৳২০০-এর বদলে) সম্পূর্ণ Paid হয়ে যায়। আর নতুন ফাইবার WiFi সংযোগে রাউটার কনফিগারেশন, পাসওয়ার্ড পরিবর্তন ও রিমোট সাপোর্ট সম্পূর্ণ বিনামূল্যে দেওয়া হয়।',
  offerMeta1: 'ডিশ বান্ডেল: ৳500 / ৩ মাস',
  offerMeta2: 'ফ্রি রাউটার কনফিগারেশন',
  packages: DEFAULT_WEBSITE_PACKAGES,
  galleryPosters: [],
};

export function sanitizeWebsiteUrl(raw: string | undefined, fallback: string): string {
  const val = String(raw || '').trim();
  if (!val) return fallback;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return fallback;
}

export function normalizeWebsiteSettings(raw?: Partial<WebsiteSettings> | null): WebsiteSettings {
  const src = raw && typeof raw === 'object' ? raw : {};
  const packages: WebsitePackageItem[] =
    Array.isArray(src.packages) && src.packages.length > 0
      ? src.packages
          .filter((p) => p && typeof p === 'object')
          .map((p, idx) => {
            const line: BusinessLine = p.line === 'dish' ? 'dish' : 'wifi';
            const category: 'home' | 'heavy' | 'dish' =
              p.category === 'heavy' || p.category === 'dish' || p.category === 'home'
                ? p.category
                : line === 'dish'
                ? 'dish'
                : 'home';
            const highlights = Array.isArray(p.highlights)
              ? p.highlights.map((h) => String(h || '').trim()).filter(Boolean)
              : [];
            return {
              id: String(p.id || `pkg-${idx + 1}`).trim(),
              line,
              category,
              name: String(p.name || p.speedLabel || `প্যাকেজ ${idx + 1}`).trim(),
              speedLabel: String(p.speedLabel || p.name || '').trim(),
              fee: Math.max(0, Math.round(Number(p.fee) || 0)),
              summary: String(p.summary || '').trim(),
              highlights,
              featured: Boolean(p.featured),
              offerNote: p.offerNote ? String(p.offerNote).trim() : undefined,
            };
          })
      : DEFAULT_WEBSITE_PACKAGES;

  const cleanedWebsiteUrl = src.websiteUrl ? sanitizeWebsiteUrl(src.websiteUrl, '') : '';

  const galleryPosters: WebsitePosterItem[] = Array.isArray(src.galleryPosters)
    ? src.galleryPosters
        .filter((p) => {
          if (!p || typeof p !== 'object') return false;
          const img = String(p.imageUrl || '').trim();
          return (
            img.startsWith('data:image/') ||
            img.startsWith('https://') ||
            img.startsWith('http://')
          );
        })
        .slice(0, 12)
        .map((p, idx) => ({
          id: String(p.id || `poster-${idx + 1}`).trim(),
          title: String(p.title || `পোস্টার ${idx + 1}`).trim(),
          caption: p.caption ? String(p.caption).trim() : undefined,
          imageUrl: String(p.imageUrl).trim(),
          isActive: p.isActive !== false,
          createdAt: String(p.createdAt || new Date().toISOString()),
        }))
    : [];

  return {
    companyName: String(src.companyName ?? DEFAULT_WEBSITE_SETTINGS.companyName).trim() || DEFAULT_WEBSITE_SETTINGS.companyName,
    taglineBn: String(src.taglineBn ?? DEFAULT_WEBSITE_SETTINGS.taglineBn).trim(),
    heroEyebrow: String(src.heroEyebrow ?? DEFAULT_WEBSITE_SETTINGS.heroEyebrow).trim(),
    heroTitle: String(src.heroTitle ?? DEFAULT_WEBSITE_SETTINGS.heroTitle).trim() || DEFAULT_WEBSITE_SETTINGS.heroTitle,
    heroSubtitle: String(src.heroSubtitle ?? DEFAULT_WEBSITE_SETTINGS.heroSubtitle).trim(),
    heroBannerTag: String(src.heroBannerTag ?? DEFAULT_WEBSITE_SETTINGS.heroBannerTag).trim(),
    heroBannerTitle: String(src.heroBannerTitle ?? DEFAULT_WEBSITE_SETTINGS.heroBannerTitle).trim(),
    heroBannerPrice: String(src.heroBannerPrice ?? DEFAULT_WEBSITE_SETTINGS.heroBannerPrice).trim(),
    hotlineNumber: String(src.hotlineNumber ?? '').trim(),
    paymentNumber: String(src.paymentNumber ?? '').trim(),
    officeAddress: String(src.officeAddress ?? DEFAULT_WEBSITE_SETTINGS.officeAddress).trim() || DEFAULT_WEBSITE_SETTINGS.officeAddress,
    supportHours: String(src.supportHours ?? DEFAULT_WEBSITE_SETTINGS.supportHours).trim(),
    websiteUrl: cleanedWebsiteUrl,
    facebookUrl: sanitizeWebsiteUrl(src.facebookUrl, DEFAULT_FACEBOOK_URL),
    ftpMovieUrl: sanitizeWebsiteUrl(src.ftpMovieUrl, DEFAULT_WEBSITE_SETTINGS.ftpMovieUrl),
    ftpTvPortalUrl: sanitizeWebsiteUrl(src.ftpTvPortalUrl, DEFAULT_WEBSITE_SETTINGS.ftpTvPortalUrl),
    ftpTvApkUrl: sanitizeWebsiteUrl(src.ftpTvApkUrl, DEFAULT_WEBSITE_SETTINGS.ftpTvApkUrl),
    offerEyebrow: String(src.offerEyebrow ?? DEFAULT_WEBSITE_SETTINGS.offerEyebrow).trim(),
    offerTitle: String(src.offerTitle ?? DEFAULT_WEBSITE_SETTINGS.offerTitle).trim(),
    offerDescription: String(src.offerDescription ?? DEFAULT_WEBSITE_SETTINGS.offerDescription).trim(),
    offerMeta1: String(src.offerMeta1 ?? DEFAULT_WEBSITE_SETTINGS.offerMeta1).trim(),
    offerMeta2: String(src.offerMeta2 ?? DEFAULT_WEBSITE_SETTINGS.offerMeta2).trim(),
    packages,
    galleryPosters,
    ...(typeof src.updatedAt === 'number' && src.updatedAt > 0 ? { updatedAt: src.updatedAt } : {}),
  };
}

export function compressImageToDataUrl(
  source: File | string,
  maxDimension = 1080,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let objectUrl = '';

    const cleanup = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        cleanup();
        resolve(dataUrl);
      } catch (err) {
        cleanup();
        reject(err);
      }
    };

    img.onerror = () => {
      cleanup();
      reject(new Error('ছবিটি পড়া যায়নি'));
    };

    if (typeof source === 'string') {
      img.src = source;
    } else {
      objectUrl = URL.createObjectURL(source);
      img.src = objectUrl;
    }
  });
}

export function getWebsiteSettings(): WebsiteSettings {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.WEBSITE_SETTINGS);
    if (!raw) return DEFAULT_WEBSITE_SETTINGS;
    return normalizeWebsiteSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_WEBSITE_SETTINGS;
  }
}

export function getPublicWebsiteUrl(): string {
  const custom = sanitizeWebsiteUrl(getWebsiteSettings().websiteUrl, '');
  if (custom) return custom.replace(/\/+$/, '');
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'https://ais-pre-hbvyjpehwerlzq3jriptrp-345412917315.asia-northeast1.run.app';
}

export function saveWebsiteSettings(settings: WebsiteSettings, preserveUpdatedAt = false): WebsiteSettings {
  const clean = normalizeWebsiteSettings({
    ...settings,
    updatedAt: preserveUpdatedAt && settings.updatedAt ? settings.updatedAt : Date.now(),
  });
  try {
    localStorage.setItem(SHARED_STORAGE_KEYS.WEBSITE_SETTINGS, JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
  markLocalMutation();
  return clean;
}

// ============== SAVED CLIENT AREAS ==============
const DEFAULT_AREAS = [
  'শিলক বাজার',
  'দক্ষিণ শিলক',
  'কলেজ রোড',
  'পাহাড়তলী',
  'মধ্যপাড়া',
  'বাবুনগর',
];

export function getAreas(business: BusinessLine = 'wifi'): string[] {
  const keys = getKeys(business);
  const clientAreas = getClients(business)
    .map((c) => (c.area || '').trim())
    .filter(Boolean);
  const areaDelCat: DeletedCategoryKey = business === 'dish' ? 'dishAreas' : 'wifiAreas';
  const deletedSet = new Set(
    (getDeletedIds()[areaDelCat] || []).map((a) => String(a || '').trim().toLowerCase()).filter(Boolean)
  );
  const activeClientAreaSet = new Set(clientAreas.map((a) => a.toLowerCase()));

  try {
    const raw = localStorage.getItem(keys.AREAS);
    const parsed: unknown = raw !== null ? JSON.parse(raw) : null;
    const baseList: string[] = Array.isArray(parsed)
      ? parsed.map((a) => String(a || '').trim()).filter(Boolean)
      : clientAreas.length > 0
      ? clientAreas
      : DEFAULT_AREAS;

    const filteredBase = baseList.filter((a) => {
      const norm = a.toLowerCase();
      return activeClientAreaSet.has(norm) || !deletedSet.has(norm);
    });

    const seen = new Set<string>();
    const merged: string[] = [];
    [...filteredBase, ...clientAreas].forEach((a) => {
      const clean = a.trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        merged.push(clean);
      }
    });

    if (raw === null || JSON.stringify(merged) !== raw) {
      localStorage.setItem(keys.AREAS, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return Array.from(
      new Set([...(clientAreas.length > 0 ? clientAreas : DEFAULT_AREAS), ...clientAreas])
    );
  }
}

export function saveAreas(areas: string[], business: BusinessLine = 'wifi'): string[] {
  const keys = getKeys(business);
  const seen = new Set<string>();
  const clean: string[] = [];
  areas.forEach((a) => {
    const trimmed = String(a || '').trim();
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key)) {
      seen.add(key);
      clean.push(trimmed);
    }
  });
  localStorage.setItem(keys.AREAS, JSON.stringify(clean));
  markLocalMutation();
  return clean;
}

export function addArea(areaName: string, business: BusinessLine = 'wifi'): string[] {
  const trimmed = areaName.trim();
  if (!trimmed) return getAreas(business);
  clearDeletedAreaName(trimmed, business);
  const existing = getAreas(business);
  if (existing.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
    return existing;
  }
  return saveAreas([...existing, trimmed], business);
}

export function deleteArea(areaName: string, business: BusinessLine = 'wifi'): string[] {
  const trimmed = areaName.trim();
  const norm = trimmed.toLowerCase();
  const category: DeletedCategoryKey = business === 'dish' ? 'dishAreas' : 'wifiAreas';
  recordDeletedId(category, trimmed);

  const existing = getAreas(business);
  const filtered = existing.filter((a) => a.trim().toLowerCase() !== norm);

  // Also clean up any stored subAreas entry for this deleted area if no active client uses it
  const hasClientsInArea = getClients(business).some(
    (c) => (c.area || '').trim().toLowerCase() === norm
  );
  if (!hasClientsInArea) {
    try {
      const keys = getKeys(business);
      const rawSub = localStorage.getItem(keys.SUB_AREAS);
      if (rawSub) {
        const subMap = JSON.parse(rawSub) as Record<string, string[]>;
        if (subMap && typeof subMap === 'object') {
          let changed = false;
          Object.keys(subMap).forEach((k) => {
            if (k.trim().toLowerCase() === norm) {
              delete subMap[k];
              changed = true;
            }
          });
          if (changed) {
            localStorage.setItem(keys.SUB_AREAS, JSON.stringify(subMap));
          }
        }
      }
    } catch {
      // ignore
    }
  }

  return saveAreas(filtered, business);
}

// ============== SUB-AREAS / PARA PER AREA ==============
export function getSubAreasMap(business: BusinessLine = 'wifi'): Record<string, string[]> {
  const keys = getKeys(business);
  const map: Record<string, string[]> = {};
  try {
    const raw = localStorage.getItem(keys.SUB_AREAS);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string[]>;
      if (parsed && typeof parsed === 'object') {
        Object.entries(parsed).forEach(([k, arr]) => {
          const cleanKey = k.trim();
          if (cleanKey && Array.isArray(arr)) {
            map[cleanKey] = Array.from(
              new Set(arr.map((s) => String(s || '').trim()).filter(Boolean))
            );
          }
        });
      }
    }
  } catch {
    // ignore
  }

  // Merge any subArea present on existing clients
  getClients(business).forEach((c) => {
    const areaName = (c.area || '').trim();
    const sub = (c.subArea || '').trim();
    if (!areaName || !sub) return;
    const matchedKey =
      Object.keys(map).find((k) => k.toLowerCase() === areaName.toLowerCase()) || areaName;
    const list = map[matchedKey] || [];
    if (!list.some((s) => s.toLowerCase() === sub.toLowerCase())) {
      map[matchedKey] = [...list, sub];
    }
  });

  return map;
}

export function getSubAreasForArea(
  areaName: string,
  business: BusinessLine = 'wifi'
): string[] {
  const target = (areaName || '').trim();
  if (!target) return [];
  const map = getSubAreasMap(business);
  const matchedKey = Object.keys(map).find((k) => k.toLowerCase() === target.toLowerCase());
  return matchedKey ? map[matchedKey] : [];
}

export function addSubAreaForArea(
  areaName: string,
  subAreaName: string,
  business: BusinessLine = 'wifi'
): string[] {
  const cleanArea = (areaName || '').trim();
  const cleanSub = (subAreaName || '').trim();
  if (!cleanArea || !cleanSub) return getSubAreasForArea(cleanArea, business);
  const keys = getKeys(business);
  const map = getSubAreasMap(business);
  const matchedKey =
    Object.keys(map).find((k) => k.toLowerCase() === cleanArea.toLowerCase()) || cleanArea;
  const existing = map[matchedKey] || [];
  if (existing.some((s) => s.toLowerCase() === cleanSub.toLowerCase())) {
    return existing;
  }
  const nextList = [...existing, cleanSub];
  map[matchedKey] = nextList;
  localStorage.setItem(keys.SUB_AREAS, JSON.stringify(map));
  markLocalMutation();
  return nextList;
}

export function deleteSubAreaForArea(
  areaName: string,
  subAreaName: string,
  business: BusinessLine = 'wifi'
): string[] {
  const cleanArea = (areaName || '').trim();
  const cleanSub = (subAreaName || '').trim();
  const keys = getKeys(business);
  const map = getSubAreasMap(business);
  const matchedKey = Object.keys(map).find((k) => k.toLowerCase() === cleanArea.toLowerCase());
  if (!matchedKey) return [];
  map[matchedKey] = (map[matchedKey] || []).filter(
    (s) => s.toLowerCase() !== cleanSub.toLowerCase()
  );
  localStorage.setItem(keys.SUB_AREAS, JSON.stringify(map));
  markLocalMutation();
  return map[matchedKey];
}

export function saveSubAreasForArea(
  areaName: string,
  orderedSubAreas: string[],
  business: BusinessLine = 'wifi'
): Record<string, string[]> {
  const cleanArea = (areaName || '').trim();
  const keys = getKeys(business);
  const map = getSubAreasMap(business);
  if (!cleanArea) return map;
  const matchedKey =
    Object.keys(map).find((k) => k.toLowerCase() === cleanArea.toLowerCase()) || cleanArea;
  const seen = new Set<string>();
  const cleaned: string[] = [];
  orderedSubAreas.forEach((raw) => {
    const val = String(raw || '').trim();
    if (val && !seen.has(val.toLowerCase())) {
      seen.add(val.toLowerCase());
      cleaned.push(val);
    }
  });
  map[matchedKey] = cleaned;
  localStorage.setItem(keys.SUB_AREAS, JSON.stringify(map));
  markLocalMutation();
  return map;
}

export function saveSubAreasMap(
  nextMap: Record<string, string[]>,
  business: BusinessLine = 'wifi'
): void {
  const keys = getKeys(business);
  localStorage.setItem(keys.SUB_AREAS, JSON.stringify(nextMap));
  markLocalMutation();
}

/**
 * Group clients cleanly by area (preserving canonical area order) and optionally
 * insert/move `targetClient` at a chosen position within its area (`__START__`,
 * `__END__`, or immediately after a specific sibling client ID), then assign
 * contiguous 1..N global serial numbers.
 */
export function resequenceClientsByArea(
  clientList: Client[],
  areasOrder: string[],
  targetClient?: Client,
  insertAfterClientId?: string,
  matchId?: string
): Client[] {
  const cleanArea = (val?: string) => (val || '').trim() || areasOrder[0] || 'শিলক বাজার';
  const excludeIds = new Set<string>(
    [matchId, targetClient?.id].filter((v): v is string => Boolean(v))
  );

  // Build canonical area order: saved areasOrder first, then any extra areas from clients
  const canonicalKeys: string[] = [];
  const keyToDisplay = new Map<string, string>();
  const registerArea = (raw?: string) => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!keyToDisplay.has(key)) {
      keyToDisplay.set(key, trimmed);
      canonicalKeys.push(key);
    }
  };

  areasOrder.forEach(registerArea);
  clientList.forEach((c) => registerArea(cleanArea(c.area)));
  if (targetClient) {
    registerArea(cleanArea(targetClient.area));
  }

  // Bucket existing clients (excluding targetClient) by normalized area key in current serial order
  const buckets = new Map<string, Client[]>();
  canonicalKeys.forEach((k) => buckets.set(k, []));

  const remaining = clientList
    .filter((c) => !excludeIds.has(c.id))
    .slice()
    .sort((a, b) => (a.serial ?? 999999) - (b.serial ?? 999999));

  remaining.forEach((c) => {
    const areaDisplay = cleanArea(c.area);
    const key = areaDisplay.toLowerCase();
    if (!buckets.has(key)) {
      buckets.set(key, []);
      canonicalKeys.push(key);
    }
    buckets.get(key)!.push(c);
  });

  // Insert targetClient into its area bucket at the requested position
  if (targetClient) {
    const areaDisplay = cleanArea(targetClient.area);
    const key = areaDisplay.toLowerCase();
    if (!buckets.has(key)) {
      buckets.set(key, []);
      canonicalKeys.push(key);
    }
    const bucket = buckets.get(key)!;
    if (insertAfterClientId === '__START__') {
      bucket.unshift(targetClient);
    } else if (insertAfterClientId && insertAfterClientId !== '__END__') {
      const idx = bucket.findIndex((c) => c.id === insertAfterClientId);
      if (idx >= 0) {
        bucket.splice(idx + 1, 0, targetClient);
      } else {
        bucket.push(targetClient);
      }
    } else if (insertAfterClientId === '__END__') {
      bucket.push(targetClient);
    } else {
      // No explicit position passed: insert by targetClient.serial within its area
      const insertIdx = bucket.findIndex(
        (c) => (c.serial ?? 999999) > (targetClient.serial ?? 999999)
      );
      if (insertIdx >= 0) {
        bucket.splice(insertIdx, 0, targetClient);
      } else {
        bucket.push(targetClient);
      }
    }
  }

  const now = Date.now();
  const ordered: Client[] = [];
  let nextSerial = 1;

  canonicalKeys.forEach((key) => {
    const bucket = buckets.get(key) || [];
    bucket.forEach((c) => {
      const assignedSerial = nextSerial++;
      if (c.serial !== assignedSerial) {
        ordered.push({ ...c, serial: assignedSerial, updatedAt: now });
      } else {
        ordered.push(c);
      }
    });
  });

  return ordered;
}

export function resequenceAllClientsByArea(business: BusinessLine = 'dish'): Client[] {
  const existing = getClients(business);
  const areasOrder = getAreas(business);
  const reordered = resequenceClientsByArea(existing, areasOrder);
  saveClients(reordered, business);
  return reordered;
}

// Reset demo data
export function resetToDemoData(business: BusinessLine | 'all' = 'all'): void {
  if (business === 'wifi' || business === 'all') {
    localStorage.setItem(WIFI_STORAGE_KEYS.CLIENTS, JSON.stringify(INITIAL_CLIENTS));
    localStorage.setItem(WIFI_STORAGE_KEYS.COLLECTIONS, JSON.stringify(INITIAL_COLLECTIONS));
    localStorage.setItem(WIFI_STORAGE_KEYS.EDIT_REQUESTS, JSON.stringify(INITIAL_EDIT_REQUESTS));
    localStorage.setItem(WIFI_STORAGE_KEYS.CURRENT_MONTH, getExpectedBillingMonthBn('wifi'));
    localStorage.setItem(WIFI_STORAGE_KEYS.AREAS, JSON.stringify(DEFAULT_AREAS));
  }
  if (business === 'dish' || business === 'all') {
    localStorage.setItem(DISH_STORAGE_KEYS.CLIENTS, JSON.stringify(INITIAL_DISH_CLIENTS));
    localStorage.setItem(DISH_STORAGE_KEYS.COLLECTIONS, JSON.stringify(INITIAL_DISH_COLLECTIONS));
    localStorage.setItem(DISH_STORAGE_KEYS.EDIT_REQUESTS, JSON.stringify(INITIAL_DISH_EDIT_REQUESTS));
    localStorage.setItem(DISH_STORAGE_KEYS.CURRENT_MONTH, getExpectedBillingMonthBn('dish'));
    localStorage.setItem(DISH_STORAGE_KEYS.AREAS, JSON.stringify(DEFAULT_AREAS));
  }
  if (business === 'all') {
    localStorage.setItem(SHARED_STORAGE_KEYS.COMPLAINTS, JSON.stringify(INITIAL_COMPLAINTS));
  }
}

// ============== ROUTER MANAGEMENT HELPERS ==============
export function getRouterManagementUrl(router?: RouterConfig, fallbackIp?: string): string {
  const rawHost = (router?.ip || '').trim() || (fallbackIp || '').trim() || '192.168.0.1';
  const port = (router?.webPort || '').trim();
  const hasProtocol = /^https?:\/\//i.test(rawHost);
  const base = hasProtocol ? rawHost : `http://${rawHost}`;
  if (port && !/:[0-9]+(\/|$)/.test(base.replace(/^https?:\/\//i, ''))) {
    return `${base.replace(/\/+$/, '')}:${port}`;
  }
  return base;
}

export function syncAllWifiRoutersToPppoe(
  overwriteCustom: boolean = false
): { clients: Client[]; updatedCount: number } {
  const list = getClients('wifi');
  let updatedCount = 0;

  const nextList = list.map((c) => {
    const pppoe = (c.pppoeUsername || '').trim();
    if (!pppoe) return c;

    const r = c.router || {
      ip: '192.168.0.1',
      username: pppoe,
      password: pppoe,
      wifiSsid: '',
      model: 'TP-Link Router',
    };

    const curUser = (r.username || '').trim();
    const curPass = (r.password || '').trim();
    const isDefaultUser = !curUser || curUser === 'admin';
    const isDefaultPass = !curPass || curPass === 'admin@scn2026' || curPass === 'admin';

    const nextUser = overwriteCustom || isDefaultUser ? pppoe : curUser;
    const nextPass = overwriteCustom || isDefaultPass ? pppoe : curPass;

    if (nextUser !== r.username || nextPass !== r.password) {
      updatedCount++;
      return {
        ...c,
        router: {
          ...r,
          username: nextUser,
          password: nextPass,
        },
      };
    }
    return c;
  });

  saveClients(nextList, 'wifi');
  return { clients: nextList, updatedCount };
}

// ============== EXPENSES (SEPARATE FOR WIFI & DISH) ==============
export const EXPENSE_CATEGORIES = [
  'ব্যান্ডউইথ / ফিড বিল',
  'বিদ্যুৎ ও অফিস ভাড়া',
  'টেকনিশিয়ান / বেতন',
  'মিস্ত্রি / কমিশন ও সংযোগ খরচ',
  'তার / ডিভাইস / রক্ষণাবেক্ষণ',
  'যাতায়াত ও অন্যান্য',
] as const;

export function getExpenses(business: BusinessLine = 'wifi'): ExpenseRecord[] {
  const keys = getKeys(business);
  try {
    const raw = localStorage.getItem(keys.EXPENSES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveExpenses(expenses: ExpenseRecord[], business: BusinessLine = 'wifi'): void {
  const keys = getKeys(business);
  localStorage.setItem(keys.EXPENSES, JSON.stringify(expenses));
  markLocalMutation();
}

export function addExpense(
  data: {
    month: string;
    date: string;
    category: string;
    title: string;
    amount: number;
    addedBy: string;
    notes?: string;
  },
  business: BusinessLine = 'wifi'
): ExpenseRecord[] {
  const prefix = business === 'dish' ? 'DEXP' : 'EXP';
  const record: ExpenseRecord = {
    id: `${prefix}-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
    businessLine: business,
    month: data.month,
    date: data.date || new Date().toISOString().slice(0, 10),
    category: data.category.trim() || EXPENSE_CATEGORIES[0],
    title: data.title.trim(),
    amount: Math.max(0, Math.round(Number(data.amount) || 0)),
    addedBy: data.addedBy || 'Admin',
    notes: data.notes?.trim() || undefined,
  };
  const updated = [record, ...getExpenses(business)];
  saveExpenses(updated, business);
  return updated;
}

export function updateExpense(
  updatedRecord: ExpenseRecord,
  business: BusinessLine = 'wifi'
): ExpenseRecord[] {
  const list = getExpenses(business).map((e) =>
    e.id === updatedRecord.id
      ? {
          ...updatedRecord,
          businessLine: business,
          amount: Math.max(0, Math.round(Number(updatedRecord.amount) || 0)),
          title: updatedRecord.title.trim(),
          category: updatedRecord.category.trim(),
        }
      : e
  );
  saveExpenses(list, business);
  return list;
}

export function deleteExpense(expenseId: string, business: BusinessLine = 'wifi'): ExpenseRecord[] {
  const list = getExpenses(business).filter((e) => e.id !== expenseId);
  recordDeletedId('expenses', expenseId);
  saveExpenses(list, business);
  return list;
}

// ============== MONTHLY HISTORICAL SNAPSHOTS ==============
export function getMonthlySnapshots(business: BusinessLine = 'wifi'): MonthlySnapshot[] {
  const keys = getKeys(business);
  try {
    const raw = localStorage.getItem(keys.SNAPSHOTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMonthlySnapshots(
  snapshots: MonthlySnapshot[],
  business: BusinessLine = 'wifi'
): void {
  const keys = getKeys(business);
  localStorage.setItem(keys.SNAPSHOTS, JSON.stringify(snapshots));
  markLocalMutation();
}

export function buildMonthlySnapshot(
  month: string,
  business: BusinessLine,
  clients: Client[],
  allCollections: CollectionRecord[],
  allExpenses: ExpenseRecord[]
): MonthlySnapshot {
  const monthCollections = allCollections.filter((c) => c.month === month);
  const monthExpenses = allExpenses.filter((e) => e.month === month);
  const activeClients = clients.filter((c) => c.status === 'active');
  const totalExpected =
    activeClients.reduce((sum, c) => sum + getEffectiveMonthlyBill(c), 0) +
    clients.reduce((sum, c) => sum + (c.previousDue || 0), 0);
  const totalCollected = monthCollections.reduce((sum, c) => sum + c.amount, 0);
  const totalExpense = monthExpenses.reduce((sum, e) => sum + e.amount, 0);
  const totalDue = clients.reduce((sum, c) => sum + getClientTotalDue(c, month), 0);

  return {
    month,
    businessLine: business,
    savedAt: new Date().toISOString(),
    totalClients: clients.length,
    activeClients: activeClients.length,
    totalExpected,
    totalCollected,
    totalExpense,
    netBalance: totalCollected - totalExpense,
    totalDue,
    clients: JSON.parse(JSON.stringify(clients)),
    collections: JSON.parse(JSON.stringify(monthCollections)),
    expenses: JSON.parse(JSON.stringify(monthExpenses)),
  };
}

export function upsertMonthlySnapshot(
  snapshot: MonthlySnapshot,
  business: BusinessLine = 'wifi'
): MonthlySnapshot[] {
  const existing = getMonthlySnapshots(business).filter((s) => s.month !== snapshot.month);
  const next = [snapshot, ...existing];
  saveMonthlySnapshots(next, business);
  return next;
}

// ============== MAIN PORTAL NOTICES ==============
export function getNotices(): PortalNotice[] {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.NOTICES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveNotices(notices: PortalNotice[]): void {
  localStorage.setItem(SHARED_STORAGE_KEYS.NOTICES, JSON.stringify(notices));
  markLocalMutation();
}

export function createNotice(data: {
  title: string;
  message: string;
  target: NoticeTarget;
  createdBy?: string;
}): PortalNotice[] {
  const item: PortalNotice = {
    id: `NTC-${Date.now().toString().slice(-6)}`,
    title: data.title.trim(),
    message: data.message.trim(),
    target: data.target || 'all',
    isActive: true,
    createdAt: new Date().toISOString(),
    createdBy: data.createdBy || 'Admin',
  };
  const updated = [item, ...getNotices()];
  saveNotices(updated);
  return updated;
}

export function updateNotice(notice: PortalNotice): PortalNotice[] {
  const updated = getNotices().map((n) => (n.id === notice.id ? notice : n));
  saveNotices(updated);
  return updated;
}

export function deleteNotice(noticeId: string): PortalNotice[] {
  const updated = getNotices().filter((n) => n.id !== noticeId);
  recordDeletedId('notices', noticeId);
  saveNotices(updated);
  return updated;
}

// ============== AUTH SESSION PERSISTENCE ==============
export function getAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.AUTH_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed || !parsed.isAuthenticated || !parsed.currentRole) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSession): void {
  try {
    localStorage.setItem(SHARED_STORAGE_KEYS.AUTH_SESSION, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function clearAuthSession(): void {
  try {
    localStorage.removeItem(SHARED_STORAGE_KEYS.AUTH_SESSION);
  } catch {
    // ignore
  }
}

// ============== COLLECTOR CASH SETTLEMENTS / HANDOVER ==============
export function getSettlements(business: BusinessLine = 'wifi'): CollectorSettlement[] {
  const keys = getKeys(business);
  try {
    const raw = localStorage.getItem(keys.SETTLEMENTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSettlements(
  list: CollectorSettlement[],
  business: BusinessLine = 'wifi'
): void {
  const keys = getKeys(business);
  localStorage.setItem(keys.SETTLEMENTS, JSON.stringify(list));
  markLocalMutation();
}

export function createSettlement(
  data: {
    month: string;
    date: string;
    collectorId: string;
    collectorName: string;
    amount: number;
    submittedBy: string;
    autoVerify?: boolean;
    notes?: string;
  },
  business: BusinessLine = 'wifi'
): CollectorSettlement[] {
  const prefix = business === 'dish' ? 'DSET' : 'SET';
  const now = new Date().toISOString();
  const record: CollectorSettlement = {
    id: `${prefix}-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
    businessLine: business,
    month: data.month,
    date: data.date || now.slice(0, 10),
    collectorId: data.collectorId,
    collectorName: data.collectorName,
    amount: Math.max(0, Math.round(Number(data.amount) || 0)),
    status: data.autoVerify ? 'verified' : 'pending',
    submittedBy: data.submittedBy,
    verifiedBy: data.autoVerify ? data.submittedBy : undefined,
    verifiedAt: data.autoVerify ? now : undefined,
    notes: data.notes?.trim() || undefined,
    createdAt: now,
  };
  const updated = [record, ...getSettlements(business)];
  saveSettlements(updated, business);
  return updated;
}

export function verifySettlement(
  settlementId: string,
  verifierName: string,
  business: BusinessLine = 'wifi'
): CollectorSettlement[] {
  const now = new Date().toISOString();
  const updated = getSettlements(business).map((s) =>
    s.id === settlementId
      ? {
          ...s,
          status: 'verified' as const,
          verifiedBy: verifierName,
          verifiedAt: now,
        }
      : s
  );
  saveSettlements(updated, business);
  return updated;
}

export function deleteSettlement(
  settlementId: string,
  business: BusinessLine = 'wifi'
): CollectorSettlement[] {
  const updated = getSettlements(business).filter((s) => s.id !== settlementId);
  recordDeletedId('settlements', settlementId);
  saveSettlements(updated, business);
  return updated;
}

// ============== INVENTORY & ASSET TRACKING ==============
export function getInventory(): InventoryItem[] {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.INVENTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveInventory(items: InventoryItem[]): void {
  localStorage.setItem(SHARED_STORAGE_KEYS.INVENTORY, JSON.stringify(items));
  markLocalMutation();
}

export function getInventoryLogs(): InventoryLog[] {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.INVENTORY_LOGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveInventoryLogs(logs: InventoryLog[]): void {
  localStorage.setItem(SHARED_STORAGE_KEYS.INVENTORY_LOGS, JSON.stringify(logs));
  markLocalMutation();
}

export function addInventoryItem(data: {
  name: string;
  category: InventoryCategory;
  unit: 'পিস' | 'মিটার' | 'রোল';
  totalQty: number;
  minStock?: number;
  unitPrice: number;
  serialOrBrand?: string;
  notes?: string;
  actor: string;
}): { items: InventoryItem[]; logs: InventoryLog[] } {
  const now = new Date().toISOString();
  const id = `INV-${Date.now().toString().slice(-6)}`;
  const qty = Math.max(0, Math.round(Number(data.totalQty) || 0));
  const minStock = Math.max(0, Math.round(Number(data.minStock ?? 3) || 0));
  const newItem: InventoryItem = {
    id,
    name: data.name.trim(),
    category: data.category,
    unit: data.unit,
    totalQty: qty,
    usedQty: 0,
    minStock,
    unitPrice: Math.max(0, Math.round(Number(data.unitPrice) || 0)),
    serialOrBrand: data.serialOrBrand?.trim() || undefined,
    notes: data.notes?.trim() || undefined,
    updatedAt: now,
  };
  const items = [newItem, ...getInventory()];
  saveInventory(items);

  const newLog: InventoryLog = {
    id: `INVL-${Date.now().toString().slice(-6)}`,
    itemId: id,
    itemName: newItem.name,
    action: 'stock_in',
    qty,
    note: 'নতুন স্টক এন্ট্রি',
    date: now,
    actor: data.actor,
  };
  const logs = [newLog, ...getInventoryLogs()].slice(0, 200);
  saveInventoryLogs(logs);
  return { items, logs };
}

export function adjustInventoryStock(data: {
  itemId: string;
  action: 'stock_in' | 'issue_client' | 'return';
  qty: number;
  clientId?: string;
  clientName?: string;
  note?: string;
  actor: string;
}): { items: InventoryItem[]; logs: InventoryLog[] } {
  const qty = Math.max(1, Math.round(Number(data.qty) || 0));
  const now = new Date().toISOString();
  let matchedName = '';

  const items = getInventory().map((item) => {
    if (item.id !== data.itemId) return item;
    matchedName = item.name;
    if (data.action === 'stock_in') {
      return { ...item, totalQty: item.totalQty + qty, updatedAt: now };
    }
    if (data.action === 'issue_client') {
      const available = Math.max(0, item.totalQty - item.usedQty);
      const deduct = Math.min(qty, available);
      return { ...item, usedQty: item.usedQty + deduct, updatedAt: now };
    }
    return { ...item, usedQty: Math.max(0, item.usedQty - qty), updatedAt: now };
  });
  saveInventory(items);

  const log: InventoryLog = {
    id: `INVL-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
    itemId: data.itemId,
    itemName: matchedName || data.itemId,
    action: data.action,
    qty,
    clientId: data.clientId,
    clientName: data.clientName,
    note: data.note?.trim() || undefined,
    date: now,
    actor: data.actor,
  };
  const logs = [log, ...getInventoryLogs()].slice(0, 200);
  saveInventoryLogs(logs);
  return { items, logs };
}

export function updateInventoryItemMinStock(itemId: string, minStock: number): InventoryItem[] {
  const cleanMin = Math.max(0, Math.round(Number(minStock) || 0));
  const now = new Date().toISOString();
  const items = getInventory().map((i) =>
    i.id === itemId ? { ...i, minStock: cleanMin, updatedAt: now } : i
  );
  saveInventory(items);
  return items;
}

export function getLowStockInventoryItems(): InventoryItem[] {
  return getInventory().filter((item) => {
    const remaining = Math.max(0, item.totalQty - item.usedQty);
    const threshold = item.minStock !== undefined ? item.minStock : 3;
    return threshold > 0 && remaining <= threshold;
  });
}

export function deleteInventoryItem(itemId: string): InventoryItem[] {
  const items = getInventory().filter((i) => i.id !== itemId);
  recordDeletedId('inventory', itemId);
  saveInventory(items);
  return items;
}

// ============== CLIENT FIBER / OLT SIGNAL MONITORING ==============
export function updateClientSignalInfo(
  clientId: string,
  data: {
    onuRxPower?: number | null;
    tjBoxCode?: string;
    oltPort?: string;
    onuMac?: string;
    signalNote?: string;
  },
  business: BusinessLine = 'wifi'
): Client[] {
  const nowIso = new Date().toISOString();
  const nowTs = Date.now();
  const updated = getClients(business).map((c) => {
    if (c.id !== clientId) return c;
    const rxVal =
      data.onuRxPower === null || data.onuRxPower === undefined || Number.isNaN(Number(data.onuRxPower))
        ? undefined
        : Number(Number(data.onuRxPower).toFixed(2));
    return {
      ...c,
      onuRxPower: rxVal,
      tjBoxCode: data.tjBoxCode !== undefined ? data.tjBoxCode.trim() || undefined : c.tjBoxCode,
      oltPort: data.oltPort !== undefined ? data.oltPort.trim() || undefined : c.oltPort,
      onuMac: data.onuMac !== undefined ? data.onuMac.trim().toUpperCase() || undefined : c.onuMac,
      signalNote: data.signalNote !== undefined ? data.signalNote.trim() || undefined : c.signalNote,
      signalCheckedAt: nowIso,
      updatedAt: nowTs,
    };
  });
  saveClients(updated, business);
  return updated;
}

// ============== ONLINE PAYMENT (bKash/Nagad/Rocket/Bank TrxID) ==============
export function getOnlinePaymentRequests(): OnlinePaymentRequest[] {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.ONLINE_PAYMENT_REQUESTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOnlinePaymentRequests(list: OnlinePaymentRequest[]): void {
  localStorage.setItem(SHARED_STORAGE_KEYS.ONLINE_PAYMENT_REQUESTS, JSON.stringify(list));
  markLocalMutation();
}

export function submitOnlinePaymentRequest(data: {
  businessLine?: BusinessLine;
  client: Client;
  month: string;
  amount: number;
  method: 'bKash' | 'Nagad' | 'Rocket' | 'Bank';
  transactionId: string;
  senderNumber: string;
  notes?: string;
}): { success: boolean; message: string; request?: OnlinePaymentRequest } {
  if (data.client.status !== 'active') {
    return {
      success: false,
      message: 'আপনার সংযোগটি বর্তমানে OFF রয়েছে। সংযোগ চালু করতে অ্যাডমিনের সাথে যোগাযোগ করুন।',
    };
  }
  const cleanAmount = Math.round(Number(data.amount) || 0);
  const cleanTrx = data.transactionId.trim().toUpperCase();
  const cleanSender = data.senderNumber.trim();
  if (cleanAmount <= 0 || !cleanTrx || !cleanSender) {
    return {
      success: false,
      message: 'টাকার পরিমাণ, সেন্ডার মোবাইল এবং Transaction ID (TrxID) সঠিকভাবে লিখুন।',
    };
  }
  const existing = getOnlinePaymentRequests();
  const duplicatePending = existing.find(
    (r) => r.transactionId.toUpperCase() === cleanTrx && r.status !== 'rejected'
  );
  if (duplicatePending) {
    return {
      success: false,
      message: `এই Transaction ID (${cleanTrx}) ইতিমধ্যে সাবমিট করা হয়েছে!`,
    };
  }
  const reqItem: OnlinePaymentRequest = {
    id: `ONL-${Date.now().toString().slice(-7)}-${Math.floor(10 + Math.random() * 89)}`,
    businessLine: data.businessLine || data.client.businessLine || 'wifi',
    clientId: data.client.id,
    clientName: data.client.clientName,
    pppoeUsername: data.client.pppoeUsername,
    mobile: data.client.mobile,
    area: data.client.area,
    subArea: data.client.subArea,
    month: data.month,
    amount: cleanAmount,
    method: data.method,
    transactionId: cleanTrx,
    senderNumber: cleanSender,
    notes: data.notes?.trim() || undefined,
    status: 'pending',
    submittedAt: new Date().toISOString(),
  };
  saveOnlinePaymentRequests([reqItem, ...existing]);
  return {
    success: true,
    message: 'আপনার অনলাইন পেমেন্ট তথ্য সফলভাবে জমা হয়েছে! অ্যাডমিন যাচাই করে অনুমোদন করবেন।',
    request: reqItem,
  };
}

export function reviewOnlinePaymentRequest(params: {
  requestId: string;
  decision: 'approved' | 'rejected';
  reviewerName: string;
  rejectionReason?: string;
}): {
  success: boolean;
  message: string;
  receipt?: CollectionRecord;
  client?: Client;
} {
  const list = getOnlinePaymentRequests();
  const target = list.find((r) => r.id === params.requestId);
  if (!target) {
    return { success: false, message: 'অনলাইন পেমেন্ট অনুরোধ পাওয়া যায়নি।' };
  }
  if (target.status !== 'pending') {
    return { success: false, message: 'এই অনুরোধটি ইতিমধ্যে রিভিউ করা হয়েছে।' };
  }

  const nowIso = new Date().toISOString();
  if (params.decision === 'rejected') {
    const updated = list.map((r) =>
      r.id === params.requestId
        ? {
            ...r,
            status: 'rejected' as const,
            reviewedAt: nowIso,
            reviewedBy: params.reviewerName,
            rejectionReason: params.rejectionReason?.trim() || 'TrxID যাচাই হয়নি',
          }
        : r
    );
    saveOnlinePaymentRequests(updated);
    return { success: true, message: 'অনলাইন পেমেন্ট অনুরোধ বাতিল করা হয়েছে।' };
  }

  const business = target.businessLine || 'wifi';
  const clientsBefore = getClients(business);
  const clientIdx = clientsBefore.findIndex((c) => c.id === target.clientId);
  if (clientIdx === -1) {
    return { success: false, message: 'গ্রাহক ডাটাবেসে পাওয়া যায়নি!' };
  }

  const mappedMethod: 'Cash' | 'bKash' | 'Nagad' | 'Bank' =
    target.method === 'Rocket' ? 'Bank' : target.method;
  const colRes = recordCollection(
    {
      clientId: target.clientId,
      collectorId: 'ONLINE',
      collectorName: `${params.reviewerName} (অনলাইন: ${target.method})`,
      amount: target.amount,
      month: target.month,
      method: mappedMethod,
      transactionId: `${target.method}: ${target.transactionId}`,
      notes: `অনলাইন পেমেন্ট (${target.senderNumber})${target.notes ? ` • ${target.notes}` : ''}`,
    },
    business
  );

  if (!colRes.success || !colRes.receipt) {
    return { success: false, message: colRes.message };
  }

  const updated = list.map((r) =>
    r.id === params.requestId
      ? {
          ...r,
          status: 'approved' as const,
          reviewedAt: nowIso,
          reviewedBy: params.reviewerName,
          receiptId: colRes.receipt!.id,
        }
      : r
  );
  saveOnlinePaymentRequests(updated);

  const updatedClient = getClients(business).find((c) => c.id === target.clientId);
  return {
    success: true,
    message: `অনলাইন পেমেন্ট অনুমোদিত ও রিসিপ্ট ${colRes.receipt.id} তৈরি হয়েছে!`,
    receipt: colRes.receipt,
    client: updatedClient,
  };
}

// ============== CLIENT PACKAGE UPGRADE / ROUTER ORDER REQUESTS ==============
export function getServiceRequests(): ClientServiceRequest[] {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.SERVICE_REQUESTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveServiceRequests(list: ClientServiceRequest[]): void {
  localStorage.setItem(SHARED_STORAGE_KEYS.SERVICE_REQUESTS, JSON.stringify(list));
  markLocalMutation();
}

export function submitServiceRequest(data: {
  client: Client;
  requestType: 'package_change' | 'router_order';
  requestedPackage?: string;
  requestedFee?: number;
  itemName?: string;
  notes?: string;
}): { success: boolean; message: string; request?: ClientServiceRequest } {
  const item: ClientServiceRequest = {
    id: `SRV-${Date.now().toString().slice(-7)}-${Math.floor(10 + Math.random() * 89)}`,
    businessLine: data.client.businessLine || 'wifi',
    clientId: data.client.id,
    clientName: data.client.clientName,
    pppoeUsername: data.client.pppoeUsername,
    mobile: data.client.mobile,
    area: data.client.area,
    requestType: data.requestType,
    currentPackage: data.client.packageSpeed,
    requestedPackage: data.requestedPackage?.trim() || undefined,
    requestedFee: data.requestedFee ? Math.round(Number(data.requestedFee)) : undefined,
    itemName: data.itemName?.trim() || undefined,
    notes: data.notes?.trim() || undefined,
    status: 'pending',
    submittedAt: new Date().toISOString(),
  };
  saveServiceRequests([item, ...getServiceRequests()]);
  return {
    success: true,
    message:
      data.requestType === 'package_change'
        ? 'প্যাকেজ পরিবর্তনের অনুরোধ অ্যাডমিনের কাছে পাঠানো হয়েছে!'
        : 'নতুন রাউটার/ডিভাইস অর্ডার অনুরোধ পাঠানো হয়েছে!',
    request: item,
  };
}

export function reviewServiceRequest(params: {
  requestId: string;
  decision: 'approved' | 'rejected';
  reviewerName: string;
  adminNote?: string;
}): { success: boolean; message: string } {
  const list = getServiceRequests();
  const target = list.find((r) => r.id === params.requestId);
  if (!target) return { success: false, message: 'অনুরোধ পাওয়া যায়নি।' };
  if (target.status !== 'pending') return { success: false, message: 'ইতিমধ্যে প্রক্রিয়াকরণ হয়েছে।' };

  const nowIso = new Date().toISOString();
  if (params.decision === 'approved' && target.requestType === 'package_change' && target.requestedPackage) {
    const business = target.businessLine || 'wifi';
    const nextClients = getClients(business).map((c) => {
      if (c.id !== target.clientId) return c;
      const nextFee = target.requestedFee && target.requestedFee > 0 ? target.requestedFee : c.monthlyFee;
      const discount = Math.min(c.monthlyDiscount || 0, nextFee);
      return {
        ...c,
        packageSpeed: target.requestedPackage!,
        monthlyFee: nextFee,
        currentMonthBill: c.status === 'active' ? Math.max(0, nextFee - discount) : 0,
        updatedAt: Date.now(),
      };
    });
    saveClients(nextClients, business);
  }

  const nextList = list.map((r) =>
    r.id === params.requestId
      ? {
          ...r,
          status: params.decision,
          reviewedAt: nowIso,
          reviewedBy: params.reviewerName,
          adminNote: params.adminNote?.trim() || undefined,
        }
      : r
  );
  saveServiceRequests(nextList);
  return {
    success: true,
    message:
      params.decision === 'approved'
        ? 'অনুরোধ অনুমোদিত হয়েছে এবং গ্রাহকের তথ্য আপডেট করা হয়েছে!'
        : 'অনুরোধ বাতিল করা হয়েছে।',
  };
}

// ============== BILLING AUTOMATION CONFIG & OVERDUE CUTOFF ==============
export const DEFAULT_BILLING_AUTOMATION_CONFIG: BillingAutomationConfig = {
  enabled: false,
  cutoffDay: 10,
  autoMikrotikDisable: false,
  autoReconnectOnPay: true,
};

export function getBillingAutomationConfig(): BillingAutomationConfig {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.BILLING_AUTOMATION_CONFIG);
    if (!raw) return DEFAULT_BILLING_AUTOMATION_CONFIG;
    return { ...DEFAULT_BILLING_AUTOMATION_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_BILLING_AUTOMATION_CONFIG;
  }
}

export function saveBillingAutomationConfig(cfg: BillingAutomationConfig): BillingAutomationConfig {
  const clean: BillingAutomationConfig = {
    enabled: Boolean(cfg.enabled),
    cutoffDay: Math.max(1, Math.min(28, Math.round(Number(cfg.cutoffDay) || 10))),
    autoMikrotikDisable: Boolean(cfg.autoMikrotikDisable),
    autoReconnectOnPay: Boolean(cfg.autoReconnectOnPay),
    lastCutoffRunAt: cfg.lastCutoffRunAt,
    lastCutoffCount: cfg.lastCutoffCount,
    lastCutoffDetails: cfg.lastCutoffDetails,
  };
  localStorage.setItem(SHARED_STORAGE_KEYS.BILLING_AUTOMATION_CONFIG, JSON.stringify(clean));
  markLocalMutation();
  return clean;
}

export function getOverdueClientsForCutoff(
  business: BusinessLine = 'wifi',
  includePreviousDueOnly = false
): { client: Client; totalDue: number; previousDue: number; currentDue: number }[] {
  return getClients(business)
    .filter((c) => c.status === 'active')
    .map((c) => {
      const due = getClientTotalDue(c);
      const prevDue = Math.max(0, c.previousDue || 0);
      const currDue = Math.max(0, due - prevDue);
      return { client: c, totalDue: due, previousDue: prevDue, currentDue: currDue };
    })
    .filter((row) => (includePreviousDueOnly ? row.previousDue > 0 : row.totalDue > 0));
}

export function executeBillingCutoffForClients(
  clientIds: string[],
  reason = 'অটো কাটঅফ: মেয়াদোত্তীর্ণ বকেয়া বিল',
  business: BusinessLine = 'wifi'
): { updatedCount: number; affectedClients: Client[] } {
  const idSet = new Set(clientIds);
  if (idSet.size === 0) return { updatedCount: 0, affectedClients: [] };
  const affected: Client[] = [];
  const nowTs = Date.now();
  const updated = getClients(business).map((c) => {
    if (!idSet.has(c.id) || c.status !== 'active') return c;
    const nextClient: Client = {
      ...c,
      status: 'inactive',
      inactiveReason: reason,
      currentMonthBill: 0,
      updatedAt: nowTs,
    };
    affected.push(nextClient);
    return nextClient;
  });
  if (affected.length > 0) {
    saveClients(updated, business);
    const cfg = getBillingAutomationConfig();
    saveBillingAutomationConfig({
      ...cfg,
      lastCutoffRunAt: new Date().toISOString(),
      lastCutoffCount: affected.length,
      lastCutoffDetails: `${affected.length} জন গ্রাহক বকেয়ার কারণে OFF হয়েছে`,
    });
  }
  return { updatedCount: affected.length, affectedClients: affected };
}

export function getLastBackupAt(): string {
  try {
    return localStorage.getItem(SHARED_STORAGE_KEYS.LAST_BACKUP_AT) || '';
  } catch {
    return '';
  }
}

export function setLastBackupAt(iso: string): void {
  try {
    localStorage.setItem(SHARED_STORAGE_KEYS.LAST_BACKUP_AT, iso);
    markLocalMutation();
  } catch {
    // ignore
  }
}

// ============== OLT & UPSTREAM ISP MAC PORTAL CONFIG ==============
export const DEFAULT_MIKROTIK_CONFIG: MikrotikConfig = {
  host: '',
  port: '80',
  username: 'admin',
  password: '',
  useHttps: false,
  autoDisableOnOffStatus: false,
  ispPortalName: 'Upstream ISP MAC Portal',
  ispPortalUrl: '',
  ispPortalUsername: '',
  oltBrand: 'VSOL / BDCOM / C-Data OLT',
  oltLocalIp: '',
  perMacCost: 0,
};

export function getMikrotikConfig(): MikrotikConfig {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.MIKROTIK_CONFIG);
    if (!raw) return DEFAULT_MIKROTIK_CONFIG;
    return { ...DEFAULT_MIKROTIK_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_MIKROTIK_CONFIG;
  }
}

export function saveMikrotikConfig(cfg: MikrotikConfig): MikrotikConfig {
  const clean: MikrotikConfig = {
    host: (cfg.host || '').trim(),
    port: (cfg.port || '').trim() || (cfg.useHttps ? '443' : '80'),
    username: (cfg.username || '').trim() || 'admin',
    password: '',
    useHttps: Boolean(cfg.useHttps),
    autoDisableOnOffStatus: Boolean(cfg.autoDisableOnOffStatus),
    lastSyncedAt: cfg.lastSyncedAt,
    ispPortalName: (cfg.ispPortalName || '').trim() || 'Upstream ISP MAC Portal',
    ispPortalUrl: (cfg.ispPortalUrl || '').trim(),
    ispPortalUsername: (cfg.ispPortalUsername || '').trim(),
    oltBrand: (cfg.oltBrand || '').trim() || 'VSOL / BDCOM / C-Data OLT',
    oltLocalIp: (cfg.oltLocalIp || '').trim(),
    perMacCost: Math.max(0, Math.round(Number(cfg.perMacCost) || 0)),
  };
  localStorage.setItem(SHARED_STORAGE_KEYS.MIKROTIK_CONFIG, JSON.stringify(clean));
  markLocalMutation();
  return clean;
}

// ============== DUE REMINDED TODAY TRACKER ==============
export function getRemindedTodayMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEYS.DUE_REMINDED);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return {};
  }
}

export function markClientRemindedToday(clientId: string): Record<string, string> {
  const today = new Date().toISOString().slice(0, 10);
  const next = { ...getRemindedTodayMap(), [clientId]: today };
  try {
    localStorage.setItem(SHARED_STORAGE_KEYS.DUE_REMINDED, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

// ============== FULL STATE SNAPSHOT FOR CROSS-DEVICE SYNC ==============
export function exportFullStateSnapshot(): AppSyncState {
  return {
    wifi: {
      clients: getClients('wifi'),
      collections: getCollections('wifi'),
      editRequests: getEditRequests('wifi'),
      expenses: getExpenses('wifi'),
      settlements: getSettlements('wifi'),
      monthlySnapshots: getMonthlySnapshots('wifi'),
      currentMonth: getCurrentMonth('wifi'),
      areas: getAreas('wifi'),
      subAreas: getSubAreasMap('wifi'),
    },
    dish: {
      clients: getClients('dish'),
      collections: getCollections('dish'),
      editRequests: getEditRequests('dish'),
      expenses: getExpenses('dish'),
      settlements: getSettlements('dish'),
      monthlySnapshots: getMonthlySnapshots('dish'),
      currentMonth: getCurrentMonth('dish'),
      areas: getAreas('dish'),
      subAreas: getSubAreasMap('dish'),
    },
    complaints: getComplaints(),
    notices: getNotices(),
    collectors: getCollectors(),
    portalPasswords: getPortalPasswords(),
    whatsAppConfig: getWhatsAppConfig(),
    websiteSettings: getWebsiteSettings(),
    inventory: getInventory(),
    inventoryLogs: getInventoryLogs(),
    mikrotikConfig: getMikrotikConfig(),
    onlinePaymentRequests: getOnlinePaymentRequests(),
    serviceRequests: getServiceRequests(),
    billingAutomationConfig: getBillingAutomationConfig(),
    lastBackupAt: getLastBackupAt() || undefined,
    gasScriptUrl: (() => {
      try {
        return localStorage.getItem(SHARED_STORAGE_KEYS.GAS_URL) || '';
      } catch {
        return '';
      }
    })(),
    initialDuesClearedV1: localStorage.getItem(INITIAL_DUES_CLEARED_V1_KEY) === '1',
    clientUpdatedAt: getLastLocalMutationAt() || Date.now(),
    deletedIds: getDeletedIds(),
  };
}

export function hasMeaningfulLocalData(): boolean {
  const state = exportFullStateSnapshot();
  const hasClients = state.wifi.clients.length > 0 || state.dish.clients.length > 0;
  const hasCollections = state.wifi.collections.length > 0 || state.dish.collections.length > 0;
  const hasExpenses = state.wifi.expenses.length > 0 || state.dish.expenses.length > 0;
  const hasSettlements =
    (state.wifi.settlements?.length || 0) > 0 || (state.dish.settlements?.length || 0) > 0;
  const hasSnapshots =
    state.wifi.monthlySnapshots.length > 0 || state.dish.monthlySnapshots.length > 0;
  const hasComplaints = state.complaints.length > 0;
  const hasNotices = state.notices.length > 0;
  const hasInventory = (state.inventory?.length || 0) > 0;
  const hasOnlinePay = (state.onlinePaymentRequests?.length || 0) > 0;
  const hasSrvReq = (state.serviceRequests?.length || 0) > 0;
  const customPasswords =
    JSON.stringify(state.portalPasswords) !== JSON.stringify(DEFAULT_PORTAL_PASSWORDS);
  const customCollectors =
    JSON.stringify(state.collectors) !== JSON.stringify(INITIAL_COLLECTORS);
  return (
    hasClients ||
    hasCollections ||
    hasExpenses ||
    hasSettlements ||
    hasSnapshots ||
    hasComplaints ||
    hasNotices ||
    hasInventory ||
    hasOnlinePay ||
    hasSrvReq ||
    customPasswords ||
    customCollectors
  );
}

export function applyRemoteStateSnapshot(state: Partial<AppSyncState>): void {
  if (!state || typeof state !== 'object') return;
  suppressMutationTracking = true;
  try {
    localStorage.setItem(CLEAN_SLATE_KEY, '1');
    localStorage.setItem(ROUTER_PPPOE_SYNC_V1_KEY, '1');
    if (state.initialDuesClearedV1) {
      localStorage.setItem(INITIAL_DUES_CLEARED_V1_KEY, '1');
    }

    if (state.deletedIds && typeof state.deletedIds === 'object') {
      saveDeletedIds(state.deletedIds);
    }

    const expectedWifiMonth = getExpectedBillingMonthBn('wifi');
    const expectedDishMonth = getExpectedBillingMonthBn('dish');
    if (state.wifi) {
      if (Array.isArray(state.wifi.clients)) saveClients(state.wifi.clients, 'wifi');
      if (Array.isArray(state.wifi.collections)) saveCollections(state.wifi.collections, 'wifi');
      if (Array.isArray(state.wifi.editRequests)) saveEditRequests(state.wifi.editRequests, 'wifi');
      if (Array.isArray(state.wifi.expenses)) saveExpenses(state.wifi.expenses, 'wifi');
      if (Array.isArray(state.wifi.settlements)) saveSettlements(state.wifi.settlements, 'wifi');
      if (Array.isArray(state.wifi.monthlySnapshots))
        saveMonthlySnapshots(state.wifi.monthlySnapshots, 'wifi');
      if (state.wifi.currentMonth) {
        const cmp = compareMonths(state.wifi.currentMonth, expectedWifiMonth);
        setCurrentMonth(cmp !== null && cmp > 0 ? expectedWifiMonth : state.wifi.currentMonth, 'wifi');
      }
      if (Array.isArray(state.wifi.areas)) saveAreas(state.wifi.areas, 'wifi');
      if (state.wifi.subAreas && typeof state.wifi.subAreas === 'object')
        saveSubAreasMap(state.wifi.subAreas, 'wifi');
    }

    if (state.dish) {
      if (Array.isArray(state.dish.clients)) saveClients(state.dish.clients, 'dish');
      if (Array.isArray(state.dish.collections)) saveCollections(state.dish.collections, 'dish');
      if (Array.isArray(state.dish.editRequests)) saveEditRequests(state.dish.editRequests, 'dish');
      if (Array.isArray(state.dish.expenses)) saveExpenses(state.dish.expenses, 'dish');
      if (Array.isArray(state.dish.settlements)) saveSettlements(state.dish.settlements, 'dish');
      if (Array.isArray(state.dish.monthlySnapshots))
        saveMonthlySnapshots(state.dish.monthlySnapshots, 'dish');
      if (state.dish.currentMonth) {
        const cmp = compareMonths(state.dish.currentMonth, expectedDishMonth);
        setCurrentMonth(cmp !== null && cmp > 0 ? expectedDishMonth : state.dish.currentMonth, 'dish');
      }
      if (Array.isArray(state.dish.areas)) saveAreas(state.dish.areas, 'dish');
      if (state.dish.subAreas && typeof state.dish.subAreas === 'object')
        saveSubAreasMap(state.dish.subAreas, 'dish');
    }

    if (Array.isArray(state.complaints)) saveComplaints(state.complaints);
    if (Array.isArray(state.notices)) saveNotices(state.notices);
    if (Array.isArray(state.collectors) && state.collectors.length > 0) {
      localStorage.setItem(SHARED_STORAGE_KEYS.COLLECTORS, JSON.stringify(state.collectors));
    }
    if (state.portalPasswords && typeof state.portalPasswords === 'object') {
      localStorage.setItem(
        SHARED_STORAGE_KEYS.PASSWORDS,
        JSON.stringify({ ...DEFAULT_PORTAL_PASSWORDS, ...state.portalPasswords })
      );
    }
    if (state.whatsAppConfig && typeof state.whatsAppConfig === 'object') {
      saveWhatsAppConfig(state.whatsAppConfig);
    }
    if (state.websiteSettings && typeof state.websiteSettings === 'object') {
      saveWebsiteSettings(state.websiteSettings, true);
    }
    if (Array.isArray(state.inventory)) saveInventory(state.inventory);
    if (Array.isArray(state.inventoryLogs)) saveInventoryLogs(state.inventoryLogs);
    if (state.mikrotikConfig && typeof state.mikrotikConfig === 'object') {
      saveMikrotikConfig(state.mikrotikConfig);
    }
    if (Array.isArray(state.onlinePaymentRequests)) {
      saveOnlinePaymentRequests(state.onlinePaymentRequests);
    }
    if (Array.isArray(state.serviceRequests)) {
      saveServiceRequests(state.serviceRequests);
    }
    if (state.billingAutomationConfig && typeof state.billingAutomationConfig === 'object') {
      saveBillingAutomationConfig(state.billingAutomationConfig);
    }
    if (typeof state.lastBackupAt === 'string' && state.lastBackupAt) {
      try {
        localStorage.setItem(SHARED_STORAGE_KEYS.LAST_BACKUP_AT, state.lastBackupAt);
      } catch {
        // ignore
      }
    }
    if (typeof state.gasScriptUrl === 'string' && state.gasScriptUrl.trim()) {
      try {
        localStorage.setItem(SHARED_STORAGE_KEYS.GAS_URL, state.gasScriptUrl.trim());
      } catch {
        // ignore
      }
    }

    localStorage.removeItem(SYNC_META_KEYS.PENDING_PUSH);
    if (typeof state.clientUpdatedAt === 'number' && state.clientUpdatedAt > 0) {
      localStorage.setItem(SYNC_META_KEYS.LAST_MUTATION_AT, String(state.clientUpdatedAt));
    }
  } catch (e) {
    console.error('Failed to apply remote sync snapshot:', e);
  } finally {
    suppressMutationTracking = false;
  }
}
