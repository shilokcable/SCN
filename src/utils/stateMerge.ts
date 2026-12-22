import {
  AppSyncState,
  BusinessLedgerPayload,
  Client,
  ClientServiceRequest,
  Collector,
  CollectorSettlement,
  CollectionRecord,
  Complaint,
  EditRequest,
  ExpenseRecord,
  InventoryItem,
  InventoryLog,
  MonthlySnapshot,
  OnlinePaymentRequest,
  PortalNotice,
} from '../types/isp';
import { DEFAULT_PORTAL_PASSWORDS, DEFAULT_WHATSAPP_CONFIG, INITIAL_COLLECTORS } from './storage';

type DeletedIdsMap = NonNullable<AppSyncState['deletedIds']>;
type DeletedCategory = keyof DeletedIdsMap;

function unionStrings(a?: string[], b?: string[], limit = 300): string[] {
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

export function mergeDeletedIds(
  a?: AppSyncState['deletedIds'],
  b?: AppSyncState['deletedIds']
): DeletedIdsMap {
  return {
    clients: unionStrings(a?.clients, b?.clients),
    collections: unionStrings(a?.collections, b?.collections),
    expenses: unionStrings(a?.expenses, b?.expenses),
    settlements: unionStrings(a?.settlements, b?.settlements),
    notices: unionStrings(a?.notices, b?.notices),
    inventory: unionStrings(a?.inventory, b?.inventory),
    collectors: unionStrings(a?.collectors, b?.collectors),
    wifiAreas: unionStrings(a?.wifiAreas, b?.wifiAreas),
    dishAreas: unionStrings(a?.dishAreas, b?.dishAreas),
    onlinePaymentRequests: unionStrings(a?.onlinePaymentRequests, b?.onlinePaymentRequests),
    serviceRequests: unionStrings(a?.serviceRequests, b?.serviceRequests),
  };
}

function mergeById<T extends { id: string }>(
  baseList: T[] | undefined,
  incomingList: T[] | undefined,
  deletedIds: string[],
  preferIncomingOnTie: boolean,
  pickWinner?: (baseItem: T, incomingItem: T) => T
): T[] {
  const deleted = new Set(deletedIds);
  const map = new Map<string, T>();

  const first = preferIncomingOnTie ? baseList || [] : incomingList || [];
  const second = preferIncomingOnTie ? incomingList || [] : baseList || [];

  for (const item of first) {
    if (!item || !item.id || deleted.has(item.id)) continue;
    map.set(item.id, item);
  }

  for (const item of second) {
    if (!item || !item.id || deleted.has(item.id)) continue;
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else if (pickWinner) {
      map.set(
        item.id,
        preferIncomingOnTie ? pickWinner(existing, item) : pickWinner(item, existing)
      );
    } else {
      map.set(item.id, item);
    }
  }

  return Array.from(map.values());
}

function mergeClients(
  baseClients: Client[] | undefined,
  incomingClients: Client[] | undefined,
  deletedClientIds: string[],
  baseTs: number,
  incomingTs: number
): Client[] {
  const deleted = new Set(deletedClientIds);
  const map = new Map<string, Client>();
  const baseOrder = Array.isArray(baseClients) ? baseClients : [];
  const incOrder = Array.isArray(incomingClients) ? incomingClients : [];

  const mergeTwoClients = (b: Client, i: Client): Client => {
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
        ...(loser.router || {}),
        ...(winner.router || {}),
      },
      kyc: {
        ...(loser.kyc || {}),
        ...(winner.kyc || {}),
      },
      updatedAt: Math.max(bTime, iTime) || undefined,
    };
  };

  for (const c of baseOrder) {
    if (!c || !c.id || deleted.has(c.id)) continue;
    map.set(c.id, c);
  }
  for (const c of incOrder) {
    if (!c || !c.id || deleted.has(c.id)) continue;
    const existing = map.get(c.id);
    map.set(c.id, existing ? mergeTwoClients(existing, c) : c);
  }

  return Array.from(map.values()).sort((a, b) => (a.serial || 0) - (b.serial || 0));
}

