import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const DATA_DIR = path.resolve(__dirname, 'data');
const MEDIA_DIR = path.resolve(DATA_DIR, 'receipt-jpgs');
const DB_FILE = path.resolve(DATA_DIR, 'scn-db.json');
const GAS_CONFIG_FILE = path.resolve(DATA_DIR, 'gas-config.json');

interface PersistedEnvelope {
  version: number;
  updatedAt: string;
  state: Record<string, unknown> | null;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
}

function escapeHtmlServer(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidGoogleAppsScriptUrl(candidate: unknown): candidate is string {
  if (typeof candidate !== 'string') return false;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.includes('/edit')) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'script.google.com' || host === 'script.googleusercontent.com';
  } catch {
    return false;
  }
}

function readGasConfigUrl(fallbackState?: Record<string, unknown> | null): string {
  ensureDataDir();
  if (!GAS_CONFIG_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid GAS config path');
  }
  try {
    if (fs.existsSync(GAS_CONFIG_FILE)) {
      const raw = fs.readFileSync(GAS_CONFIG_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as { gasScriptUrl?: unknown };
      if (isValidGoogleAppsScriptUrl(parsed.gasScriptUrl)) {
        return parsed.gasScriptUrl.trim();
      }
    }
  } catch (err) {
    console.error('Failed to read gas-config.json:', err);
  }
  if (fallbackState && isValidGoogleAppsScriptUrl(fallbackState.gasScriptUrl)) {
    const recovered = fallbackState.gasScriptUrl.trim();
    try {
      writeGasConfigUrl(recovered);
    } catch {
      // ignore heal failure
    }
    return recovered;
  }
  const envUrl = process.env.SCN_GAS_SCRIPT_URL || process.env.VITE_GAS_SCRIPT_URL || '';
  return isValidGoogleAppsScriptUrl(envUrl) ? envUrl.trim() : '';
}

function writeGasConfigUrl(url: string): void {
  ensureDataDir();
  const tmpFile = path.resolve(DATA_DIR, `gas-config.${process.pid}.tmp.json`);
  if (!tmpFile.startsWith(DATA_DIR + path.sep) || !GAS_CONFIG_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid GAS config boundary');
  }
  fs.writeFileSync(tmpFile, JSON.stringify({ gasScriptUrl: url.trim() }, null, 2), 'utf-8');
  fs.renameSync(tmpFile, GAS_CONFIG_FILE);
}

function readDbFromDisk(): PersistedEnvelope {
  ensureDataDir();
  if (!DB_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid DB path');
  }
  try {
    if (!fs.existsSync(DB_FILE)) {
      return { version: 0, updatedAt: new Date(0).toISOString(), state: null };
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedEnvelope>;
    return {
      version: typeof parsed.version === 'number' ? parsed.version : 0,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      state: parsed.state && typeof parsed.state === 'object' ? parsed.state : null,
    };
  } catch (err) {
    console.error('Failed to read scn-db.json:', err);
    return { version: 0, updatedAt: new Date(0).toISOString(), state: null };
  }
}

function writeDbToDisk(envelope: PersistedEnvelope): void {
  ensureDataDir();
  const tmpFile = path.resolve(DATA_DIR, `scn-db.${process.pid}.tmp.json`);
  if (!tmpFile.startsWith(DATA_DIR + path.sep) || !DB_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid DB file boundary');
  }
  fs.writeFileSync(tmpFile, JSON.stringify(envelope, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

function isValidSyncState(candidate: unknown): candidate is Record<string, unknown> {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false;
  const obj = candidate as Record<string, unknown>;
  const hasWifi = obj.wifi && typeof obj.wifi === 'object';
  const hasDish = obj.dish && typeof obj.dish === 'object';
  const hasCollectors = Array.isArray(obj.collectors);
  const hasPasswords = obj.portalPasswords && typeof obj.portalPasswords === 'object';
  return Boolean(hasWifi && hasDish && hasCollectors && hasPasswords);
}

function hasMeaningfulStateContent(candidate: Record<string, unknown> | null | undefined): boolean {
  if (!candidate) return false;
  const wifi = candidate.wifi as Record<string, unknown> | undefined;
  const dish = candidate.dish as Record<string, unknown> | undefined;
  const count = (arr: unknown) => (Array.isArray(arr) ? arr.length : 0);
  return (
    count(wifi?.clients) > 0 ||
    count(dish?.clients) > 0 ||
    count(wifi?.collections) > 0 ||
    count(dish?.collections) > 0 ||
    count(wifi?.expenses) > 0 ||
    count(dish?.expenses) > 0 ||
    count(wifi?.settlements) > 0 ||
    count(dish?.settlements) > 0 ||
    count(wifi?.monthlySnapshots) > 0 ||
    count(dish?.monthlySnapshots) > 0 ||
    count(candidate.complaints) > 0 ||
    count(candidate.notices) > 0 ||
    count(candidate.inventory) > 0
  );
}

function countClientsInState(candidate: Record<string, unknown> | null | undefined): number {
  if (!candidate) return 0;
  const wifi = candidate.wifi as Record<string, unknown> | undefined;
  const dish = candidate.dish as Record<string, unknown> | undefined;
  const wifiCount = Array.isArray(wifi?.clients) ? wifi.clients.length : 0;
  const dishCount = Array.isArray(dish?.clients) ? dish.clients.length : 0;
  return wifiCount + dishCount;
}

function extractAreasFromClients(clients: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of clients) {
    if (item && typeof item === 'object') {
      const area = String((item as Record<string, unknown>).area || '').trim();
      if (area && !seen.has(area)) {
        seen.add(area);
        out.push(area);
      }
    }
  }
  return out;
}

function countCollectionsInState(candidate: Record<string, unknown> | null | undefined): number {
  if (!candidate) return 0;
  const wifi = candidate.wifi as Record<string, unknown> | undefined;
  const dish = candidate.dish as Record<string, unknown> | undefined;
  const wifiCols = Array.isArray(wifi?.collections) ? wifi.collections.length : 0;
  const dishCols = Array.isArray(dish?.collections) ? dish.collections.length : 0;
  return wifiCols + dishCols;
}

function unionStringArrayServer(a: unknown, b: unknown, limit = 300): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of [a, b]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const val = String(item || '').trim();
      if (val && !seen.has(val)) {
        seen.add(val);
        out.push(val);
      }
    }
  }
  return out.length > limit ? out.slice(out.length - limit) : out;
}

function mergeByIdServer(
  baseList: unknown,
  incomingList: unknown,
  deletedIds: string[],
  preferIncoming: boolean,
  pickWinner?: (b: Record<string, unknown>, i: Record<string, unknown>) => Record<string, unknown>
): Record<string, unknown>[] {
  const deleted = new Set(deletedIds);
  const map = new Map<string, Record<string, unknown>>();
  const first = preferIncoming
    ? (Array.isArray(baseList) ? baseList : [])
    : (Array.isArray(incomingList) ? incomingList : []);
  const second = preferIncoming
    ? (Array.isArray(incomingList) ? incomingList : [])
    : (Array.isArray(baseList) ? baseList : []);

  for (const raw of first) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const id = String(item.id || '');
    if (!id || deleted.has(id)) continue;
    map.set(id, item);
  }
  for (const raw of second) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const id = String(item.id || '');
    if (!id || deleted.has(id)) continue;
    const existing = map.get(id);
    if (!existing) {
      map.set(id, item);
    } else if (pickWinner) {
      map.set(id, preferIncoming ? pickWinner(existing, item) : pickWinner(item, existing));
    } else {
      map.set(id, item);
    }
  }
  return Array.from(map.values());
}

function mergeClientsServer(
  baseClients: unknown,
  incomingClients: unknown,
  deletedClientIds: string[],
  baseTs: number,
  incomingTs: number
): Record<string, unknown>[] {
  const deleted = new Set(deletedClientIds);
  const map = new Map<string, Record<string, unknown>>();
  const baseArr = Array.isArray(baseClients) ? baseClients : [];
  const incArr = Array.isArray(incomingClients) ? incomingClients : [];

  const mergeClient = (b: Record<string, unknown>, i: Record<string, unknown>): Record<string, unknown> => {
    const bTime = typeof b.updatedAt === 'number' && b.updatedAt > 0 ? b.updatedAt : baseTs;
    const iTime = typeof i.updatedAt === 'number' && i.updatedAt > 0 ? i.updatedAt : incomingTs;
    const winner = iTime >= bTime ? i : b;
    const loser = iTime >= bTime ? b : i;
    const strictlyNewer = bTime !== iTime;
    return {
      ...loser,
      ...winner,
      inactiveReason:
        winner.status === 'active'
          ? undefined
          : winner.inactiveReason !== undefined
          ? winner.inactiveReason
          : loser.inactiveReason,
      monthlyDiscount:
        winner.monthlyDiscount !== undefined ? winner.monthlyDiscount : loser.monthlyDiscount,
      discountNote: winner.discountNote !== undefined ? winner.discountNote : loser.discountNote,
      advanceBalance:
        winner.advanceBalance !== undefined ? winner.advanceBalance : loser.advanceBalance,
      oltPort: winner.oltPort || loser.oltPort,
      onuMac: winner.onuMac || loser.onuMac,
      onuRxPower: winner.onuRxPower !== undefined ? winner.onuRxPower : loser.onuRxPower,
      tjBoxCode: winner.tjBoxCode || loser.tjBoxCode,
      signalCheckedAt: winner.signalCheckedAt || loser.signalCheckedAt,
      signalNote: winner.signalNote || loser.signalNote,
      portalPassword: winner.portalPassword || loser.portalPassword,
      paidUntilMonth: strictlyNewer ? winner.paidUntilMonth : winner.paidUntilMonth || loser.paidUntilMonth,
      billingStartMonth: strictlyNewer ? winner.billingStartMonth : winner.billingStartMonth || loser.billingStartMonth,
      billingOffMonths: strictlyNewer
        ? winner.billingOffMonths
        : winner.billingOffMonths !== undefined
        ? winner.billingOffMonths
        : loser.billingOffMonths,
      billingLedgerNote: strictlyNewer ? winner.billingLedgerNote : winner.billingLedgerNote || loser.billingLedgerNote,
      lastPaymentDate: strictlyNewer ? winner.lastPaymentDate : winner.lastPaymentDate || loser.lastPaymentDate,
      lastPaymentCollector: strictlyNewer
        ? winner.lastPaymentCollector
        : winner.lastPaymentCollector || loser.lastPaymentCollector,
      router: {
        ...((loser.router && typeof loser.router === 'object' ? loser.router : {}) as Record<string, unknown>),
        ...((winner.router && typeof winner.router === 'object' ? winner.router : {}) as Record<string, unknown>),
      },
      kyc: {
        ...((loser.kyc && typeof loser.kyc === 'object' ? loser.kyc : {}) as Record<string, unknown>),
        ...((winner.kyc && typeof winner.kyc === 'object' ? winner.kyc : {}) as Record<string, unknown>),
      },
      ...(Math.max(bTime, iTime) > 0 ? { updatedAt: Math.max(bTime, iTime) } : {}),
    };
  };

  for (const raw of baseArr) {
    if (!raw || typeof raw !== 'object') continue;
    const c = raw as Record<string, unknown>;
    const id = String(c.id || '');
    if (!id || deleted.has(id)) continue;
    map.set(id, c);
  }
  for (const raw of incArr) {
    if (!raw || typeof raw !== 'object') continue;
    const c = raw as Record<string, unknown>;
    const id = String(c.id || '');
    if (!id || deleted.has(id)) continue;
    const existing = map.get(id);
    map.set(id, existing ? mergeClient(existing, c) : c);
  }
  return Array.from(map.values()).sort((a, b) => Number(a.serial || 0) - Number(b.serial || 0));
}

