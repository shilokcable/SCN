import { AppSyncState, BusinessLine, Client, CollectionRecord, Complaint, EditRequest } from '../types/isp';
import { mergeAppSyncStates } from './stateMerge';
import {
  applyRemoteStateSnapshot,
  exportFullStateSnapshot,
  getAreas,
  getClients,
  getCollections,
  getComplaints,
  getCurrentMonth,
  getEditRequests,
  getLastLocalMutationAt,
  hasMeaningfulLocalData,
  hasPendingLocalMutation,
  saveAreas,
  saveClients,
  saveCollections,
  saveComplaints,
  saveEditRequests,
  setCurrentMonth,
} from './storage';

const GAS_URL_KEY = 'scn_isp_gas_script_url';
const GAS_LAST_SYNC_KEY = 'scn_isp_gas_last_sync';

function getEnvGasUrl(): string {
  try {
    const envObj = (import.meta as unknown as { env?: Record<string, string> }).env;
    return (envObj?.VITE_GAS_SCRIPT_URL || '').trim();
  } catch {
    return '';
  }
}

export function getGasScriptUrl(): string {
  try {
    return (localStorage.getItem(GAS_URL_KEY) || '').trim() || getEnvGasUrl();
  } catch {
    return getEnvGasUrl();
  }
}

export function saveGasScriptUrl(url: string): void {
  try {
    localStorage.setItem(GAS_URL_KEY, url.trim());
  } catch {
    // ignore storage quota errors
  }
}

export function clearGasScriptUrl(): void {
  try {
    localStorage.removeItem(GAS_URL_KEY);
    localStorage.removeItem(GAS_LAST_SYNC_KEY);
  } catch {
    // ignore
  }
}

export async function saveGasScriptUrlToServer(
  url: string
): Promise<{ ok: boolean; hydrated?: boolean; version?: number }> {
  try {
    const res = await fetch('/api/sync/gas-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gasScriptUrl: url.trim() }),
    });
    if (!res.ok) return { ok: false };
    return (await res.json()) as { ok: boolean; hydrated?: boolean; version?: number };
  } catch {
    return { ok: false };
  }
}

export async function fetchGasConfigStatusFromServer(): Promise<{
  gasScriptUrl: string;
  envConfigured: boolean;
}> {
  try {
    const res = await fetch('/api/sync/gas-config', { cache: 'no-store' });
    if (!res.ok) return { gasScriptUrl: '', envConfigured: false };
    const data = (await res.json()) as {
      ok?: boolean;
      gasScriptUrl?: string;
      envConfigured?: boolean;
    };
    return {
      gasScriptUrl: typeof data.gasScriptUrl === 'string' ? data.gasScriptUrl.trim() : '',
      envConfigured: Boolean(data.envConfigured),
    };
  } catch {
    return { gasScriptUrl: '', envConfigured: false };
  }
}

export async function fetchGasScriptUrlFromServer(): Promise<string> {
  const status = await fetchGasConfigStatusFromServer();
  return status.gasScriptUrl;
}

export function getGasLastSync(): string | null {
  try {
    return localStorage.getItem(GAS_LAST_SYNC_KEY);
  } catch {
    return null;
  }
}

export function setGasLastSync(iso?: string): string {
  const ts = iso || new Date().toISOString();
  try {
    localStorage.setItem(GAS_LAST_SYNC_KEY, ts);
  } catch {
    // ignore
  }
  return ts;
}

export function validateGasScriptUrl(rawUrl: string): { valid: boolean; error?: string; warning?: string } {
  const url = rawUrl.trim();
  if (!url) {
    return { valid: false, error: 'অনুগ্রহ করে আপনার Google Apps Script Web App URL পেস্ট করুন।' };
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { valid: false, error: 'সঠিক URL দিন (যেমন: https://script.google.com/macros/s/.../exec)' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'URL অবশ্যই https:// দিয়ে শুরু হতে হবে।' };
  }
  if (url.includes('/edit')) {
    return {
      valid: false,
      error: 'আপনি Apps Script এডিটর লিংক (/edit) দিয়েছেন! Deploy → New deployment → Web app থেকে পাওয়া /exec লিংকটি দিন।',
    };
  }
  if (!parsed.hostname.includes('script.google.com') && !parsed.hostname.includes('script.googleusercontent.com')) {
    return {
      valid: true,
      warning: 'এটি সাধারণ script.google.com URL-এর মতো দেখাচ্ছে না, তবুও চেষ্টা করা হচ্ছে।',
    };
  }
  return { valid: true };
}