function mergeLedger(
  base: Partial<BusinessLedgerPayload> | undefined,
  incoming: Partial<BusinessLedgerPayload> | undefined,
  deleted: DeletedIdsMap,
  baseTs: number,
  incomingTs: number,
  line: 'wifi' | 'dish'
): BusinessLedgerPayload {
  const preferIncoming = incomingTs >= baseTs;
  const baseCollections = Array.isArray(base?.collections) ? base.collections : [];
  const incCollections = Array.isArray(incoming?.collections) ? incoming.collections : [];

  const mergedCollections = mergeById<CollectionRecord>(
    baseCollections,
    incCollections,
    deleted.collections || [],
    preferIncoming,
    (b, i) => {
      if (b.status === 'edited' && i.status !== 'edited') return b;
      if (i.status === 'edited' && b.status !== 'edited') return i;
      return preferIncoming ? i : b;
    }
  ).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const mergedEditRequests = mergeById<EditRequest>(
    base?.editRequests,
    incoming?.editRequests,
    [],
    preferIncoming,
    (b, i) => {
      if (b.status !== 'pending' && i.status === 'pending') return b;
      if (i.status !== 'pending' && b.status === 'pending') return i;
      return preferIncoming ? i : b;
    }
  );

  const mergedExpenses = mergeById<ExpenseRecord>(
    base?.expenses,
    incoming?.expenses,
    deleted.expenses || [],
    preferIncoming
  );

  const mergedSettlements = mergeById<CollectorSettlement>(
    base?.settlements,
    incoming?.settlements,
    deleted.settlements || [],
    preferIncoming,
    (b, i) => {
      if (b.status === 'verified' && i.status !== 'verified') return b;
      if (i.status === 'verified' && b.status !== 'verified') return i;
      return preferIncoming ? i : b;
    }
  );

  const snapMap = new Map<string, MonthlySnapshot>();
  const firstSnaps = preferIncoming
    ? base?.monthlySnapshots || []
    : incoming?.monthlySnapshots || [];
  const secondSnaps = preferIncoming
    ? incoming?.monthlySnapshots || []
    : base?.monthlySnapshots || [];
  for (const s of [...firstSnaps, ...secondSnaps]) {
    if (!s || !s.month) continue;
    const existing = snapMap.get(s.month);
    if (!existing || String(s.savedAt || '') >= String(existing.savedAt || '')) {
      snapMap.set(s.month, s);
    }
  }

  const currentMonth =
    (preferIncoming ? incoming?.currentMonth || base?.currentMonth : base?.currentMonth || incoming?.currentMonth) ||
    'নভেম্বর ২০২৬';

  let mergedClients = mergeClients(
    base?.clients,
    incoming?.clients,
    deleted.clients || [],
    baseTs,
    incomingTs
  );

  // Reconcile any newly-merged currentMonth collections from the non-winning side onto client.paidThisMonth
  const primaryColIds = new Set(
    (preferIncoming ? incCollections : baseCollections).map((c) => c.id)
  );
  const newlyMergedCols = mergedCollections.filter(
    (c) => !primaryColIds.has(c.id) && c.month === currentMonth && c.status !== 'edit_requested'
  );
  if (newlyMergedCols.length > 0) {
    const colByClient = new Map<string, CollectionRecord[]>();
    for (const c of newlyMergedCols) {
      const list = colByClient.get(c.clientId) || [];
      list.push(c);
      colByClient.set(c.clientId, list);
    }
    mergedClients = mergedClients.map((client) => {
      const extraCols = colByClient.get(client.id);
      if (!extraCols || extraCols.length === 0) return client;
      const addedPaid = extraCols.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
      const latestCol = extraCols[0];
      return {
        ...client,
        paidThisMonth: (client.paidThisMonth || 0) + addedPaid,
        lastPaymentDate: latestCol.date ? latestCol.date.slice(0, 10) : client.lastPaymentDate,
        lastPaymentCollector: latestCol.collectorName || client.lastPaymentCollector,
        paidUntilMonth: latestCol.paidUntilMonth || client.paidUntilMonth,
        updatedAt: Math.max(client.updatedAt || 0, Date.now()),
      };
    });
  }

  const deletedAreasList = line === 'dish' ? deleted.dishAreas || [] : deleted.wifiAreas || [];
  const deletedAreaSet = new Set(deletedAreasList.map((a) => String(a || '').trim().toLowerCase()).filter(Boolean));
  const activeClientAreaSet = new Set(
    mergedClients.map((c) => (c.area || '').trim().toLowerCase()).filter(Boolean)
  );

  // Preserve the winning side's area order first, then append any non-deleted areas from the other side or clients
  const primaryAreas = preferIncoming
    ? Array.isArray(incoming?.areas)
      ? incoming.areas
      : []
    : Array.isArray(base?.areas)
    ? base.areas
    : [];
  const secondaryAreas = preferIncoming
    ? Array.isArray(base?.areas)
      ? base.areas
      : []
    : Array.isArray(incoming?.areas)
    ? incoming.areas
    : [];
  const clientAreas = mergedClients.map((c) => (c.area || '').trim()).filter(Boolean);

  const mergedAreas: string[] = [];
  const seenAreaKeys = new Set<string>();
  [...primaryAreas, ...secondaryAreas, ...clientAreas].forEach((raw) => {
    const val = String(raw || '').trim();
    const key = val.toLowerCase();
    if (!val || seenAreaKeys.has(key)) return;
    if (deletedAreaSet.has(key) && !activeClientAreaSet.has(key)) return;
    seenAreaKeys.add(key);
    mergedAreas.push(val);
  });

  const mergedSubAreas: Record<string, string[]> = {};
  const firstSubMap = preferIncoming ? base?.subAreas : incoming?.subAreas;
  const secondSubMap = preferIncoming ? incoming?.subAreas : base?.subAreas;
  [firstSubMap, secondSubMap].forEach((srcMap) => {
    if (!srcMap || typeof srcMap !== 'object') return;
    Object.entries(srcMap).forEach(([areaKey, list]) => {
      const cleanArea = (areaKey || '').trim();
      const normArea = cleanArea.toLowerCase();
      if (!cleanArea || !Array.isArray(list)) return;
      if (deletedAreaSet.has(normArea) && !activeClientAreaSet.has(normArea)) return;
      const matchedKey =
        Object.keys(mergedSubAreas).find((k) => k.toLowerCase() === normArea) || cleanArea;
      const existing = mergedSubAreas[matchedKey] || [];
      // Keep the winning side's ordering first, then append any missing items from the other side
      const nextList: string[] = [];
      const seen = new Set<string>();
      const primary = srcMap === secondSubMap ? list : existing;
      const secondary = srcMap === secondSubMap ? existing : list;
      [...primary, ...secondary].forEach((raw) => {
        const val = String(raw || '').trim();
        if (val && !seen.has(val.toLowerCase())) {
          seen.add(val.toLowerCase());
          nextList.push(val);
        }
      });
      mergedSubAreas[matchedKey] = nextList;
    });
  });

  mergedClients.forEach((c) => {
    const cleanArea = (c.area || '').trim();
    const cleanSub = (c.subArea || '').trim();
    if (!cleanArea || !cleanSub) return;
    const matchedKey =
      Object.keys(mergedSubAreas).find((k) => k.toLowerCase() === cleanArea.toLowerCase()) ||
      cleanArea;
    const list = mergedSubAreas[matchedKey] || [];
    if (!list.some((s) => s.toLowerCase() === cleanSub.toLowerCase())) {
      mergedSubAreas[matchedKey] = [...list, cleanSub];
    }
  });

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

export function mergeAppSyncStates(
  base: Partial<AppSyncState>,
  incoming: Partial<AppSyncState>
): AppSyncState {
  const baseTs = typeof base.clientUpdatedAt === 'number' ? base.clientUpdatedAt : 0;
  const incomingTs = typeof incoming.clientUpdatedAt === 'number' ? incoming.clientUpdatedAt : 0;
  const preferIncoming = incomingTs >= baseTs;

  const deleted = mergeDeletedIds(base.deletedIds, incoming.deletedIds);

  const wifi = mergeLedger(base.wifi, incoming.wifi, deleted, baseTs, incomingTs, 'wifi');
  const dish = mergeLedger(base.dish, incoming.dish, deleted, baseTs, incomingTs, 'dish');

  const complaints = mergeById<Complaint>(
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

  const notices = mergeById<PortalNotice>(
    base.notices,
    incoming.notices,
    deleted.notices || [],
    preferIncoming
  );

  const mergedCollectors = mergeById<Collector>(
    base.collectors,
    incoming.collectors,
    deleted.collectors || [],
    preferIncoming
  );

  const mergedInventory = mergeById<InventoryItem>(
    base.inventory,
    incoming.inventory,
    deleted.inventory || [],
    preferIncoming,
    (b, i) => (String(i.updatedAt || '') >= String(b.updatedAt || '') ? i : b)
  );

  const mergedInventoryLogs = mergeById<InventoryLog>(
    base.inventoryLogs,
    incoming.inventoryLogs,
    [],
    preferIncoming
  ).slice(0, 200);

  const gasUrl = preferIncoming
    ? (incoming.gasScriptUrl || '').trim() || (base.gasScriptUrl || '').trim()
    : (base.gasScriptUrl || '').trim() || (incoming.gasScriptUrl || '').trim();

  const portalPasswords = preferIncoming
    ? { ...DEFAULT_PORTAL_PASSWORDS, ...(base.portalPasswords || {}), ...(incoming.portalPasswords || {}) }
    : { ...DEFAULT_PORTAL_PASSWORDS, ...(incoming.portalPasswords || {}), ...(base.portalPasswords || {}) };

  const whatsAppConfig = preferIncoming
    ? incoming.whatsAppConfig || base.whatsAppConfig || DEFAULT_WHATSAPP_CONFIG
    : base.whatsAppConfig || incoming.whatsAppConfig || DEFAULT_WHATSAPP_CONFIG;

  const baseWs = base.websiteSettings;
  const incWs = incoming.websiteSettings;
  const websiteSettings = (() => {
    if (!baseWs && !incWs) return undefined;
    if (!baseWs) return incWs;
    if (!incWs) return baseWs;
    const bTime = typeof baseWs.updatedAt === 'number' ? baseWs.updatedAt : baseTs;
    const iTime = typeof incWs.updatedAt === 'number' ? incWs.updatedAt : incomingTs;
    return iTime >= bTime ? incWs : baseWs;
  })();

  const mikrotikConfig = preferIncoming
    ? incoming.mikrotikConfig || base.mikrotikConfig
    : base.mikrotikConfig || incoming.mikrotikConfig;

  const onlinePaymentRequests = mergeById<OnlinePaymentRequest>(
    base.onlinePaymentRequests,
    incoming.onlinePaymentRequests,
    deleted.onlinePaymentRequests || [],
    preferIncoming,
    (b, i) => {
      if (b.status !== 'pending' && i.status === 'pending') return b;
      if (i.status !== 'pending' && b.status === 'pending') return i;
      return String(i.reviewedAt || i.submittedAt || '') >= String(b.reviewedAt || b.submittedAt || '')
        ? i
        : b;
    }
  );

  const serviceRequests = mergeById<ClientServiceRequest>(
    base.serviceRequests,
    incoming.serviceRequests,
    deleted.serviceRequests || [],
    preferIncoming,
    (b, i) => {
      if (b.status !== 'pending' && i.status === 'pending') return b;
      if (i.status !== 'pending' && b.status === 'pending') return i;
      return String(i.reviewedAt || i.submittedAt || '') >= String(b.reviewedAt || b.submittedAt || '')
        ? i
        : b;
    }
  );

  const billingAutomationConfig = preferIncoming
    ? incoming.billingAutomationConfig || base.billingAutomationConfig
    : base.billingAutomationConfig || incoming.billingAutomationConfig;

  const lastBackupAt =
    String(incoming.lastBackupAt || '') >= String(base.lastBackupAt || '')
      ? incoming.lastBackupAt || base.lastBackupAt
      : base.lastBackupAt || incoming.lastBackupAt;

  const hasNonEmptyDeleted = Object.values(deleted).some((arr) => Array.isArray(arr) && arr.length > 0);

  return {
    wifi,
    dish,
    complaints,
    notices,
    collectors: mergedCollectors.length > 0 ? mergedCollectors : INITIAL_COLLECTORS,
    portalPasswords,
    whatsAppConfig,
    ...(websiteSettings ? { websiteSettings } : {}),
    inventory: mergedInventory,
    inventoryLogs: mergedInventoryLogs,
    onlinePaymentRequests,
    serviceRequests,
    ...(billingAutomationConfig ? { billingAutomationConfig } : {}),
    ...(lastBackupAt ? { lastBackupAt } : {}),
    ...(mikrotikConfig ? { mikrotikConfig } : {}),
    ...(gasUrl ? { gasScriptUrl: gasUrl } : {}),
    initialDuesClearedV1: Boolean(base.initialDuesClearedV1 || incoming.initialDuesClearedV1),
    clientUpdatedAt: Math.max(baseTs, incomingTs) || Date.now(),
    ...(hasNonEmptyDeleted ? { deletedIds: deleted } : {}),
  };
}

export type DeletedTombstoneCategory = DeletedCategory;