function mergeLedgerServer(
  baseRaw: unknown,
  incRaw: unknown,
  deleted: Record<string, string[]>,
  baseTs: number,
  incomingTs: number,
  line: 'wifi' | 'dish'
): Record<string, unknown> {
  const base = (baseRaw && typeof baseRaw === 'object' ? baseRaw : {}) as Record<string, unknown>;
  const inc = (incRaw && typeof incRaw === 'object' ? incRaw : {}) as Record<string, unknown>;
  const preferIncoming = incomingTs >= baseTs;

  const baseCols = Array.isArray(base.collections) ? (base.collections as Record<string, unknown>[]) : [];
  const incCols = Array.isArray(inc.collections) ? (inc.collections as Record<string, unknown>[]) : [];

  const mergedCollections = mergeByIdServer(
    baseCols,
    incCols,
    deleted.collections || [],
    preferIncoming,
    (b, i) => {
      if (b.status === 'edited' && i.status !== 'edited') return b;
      if (i.status === 'edited' && b.status !== 'edited') return i;
      return preferIncoming ? i : b;
    }
  ).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const mergedEditRequests = mergeByIdServer(
    base.editRequests,
    inc.editRequests,
    [],
    preferIncoming,
    (b, i) => {
      if (b.status !== 'pending' && i.status === 'pending') return b;
      if (i.status !== 'pending' && b.status === 'pending') return i;
      return preferIncoming ? i : b;
    }
  );

  const mergedExpenses = mergeByIdServer(base.expenses, inc.expenses, deleted.expenses || [], preferIncoming);
  const mergedSettlements = mergeByIdServer(
    base.settlements,
    inc.settlements,
    deleted.settlements || [],
    preferIncoming,
    (b, i) => {
      if (b.status === 'verified' && i.status !== 'verified') return b;
      if (i.status === 'verified' && b.status !== 'verified') return i;
      return preferIncoming ? i : b;
    }
  );

  const snapMap = new Map<string, Record<string, unknown>>();
  const firstSnaps = preferIncoming
    ? (Array.isArray(base.monthlySnapshots) ? base.monthlySnapshots : [])
    : (Array.isArray(inc.monthlySnapshots) ? inc.monthlySnapshots : []);
  const secondSnaps = preferIncoming
    ? (Array.isArray(inc.monthlySnapshots) ? inc.monthlySnapshots : [])
    : (Array.isArray(base.monthlySnapshots) ? base.monthlySnapshots : []);
  for (const rawSnap of [...firstSnaps, ...secondSnaps]) {
    if (!rawSnap || typeof rawSnap !== 'object') continue;
    const s = rawSnap as Record<string, unknown>;
    const m = String(s.month || '');
    if (!m) continue;
    const ex = snapMap.get(m);
    if (!ex || String(s.savedAt || '') >= String(ex.savedAt || '')) {
      snapMap.set(m, s);
    }
  }

  const currentMonth =
    String(
      (preferIncoming ? inc.currentMonth || base.currentMonth : base.currentMonth || inc.currentMonth) ||
        'নভেম্বর ২০২৬'
    );

  let mergedClients = mergeClientsServer(
    base.clients,
    inc.clients,
    deleted.clients || [],
    baseTs,
    incomingTs
  );

  const primaryColIds = new Set(
    (preferIncoming ? incCols : baseCols).map((c) => String(c?.id || '')).filter(Boolean)
  );
  const extraCols = mergedCollections.filter(
    (c) => !primaryColIds.has(String(c.id || '')) && c.month === currentMonth && c.status !== 'edit_requested'
  );
  if (extraCols.length > 0) {
    const byClient = new Map<string, Record<string, unknown>[]>();
    for (const c of extraCols) {
      const cid = String(c.clientId || '');
      if (!cid) continue;
      const arr = byClient.get(cid) || [];
      arr.push(c);
      byClient.set(cid, arr);
    }
    mergedClients = mergedClients.map((client) => {
      const list = byClient.get(String(client.id || ''));
      if (!list || list.length === 0) return client;
      const added = list.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
      const latest = list[0];
      return {
        ...client,
        paidThisMonth: Number(client.paidThisMonth || 0) + added,
        lastPaymentDate: latest.date ? String(latest.date).slice(0, 10) : client.lastPaymentDate,
        lastPaymentCollector: latest.collectorName || client.lastPaymentCollector,
        paidUntilMonth: latest.paidUntilMonth || client.paidUntilMonth,
        updatedAt: Math.max(Number(client.updatedAt || 0), Date.now()),
      };
    });
  }

  const deletedAreasList = line === 'dish' ? deleted.dishAreas || [] : deleted.wifiAreas || [];
  const deletedAreaSet = new Set(
    deletedAreasList.map((a) => String(a || '').trim().toLowerCase()).filter(Boolean)
  );
  const activeClientAreaSet = new Set(
    mergedClients.map((c) => String(c.area || '').trim().toLowerCase()).filter(Boolean)
  );

  const primaryAreas = preferIncoming
    ? Array.isArray(inc.areas)
      ? inc.areas
      : []
    : Array.isArray(base.areas)
    ? base.areas
    : [];
  const secondaryAreas = preferIncoming
    ? Array.isArray(base.areas)
      ? base.areas
      : []
    : Array.isArray(inc.areas)
    ? inc.areas
    : [];
  const clientAreas = mergedClients.map((c) => String(c.area || '').trim()).filter(Boolean);

  const mergedAreas: string[] = [];
  const seenAreas = new Set<string>();
  for (const rawArea of [...primaryAreas, ...secondaryAreas, ...clientAreas]) {
    const val = String(rawArea || '').trim();
    const key = val.toLowerCase();
    if (!val || seenAreas.has(key)) continue;
    if (deletedAreaSet.has(key) && !activeClientAreaSet.has(key)) continue;
    seenAreas.add(key);
    mergedAreas.push(val);
  }

  const mergedSubAreas: Record<string, string[]> = {};
  const firstSubMap = (preferIncoming ? base.subAreas : inc.subAreas) as Record<string, unknown> | undefined;
  const secondSubMap = (preferIncoming ? inc.subAreas : base.subAreas) as Record<string, unknown> | undefined;
  for (const srcMap of [firstSubMap, secondSubMap]) {
    if (!srcMap || typeof srcMap !== 'object') continue;
    for (const [areaKey, rawList] of Object.entries(srcMap)) {
      const cleanArea = String(areaKey || '').trim();
      const normArea = cleanArea.toLowerCase();
      if (!cleanArea || !Array.isArray(rawList)) continue;
      if (deletedAreaSet.has(normArea) && !activeClientAreaSet.has(normArea)) continue;
      const matchedKey =
        Object.keys(mergedSubAreas).find((k) => k.toLowerCase() === normArea) || cleanArea;
      const existing = mergedSubAreas[matchedKey] || [];
      const primary = srcMap === secondSubMap ? rawList : existing;
      const secondary = srcMap === secondSubMap ? existing : rawList;
      const nextList: string[] = [];
      const seen = new Set<string>();
      for (const item of [...primary, ...secondary]) {
        const val = String(item || '').trim();
        if (val && !seen.has(val.toLowerCase())) {
          seen.add(val.toLowerCase());
          nextList.push(val);
        }
      }
      mergedSubAreas[matchedKey] = nextList;
    }
  }

  for (const c of mergedClients) {
    const cleanArea = String(c.area || '').trim();
    const cleanSub = String(c.subArea || '').trim();
    if (!cleanArea || !cleanSub) continue;
    const matchedKey =
      Object.keys(mergedSubAreas).find((k) => k.toLowerCase() === cleanArea.toLowerCase()) ||
      cleanArea;
    const list = mergedSubAreas[matchedKey] || [];
    if (!list.some((s) => s.toLowerCase() === cleanSub.toLowerCase())) {
      mergedSubAreas[matchedKey] = [...list, cleanSub];
    }
  }

  return {
    clients: mergedClients,
    collections: mergedCollections,
    editRequests: mergedEditRequests,
    expenses: mergedExpenses,
    settlements: mergedSettlements,
    monthlySnapshots: Array.from(snapMap.values()),
    currentMonth,
    areas: mergedAreas,
    subAreas: mergedSubAreas,
  };
}