function buildActionUrl(baseUrl: string, action: string): string {
  const sep = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${sep}action=${encodeURIComponent(action)}`;
}

export async function testGasConnection(url: string): Promise<{
  ok: boolean;
  message: string;
  currentMonth?: string;
  clientsCount?: number;
  dishClientsCount?: number;
  totalClientsCount?: number;
  collectionsCount?: number;
  stateUpdatedAt?: number;
  isOutdatedScript?: boolean;
}> {
  try {
    const res = await fetch(buildActionUrl(url.trim(), 'ping'), {
      method: 'GET',
      redirect: 'follow',
    });
    const text = await res.text();
    let data: {
      success?: boolean;
      message?: string;
      currentMonth?: string;
      clientsCount?: number;
      dishClientsCount?: number;
      totalClientsCount?: number;
      collectionsCount?: number;
      stateUpdatedAt?: number;
    };
    try {
      data = JSON.parse(text);
    } catch {
      return {
        ok: false,
        message: 'সার্ভার থেকে JSON পাওয়া যায়নি। Code.gs আপডেট করে আবার New deployment → Anyone হিসেবে Deploy করুন।',
      };
    }
    if (data.success) {
      const totalClientsCount =
        typeof data.totalClientsCount === 'number'
          ? data.totalClientsCount
          : (typeof data.clientsCount === 'number' ? data.clientsCount : 0) +
            (typeof data.dishClientsCount === 'number' ? data.dishClientsCount : 0);
      const isOutdatedScript = typeof data.collectionsCount !== 'number';
      return {
        ok: true,
        message: data.message || 'Google Sheet সংযুক্ত হয়েছে!',
        currentMonth: data.currentMonth,
        clientsCount: data.clientsCount,
        dishClientsCount: data.dishClientsCount,
        totalClientsCount,
        collectionsCount: typeof data.collectionsCount === 'number' ? data.collectionsCount : undefined,
        stateUpdatedAt: typeof data.stateUpdatedAt === 'number' ? data.stateUpdatedAt : undefined,
        isOutdatedScript,
      };
    }
    return { ok: false, message: data.message || 'সংযোগ ব্যর্থ হয়েছে।' };
  } catch (err) {
    return {
      ok: false,
      message: `নেটওয়ার্ক/CORS সমস্যা: ${err instanceof Error ? err.message : 'সংযোগ করা যায়নি'}। Deploy করার সময় "Who has access: Anyone" সিলেক্ট করা আছে কিনা দেখুন।`,
    };
  }
}

interface LedgerPayload {
  clients: Client[];
  collections: CollectionRecord[];
  editRequests: EditRequest[];
  currentMonth: string;
}

export async function pullFromGas(
  url: string,
  options?: { mergeWithLocal?: boolean }
): Promise<{
  ok: boolean;
  message: string;
  data?: {
    wifi: LedgerPayload;
    dish: LedgerPayload;
    complaints: Complaint[];
  };
}> {
  const cleanUrl = url.trim();
  try {
    const res = await fetch(buildActionUrl(cleanUrl, 'getAllData'), {
      method: 'GET',
      redirect: 'follow',
    });
    const text = await res.text();
    let data: {
      success?: boolean;
      wifi?: LedgerPayload;
      dish?: LedgerPayload;
      complaints?: Complaint[];
      fullState?: Partial<AppSyncState> | null;
      clients?: Client[];
      collections?: CollectionRecord[];
      editRequests?: EditRequest[];
      currentMonth?: string;
      message?: string;
    };
    try {
      data = JSON.parse(text);
    } catch {
      return {
        ok: false,
        message: 'Google Sheet থেকে সঠিক ডেটা ফরম্যাট পাওয়া যায়নি। Code.gs আপডেট করে Deploy করুন।',
      };
    }

    if (!data.success) {
      return { ok: false, message: data.message || 'ডেটা লোড করা যায়নি।' };
    }

    const wifi: LedgerPayload = data.wifi || {
      clients: Array.isArray(data.clients) ? data.clients : [],
      collections: Array.isArray(data.collections) ? data.collections : [],
      editRequests: Array.isArray(data.editRequests) ? data.editRequests : [],
      currentMonth: data.currentMonth || 'নভেম্বর ২০২৬',
    };

    const dish: LedgerPayload = data.dish || {
      clients: [],
      collections: [],
      editRequests: [],
      currentMonth: 'নভেম্বর ২০২৬',
    };

    const complaints = Array.isArray(data.complaints) ? data.complaints : [];

    // If Code.gs returned a full SCN_SystemState snapshot AND it has at least as many clients as the Sheet tabs,
    // restore everything (including expenses, settlements, discounts, OLT/MAC, passwords, areas).
    // Otherwise (e.g. after restoring Google Sheet Version History), load directly from the Sheet tabs!
    const fullState = data.fullState;
    const fullWifiCount = Array.isArray(fullState?.wifi?.clients) ? fullState.wifi.clients.length : 0;
    const fullDishCount = Array.isArray(fullState?.dish?.clients) ? fullState.dish.clients.length : 0;
    const sheetTabTotal = wifi.clients.length + dish.clients.length;
    const hasFullState =
      fullState &&
      typeof fullState === 'object' &&
      fullState.wifi &&
      Array.isArray(fullState.wifi.clients) &&
      fullWifiCount + fullDishCount >= sheetTabTotal;

    const sheetTabAsState: Partial<AppSyncState> = {
      wifi: {
        clients: wifi.clients,
        collections: wifi.collections,
        editRequests: wifi.editRequests,
        expenses: [],
        settlements: [],
        monthlySnapshots: [],
        currentMonth: wifi.currentMonth,
        areas: wifi.clients.map((c) => (c.area || '').trim()).filter(Boolean),
      },
      dish: {
        clients: dish.clients,
        collections: dish.collections,
        editRequests: dish.editRequests,
        expenses: [],
        settlements: [],
        monthlySnapshots: [],
        currentMonth: dish.currentMonth,
        areas: dish.clients.map((c) => (c.area || '').trim()).filter(Boolean),
      },
      complaints,
      gasScriptUrl: cleanUrl,
      clientUpdatedAt: 0,
    };

    const shouldMergeLocal = Boolean(options?.mergeWithLocal || hasPendingLocalMutation()) && hasMeaningfulLocalData();
    if (hasFullState && fullState) {
      const mergedFromSheet = mergeAppSyncStates(sheetTabAsState, {
        ...fullState,
        gasScriptUrl: cleanUrl,
      });
      const finalState = shouldMergeLocal
        ? mergeAppSyncStates(exportFullStateSnapshot(), mergedFromSheet)
        : mergedFromSheet;
      applyRemoteStateSnapshot(finalState);
    } else if (shouldMergeLocal) {
      const finalState = mergeAppSyncStates(exportFullStateSnapshot(), sheetTabAsState);
      applyRemoteStateSnapshot(finalState);
    } else {
      const mergePreservedFields = (incoming: Client[], line: BusinessLine): Client[] => {
        const existingMap = new Map(getClients(line).map((c) => [c.id, c]));
        return incoming.map((inc) => {
          const local = existingMap.get(inc.id);
          if (!local) return inc;
          return {
            ...inc,
            monthlyDiscount:
              inc.monthlyDiscount !== undefined ? inc.monthlyDiscount : local.monthlyDiscount,
            discountNote: inc.discountNote !== undefined ? inc.discountNote : local.discountNote,
            advanceBalance:
              inc.advanceBalance !== undefined ? inc.advanceBalance : local.advanceBalance,
            billingExemptMonth:
              inc.billingExemptMonth !== undefined
                ? inc.billingExemptMonth
                : local.billingExemptMonth,
            billingExemptAmount:
              inc.billingExemptAmount !== undefined
                ? inc.billingExemptAmount
                : local.billingExemptAmount,
            portalPassword:
              inc.portalPassword !== undefined ? inc.portalPassword : local.portalPassword,
            lastPaymentDate:
              inc.lastPaymentDate !== undefined ? inc.lastPaymentDate : local.lastPaymentDate,
            lastPaymentCollector:
              inc.lastPaymentCollector !== undefined
                ? inc.lastPaymentCollector
                : local.lastPaymentCollector,
            paidUntilMonth:
              inc.paidUntilMonth !== undefined ? inc.paidUntilMonth : local.paidUntilMonth,
            billingStartMonth:
              inc.billingStartMonth !== undefined
                ? inc.billingStartMonth
                : local.billingStartMonth,
            billingOffMonths:
              inc.billingOffMonths !== undefined ? inc.billingOffMonths : local.billingOffMonths,
            billingLedgerNote:
              inc.billingLedgerNote !== undefined
                ? inc.billingLedgerNote
                : local.billingLedgerNote,
            oltPort: inc.oltPort !== undefined ? inc.oltPort : local.oltPort,
            onuMac: inc.onuMac !== undefined ? inc.onuMac : local.onuMac,
          };
        });
      };

      const mergedWifiClients = mergePreservedFields(wifi.clients, 'wifi');
      const mergedDishClients = mergePreservedFields(dish.clients, 'dish');

      saveClients(mergedWifiClients, 'wifi');
      saveCollections(wifi.collections, 'wifi');
      saveEditRequests(wifi.editRequests, 'wifi');
      setCurrentMonth(wifi.currentMonth, 'wifi');
      const wifiAreas = mergedWifiClients.map((c) => (c.area || '').trim()).filter(Boolean);
      if (wifiAreas.length > 0) {
        saveAreas([...getAreas('wifi'), ...wifiAreas], 'wifi');
      }

      if (data.dish) {
        saveClients(mergedDishClients, 'dish');
        saveCollections(dish.collections, 'dish');
        saveEditRequests(dish.editRequests, 'dish');
        setCurrentMonth(dish.currentMonth, 'dish');
        const dishAreas = mergedDishClients.map((c) => (c.area || '').trim()).filter(Boolean);
        if (dishAreas.length > 0) {
          saveAreas([...getAreas('dish'), ...dishAreas], 'dish');
        }
      }

      if (Array.isArray(data.complaints)) {
        saveComplaints(complaints);
      }
    }

    saveGasScriptUrl(cleanUrl);
    setGasLastSync();

    const loadedWifiCount = getClients('wifi').length;
    const loadedDishCount = getClients('dish').length;
    const loadedComplaintsCount = getComplaints().length;

    return {
      ok: true,
      message: `সিঙ্ক সম্পন্ন! WiFi (${loadedWifiCount}), Dish (${loadedDishCount}), অভিযোগ (${loadedComplaintsCount}) লোড হয়েছে।`,
      data: {
        wifi: { ...wifi, clients: getClients('wifi') },
        dish: { ...dish, clients: getClients('dish') },
        complaints: getComplaints(),
      },
    };
  } catch (err) {
    return {
      ok: false,
      message: `লোড ব্যর্থ: ${err instanceof Error ? err.message : 'নেটওয়ার্ক ত্রুটি'}`,
    };
  }
}

async function postToGas(
  url: string,
  action: string,
  payload: unknown,
  businessLine?: BusinessLine
): Promise<{ ok: boolean; message: string }> {
  if (!url) return { ok: false, message: 'No Script URL configured' };
  try {
    const bodyStr = JSON.stringify({ action, payload, businessLine });
    const res = await fetch(url.trim(), {
      method: 'POST',
      redirect: 'follow',
      ...(bodyStr.length < 60000 ? { keepalive: true } : {}),
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: bodyStr,
    });
    const text = await res.text();
    try {
      const json = JSON.parse(text) as { success?: boolean; message?: string };
      if (json.success) {
        setGasLastSync();
        return { ok: true, message: json.message || 'Google Sheet-এ সেভ হয়েছে!' };
      }
      return { ok: false, message: json.message || 'Google Sheet আপডেট ব্যর্থ হয়েছে।' };
    } catch {
      return { ok: false, message: 'Google Sheet থেকে সঠিক উত্তর পাওয়া যায়নি।' };
    }
  } catch (err) {
    return {
      ok: false,
      message: `সিঙ্ক ত্রুটি: ${err instanceof Error ? err.message : 'নেটওয়ার্ক সমস্যা'}`,
    };
  }
}

export async function pushAllToGas(
  url: string,
  allData: {
    wifi: LedgerPayload;
    dish: LedgerPayload;
    complaints: Complaint[];
    fullState?: AppSyncState;
  }
): Promise<{ ok: boolean; message: string }> {
  const fullState = allData.fullState || {
    ...exportFullStateSnapshot(),
    gasScriptUrl: url.trim(),
  };
  return postToGas(url, 'pushAllData', {
    ...allData,
    fullState,
  });
}

let autoBackupTimer: number | null = null;
let isAutoBackingUp = false;
let needsFollowupGasBackup = false;
let lastPingCheckAt = 0;

export function scheduleAutoBackupToGas(delayMs = 450): void {
  if (typeof window === 'undefined') return;
  const url = getGasScriptUrl();
  if (!url || !hasMeaningfulLocalData()) return;

  if (autoBackupTimer !== null) {
    window.clearTimeout(autoBackupTimer);
  }
  autoBackupTimer = window.setTimeout(() => {
    autoBackupTimer = null;
    void runAutoBackupToGasNow();
  }, Math.max(150, delayMs));
}

export function flushAutoBackupToGasOnHide(): void {
  if (typeof window === 'undefined') return;
  if (autoBackupTimer === null) return;
  window.clearTimeout(autoBackupTimer);
  autoBackupTimer = null;
  void runAutoBackupToGasNow(true);
}

async function runAutoBackupToGasNow(skipPing = false): Promise<void> {
  const url = getGasScriptUrl();
  if (!url || !hasMeaningfulLocalData()) return;
  if (isAutoBackingUp) {
    needsFollowupGasBackup = true;
    return;
  }

  isAutoBackingUp = true;
  try {
    do {
      needsFollowupGasBackup = false;
      let localSnapshot = exportFullStateSnapshot();
      const localTotal = localSnapshot.wifi.clients.length + localSnapshot.dish.clients.length;
      const localCollections =
        localSnapshot.wifi.collections.length + localSnapshot.dish.collections.length;

      // Safety Check: Ensure we never overwrite a Google Sheet that holds MORE clients or MORE collections!
      const shouldPing = !skipPing && Date.now() - lastPingCheckAt > 8000;
      if (shouldPing) {
        const ping = await testGasConnection(url);
        if (!ping.ok) break;
        lastPingCheckAt = Date.now();
        const sheetTotal = ping.totalClientsCount || 0;
        const sheetCollections = ping.collectionsCount;
        const sheetUpdatedAt = ping.stateUpdatedAt || 0;
        const localUpdatedAt = getLastLocalMutationAt() || localSnapshot.clientUpdatedAt || 0;

        const sheetHasMoreClients =
          sheetTotal > localTotal && (localTotal <= 2 || sheetTotal - localTotal >= 3);
        const sheetHasMoreCollections =
          typeof sheetCollections === 'number' ? sheetCollections > localCollections : true;
        const sheetIsNewer = sheetUpdatedAt > 0 && localUpdatedAt > 0 && sheetUpdatedAt > localUpdatedAt + 5000;

        if (sheetHasMoreClients || sheetHasMoreCollections || sheetIsNewer) {
          // Pull Sheet data and merge non-destructively with local edits before pushing back
          const pulled = await fetch(buildActionUrl(url, 'getAllData'), {
            method: 'GET',
            redirect: 'follow',
          });
          if (pulled.ok) {
            try {
              const gasJson = (await pulled.json()) as {
                success?: boolean;
                fullState?: Partial<AppSyncState> | null;
                wifi?: LedgerPayload;
                dish?: LedgerPayload;
                complaints?: Complaint[];
              };
              if (gasJson.success) {
                const sheetTabState: Partial<AppSyncState> = {
                  wifi: {
                    clients: gasJson.wifi?.clients || [],
                    collections: gasJson.wifi?.collections || [],
                    editRequests: gasJson.wifi?.editRequests || [],
                    expenses: [],
                    settlements: [],
                    monthlySnapshots: [],
                    currentMonth: gasJson.wifi?.currentMonth || localSnapshot.wifi.currentMonth,
                    areas: [],
                  },
                  dish: {
                    clients: gasJson.dish?.clients || [],
                    collections: gasJson.dish?.collections || [],
                    editRequests: gasJson.dish?.editRequests || [],
                    expenses: [],
                    settlements: [],
                    monthlySnapshots: [],
                    currentMonth: gasJson.dish?.currentMonth || localSnapshot.dish.currentMonth,
                    areas: [],
                  },
                  complaints: Array.isArray(gasJson.complaints) ? gasJson.complaints : [],
                  gasScriptUrl: url,
                };
                const remoteFull =
                  gasJson.fullState && typeof gasJson.fullState === 'object'
                    ? mergeAppSyncStates(sheetTabState, gasJson.fullState)
                    : sheetTabState;
                const merged = mergeAppSyncStates(remoteFull, localSnapshot);
                applyRemoteStateSnapshot({ ...merged, gasScriptUrl: url });
                localSnapshot = { ...merged, gasScriptUrl: url };
              }
            } catch {
              // ignore malformed JSON
            }
          }
          if (sheetHasMoreClients && localTotal <= 2) {
            // Still safer not to auto-push from a near-empty browser
            break;
          }
        }
      }

      const snapshot = {
        ...localSnapshot,
        gasScriptUrl: url,
      };
      await pushAllToGas(url, {
        wifi: {
          clients: snapshot.wifi.clients,
          collections: snapshot.wifi.collections,
          editRequests: snapshot.wifi.editRequests,
          currentMonth: snapshot.wifi.currentMonth,
        },
        dish: {
          clients: snapshot.dish.clients,
          collections: snapshot.dish.collections,
          editRequests: snapshot.dish.editRequests,
          currentMonth: snapshot.dish.currentMonth,
        },
        complaints: snapshot.complaints,
        fullState: snapshot,
      });
    } while (needsFollowupGasBackup);
  } catch {
    // non-fatal background backup error
  } finally {
    isAutoBackingUp = false;
  }
}

export async function syncClientToGas(
  client: Client,
  businessLine: BusinessLine
): Promise<{ ok: boolean; message: string } | null> {
  const url = getGasScriptUrl();
  if (!url) return null;
  return postToGas(url, 'saveOrUpdateClient', client, businessLine);
}

export async function deleteClientFromGas(
  clientId: string,
  businessLine: BusinessLine
): Promise<{ ok: boolean; message: string } | null> {
  const url = getGasScriptUrl();
  if (!url) return null;
  return postToGas(url, 'deleteClient', { clientId }, businessLine);
}

export async function syncCollectionToGas(
  receipt: CollectionRecord,
  businessLine: BusinessLine
): Promise<{ ok: boolean; message: string } | null> {
  const url = getGasScriptUrl();
  if (!url) return null;
  return postToGas(url, 'recordCollection', receipt, businessLine);
}

export async function syncEditRequestToGas(
  req: EditRequest,
  businessLine: BusinessLine
): Promise<{ ok: boolean; message: string } | null> {
  const url = getGasScriptUrl();
  if (!url) return null;
  return postToGas(url, 'submitEditRequest', req, businessLine);
}

export async function syncReviewEditRequestToGas(
  requestId: string,
  status: 'approved' | 'rejected',
  businessLine: BusinessLine,
  newAmount?: number
): Promise<{ ok: boolean; message: string } | null> {
  const url = getGasScriptUrl();
  if (!url) return null;
  return postToGas(url, 'reviewEditRequest', { requestId, status, newAmount }, businessLine);
}

export async function syncAdvanceMonthToGas(
  newMonthName: string,
  businessLine: BusinessLine
): Promise<{ ok: boolean; message: string } | null> {
  const url = getGasScriptUrl();
  if (!url) return null;
  return postToGas(url, 'advanceNextMonth', { newMonthName }, businessLine);
}

export async function syncComplaintToGas(complaint: Complaint): Promise<{ ok: boolean; message: string } | null> {
  const url = getGasScriptUrl();
  if (!url) return null;
  return postToGas(url, 'saveComplaint', complaint);
}
