import { AppSyncState, BusinessLine, Client, CollectionRecord } from '../types/isp';
import { flushAutoBackupToGasOnHide, scheduleAutoBackupToGas } from './gasSync';
import { mergeAppSyncStates } from './stateMerge';
import {
  applyRemoteStateSnapshot,
  clearPendingLocalMutation,
  exportFullStateSnapshot,
  getCollections,
  getLastLocalMutationAt,
  hasMeaningfulLocalData,
  hasPendingLocalMutation,
  markLocalMutation,
} from './storage';

const CLIENT_ID_KEY = 'scn_live_client_id';
const PENDING_DELTA_QUEUE_KEY = 'scn_pending_delta_collections_v1';

interface PendingDeltaItem {
  businessLine: BusinessLine;
  receipt: CollectionRecord;
  client?: Client;
  queuedAt: number;
}

function getClientInstanceId(): string {
  try {
    let id = sessionStorage.getItem(CLIENT_ID_KEY);
    if (!id) {
      id = `dev-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
  } catch {
    return `dev-${Math.random().toString(36).slice(2, 10)}`;
  }
}

const clientInstanceId = getClientInstanceId();
let socket: WebSocket | null = null;
let reconnectTimer: number | null = null;
let heartbeatTimer: number | null = null;
let pollTimer: number | null = null;
let retryTimer: number | null = null;
let currentServerVersion = 0;
let pushTimer: number | null = null;
let isStopped = false;
let lastPushedAt = 0;
let lastVersionCheckAt = 0;
let isPushing = false;
let isPulling = false;
let isCheckingVersion = false;
let isFlushingDeltas = false;
let needsFollowupPush = false;
let latestMutationSeq = 0;
let listenersBound = false;

type RemoteUpdateHandler = (state: AppSyncState, version: number) => void;
let onRemoteUpdateCb: RemoteUpdateHandler | null = null;

function readPendingDeltaQueue(): PendingDeltaItem[] {
  try {
    const raw = localStorage.getItem(PENDING_DELTA_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingDeltaItem[]) : [];
  } catch {
    return [];
  }
}

function writePendingDeltaQueue(items: PendingDeltaItem[]): void {
  try {
    if (items.length === 0) {
      localStorage.removeItem(PENDING_DELTA_QUEUE_KEY);
    } else {
      localStorage.setItem(PENDING_DELTA_QUEUE_KEY, JSON.stringify(items));
    }
  } catch {
    // ignore storage quota errors
  }
}

function enqueuePendingDelta(item: PendingDeltaItem): void {
  const existing = readPendingDeltaQueue().filter((x) => x?.receipt?.id !== item.receipt.id);
  existing.push(item);
  writePendingDeltaQueue(existing);
}

function removePendingDelta(receiptId: string): void {
  const existing = readPendingDeltaQueue();
  const next = existing.filter((x) => x?.receipt?.id !== receiptId);
  if (next.length !== existing.length) {
    writePendingDeltaQueue(next);
  }
}

function countStateClients(state?: Partial<AppSyncState> | null): number {
  if (!state) return 0;
  const wifiCount = Array.isArray(state.wifi?.clients) ? state.wifi.clients.length : 0;
  const dishCount = Array.isArray(state.dish?.clients) ? state.dish.clients.length : 0;
  return wifiCount + dishCount;
}

function countLocalCollections(): number {
  return getCollections('wifi').length + getCollections('dish').length;
}

function stateHasMeaningfulContent(state?: Partial<AppSyncState> | null): boolean {
  if (!state) return false;
  if (countStateClients(state) > 0) return true;
  if ((state.wifi?.collections?.length || 0) > 0 || (state.dish?.collections?.length || 0) > 0) return true;
  if ((state.wifi?.expenses?.length || 0) > 0 || (state.dish?.expenses?.length || 0) > 0) return true;
  if ((state.wifi?.settlements?.length || 0) > 0 || (state.dish?.settlements?.length || 0) > 0) return true;
  if ((state.wifi?.monthlySnapshots?.length || 0) > 0 || (state.dish?.monthlySnapshots?.length || 0) > 0)
    return true;
  if ((state.complaints?.length || 0) > 0) return true;
  if ((state.notices?.length || 0) > 0) return true;
  if ((state.inventory?.length || 0) > 0) return true;
  return false;
}

function reconcileRemoteWithLocal(remote: Partial<AppSyncState>): {
  action: 'apply' | 'reject_push_local';
  stateToApply?: AppSyncState;
  shouldPushMergedBack?: boolean;
} {
  const local = exportFullStateSnapshot();
  const localClients = countStateClients(local);
  const remoteClients = countStateClients(remote);

  // If local browser is empty/fresh (<=1 client) and remote holds data, accept remote directly
  if (localClients === 0 && stateHasMeaningfulContent(remote)) {
    return { action: 'apply', stateToApply: remote as AppSyncState, shouldPushMergedBack: false };
  }
  if (remoteClients > localClients && localClients <= 1) {
    return { action: 'apply', stateToApply: remote as AppSyncState, shouldPushMergedBack: false };
  }

  // Never let an empty or much smaller remote snapshot wipe a populated local database
  if (localClients > 0 && remoteClients === 0) {
    return { action: 'reject_push_local' };
  }
  if (localClients >= 5 && remoteClients < Math.floor(localClients * 0.5)) {
    return { action: 'reject_push_local' };
  }
  if (!stateHasMeaningfulContent(remote) && hasMeaningfulLocalData()) {
    return { action: 'reject_push_local' };
  }

  // Both devices hold meaningful datasets: perform conflict-free non-destructive merge!
  const merged = mergeAppSyncStates(local, remote);
  const remoteWifiCols = Array.isArray(remote.wifi?.collections) ? remote.wifi.collections.length : 0;
  const remoteDishCols = Array.isArray(remote.dish?.collections) ? remote.dish.collections.length : 0;
  const remoteExpenses =
    (Array.isArray(remote.wifi?.expenses) ? remote.wifi.expenses.length : 0) +
    (Array.isArray(remote.dish?.expenses) ? remote.dish.expenses.length : 0);
  const mergedExpenses = merged.wifi.expenses.length + merged.dish.expenses.length;
  const remoteMut = typeof remote.clientUpdatedAt === 'number' ? remote.clientUpdatedAt : 0;
  const localMut = typeof local.clientUpdatedAt === 'number' ? local.clientUpdatedAt : getLastLocalMutationAt();

  const shouldPushMergedBack =
    countStateClients(merged) > remoteClients ||
    merged.wifi.collections.length > remoteWifiCols ||
    merged.dish.collections.length > remoteDishCols ||
    mergedExpenses > remoteExpenses ||
    merged.complaints.length > (Array.isArray(remote.complaints) ? remote.complaints.length : 0) ||
    (localMut > 0 && remoteMut > 0 && localMut > remoteMut + 2000);

  return {
    action: 'apply',
    stateToApply: merged,
    shouldPushMergedBack,
  };
}

function buildWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function scheduleRetryPush(delayMs = 2500): void {
  if (isStopped || typeof window === 'undefined') return;
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
  }
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    if (isStopped) return;
    if (readPendingDeltaQueue().length > 0) {
      void flushPendingCollectionDeltas(false);
    }
    if (hasPendingLocalMutation()) {
      void pushStateToServer();
    }
  }, delayMs);
}

/**
 * Fast, <2KB keepalive-safe collection sync so mobile collectors switching apps
 * or locking their screen immediately after collecting never drop their receipt.
 */
export async function pushCollectionDeltaToServer(
  receipt: CollectionRecord,
  client: Client | undefined,
  businessLine: BusinessLine
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  enqueuePendingDelta({
    businessLine,
    receipt,
    client,
    queuedAt: Date.now(),
  });

  try {
    const payload = JSON.stringify({
      businessLine,
      receipt,
      client,
      sourceClientId: clientInstanceId,
    });
    const canKeepalive = payload.length < 60000;
    const res = await fetch('/api/sync/collection', {
      method: 'POST',
      cache: 'no-store',
      ...(canKeepalive ? { keepalive: true } : {}),
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    });
    if (!res.ok) {
      scheduleRetryPush(2500);
      return false;
    }
    const data = (await res.json()) as { ok?: boolean; version?: number };
    if (data.ok) {
      removePendingDelta(receipt.id);
      if (typeof data.version === 'number') {
        currentServerVersion = Math.max(currentServerVersion, data.version);
      }
      lastPushedAt = Date.now();
      return true;
    }
    scheduleRetryPush(2500);
    return false;
  } catch {
    scheduleRetryPush(2500);
    return false;
  }
}

export async function flushPendingCollectionDeltas(useKeepalive = false): Promise<void> {
  if (typeof window === 'undefined' || isFlushingDeltas) return;
  const queue = readPendingDeltaQueue();
  if (queue.length === 0) return;

  isFlushingDeltas = true;
  try {
    for (const item of queue) {
      if (!item?.receipt?.id) continue;
      const payload = JSON.stringify({
        businessLine: item.businessLine,
        receipt: item.receipt,
        client: item.client,
        sourceClientId: clientInstanceId,
      });
      const allowKeepalive = useKeepalive && payload.length < 60000;
      const req = fetch('/api/sync/collection', {
        method: 'POST',
        cache: 'no-store',
        ...(allowKeepalive ? { keepalive: true } : {}),
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      })
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as { ok?: boolean; version?: number };
          if (data.ok) {
            removePendingDelta(item.receipt.id);
            if (typeof data.version === 'number') {
              currentServerVersion = Math.max(currentServerVersion, data.version);
            }
            lastPushedAt = Date.now();
          }
        })
        .catch(() => {
          // keep in queue for next retry
        });
      if (!useKeepalive) {
        await req;
      }
    }
  } finally {
    isFlushingDeltas = false;
  }
}

export async function pullServerState(applyLocal = true): Promise<{
  ok: boolean;
  version: number;
  state: AppSyncState | null;
}> {
  if (isPulling) {
    return { ok: true, version: currentServerVersion, state: null };
  }
  isPulling = true;

  try {
    if (readPendingDeltaQueue().length > 0) {
      await flushPendingCollectionDeltas(false);
    }

    const hadPendingBeforePull = hasPendingLocalMutation();
    const res = await fetch('/api/sync/state', { cache: 'no-store' });
    if (!res.ok) return { ok: false, version: currentServerVersion, state: null };
    const data = (await res.json()) as {
      ok?: boolean;
      version?: number;
      state?: AppSyncState | null;
    };
    const version = typeof data.version === 'number' ? data.version : 0;
    if (version > 0 && data.state) {
      if (applyLocal) {
        const check = reconcileRemoteWithLocal(data.state);
        if (check.action === 'reject_push_local' || !check.stateToApply) {
          // Local device holds richer/newer data than server (e.g. after server restart or publish)
          void pushStateToServer({ isSeed: false });
          return { ok: true, version: currentServerVersion, state: null };
        }
        currentServerVersion = Math.max(currentServerVersion, version);
        applyRemoteStateSnapshot(check.stateToApply);
        onRemoteUpdateCb?.(check.stateToApply, version);
        if (check.shouldPushMergedBack || hadPendingBeforePull || hasPendingLocalMutation()) {
          markLocalMutation();
          void pushStateToServer({ isSeed: false });
        }
        return { ok: true, version, state: check.stateToApply };
      } else {
        currentServerVersion = Math.max(currentServerVersion, version);
      }
      return { ok: true, version, state: data.state };
    }
    if (version === 0 && applyLocal && hasMeaningfulLocalData()) {
      void pushStateToServer({ isSeed: false });
    }
    return { ok: true, version: 0, state: null };
  } catch {
    return { ok: false, version: currentServerVersion, state: null };
  } finally {
    isPulling = false;
  }
}

/**
 * Lightweight poll check against /api/sync/version (<150 bytes).
 * Ensures missed/dropped WebSocket messages on mobile devices are automatically caught within seconds.
 */
export async function checkServerVersionAndPull(force = false): Promise<boolean> {
  if (isStopped || typeof window === 'undefined' || isCheckingVersion) return false;
  const now = Date.now();
  if (!force && now - lastVersionCheckAt < 2500) return false;
  lastVersionCheckAt = now;
  isCheckingVersion = true;

  try {
    if (readPendingDeltaQueue().length > 0) {
      await flushPendingCollectionDeltas(false);
    }

    const res = await fetch('/api/sync/version', { cache: 'no-store' });
    if (!res.ok) return false;
    const data = (await res.json()) as {
      ok?: boolean;
      version?: number;
      collectionsCount?: number;
      clientsCount?: number;
    };
    if (!data.ok) return false;
    const serverVer = typeof data.version === 'number' ? data.version : 0;
    const serverCols = typeof data.collectionsCount === 'number' ? data.collectionsCount : -1;
    const localCols = countLocalCollections();

    if (
      serverVer > currentServerVersion ||
      (serverVer > 0 && serverCols > localCols) ||
      (force && serverVer > 0 && serverVer !== currentServerVersion)
    ) {
      await pullServerState(true);
      return true;
    }

    if (hasPendingLocalMutation() && !isPushing) {
      void pushStateToServer();
    }
    return false;
  } catch {
    return false;
  } finally {
    isCheckingVersion = false;
  }
}

export async function pushStateToServer(options?: { isSeed?: boolean }): Promise<boolean> {
  if (isPushing) {
    needsFollowupPush = true;
    return true;
  }

  isPushing = true;
  let overallOk = false;

  try {
    if (readPendingDeltaQueue().length > 0) {
      await flushPendingCollectionDeltas(false);
    }

    do {
      needsFollowupPush = false;
      const seqAtStart = latestMutationSeq;
      const mutationTsAtStart = getLastLocalMutationAt();

      try {
        const snapshot = exportFullStateSnapshot();
        const res = await fetch('/api/sync/push', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            state: snapshot,
            sourceClientId: clientInstanceId,
            isSeed: Boolean(options?.isSeed),
          }),
        });
        if (!res.ok) {
          scheduleRetryPush(2500);
          overallOk = false;
          break;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          version?: number;
          skippedSeed?: boolean;
          skippedEmptyOverwrite?: boolean;
          merged?: boolean;
          state?: AppSyncState;
        };
        if (typeof data.version === 'number') {
          currentServerVersion = Math.max(currentServerVersion, data.version);
        }
        if ((data.skippedSeed || data.skippedEmptyOverwrite) && data.state) {
          if (!hasPendingLocalMutation()) {
            const check = reconcileRemoteWithLocal(data.state);
            if (check.action === 'apply' && check.stateToApply) {
              applyRemoteStateSnapshot(check.stateToApply);
              onRemoteUpdateCb?.(check.stateToApply, currentServerVersion);
              if (check.shouldPushMergedBack) {
                options = { isSeed: false };
                needsFollowupPush = true;
              }
            }
          } else {
            // Local unsynced edits exist on top of seeded server -> push non-seed update next
            options = { isSeed: false };
            needsFollowupPush = true;
          }
        } else if (data.ok) {
          clearPendingLocalMutation(mutationTsAtStart);
          if (data.merged && data.state) {
            const check = reconcileRemoteWithLocal(data.state);
            const resolvedState = check.stateToApply || data.state;
            applyRemoteStateSnapshot(resolvedState);
            onRemoteUpdateCb?.(resolvedState, currentServerVersion);
          }
          scheduleAutoBackupToGas(450);
        }
        lastPushedAt = Date.now();
        overallOk = Boolean(data.ok);

        if (latestMutationSeq !== seqAtStart || hasPendingLocalMutation()) {
          options = { isSeed: false };
          needsFollowupPush = true;
        }
      } catch {
        scheduleRetryPush(2500);
        overallOk = false;
        break;
      }
    } while (needsFollowupPush && !isStopped);
  } finally {
    isPushing = false;
  }

  return overallOk;
}

export function flushPushStateToServerKeepalive(): void {
  if (typeof window === 'undefined') return;
  if (pushTimer !== null) {
    window.clearTimeout(pushTimer);
    pushTimer = null;
  }

  // Always flush <2KB delta receipts with keepalive FIRST so mobile app switches never lose collections
  if (readPendingDeltaQueue().length > 0) {
    void flushPendingCollectionDeltas(true);
  }

  if (!hasPendingLocalMutation()) return;

  try {
    const mutationTsAtStart = getLastLocalMutationAt();
    const snapshot = exportFullStateSnapshot();
    const payload = JSON.stringify({
      state: snapshot,
      sourceClientId: clientInstanceId,
      isSeed: false,
    });
    // Browser fetch keepalive silently aborts any payload > 64KB!
    // Only use keepalive when payload comfortably fits below 60KB; otherwise send a standard POST.
    const canKeepalive = payload.length < 60000;
    fetch('/api/sync/push', {
      method: 'POST',
      cache: 'no-store',
      ...(canKeepalive ? { keepalive: true } : {}),
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          version?: number;
          merged?: boolean;
          state?: AppSyncState;
        };
        if (data.ok) {
          if (typeof data.version === 'number') {
            currentServerVersion = Math.max(currentServerVersion, data.version);
          }
          clearPendingLocalMutation(mutationTsAtStart);
          if (data.merged && data.state) {
            applyRemoteStateSnapshot(data.state);
            onRemoteUpdateCb?.(data.state, currentServerVersion);
          }
          lastPushedAt = Date.now();
          scheduleAutoBackupToGas(300);
        }
      })
      .catch(() => {
        // retry on next visibility / load
      });
  } catch {
    // ignore keepalive failure
  }
}

export async function flushPushStateToServerNow(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (pushTimer !== null) {
    window.clearTimeout(pushTimer);
    pushTimer = null;
  }
  if (readPendingDeltaQueue().length > 0) {
    await flushPendingCollectionDeltas(false);
  }
  if (!hasPendingLocalMutation() && !hasMeaningfulLocalData()) return true;
  if (!hasPendingLocalMutation() && currentServerVersion > 0) return true;
  return pushStateToServer({ isSeed: false });
}

export function schedulePushStateToServer(delayMs = 0): void {
  latestMutationSeq++;
  if (pushTimer !== null) {
    window.clearTimeout(pushTimer);
  }
  pushTimer = window.setTimeout(() => {
    pushTimer = null;
    void pushStateToServer();
  }, Math.max(0, delayMs));
}

function connectWebSocket(): void {
  if (isStopped || typeof window === 'undefined') return;
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    return;
  }

  try {
    const ws = new WebSocket(buildWsUrl());
    socket = ws;

    ws.onopen = () => {
      if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
      heartbeatTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);

      if (readPendingDeltaQueue().length > 0) {
        void flushPendingCollectionDeltas(false);
      }
      if (hasPendingLocalMutation()) {
        void pushStateToServer();
      } else {
        void checkServerVersionAndPull();
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          version?: number;
          sourceClientId?: string | null;
          state?: AppSyncState;
        };

        if (msg.type === 'pong') {
          const pongVer = typeof msg.version === 'number' ? msg.version : 0;
          if (pongVer > currentServerVersion) {
            void pullServerState(true);
          }
          return;
        }

        if (msg.type === 'state:version') {
          const incomingVersion = typeof msg.version === 'number' ? msg.version : 0;
          if (incomingVersion > currentServerVersion) {
            void pullServerState(true);
          }
          return;
        }

        if ((msg.type === 'state:updated' || msg.type === 'state:init') && msg.state) {
          const incomingVersion = typeof msg.version === 'number' ? msg.version : 0;
          const hadPending = hasPendingLocalMutation();

          if (msg.type === 'state:init' && incomingVersion <= currentServerVersion && currentServerVersion > 0 && !hadPending) {
            return;
          }

          if (msg.sourceClientId === clientInstanceId && incomingVersion <= currentServerVersion && !hadPending) {
            return;
          }
          // Ignore echo of our own very recent push unless server version jumped
          if (msg.sourceClientId === clientInstanceId && Date.now() - lastPushedAt < 1500 && !hadPending) {
            currentServerVersion = Math.max(currentServerVersion, incomingVersion);
            return;
          }

          // Non-destructive merge works even if local mutations are pending (never lose either device's collections)
          const check = reconcileRemoteWithLocal(msg.state);
          if (check.action === 'reject_push_local' || !check.stateToApply) {
            void pushStateToServer({ isSeed: false });
            return;
          }

          if (
            incomingVersion > currentServerVersion ||
            (incomingVersion >= currentServerVersion && msg.type === 'state:updated') ||
            hadPending
          ) {
            currentServerVersion = Math.max(currentServerVersion, incomingVersion);
            applyRemoteStateSnapshot(check.stateToApply);
            onRemoteUpdateCb?.(check.stateToApply, incomingVersion);
            if (check.shouldPushMergedBack || hadPending) {
              markLocalMutation();
              void pushStateToServer({ isSeed: false });
            }
          }
        }
      } catch {
        // ignore invalid messages
      }
    };

    ws.onclose = () => {
      if (heartbeatTimer !== null) {
        window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (!isStopped) {
        if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
        reconnectTimer = window.setTimeout(() => {
          connectWebSocket();
        }, 2500);
      }
    };

    ws.onerror = () => {
      // handled cleanly by onclose reconnect
    };
  } catch {
    // ignore WS init errors in restricted offline modes
  }
}

const handleForeground = () => {
  if (isStopped) return;
  if (document.visibilityState === 'hidden') {
    flushPushStateToServerKeepalive();
    flushAutoBackupToGasOnHide();
    return;
  }
  if (document.visibilityState === 'visible') {
    if (readPendingDeltaQueue().length > 0) {
      void flushPendingCollectionDeltas(false);
    }
    void checkServerVersionAndPull(true);
    connectWebSocket();
  }
};

const handleWindowFocus = () => {
  if (isStopped) return;
  if (readPendingDeltaQueue().length > 0) {
    void flushPendingCollectionDeltas(false);
  }
  void checkServerVersionAndPull();
  connectWebSocket();
};

const handleOnline = () => {
  if (isStopped) return;
  if (readPendingDeltaQueue().length > 0) {
    void flushPendingCollectionDeltas(false);
  }
  if (hasPendingLocalMutation()) {
    void pushStateToServer();
  }
  void checkServerVersionAndPull(true);
  connectWebSocket();
};

const handlePageHide = () => {
  flushPushStateToServerKeepalive();
  flushAutoBackupToGasOnHide();
};

export async function startLiveSync(onRemoteUpdate: RemoteUpdateHandler): Promise<void> {
  isStopped = false;
  onRemoteUpdateCb = onRemoteUpdate;

  // Flush any leftover fast collection deltas saved before app closed
  if (readPendingDeltaQueue().length > 0) {
    await flushPendingCollectionDeltas(false);
  }

  // 1. If device has unpushed local mutations (e.g., offline edit before reload), push & merge them FIRST
  if (hasPendingLocalMutation() && hasMeaningfulLocalData()) {
    await pushStateToServer();
  } else {
    // Otherwise pull authoritative server state first
    const pulled = await pullServerState(true);
    if (pulled.ok && pulled.version === 0 && hasMeaningfulLocalData()) {
      await pushStateToServer({ isSeed: true });
    }
  }

  // 2. Open WebSocket channel for real-time updates
  connectWebSocket();

  // 3. Periodic lightweight version poll fallback (10s while tab/app is visible)
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
  }
  pollTimer = window.setInterval(() => {
    if (!isStopped && document.visibilityState === 'visible') {
      void checkServerVersionAndPull();
    }
  }, 10000);

  // 4. Bind foreground / focus / online / unload handlers once
  if (!listenersBound && typeof window !== 'undefined') {
    listenersBound = true;
    document.addEventListener('visibilitychange', handleForeground);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
  }
}

export function stopLiveSync(): void {
  isStopped = true;
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (heartbeatTimer !== null) {
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (listenersBound && typeof window !== 'undefined') {
    listenersBound = false;
    document.removeEventListener('visibilitychange', handleForeground);
    window.removeEventListener('focus', handleWindowFocus);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('pagehide', handlePageHide);
    window.removeEventListener('beforeunload', handlePageHide);
  }
  if (socket) {
    socket.close();
    socket = null;
  }
}