function mergeServerStates(
  base: Record<string, unknown>,
  incoming: Record<string, unknown>
): Record<string, unknown> {
  const baseTs = typeof base.clientUpdatedAt === 'number' ? base.clientUpdatedAt : 0;
  const incomingTs = typeof incoming.clientUpdatedAt === 'number' ? incoming.clientUpdatedAt : 0;
  const preferIncoming = incomingTs >= baseTs;

  const baseDel = (base.deletedIds && typeof base.deletedIds === 'object' ? base.deletedIds : {}) as Record<string, unknown>;
  const incDel = (incoming.deletedIds && typeof incoming.deletedIds === 'object' ? incoming.deletedIds : {}) as Record<string, unknown>;
  const deleted: Record<string, string[]> = {
    clients: unionStringArrayServer(baseDel.clients, incDel.clients),
    collections: unionStringArrayServer(baseDel.collections, incDel.collections),
    expenses: unionStringArrayServer(baseDel.expenses, incDel.expenses),
    settlements: unionStringArrayServer(baseDel.settlements, incDel.settlements),
    notices: unionStringArrayServer(baseDel.notices, incDel.notices),
    inventory: unionStringArrayServer(baseDel.inventory, incDel.inventory),
    collectors: unionStringArrayServer(baseDel.collectors, incDel.collectors),
    wifiAreas: unionStringArrayServer(baseDel.wifiAreas, incDel.wifiAreas),
    dishAreas: unionStringArrayServer(baseDel.dishAreas, incDel.dishAreas),
    onlinePaymentRequests: unionStringArrayServer(baseDel.onlinePaymentRequests, incDel.onlinePaymentRequests),
    serviceRequests: unionStringArrayServer(baseDel.serviceRequests, incDel.serviceRequests),
  };

  const wifi = mergeLedgerServer(base.wifi, incoming.wifi, deleted, baseTs, incomingTs, 'wifi');
  const dish = mergeLedgerServer(base.dish, incoming.dish, deleted, baseTs, incomingTs, 'dish');

  const complaints = mergeByIdServer(
    base.complaints,
    incoming.complaints,
    [],
    preferIncoming,
    (b, i) => {
      const bLen = Array.isArray(b.comments) ? b.comments.length : 0;
      const iLen = Array.isArray(i.comments) ? i.comments.length : 0;
      if (iLen !== bLen) return iLen > bLen ? i : b;
      return String(i.updatedAt || '') >= String(b.updatedAt || '') ? i : b;
    }
  );
  const notices = mergeByIdServer(base.notices, incoming.notices, deleted.notices || [], preferIncoming);
  const collectors = mergeByIdServer(base.collectors, incoming.collectors, deleted.collectors || [], preferIncoming);
  const inventory = mergeByIdServer(
    base.inventory,
    incoming.inventory,
    deleted.inventory || [],
    preferIncoming,
    (b, i) => (String(i.updatedAt || '') >= String(b.updatedAt || '') ? i : b)
  );
  const inventoryLogs = mergeByIdServer(base.inventoryLogs, incoming.inventoryLogs, [], preferIncoming).slice(0, 200);

  const resolvedGasUrl = preferIncoming
    ? String(incoming.gasScriptUrl || '').trim() || String(base.gasScriptUrl || '').trim()
    : String(base.gasScriptUrl || '').trim() || String(incoming.gasScriptUrl || '').trim();

  const basePasswords = (base.portalPasswords && typeof base.portalPasswords === 'object' ? base.portalPasswords : {}) as Record<string, unknown>;
  const incPasswords = (incoming.portalPasswords && typeof incoming.portalPasswords === 'object' ? incoming.portalPasswords : {}) as Record<string, unknown>;

  const onlinePaymentRequests = mergeByIdServer(
    base.onlinePaymentRequests,
    incoming.onlinePaymentRequests,
    deleted.onlinePaymentRequests || [],
    preferIncoming,
    (b, i) => {
      if (b.status !== 'pending' && i.status === 'pending') return b;
      if (i.status !== 'pending' && b.status === 'pending') return i;
      return String(i.reviewedAt || i.submittedAt || '') >= String(b.reviewedAt || b.submittedAt || '') ? i : b;
    }
  );
  const serviceRequests = mergeByIdServer(
    base.serviceRequests,
    incoming.serviceRequests,
    deleted.serviceRequests || [],
    preferIncoming,
    (b, i) => {
      if (b.status !== 'pending' && i.status === 'pending') return b;
      if (i.status !== 'pending' && b.status === 'pending') return i;
      return String(i.reviewedAt || i.submittedAt || '') >= String(b.reviewedAt || b.submittedAt || '') ? i : b;
    }
  );
  const billingAutomationConfig = preferIncoming
    ? incoming.billingAutomationConfig || base.billingAutomationConfig
    : base.billingAutomationConfig || incoming.billingAutomationConfig;
  const baseWs = base.websiteSettings && typeof base.websiteSettings === 'object' ? (base.websiteSettings as Record<string, unknown>) : undefined;
  const incWs = incoming.websiteSettings && typeof incoming.websiteSettings === 'object' ? (incoming.websiteSettings as Record<string, unknown>) : undefined;
  const websiteSettings = (() => {
    if (!baseWs && !incWs) return undefined;
    if (!baseWs) return incWs;
    if (!incWs) return baseWs;
    const bTime = typeof baseWs.updatedAt === 'number' ? baseWs.updatedAt : baseTs;
    const iTime = typeof incWs.updatedAt === 'number' ? incWs.updatedAt : incomingTs;
    return iTime >= bTime ? incWs : baseWs;
  })();
  const lastBackupAt =
    String(incoming.lastBackupAt || '') >= String(base.lastBackupAt || '')
      ? incoming.lastBackupAt || base.lastBackupAt
      : base.lastBackupAt || incoming.lastBackupAt;

  const hasNonEmptyDeleted = Object.values(deleted).some((arr) => arr.length > 0);

  return {
    wifi,
    dish,
    complaints,
    notices,
    collectors: collectors.length > 0 ? collectors : (preferIncoming ? incoming.collectors : base.collectors) || [],
    portalPasswords: preferIncoming ? { ...basePasswords, ...incPasswords } : { ...incPasswords, ...basePasswords },
    whatsAppConfig: (preferIncoming ? incoming.whatsAppConfig || base.whatsAppConfig : base.whatsAppConfig || incoming.whatsAppConfig) || {},
    ...(websiteSettings ? { websiteSettings } : {}),
    inventory,
    inventoryLogs,
    onlinePaymentRequests,
    serviceRequests,
    ...(billingAutomationConfig ? { billingAutomationConfig } : {}),
    ...(lastBackupAt ? { lastBackupAt } : {}),
    ...((preferIncoming ? incoming.mikrotikConfig || base.mikrotikConfig : base.mikrotikConfig || incoming.mikrotikConfig)
      ? { mikrotikConfig: preferIncoming ? incoming.mikrotikConfig || base.mikrotikConfig : base.mikrotikConfig || incoming.mikrotikConfig }
      : {}),
    ...(resolvedGasUrl ? { gasScriptUrl: resolvedGasUrl } : {}),
    initialDuesClearedV1: Boolean(base.initialDuesClearedV1 || incoming.initialDuesClearedV1),
    clientUpdatedAt: Math.max(baseTs, incomingTs) || Date.now(),
    ...(hasNonEmptyDeleted ? { deletedIds: deleted } : {}),
  };
}

function buildAppSyncStateFromGasResponse(
  gasData: Record<string, unknown>,
  gasUrl: string
): Record<string, unknown> | null {
  const wifiRaw =
    gasData.wifi && typeof gasData.wifi === 'object'
      ? (gasData.wifi as Record<string, unknown>)
      : {
          clients: Array.isArray(gasData.clients) ? gasData.clients : [],
          collections: Array.isArray(gasData.collections) ? gasData.collections : [],
          editRequests: Array.isArray(gasData.editRequests) ? gasData.editRequests : [],
          currentMonth: typeof gasData.currentMonth === 'string' ? gasData.currentMonth : 'নভেম্বর ২০২৬',
        };
  const dishRaw =
    gasData.dish && typeof gasData.dish === 'object'
      ? (gasData.dish as Record<string, unknown>)
      : {
          clients: [],
          collections: [],
          editRequests: [],
          currentMonth: 'নভেম্বর ২০২৬',
        };
  const complaints = Array.isArray(gasData.complaints) ? gasData.complaints : [];

  const wifiClients = Array.isArray(wifiRaw.clients) ? wifiRaw.clients : [];
  const dishClients = Array.isArray(dishRaw.clients) ? dishRaw.clients : [];
  const sheetTabTotal = wifiClients.length + dishClients.length;

  const sheetTabState: Record<string, unknown> = {
    wifi: {
      clients: wifiClients,
      collections: Array.isArray(wifiRaw.collections) ? wifiRaw.collections : [],
      editRequests: Array.isArray(wifiRaw.editRequests) ? wifiRaw.editRequests : [],
      expenses: [],
      settlements: [],
      monthlySnapshots: [],
      currentMonth: typeof wifiRaw.currentMonth === 'string' ? wifiRaw.currentMonth : 'নভেম্বর ২০২৬',
      areas: extractAreasFromClients(wifiClients),
    },
    dish: {
      clients: dishClients,
      collections: Array.isArray(dishRaw.collections) ? dishRaw.collections : [],
      editRequests: Array.isArray(dishRaw.editRequests) ? dishRaw.editRequests : [],
      expenses: [],
      settlements: [],
      monthlySnapshots: [],
      currentMonth: typeof dishRaw.currentMonth === 'string' ? dishRaw.currentMonth : 'নভেম্বর ২০২৬',
      areas: extractAreasFromClients(dishClients),
    },
    complaints,
    notices: [],
    collectors: [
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
    ],
    portalPasswords: {
      admin: 'admin123',
      collector_1: '1234',
      collector_2: '5678',
      technician: 'tech123',
      clientDefault: 'client123',
    },
    whatsAppConfig: {
      businessNumber: '01815528967',
      autoSendOnPayment: true,
      includeQrNotice: true,
    },
    inventory: [],
    inventoryLogs: [],
    gasScriptUrl: gasUrl,
    clientUpdatedAt: 0,
  };

  if (
    gasData.fullState &&
    isValidSyncState(gasData.fullState) &&
    countClientsInState(gasData.fullState) >= sheetTabTotal
  ) {
    const merged = mergeServerStates(sheetTabState, {
      ...gasData.fullState,
      gasScriptUrl: gasUrl,
      clientUpdatedAt:
        typeof gasData.fullState.clientUpdatedAt === 'number'
          ? gasData.fullState.clientUpdatedAt
          : Date.now(),
    });
    return merged;
  }

  return {
    ...sheetTabState,
    clientUpdatedAt: Date.now(),
  };
}

function normalizeBdWhatsAppNumber(raw?: string): string | null {
  if (!raw) return null;
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const ascii = String(raw).replace(/[০-৯]/g, (d) => {
    const idx = bnDigits.indexOf(d);
    return idx >= 0 ? String(idx) : d;
  });

  const candidates = ascii
    .split(/[/,;|\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const candidate of candidates) {
    let digits = candidate.replace(/[^0-9]/g, '');
    if (!digits) continue;
    if (digits.startsWith('00880') && digits.length >= 15) {
      digits = digits.slice(2);
    }
    if (digits.startsWith('88001') && digits.length >= 14) {
      digits = `880${digits.slice(4)}`;
    }
    if (digits.startsWith('8801') && digits.length >= 13) return digits.slice(0, 13);
    if (digits.startsWith('01') && digits.length >= 11) return `88${digits.slice(0, 11)}`;
    if (digits.startsWith('1') && digits.length === 10) return `880${digits}`;
    if (digits.length >= 10 && digits.length <= 15) return digits;
  }
  return null;
}

const BN_MONTHS_SERVER = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

function parseMonthSerialServer(monthStr?: unknown): number | null {
  if (typeof monthStr !== 'string' || !monthStr.trim()) return null;
  const bnMap = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const normalized = monthStr.trim().replace(/[০-৯]/g, (d) => {
    const idx = bnMap.indexOf(d);
    return idx >= 0 ? String(idx) : d;
  });
  const monthIdx = BN_MONTHS_SERVER.findIndex((m) => normalized.includes(m));
  if (monthIdx === -1) return null;
  const yearMatch = normalized.match(/(\d{4})/);
  const year = yearMatch ? Number(yearMatch[1]) : 2026;
  return year * 12 + monthIdx;
}

function clearInitialDuesInServerEnvelope(envelope: PersistedEnvelope): PersistedEnvelope {
  if (!envelope.state || envelope.state.initialDuesClearedV1 === true) {
    return envelope;
  }

  let changed = false;
  const nextState: Record<string, unknown> = { ...envelope.state, initialDuesClearedV1: true };

  for (const lineKey of ['wifi', 'dish']) {
    const payload = nextState[lineKey] as Record<string, unknown> | undefined;
    if (!payload || !Array.isArray(payload.clients)) continue;
    const month = typeof payload.currentMonth === 'string' && payload.currentMonth ? payload.currentMonth : 'নভেম্বর ২০২৬';
    const monthSerial = parseMonthSerialServer(month);

    const updatedClients = payload.clients.map((rawClient) => {
      if (!rawClient || typeof rawClient !== 'object') return rawClient;
      const c = rawClient as Record<string, unknown>;
      const status = c.status;
      const monthlyFee = Math.max(0, Number(c.monthlyFee || 0));
      const rawDiscount = Math.max(0, Number(c.monthlyDiscount || 0));
      const effectiveFee = status === 'active' ? Math.max(0, monthlyFee - Math.min(rawDiscount, monthlyFee)) : 0;
      const paidUntilSerial = parseMonthSerialServer(c.paidUntilMonth);
      const isCoveredByUntil =
        paidUntilSerial !== null && monthSerial !== null && monthSerial <= paidUntilSerial;
      const paidThisMonth = Math.max(0, Number(c.paidThisMonth || 0));
      const advanceBalance = Math.max(0, Number(c.advanceBalance || 0));
      const baseEffective = isCoveredByUntil && paidThisMonth === 0 ? 0 : effectiveFee;
      const unpaidCurrent = Math.max(0, baseEffective - paidThisMonth - advanceBalance);
      changed = true;

      return {
        ...c,
        previousDue: 0,
        ...(unpaidCurrent > 0
          ? {
              billingExemptMonth: month,
              billingExemptAmount: unpaidCurrent,
            }
          : {}),
      };
    });

    nextState[lineKey] = {
      ...payload,
      clients: updatedClients,
    };
  }

  const updatedEnvelope: PersistedEnvelope = {
    version: changed ? envelope.version + 1 : envelope.version,
    updatedAt: new Date().toISOString(),
    state: nextState,
  };
  writeDbToDisk(updatedEnvelope);
  return updatedEnvelope;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  let dbEnvelope: PersistedEnvelope = clearInitialDuesInServerEnvelope(readDbFromDisk());
  let hydratingPromise: Promise<boolean> | null = null;
  let gasBackupTimer: NodeJS.Timeout | null = null;

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  const broadcastStateUpdate = (sourceClientId?: string) => {
    if (!dbEnvelope.state) return;
    const payload = JSON.stringify({
      type: 'state:updated',
      version: dbEnvelope.version,
      updatedAt: dbEnvelope.updatedAt,
      sourceClientId: sourceClientId || null,
      state: dbEnvelope.state,
    });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  };

  const hydrateDbFromGasIfEmpty = async (forceMerge = false): Promise<boolean> => {
    const currentServerClients = countClientsInState(dbEnvelope.state);
    if (!forceMerge && dbEnvelope.version > 0 && hasMeaningfulStateContent(dbEnvelope.state) && currentServerClients > 1) {
      return false;
    }
    const gasUrl = readGasConfigUrl(dbEnvelope.state);
    if (!isValidGoogleAppsScriptUrl(gasUrl)) {
      return false;
    }
    if (hydratingPromise) {
      return hydratingPromise;
    }

    hydratingPromise = (async () => {
      try {
        const sep = gasUrl.includes('?') ? '&' : '?';
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        const res = await fetch(`${gasUrl}${sep}action=getAllData`, {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (!res.ok) return false;
        const gasData = (await res.json()) as Record<string, unknown>;
        if (!gasData || gasData.success !== true) return false;

        const hydratedState = buildAppSyncStateFromGasResponse(gasData, gasUrl);
        if (!hydratedState || !hasMeaningfulStateContent(hydratedState)) {
          return false;
        }

        const nextState =
          dbEnvelope.state && hasMeaningfulStateContent(dbEnvelope.state)
            ? mergeServerStates(dbEnvelope.state, hydratedState)
            : hydratedState;

        dbEnvelope = {
          version: dbEnvelope.version + 1,
          updatedAt: new Date().toISOString(),
          state: nextState,
        };
        writeDbToDisk(dbEnvelope);
        broadcastStateUpdate('gas-hydrate');
        return true;
      } catch (err) {
        console.error('Auto-hydrate from Google Sheet failed:', err);
        return false;
      } finally {
        hydratingPromise = null;
      }
    })();

    return hydratingPromise;
  };

  const scheduleServerGasBackup = () => {
    const gasUrl = readGasConfigUrl(dbEnvelope.state);
    if (!isValidGoogleAppsScriptUrl(gasUrl) || !hasMeaningfulStateContent(dbEnvelope.state)) {
      return;
    }
    if (gasBackupTimer) {
      clearTimeout(gasBackupTimer);
    }
    gasBackupTimer = setTimeout(async () => {
      gasBackupTimer = null;
      try {
        if (!dbEnvelope.state || !hasMeaningfulStateContent(dbEnvelope.state)) return;
        const activeUrl = readGasConfigUrl(dbEnvelope.state);
        if (!isValidGoogleAppsScriptUrl(activeUrl)) return;

        // Safety Check: Ping Sheet first so a sparse/stale server DB merges instead of overwriting Sheet!
        const sep = activeUrl.includes('?') ? '&' : '?';
        const pingController = new AbortController();
        const pingTimeout = setTimeout(() => pingController.abort(), 10000);
        const pingRes = await fetch(`${activeUrl}${sep}action=ping`, {
          method: 'GET',
          redirect: 'follow',
          signal: pingController.signal,
        });
        clearTimeout(pingTimeout);
        if (pingRes.ok) {
          const pingData = (await pingRes.json()) as {
            success?: boolean;
            clientsCount?: number;
            dishClientsCount?: number;
            totalClientsCount?: number;
            collectionsCount?: number;
          };
          if (pingData.success) {
            const sheetTotal =
              typeof pingData.totalClientsCount === 'number'
                ? pingData.totalClientsCount
                : (typeof pingData.clientsCount === 'number' ? pingData.clientsCount : 0) +
                  (typeof pingData.dishClientsCount === 'number' ? pingData.dishClientsCount : 0);
            const sheetCollections =
              typeof pingData.collectionsCount === 'number' ? pingData.collectionsCount : null;
            const serverTotal = countClientsInState(dbEnvelope.state);
            const serverCollections = countCollectionsInState(dbEnvelope.state);

            if (
              (sheetTotal > serverTotal && (serverTotal <= 2 || sheetTotal - serverTotal >= 3)) ||
              sheetCollections === null ||
              sheetCollections > serverCollections
            ) {
              await hydrateDbFromGasIfEmpty(true);
              if (serverTotal <= 2 && sheetTotal > serverTotal) {
                return;
              }
            }
          }
        }

        const stateSnapshot = dbEnvelope.state;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20000);
        await fetch(activeUrl, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          signal: controller.signal,
          body: JSON.stringify({
            action: 'pushAllData',
            payload: {
              wifi: stateSnapshot.wifi,
              dish: stateSnapshot.dish,
              complaints: stateSnapshot.complaints || [],
              fullState: stateSnapshot,
            },
          }),
        });
        clearTimeout(timeout);
      } catch {
        // non-fatal background backup error
      }
    }, 600);
  };

  wss.on('connection', (ws) => {
    if (dbEnvelope.version > 0 && dbEnvelope.state) {
      ws.send(
        JSON.stringify({
          type: 'state:init',
          version: dbEnvelope.version,
          updatedAt: dbEnvelope.updatedAt,
          state: dbEnvelope.state,
        })
      );
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string };
        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', version: dbEnvelope.version }));
        }
      } catch {
        // ignore invalid frames
      }
    });
  });

  // Google Apps Script URL Config Endpoints (shared across devices & server restarts)
  app.get('/api/sync/gas-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const envConfigured = Boolean(
      isValidGoogleAppsScriptUrl(process.env.SCN_GAS_SCRIPT_URL) ||
        isValidGoogleAppsScriptUrl(process.env.VITE_GAS_SCRIPT_URL)
    );
    res.json({
      ok: true,
      gasScriptUrl: readGasConfigUrl(dbEnvelope.state),
      envConfigured,
    });
  });

  app.post('/api/sync/gas-config', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const body = req.body as { gasScriptUrl?: unknown };
      const raw = typeof body?.gasScriptUrl === 'string' ? body.gasScriptUrl.trim() : '';
      if (raw !== '' && !isValidGoogleAppsScriptUrl(raw)) {
        res.status(400).json({ ok: false, message: 'Invalid Google Apps Script URL' });
        return;
      }

      writeGasConfigUrl(raw);
      if (dbEnvelope.state) {
        dbEnvelope = {
          version: dbEnvelope.version + 1,
          updatedAt: new Date().toISOString(),
          state: { ...dbEnvelope.state, gasScriptUrl: raw },
        };
        writeDbToDisk(dbEnvelope);
      }

      let hydrated = false;
      if (raw !== '' && (dbEnvelope.version === 0 || !hasMeaningfulStateContent(dbEnvelope.state) || countClientsInState(dbEnvelope.state) <= 1)) {
        hydrated = await hydrateDbFromGasIfEmpty();
      }

      res.json({
        ok: true,
        gasScriptUrl: raw,
        hydrated,
        version: dbEnvelope.version,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to save Google Sheet config',
      });
    }
  });

  // Shared Multi-Device Live Sync Endpoints
  app.get('/api/sync/version', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    if (dbEnvelope.version === 0 || !hasMeaningfulStateContent(dbEnvelope.state) || countClientsInState(dbEnvelope.state) <= 1) {
      await hydrateDbFromGasIfEmpty();
    }
    res.json({
      ok: true,
      version: dbEnvelope.version,
      updatedAt: dbEnvelope.updatedAt,
      collectionsCount: countCollectionsInState(dbEnvelope.state),
      clientsCount: countClientsInState(dbEnvelope.state),
    });
  });

  app.get('/api/sync/state', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    if (dbEnvelope.version === 0 || !hasMeaningfulStateContent(dbEnvelope.state) || countClientsInState(dbEnvelope.state) <= 1) {
      await hydrateDbFromGasIfEmpty();
    }
    res.json({
      ok: true,
      version: dbEnvelope.version,
      updatedAt: dbEnvelope.updatedAt,
      state: dbEnvelope.state,
    });
  });

  // Fast, lightweight (<2KB, keepalive-safe) delta endpoint for single collection receipts
  app.post('/api/sync/collection', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const body = req.body as {
        businessLine?: unknown;
        receipt?: unknown;
        client?: unknown;
        sourceClientId?: unknown;
      };
      if (!body || !body.receipt || typeof body.receipt !== 'object') {
        res.status(400).json({ ok: false, message: 'Invalid receipt payload' });
        return;
      }
      const receipt = body.receipt as Record<string, unknown>;
      const receiptId = String(receipt.id || '').trim();
      const clientId = String(receipt.clientId || '').trim();
      if (!receiptId || !clientId) {
        res.status(400).json({ ok: false, message: 'Missing receipt id or clientId' });
        return;
      }

      if (dbEnvelope.version === 0 || !hasMeaningfulStateContent(dbEnvelope.state)) {
        await hydrateDbFromGasIfEmpty();
      }

      const line: 'wifi' | 'dish' = body.businessLine === 'dish' ? 'dish' : 'wifi';
      const emptyLedger = {
        clients: [],
        collections: [],
        editRequests: [],
        expenses: [],
        settlements: [],
        monthlySnapshots: [],
        currentMonth: 'নভেম্বর ২০২৬',
        areas: [],
        subAreas: {},
      };
      const prevState: Record<string, unknown> = dbEnvelope.state
        ? { ...dbEnvelope.state }
        : {
            wifi: { ...emptyLedger },
            dish: { ...emptyLedger },
            complaints: [],
            notices: [],
            collectors: [],
            portalPasswords: {},
            whatsAppConfig: {},
            inventory: [],
            inventoryLogs: [],
            onlinePaymentRequests: [],
            serviceRequests: [],
          };

      const prevLine = (
        prevState[line] && typeof prevState[line] === 'object'
          ? { ...(prevState[line] as Record<string, unknown>) }
          : { ...emptyLedger }
      ) as Record<string, unknown>;

      const prevCols = Array.isArray(prevLine.collections)
        ? ([...(prevLine.collections as Record<string, unknown>[])] as Record<string, unknown>[])
        : [];
      const existingColIdx = prevCols.findIndex((c) => String(c?.id || '') === receiptId);
      const wasNewReceipt = existingColIdx === -1;

      if (wasNewReceipt) {
        prevCols.unshift(receipt);
      } else {
        const existingCol = prevCols[existingColIdx];
        prevCols[existingColIdx] =
          existingCol.status === 'edited' && receipt.status !== 'edited'
            ? existingCol
            : { ...existingCol, ...receipt };
      }
      prevCols.sort((a, b) => String(b?.date || '').localeCompare(String(a?.date || '')));

      const currentMonth = String(prevLine.currentMonth || receipt.month || 'নভেম্বর ২০২৬');
      const prevClients = Array.isArray(prevLine.clients)
        ? ([...(prevLine.clients as Record<string, unknown>[])] as Record<string, unknown>[])
        : [];
      const incClient =
        body.client && typeof body.client === 'object'
          ? (body.client as Record<string, unknown>)
          : null;
      const existingClientIdx = prevClients.findIndex((c) => String(c?.id || '') === clientId);

      if (existingClientIdx !== -1) {
        const existingClient = prevClients[existingClientIdx];
        const receiptAmt = Number(receipt.amount || 0);
        const sameMonth = String(receipt.month || '') === currentMonth;
        const incPaid = incClient ? Number(incClient.paidThisMonth || 0) : 0;
        const srvPaid = Number(existingClient.paidThisMonth || 0);
        const nextPaid =
          wasNewReceipt && sameMonth && receipt.status !== 'edit_requested'
            ? Math.max(srvPaid + receiptAmt, incPaid)
            : Math.max(srvPaid, incPaid);

        const nextClient: Record<string, unknown> = incClient
          ? {
              ...existingClient,
              ...incClient,
              paidThisMonth: nextPaid,
              previousDue:
                incClient.billingLedgerNote !== undefined
                  ? incClient.previousDue !== undefined
                    ? incClient.previousDue
                    : existingClient.previousDue
                  : receipt.settledWithDiscount || Number(incClient.previousDue || 0) === 0
                  ? Math.min(Number(existingClient.previousDue || 0), Number(incClient.previousDue || 0))
                  : incClient.previousDue !== undefined
                  ? incClient.previousDue
                  : existingClient.previousDue,
              paidUntilMonth: incClient.paidUntilMonth || existingClient.paidUntilMonth,
              lastPaymentDate:
                String(incClient.lastPaymentDate || '') >= String(existingClient.lastPaymentDate || '')
                  ? incClient.lastPaymentDate || existingClient.lastPaymentDate
                  : existingClient.lastPaymentDate,
              lastPaymentCollector:
                incClient.lastPaymentCollector || existingClient.lastPaymentCollector,
              updatedAt: Math.max(
                Number(existingClient.updatedAt || 0),
                Number(incClient.updatedAt || 0),
                Date.now()
              ),
            }
          : {
              ...existingClient,
              paidThisMonth: nextPaid,
              lastPaymentDate: receipt.date
                ? String(receipt.date).slice(0, 10)
                : existingClient.lastPaymentDate,
              lastPaymentCollector: receipt.collectorName || existingClient.lastPaymentCollector,
              paidUntilMonth: receipt.paidUntilMonth || existingClient.paidUntilMonth,
              updatedAt: Math.max(Number(existingClient.updatedAt || 0), Date.now()),
            };
        prevClients[existingClientIdx] = nextClient;
      } else if (incClient) {
        prevClients.push({
          ...incClient,
          updatedAt: Math.max(Number(incClient.updatedAt || 0), Date.now()),
        });
      }

      // Ensure receiptId is not stuck in deletedIds.collections
      let nextDeletedIds = prevState.deletedIds as Record<string, unknown> | undefined;
      if (nextDeletedIds && Array.isArray(nextDeletedIds.collections)) {
        const filteredDel = (nextDeletedIds.collections as string[]).filter((id) => id !== receiptId);
        if (filteredDel.length !== nextDeletedIds.collections.length) {
          nextDeletedIds = { ...nextDeletedIds, collections: filteredDel };
        }
      }

      const nextState: Record<string, unknown> = {
        ...prevState,
        [line]: {
          ...prevLine,
          collections: prevCols,
          clients: prevClients,
        },
        ...(nextDeletedIds ? { deletedIds: nextDeletedIds } : {}),
        clientUpdatedAt: Math.max(Number(prevState.clientUpdatedAt || 0), Date.now()),
      };

      dbEnvelope = {
        version: dbEnvelope.version + 1,
        updatedAt: new Date().toISOString(),
        state: nextState,
      };
      writeDbToDisk(dbEnvelope);
      broadcastStateUpdate(typeof body.sourceClientId === 'string' ? body.sourceClientId : undefined);
      scheduleServerGasBackup();

      res.json({
        ok: true,
        version: dbEnvelope.version,
        updatedAt: dbEnvelope.updatedAt,
        wasNew: wasNewReceipt,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Delta collection sync failed',
      });
    }
  });

  app.post('/api/sync/push', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const body = req.body as {
        state?: unknown;
        sourceClientId?: string;
        isSeed?: boolean;
        allowEmptyOverwrite?: boolean;
      };
      if (!body || !isValidSyncState(body.state)) {
        res.status(400).json({ ok: false, message: 'Invalid state payload' });
        return;
      }

      // Cold-start safety: if server restarted and hasn't hydrated from Google Sheet yet, hydrate & merge first
      if (
        (dbEnvelope.version === 0 || !hasMeaningfulStateContent(dbEnvelope.state)) &&
        body.allowEmptyOverwrite !== true
      ) {
        await hydrateDbFromGasIfEmpty();
      }

      // Guard 1: Do not allow an initial seed request to overwrite an already populated server DB
      if (body.isSeed && dbEnvelope.version > 0 && hasMeaningfulStateContent(dbEnvelope.state)) {
        res.json({
          ok: true,
          skippedSeed: true,
          version: dbEnvelope.version,
          updatedAt: dbEnvelope.updatedAt,
          state: dbEnvelope.state,
        });
        return;
      }

      // Guard 2: Do not allow an empty or sparse (<=1 client) snapshot to wipe a populated server DB unless explicitly requested
      const existingCount = countClientsInState(dbEnvelope.state);
      const incomingCount = countClientsInState(body.state);
      if (
        dbEnvelope.version > 0 &&
        hasMeaningfulStateContent(dbEnvelope.state) &&
        (!hasMeaningfulStateContent(body.state) || (existingCount >= 5 && incomingCount < Math.floor(existingCount * 0.5))) &&
        body.allowEmptyOverwrite !== true
      ) {
        res.json({
          ok: true,
          skippedEmptyOverwrite: true,
          version: dbEnvelope.version,
          updatedAt: dbEnvelope.updatedAt,
          state: dbEnvelope.state,
        });
        return;
      }

      const incomingGasUrl = isValidGoogleAppsScriptUrl(body.state.gasScriptUrl)
        ? body.state.gasScriptUrl.trim()
        : '';
      const serverGasUrl = readGasConfigUrl(dbEnvelope.state);
      if (incomingGasUrl && incomingGasUrl !== serverGasUrl) {
        writeGasConfigUrl(incomingGasUrl);
      }
      const resolvedGasUrl = incomingGasUrl || serverGasUrl;

      let nextState: Record<string, unknown> = {
        ...body.state,
        ...(resolvedGasUrl ? { gasScriptUrl: resolvedGasUrl } : {}),
      };
      let wasMergedFromExisting = false;

      if (
        dbEnvelope.version > 0 &&
        dbEnvelope.state &&
        hasMeaningfulStateContent(dbEnvelope.state) &&
        body.allowEmptyOverwrite !== true
      ) {
        const baseTs = typeof dbEnvelope.state.clientUpdatedAt === 'number' ? dbEnvelope.state.clientUpdatedAt : 0;
        const incTs = typeof body.state.clientUpdatedAt === 'number' ? body.state.clientUpdatedAt : 0;
        const merged = mergeServerStates(dbEnvelope.state, nextState);
        const incCollections = countCollectionsInState(body.state);
        const mergedCollections = countCollectionsInState(merged);
        if (
          mergedCollections > incCollections ||
          countClientsInState(merged) > incomingCount ||
          (baseTs > 0 && incTs > 0 && baseTs > incTs + 1000)
        ) {
          wasMergedFromExisting = true;
        }
        nextState = merged;
      }

      if (nextState.mikrotikConfig && typeof nextState.mikrotikConfig === 'object') {
        nextState = {
          ...nextState,
          mikrotikConfig: {
            ...(nextState.mikrotikConfig as Record<string, unknown>),
            password: '',
          },
        };
      }

      dbEnvelope = {
        version: dbEnvelope.version + 1,
        updatedAt: new Date().toISOString(),
        state: nextState,
      };
      writeDbToDisk(dbEnvelope);
      broadcastStateUpdate(typeof body.sourceClientId === 'string' ? body.sourceClientId : undefined);
      scheduleServerGasBackup();

      res.json({
        ok: true,
        version: dbEnvelope.version,
        updatedAt: dbEnvelope.updatedAt,
        ...(wasMergedFromExisting ? { merged: true, state: nextState } : {}),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Sync save failed',
      });
    }
  });

  app.get('/api/network/info', (req, res) => {
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp =
      (Array.isArray(forwarded) ? forwarded[0] : typeof forwarded === 'string' ? forwarded.split(',')[0] : '') ||
      req.socket.remoteAddress ||
      '';
    const publicIp = rawIp.replace(/^::ffff:/, '').trim() || 'Unknown';
    res.json({
      publicIp,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/whatsapp/status', (_req, res) => {
    const hasMetaCloud = Boolean(
      process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN
    );
    const hasGateway = Boolean(process.env.WHATSAPP_GATEWAY_URL);
    res.json({
      configured: hasMetaCloud || hasGateway,
      provider: hasMetaCloud ? 'meta_cloud_api' : hasGateway ? 'custom_gateway' : 'none',
    });
  });

  app.post('/api/whatsapp/send-receipt', async (req, res) => {
    try {
      const { to, imageBase64, caption, fileName, businessNumber } = req.body || {};
      const recipient = normalizeBdWhatsAppNumber(to);
      if (!recipient) {
        res.status(400).json({
          ok: false,
          configured: true,
          message: 'গ্রাহকের সঠিক মোবাইল/WhatsApp নম্বর পাওয়া যায়নি।',
        });
        return;
      }

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({
          ok: false,
          configured: true,
          message: 'JPG রশিদ ইমেজ ডেটা পাওয়া যায়নি।',
        });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
      const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
      const gatewayUrl = process.env.WHATSAPP_GATEWAY_URL;
      const gatewayToken = process.env.WHATSAPP_GATEWAY_TOKEN;

      // Mode 1: Official Meta WhatsApp Business Cloud API
      if (phoneNumberId && accessToken) {
        const buffer = Buffer.from(cleanBase64, 'base64');
        const form = new FormData();
        form.append('messaging_product', 'whatsapp');
        form.append('type', 'image/jpeg');
        form.append(
          'file',
          new Blob([buffer], { type: 'image/jpeg' }),
          fileName || 'SCN_Receipt.jpg'
        );

        const mediaRes = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/media`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
            body: form,
          }
        );

        const mediaData = (await mediaRes.json()) as { id?: string; error?: { message?: string } };
        if (!mediaRes.ok || !mediaData.id) {
          res.status(502).json({
            ok: false,
            configured: true,
            message: mediaData.error?.message || 'WhatsApp Media আপলোড ব্যর্থ হয়েছে।',
          });
          return;
        }

        const msgRes = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: recipient,
              type: 'image',
              image: {
                id: mediaData.id,
                caption: caption || 'SCN Payment Receipt',
              },
            }),
          }
        );

        const msgData = (await msgRes.json()) as {
          messages?: { id?: string }[];
          error?: { message?: string };
        };
        if (!msgRes.ok) {
          res.status(502).json({
            ok: false,
            configured: true,
            message: msgData.error?.message || 'WhatsApp মেসেজ পাঠানো যায়নি।',
          });
          return;
        }

        res.json({
          ok: true,
          configured: true,
          provider: 'meta_cloud_api',
          messageId: msgData.messages?.[0]?.id,
          message: `গ্রাহকের WhatsApp (+${recipient})-এ JPG রশিদ অটো পাঠানো হয়েছে!`,
        });
        return;
      }

      // Mode 2: Custom WhatsApp Gateway Webhook (supports Evolution API v2, UltraMsg & generic Baileys webhooks)
      if (gatewayUrl) {
        const lowerUrl = gatewayUrl.toLowerCase();
        const isUltraMsg =
          lowerUrl.includes('ultramsg.com') || lowerUrl.includes('/messages/image');
        const isEvolutionApi = lowerUrl.includes('/message/sendmedia');

        let gwRes: globalThis.Response;
        if (isUltraMsg) {
          const parsedUrl = new URL(gatewayUrl);
          const tokenFromQuery = parsedUrl.searchParams.get('token') || '';
          const effectiveToken = gatewayToken || tokenFromQuery;
          const formBody = new URLSearchParams({
            token: effectiveToken,
            to: recipient.startsWith('+') ? recipient : `+${recipient}`,
            image: cleanBase64,
            caption: caption || 'SCN Payment Receipt',
          });
          gwRes = await fetch(gatewayUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: formBody.toString(),
          });
        } else if (isEvolutionApi) {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
          };
          if (gatewayToken) {
            headers.apikey = gatewayToken;
          }
          gwRes = await fetch(gatewayUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              number: recipient,
              mediatype: 'image',
              mimetype: 'image/jpeg',
              caption: caption || 'SCN Payment Receipt',
              media: cleanBase64,
              fileName: fileName || 'SCN_Receipt.jpg',
            }),
          });
        } else {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
          };
          if (gatewayToken) {
            headers.Authorization = `Bearer ${gatewayToken}`;
          }
          gwRes = await fetch(gatewayUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              to: recipient,
              businessNumber: normalizeBdWhatsAppNumber(businessNumber) || businessNumber || '',
              imageBase64: cleanBase64,
              mimeType: 'image/jpeg',
              fileName: fileName || 'SCN_Receipt.jpg',
              caption: caption || 'SCN Payment Receipt',
            }),
          });
        }

        const gwText = await gwRes.text();
        let gwJsonError = '';
        try {
          const parsed = JSON.parse(gwText) as { error?: unknown; sent?: unknown };
          if (parsed && typeof parsed.error === 'string' && parsed.error) {
            gwJsonError = parsed.error;
          } else if (parsed && Array.isArray(parsed.error) && parsed.error.length > 0) {
            gwJsonError = JSON.stringify(parsed.error);
          } else if (parsed && parsed.sent === 'false') {
            gwJsonError = 'Gateway rejected message';
          }
        } catch {
          // non-JSON body is fine if HTTP status is ok
        }

        if (!gwRes.ok || gwJsonError) {
          res.status(502).json({
            ok: false,
            configured: true,
            message: gwJsonError || gwText || 'WhatsApp Gateway-তে পাঠাতে সমস্যা হয়েছে।',
          });
          return;
        }

        res.json({
          ok: true,
          configured: true,
          provider: isUltraMsg
            ? 'ultramsg'
            : isEvolutionApi
            ? 'evolution_api'
            : 'custom_gateway',
          message: `গ্রাহকের WhatsApp (+${recipient})-এ JPG রশিদ অটো পাঠানো হয়েছে!`,
        });
        return;
      }

      // Mode 3: Not configured yet -> fallback cleanly to direct JPG share
      res.json({
        ok: false,
        configured: false,
        mode: 'manual_share',
        message: 'WhatsApp Cloud API সেট না থাকায় ডিরেক্ট JPG শেয়ার ব্যবহার করুন।',
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        configured: false,
        message: err instanceof Error ? err.message : 'Server error',
      });
    }
  });

  // Optional MikroTik RouterOS v7 REST API sync for PPPoE secret enable/disable
  app.post('/api/mikrotik/sync', async (req, res) => {
    try {
      const body = req.body as {
        host?: string;
        port?: string;
        username?: string;
        password?: string;
        useHttps?: boolean;
        actions?: { pppoeUsername: string; disabled: boolean }[];
      };
      const host = String(body.host || '').trim().replace(/^https?:\/\//i, '').split('/')[0];
      if (!host) {
        res.status(400).json({ ok: false, message: 'MikroTik Host/IP দিন।' });
        return;
      }
      const port = String(body.port || (body.useHttps ? '443' : '80')).replace(/[^0-9]/g, '');
      const protocol = body.useHttps ? 'https' : 'http';
      const baseUrl = `${protocol}://${host}${port ? `:${port}` : ''}/rest`;
      const authHeader = `Basic ${Buffer.from(
        `${body.username || 'admin'}:${body.password || ''}`
      ).toString('base64')}`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const listRes = await fetch(`${baseUrl}/ppp/secret`, {
        headers: { Authorization: authHeader },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!listRes.ok) {
        res.status(502).json({
          ok: false,
          message: `MikroTik HTTP ${listRes.status}: ইউজার/পাসওয়ার্ড বা REST API যাচাই করুন।`,
        });
        return;
      }

      const secrets = (await listRes.json()) as { '.id'?: string; name?: string; disabled?: string }[];
      const actions = Array.isArray(body.actions) ? body.actions : [];
      let updatedCount = 0;

      for (const act of actions) {
        const match = secrets.find(
          (s) => (s.name || '').trim().toLowerCase() === act.pppoeUsername.trim().toLowerCase()
        );
        if (!match?.['.id']) continue;
        const patchRes = await fetch(`${baseUrl}/ppp/secret/${encodeURIComponent(match['.id'])}`, {
          method: 'PATCH',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ disabled: act.disabled ? 'true' : 'false' }),
        });
        if (patchRes.ok) updatedCount++;
      }

      res.json({
        ok: true,
        totalSecrets: secrets.length,
        updatedCount,
        message: `MikroTik-এ ${updatedCount} টি PPPoE আইডি সিঙ্ক সম্পন্ন হয়েছে!`,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        message:
          'ক্লাউড সার্ভার থেকে লোকাল MikroTik IP-তে সংযোগ করা যায়নি। নিচের WinBox CLI স্ক্রিপ্ট কপি করে Terminal-এ পেস্ট করুন।',
        detail: err instanceof Error ? err.message : undefined,
      });
    }
  });

  // Store generated JPG Paid Slip / Due Card on server for direct preview & WhatsApp link sharing
  app.post('/api/media/receipt-jpg', (req, res) => {
    try {
      ensureDataDir();
      const { imageBase64, fileName, title, subtitle } = (req.body || {}) as {
        imageBase64?: unknown;
        fileName?: unknown;
        title?: unknown;
        subtitle?: unknown;
      };
      if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
        res.status(400).json({ ok: false, message: 'Missing imageBase64' });
        return;
      }
      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '').trim();
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
        res.status(400).json({ ok: false, message: 'Invalid image payload size' });
        return;
      }

      const safeBase = String(fileName || 'SCN_Receipt')
        .replace(/\.jpg$/i, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48);
      const uniqueSuffix = Date.now().toString(36);
      const token = `${safeBase || 'SCN_Slip'}_${uniqueSuffix}`;
      const jpgPath = path.resolve(MEDIA_DIR, `${token}.jpg`);
      const metaPath = path.resolve(MEDIA_DIR, `${token}.json`);
      if (
        !jpgPath.startsWith(MEDIA_DIR + path.sep) ||
        !metaPath.startsWith(MEDIA_DIR + path.sep)
      ) {
        res.status(400).json({ ok: false, message: 'Invalid path boundary' });
        return;
      }

      fs.writeFileSync(jpgPath, buffer);
      fs.writeFileSync(
        metaPath,
        JSON.stringify({
          title: String(title || 'SCN Official Payment Slip').slice(0, 140),
          subtitle: String(subtitle || 'SCN - Shilok Cable Network').slice(0, 220),
          createdAt: new Date().toISOString(),
        }),
        'utf-8'
      );

      // Prune oldest media files if folder grows above 600 slips (1200 files)
      try {
        const entries = fs.readdirSync(MEDIA_DIR);
        if (entries.length > 1200) {
          const withTime = entries
            .map((name) => {
              const p = path.resolve(MEDIA_DIR, name);
              return { p, mtime: fs.statSync(p).mtimeMs };
            })
            .sort((a, b) => a.mtime - b.mtime);
          for (const old of withTime.slice(0, entries.length - 800)) {
            if (old.p.startsWith(MEDIA_DIR + path.sep)) {
              fs.unlinkSync(old.p);
            }
          }
        }
      } catch {
        // ignore prune errors
      }

      res.json({
        ok: true,
        token,
        imagePath: `/api/media/receipt-jpg/${token}.jpg`,
        viewPath: `/receipt-card/${token}`,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to store receipt JPG',
      });
    }
  });

  // ============== MIKROTIK ROUTEROS v7 REST API BRIDGE ==============
  const isPrivateOrReservedIp = (rawIp: string): boolean => {
    const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (!ip) return true;
    const mappedV4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
    if (net.isIPv4(mappedV4)) {
      const parts = mappedV4.split('.').map(Number);
      if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a >= 224) return true;
      return false;
    }
    if (net.isIPv6(ip)) {
      if (ip === '::' || ip === '::1') return true;
      if (ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) return true;
      return false;
    }
    return true;
  };

  const verifyMikrotikAdminRequest = (req: express.Request): boolean => {
    const provided = String(req.headers['x-admin-password'] || '').trim();
    const statePasswords = dbEnvelope.state?.portalPasswords as Record<string, unknown> | undefined;
    const expected = String(
      process.env.SCN_ADMIN_PASSWORD || statePasswords?.admin || ''
    ).trim();
    if (!provided || !expected) return false;
    const h1 = crypto.createHash('sha256').update(provided).digest();
    const h2 = crypto.createHash('sha256').update(expected).digest();
    return crypto.timingSafeEqual(h1, h2);
  };

  interface ResolvedMikrotikTarget {
    baseUrl: string;
    authHeader: string;
    hostDisplay: string;
  }

  const resolveMikrotikTarget = async (
    body: Record<string, unknown>
  ): Promise<{ ok: true; target: ResolvedMikrotikTarget } | { ok: false; status: number; message: string }> => {
    const rawHostInput = String(body.host || process.env.MIKROTIK_HOST || '').trim();
    const rawPortInput = String(body.port || process.env.MIKROTIK_PORT || '').trim();
    const username = String(body.username || process.env.MIKROTIK_USERNAME || '').trim();
    const password = String(body.password || process.env.MIKROTIK_PASSWORD || '');
    const envHttps = process.env.MIKROTIK_USE_HTTPS === 'true';
    let useHttps = typeof body.useHttps === 'boolean' ? body.useHttps : envHttps;

    if (!rawHostInput) {
      return {
        ok: false,
        status: 400,
        message: 'MikroTik Host / Public IP বা DDNS লিখুন।',
      };
    }
    if (!username || !password) {
      return {
        ok: false,
        status: 400,
        message: 'MikroTik API ইউজারনেম এবং পাসওয়ার্ড দিন (অথবা সার্ভারে এনভায়রনমেন্ট সেট করুন)।',
      };
    }

    let candidateUrl = rawHostInput;
    if (/^https:\/\//i.test(candidateUrl)) {
      useHttps = true;
    } else if (/^http:\/\//i.test(candidateUrl)) {
      useHttps = false;
    } else {
      candidateUrl = `${useHttps ? 'https' : 'http'}://${candidateUrl}`;
    }

    let parsed: URL;
    try {
      parsed = new URL(candidateUrl);
    } catch {
      return {
        ok: false,
        status: 400,
        message: 'সঠিক MikroTik Host / IP ফরম্যাট নয়।',
      };
    }

    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password) {
      return {
        ok: false,
        status: 400,
        message: 'শুধুমাত্র HTTP বা HTTPS MikroTik অ্যাড্রেস গ্রহণযোগ্য।',
      };
    }

    const hostname = parsed.hostname.toLowerCase();
    if (
      !hostname ||
      hostname === 'localhost' ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return {
        ok: false,
        status: 400,
        message: `লোকাল হোস্ট (${hostname || 'localhost'}) ক্লাউড সার্ভার থেকে অ্যাক্সেসযোগ্য নয়। Public IP বা MikroTik Cloud DDNS দিন।`,
      };
    }

    if (net.isIP(hostname)) {
      if (isPrivateOrReservedIp(hostname)) {
        return {
          ok: false,
          status: 400,
          message: `লোকাল/প্রাইভেট আইপি (${hostname}) ক্লাউড সার্ভার থেকে সরাসরি অ্যাক্সেস করা যায় না। MikroTik-এর Public IP, Port Forward, বা Cloud DDNS ব্যবহার করুন।`,
        };
      }
    } else {
      try {
        const records = await dns.lookup(hostname, { all: true });
        if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
          return {
            ok: false,
            status: 400,
            message: `ডোমেইন (${hostname}) একটি প্রাইভেট বা লোকাল আইপিতে পয়েন্ট করা—ক্লাউড সার্ভার থেকে সংযোগ সম্ভব নয়।`,
          };
        }
      } catch {
        return {
          ok: false,
          status: 400,
          message: `ডোমেইন (${hostname}) রিজল্ভ করা যায়নি। হোস্টনাম ঠিক আছে কিনা যাচাই করুন।`,
        };
      }
    }

    const effectivePortStr = rawPortInput || parsed.port || (parsed.protocol === 'https:' ? '443' : '80');
    const portNum = Number(effectivePortStr);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return {
        ok: false,
        status: 400,
        message: 'সঠিক পোর্ট নম্বর (1-65535) দিন।',
      };
    }

    const baseUrl = `${parsed.protocol}//${hostname}:${portNum}/rest`;
    const authHeader = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
    return {
      ok: true,
      target: {
        baseUrl,
        authHeader,
        hostDisplay: `${hostname}:${portNum}`,
      },
    };
  };

  const mikrotikRestFetch = async <T>(
    target: ResolvedMikrotikTarget,
    restPath: string,
    init?: RequestInit
  ): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(`${target.baseUrl}${restPath}`, {
        ...init,
        signal: controller.signal,
        headers: {
          Authorization: target.authHeader,
          'Content-Type': 'application/json',
          ...(init?.headers || {}),
        },
      });
      const text = await res.text();
      let json: unknown = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      if (!res.ok) {
        const errObj = json && typeof json === 'object' ? (json as Record<string, unknown>) : null;
        const detail = String(errObj?.detail || errObj?.message || errObj?.error || '');
        if (res.status === 401) {
          return {
            ok: false,
            status: 401,
            message: 'MikroTik ইউজারনেম বা পাসওয়ার্ড ভুল (401 Unauthorized)।',
          };
        }
        return {
          ok: false,
          status: res.status >= 500 ? 502 : res.status,
          message: detail
            ? `MikroTik এরর (${res.status}): ${detail}`
            : `MikroTik HTTP ${res.status} — RouterOS v7-এ www/www-ssl সার্ভিস চালু আছে কিনা দেখুন।`,
        };
      }
      return { ok: true, data: json as T };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed';
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        status: 504,
        message: isTimeout
          ? `MikroTik (${target.hostDisplay}) থেকে রেসপন্স পাওয়া যায়নি (Timeout)। Firewall / Port Forward ও REST API চালু আছে কিনা দেখুন।`
          : `MikroTik (${target.hostDisplay}) সংযোগ ব্যর্থ: ${msg}`,
      };
    } finally {
      clearTimeout(timeout);
    }
  };

  app.get('/api/mikrotik/status', (_req, res) => {
    const hasEnv = Boolean(
      process.env.MIKROTIK_HOST && process.env.MIKROTIK_USERNAME && process.env.MIKROTIK_PASSWORD
    );
    res.json({
      envConfigured: hasEnv,
      envHost: process.env.MIKROTIK_HOST || '',
      envPort: process.env.MIKROTIK_PORT || '',
      envUsername: process.env.MIKROTIK_USERNAME || '',
      envUseHttps: process.env.MIKROTIK_USE_HTTPS === 'true',
    });
  });

  app.post('/api/mikrotik/test', async (req, res) => {
    if (!verifyMikrotikAdminRequest(req)) {
      res.status(401).json({
        ok: false,
        message: 'শুধুমাত্র অ্যাডমিন সেশন থেকে MikroTik কানেকশন টেস্ট করা যাবে।',
      });
      return;
    }
    const resolved = await resolveMikrotikTarget((req.body || {}) as Record<string, unknown>);
    if (!resolved.ok) {
      res.status(resolved.status).json({ ok: false, message: resolved.message });
      return;
    }

    const idRes = await mikrotikRestFetch<{ name?: string }>(resolved.target, '/system/identity');
    if (!idRes.ok) {
      res.status(idRes.status).json({ ok: false, message: idRes.message });
      return;
    }

    const [secretsRes, activeRes] = await Promise.all([
      mikrotikRestFetch<Array<{ disabled?: string | boolean }>>(resolved.target, '/ppp/secret'),
      mikrotikRestFetch<Array<Record<string, unknown>>>(resolved.target, '/ppp/active'),
    ]);

    const secrets = secretsRes.ok && Array.isArray(secretsRes.data) ? secretsRes.data : [];
    const active = activeRes.ok && Array.isArray(activeRes.data) ? activeRes.data : [];
    const disabledCount = secrets.filter(
      (s) => s.disabled === true || s.disabled === 'true'
    ).length;

    res.json({
      ok: true,
      identity: idRes.data?.name || resolved.target.hostDisplay,
      totalSecrets: secrets.length,
      activeCount: active.length,
      disabledCount,
    });
  });

  app.post('/api/mikrotik/secrets', async (req, res) => {
    if (!verifyMikrotikAdminRequest(req)) {
      res.status(401).json({ ok: false, message: 'অ্যাডমিন অনুমোদন প্রয়োজন।' });
      return;
    }
    const resolved = await resolveMikrotikTarget((req.body || {}) as Record<string, unknown>);
    if (!resolved.ok) {
      res.status(resolved.status).json({ ok: false, message: resolved.message });
      return;
    }

    const [secretsRes, activeRes] = await Promise.all([
      mikrotikRestFetch<Array<Record<string, unknown>>>(resolved.target, '/ppp/secret'),
      mikrotikRestFetch<Array<Record<string, unknown>>>(resolved.target, '/ppp/active'),
    ]);

    if (!secretsRes.ok) {
      res.status(secretsRes.status).json({ ok: false, message: secretsRes.message });
      return;
    }

    const activeMap = new Map<string, Record<string, unknown>>();
    if (activeRes.ok && Array.isArray(activeRes.data)) {
      for (const act of activeRes.data) {
        const name = String(act.name || '').trim();
        if (name) activeMap.set(name.toLowerCase(), act);
      }
    }

    const secrets = (Array.isArray(secretsRes.data) ? secretsRes.data : []).map((s) => {
      const name = String(s.name || '').trim();
      const activeSession = activeMap.get(name.toLowerCase());
      return {
        id: String(s['.id'] || ''),
        name,
        profile: String(s.profile || 'default'),
        service: String(s.service || 'pppoe'),
        disabled: s.disabled === true || s.disabled === 'true',
        callerId: String(activeSession?.['caller-id'] || s['caller-id'] || ''),
        address: String(activeSession?.address || s['remote-address'] || ''),
        uptime: String(activeSession?.uptime || ''),
        online: Boolean(activeSession),
        comment: String(s.comment || ''),
      };
    });

    res.json({
      ok: true,
      secrets,
      activeCount: activeMap.size,
    });
  });

  app.post('/api/mikrotik/toggle-pppoe', async (req, res) => {
    if (!verifyMikrotikAdminRequest(req)) {
      res.status(401).json({ ok: false, message: 'অ্যাডমিন অনুমোদন প্রয়োজন।' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const pppoeUsername = String(body.pppoeUsername || '').trim();
    const action = body.action === 'disable' ? 'disable' : body.action === 'enable' ? 'enable' : '';
    if (!pppoeUsername || pppoeUsername.length > 120 || !action) {
      res.status(400).json({ ok: false, message: 'সঠিক PPPoE ইউজারনেম এবং অ্যাকশন দিন।' });
      return;
    }

    const resolved = await resolveMikrotikTarget(body);
    if (!resolved.ok) {
      res.status(resolved.status).json({ ok: false, message: resolved.message });
      return;
    }

    const listRes = await mikrotikRestFetch<Array<Record<string, unknown>>>(
      resolved.target,
      `/ppp/secret?name=${encodeURIComponent(pppoeUsername)}`
    );
    if (!listRes.ok) {
      res.status(listRes.status).json({ ok: false, message: listRes.message });
      return;
    }
    const match = (Array.isArray(listRes.data) ? listRes.data : []).find(
      (s) => String(s.name || '').trim().toLowerCase() === pppoeUsername.toLowerCase()
    );
    if (!match || !match['.id']) {
      res.status(404).json({
        ok: false,
        message: `MikroTik-এ "${pppoeUsername}" নামের কোনো PPPoE Secret খুঁজে পাওয়া যায়নি।`,
      });
      return;
    }

    const secretId = String(match['.id']);
    const patchRes = await mikrotikRestFetch<unknown>(
      resolved.target,
      `/ppp/secret/${encodeURIComponent(secretId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ disabled: action === 'disable' ? 'true' : 'false' }),
      }
    );
    if (!patchRes.ok) {
      res.status(patchRes.status).json({ ok: false, message: patchRes.message });
      return;
    }

    let kickedActive = false;
    if (action === 'disable') {
      const actRes = await mikrotikRestFetch<Array<Record<string, unknown>>>(
        resolved.target,
        `/ppp/active?name=${encodeURIComponent(pppoeUsername)}`
      );
      if (actRes.ok && Array.isArray(actRes.data)) {
        for (const act of actRes.data) {
          if (act['.id']) {
            const delRes = await mikrotikRestFetch<unknown>(
              resolved.target,
              `/ppp/active/${encodeURIComponent(String(act['.id']))}`,
              { method: 'DELETE' }
            );
            if (delRes.ok) kickedActive = true;
          }
        }
      }
    }

    res.json({
      ok: true,
      pppoeUsername,
      disabled: action === 'disable',
      kickedActive,
    });
  });

  app.post('/api/mikrotik/sync-status', async (req, res) => {
    if (!verifyMikrotikAdminRequest(req)) {
      res.status(401).json({ ok: false, message: 'অ্যাডমিন অনুমোদন প্রয়োজন।' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const clientsInput = Array.isArray(body.clients) ? body.clients : [];
    if (clientsInput.length === 0) {
      res.status(400).json({ ok: false, message: 'সিঙ্ক করার জন্য কোনো গ্রাহক পাওয়া যায়নি।' });
      return;
    }

    const resolved = await resolveMikrotikTarget(body);
    if (!resolved.ok) {
      res.status(resolved.status).json({ ok: false, message: resolved.message });
      return;
    }

    const [secretsRes, activeRes] = await Promise.all([
      mikrotikRestFetch<Array<Record<string, unknown>>>(resolved.target, '/ppp/secret'),
      mikrotikRestFetch<Array<Record<string, unknown>>>(resolved.target, '/ppp/active'),
    ]);
    if (!secretsRes.ok) {
      res.status(secretsRes.status).json({ ok: false, message: secretsRes.message });
      return;
    }

    const secretMap = new Map<string, Record<string, unknown>>();
    for (const s of Array.isArray(secretsRes.data) ? secretsRes.data : []) {
      const n = String(s.name || '').trim().toLowerCase();
      if (n) secretMap.set(n, s);
    }

    const activeMap = new Map<string, string[]>();
    if (activeRes.ok && Array.isArray(activeRes.data)) {
      for (const a of activeRes.data) {
        const n = String(a.name || '').trim().toLowerCase();
        const id = String(a['.id'] || '');
        if (n && id) {
          const arr = activeMap.get(n) || [];
          arr.push(id);
          activeMap.set(n, arr);
        }
      }
    }

    let updatedCount = 0;
    let alreadySyncedCount = 0;
    const notFoundUsers: string[] = [];
    const errors: string[] = [];

    for (const rawClient of clientsInput.slice(0, 500)) {
      if (!rawClient || typeof rawClient !== 'object') continue;
      const c = rawClient as Record<string, unknown>;
      const pppoe = String(c.pppoeUsername || '').trim();
      const shouldDisable = c.status !== 'active';
      if (!pppoe) continue;

      const secret = secretMap.get(pppoe.toLowerCase());
      if (!secret || !secret['.id']) {
        notFoundUsers.push(pppoe);
        continue;
      }

      const currentlyDisabled = secret.disabled === true || secret.disabled === 'true';
      if (currentlyDisabled === shouldDisable) {
        alreadySyncedCount++;
        continue;
      }

      const patchRes = await mikrotikRestFetch<unknown>(
        resolved.target,
        `/ppp/secret/${encodeURIComponent(String(secret['.id']))}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ disabled: shouldDisable ? 'true' : 'false' }),
        }
      );
      if (patchRes.ok) {
        updatedCount++;
        if (shouldDisable) {
          const activeIds = activeMap.get(pppoe.toLowerCase()) || [];
          for (const actId of activeIds) {
            await mikrotikRestFetch<unknown>(
              resolved.target,
              `/ppp/active/${encodeURIComponent(actId)}`,
              { method: 'DELETE' }
            );
          }
        }
      } else {
        errors.push(`${pppoe}: ${patchRes.message}`);
      }
    }

    res.json({
      ok: true,
      updatedCount,
      alreadySyncedCount,
      notFoundUsers: notFoundUsers.slice(0, 25),
      totalNotFound: notFoundUsers.length,
      errors: errors.slice(0, 10),
    });
  });


  app.get('/api/media/receipt-jpg/:file', (req, res) => {
    const rawFile = String(req.params.file || '').trim();
    if (!/^[a-zA-Z0-9_-]+\.jpg$/i.test(rawFile)) {
      res.status(400).send('Invalid file name');
      return;
    }
    const targetPath = path.resolve(MEDIA_DIR, rawFile);
    if (!targetPath.startsWith(MEDIA_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).send('Receipt image not found');
      return;
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('Content-Disposition', `inline; filename="${rawFile}"`);
    res.sendFile(targetPath);
  });

  app.get('/receipt-card/:token', (req, res) => {
    const token = String(req.params.token || '').trim();
    if (!/^[a-zA-Z0-9_-]+$/.test(token)) {
      res.status(400).send('Invalid receipt token');
      return;
    }
    const jpgPath = path.resolve(MEDIA_DIR, `${token}.jpg`);
    const metaPath = path.resolve(MEDIA_DIR, `${token}.json`);
    if (!jpgPath.startsWith(MEDIA_DIR + path.sep) || !fs.existsSync(jpgPath)) {
      res.status(404).send('Receipt card not found');
      return;
    }

    let title = 'SCN Official Payment Slip';
    let subtitle = 'SCN - Shilok Cable Network';
    try {
      if (metaPath.startsWith(MEDIA_DIR + path.sep) && fs.existsSync(metaPath)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as {
          title?: string;
          subtitle?: string;
        };
        if (meta.title) title = meta.title;
        if (meta.subtitle) subtitle = meta.subtitle;
      }
    } catch {
      // ignore meta read errors
    }

    const proto =
      (Array.isArray(req.headers['x-forwarded-proto'])
        ? req.headers['x-forwarded-proto'][0]
        : req.headers['x-forwarded-proto']) || req.protocol || 'https';
    const host = req.get('host') || '';
    const origin = host ? `${proto}://${host}` : '';
    const imageUrl = `${origin}/api/media/receipt-jpg/${encodeURIComponent(token)}.jpg`;
    const pageUrl = `${origin}/receipt-card/${encodeURIComponent(token)}`;
    const safeTitle = escapeHtmlServer(title);
    const safeSubtitle = escapeHtmlServer(subtitle);
    const safeImgUrl = escapeHtmlServer(imageUrl);
    const safePageUrl = escapeHtmlServer(pageUrl);

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeSubtitle}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeSubtitle}" />
  <meta property="og:image" content="${safeImgUrl}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="900" />
  <meta property="og:image:height" content="1080" />
  <meta property="og:url" content="${safePageUrl}" />
  <style>
    body { margin: 0; padding: 16px; background: #0f172a; font-family: system-ui, -apple-system, sans-serif; color: #f8fafc; display: flex; flex-direction: column; align-items: center; min-height: 100vh; }
    .card { max-width: 540px; width: 100%; background: #1e293b; border-radius: 18px; padding: 14px; box-shadow: 0 20px 50px rgba(0,0,0,0.4); text-align: center; }
    img { width: 100%; height: auto; border-radius: 12px; display: block; background: #fff; }
    .actions { margin-top: 14px; display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
    a.btn { display: inline-block; padding: 12px 20px; border-radius: 12px; background: #16a34a; color: #fff; font-weight: 700; text-decoration: none; font-size: 14px; }
    a.btn2 { display: inline-block; padding: 12px 18px; border-radius: 12px; background: #0284c7; color: #fff; font-weight: 700; text-decoration: none; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <img src="${safeImgUrl}" alt="${safeTitle}" />
    <div class="actions">
      <a class="btn" href="${safeImgUrl}" download="${escapeHtmlServer(token)}.jpg">JPG ডাউনলোড করুন</a>
      <a class="btn2" href="${safeImgUrl}" target="_blank" rel="noopener">পূর্ণ স্ক্রিনে দেখুন</a>
    </div>
  </div>
</body>
</html>`);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
      },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    // Fallback for HTML pages in dev mode if Vite custom mode passes through
    app.use(async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/') || req.originalUrl.startsWith('/ws')) return next();
      try {
        const isClientRoute = req.originalUrl.startsWith('/client');
        const htmlPath = path.resolve(
          __dirname,
          isClientRoute ? 'client/index.html' : 'index.html'
        );
        const template = fs.readFileSync(htmlPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/client', (_req, res) => {
      res.redirect(302, '/client/');
    });
    app.get('/client/*', (_req, res) => {
      res.sendFile(path.join(distDir, 'client', 'index.html'));
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SCN Server running on http://0.0.0.0:${PORT}`);
    readGasConfigUrl(dbEnvelope.state);
    void hydrateDbFromGasIfEmpty();
  });
}

startServer();
