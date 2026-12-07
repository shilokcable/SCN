import { AppSyncState } from '../types/isp';
import { flushAutoBackupToGasOnHide, scheduleAutoBackupToGas } from './gasSync';
import { mergeAppSyncStates } from './stateMerge';
import {
  applyRemoteStateSnapshot,
  clearPendingLocalMutation,
  exportFullStateSnapshot,
  getLastLocalMutationAt,
  hasMeaningfulLocalData,
  hasPendingLocalMutation,
  markLocalMutation,
} from './storage';

const CLIENT_ID_KEY = 'scn_live_client_id';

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
let retryTimer: number | null = null;
let currentServerVersion = 0;
let pushTimer: number | null = null;
let isStopped = false;
let lastPushedAt = 0;
let isPushing = false;
let needsFollowupPush = false;
let latestMutationSeq = 0;
let listenersBound = false;

type RemoteUpdateHandler = (state: AppSyncState, version: number) => void;
let onRemoteUpdateCb: RemoteUpdateHandler | null = null;

function countStateClients(state?: Partial<AppSyncState> | null): number {
  if (!state) return 0;
  const wifiCount = Array.isArray(state.wifi?.clients) ? state.wifi.clients.length : 0;
  const dishCount = Array.isArray(state.dish?.clients) ? state.dish.clients.length : 0;
  return wifiCount + dishCount;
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

function scheduleRetryPush(delayMs = 3000): void {
  if (isStopped || typeof window === 'undefined') return;
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
  }
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    if (!isStopped && hasPendingLocalMutation()) {
      void pushStateToServer();
    }
  }, delayMs);
}

export async function pullServerState(applyLocal = true): Promise<{
  ok: boolean;
  version: number;
  state: AppSyncState | null;
}> {
  if (applyLocal && (hasPendingLocalMutation() || isPushing)) {
    // Local unsynced edits exist; push them to the server instead of overwriting local storage
    void pushStateToServer();
    return { ok: true, version: currentServerVersion, state: null };
  }

  try {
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
        if (hasPendingLocalMutation() || isPushing) {
          void pushStateToServer();
          return { ok: true, version: currentServerVersion, state: null };
        }
        const check = reconcileRemoteWithLocal(data.state);
        if (check.action === 'reject_push_local' || !check.stateToApply) {
          // Local device holds richer/newer data than server (e.g. after server restart or publish)
          void pushStateToServer({ isSeed: false });
          return { ok: true, version: currentServerVersion, state: null };
        }
        currentServerVersion = version;
        applyRemoteStateSnapshot(check.stateToApply);
        onRemoteUpdateCb?.(check.stateToApply, version);
        if (check.shouldPushMergedBack) {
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
          scheduleRetryPush(3000);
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
          currentServerVersion = data.version;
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
            applyRemoteStateSnapshot(data.state);
            onRemoteUpdateCb?.(data.state, currentServerVersion);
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
        scheduleRetryPush(3000);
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
        const data = (await res.json()) as { ok?: boolean; version?: number };
        if (data.ok) {
          if (typeof data.version === 'number') {
            currentServerVersion = Math.max(currentServerVersion, data.version);
          }
          clearPendingLocalMutation(mutationTsAtStart);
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

      if (hasPendingLocalMutation()) {
        void pushStateToServer();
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

        if ((msg.type === 'state:updated' || msg.type === 'state:init') && msg.state) {
          const incomingVersion = typeof msg.version === 'number' ? msg.version : 0;

          // Never overwrite unsynced local mutations with server state
          if (hasPendingLocalMutation() || isPushing) {
            void pushStateToServer();
            return;
          }

          if (msg.type === 'state:init' && incomingVersion <= currentServerVersion && currentServerVersion > 0) {
            return;
          }

          if (msg.sourceClientId === clientInstanceId && incomingVersion <= currentServerVersion) {
            return;
          }
          // Ignore echo of our own very recent push unless server version jumped
          if (msg.sourceClientId === clientInstanceId && Date.now() - lastPushedAt < 1500) {
            currentServerVersion = Math.max(currentServerVersion, incomingVersion);
            return;
          }

          // Merge instead of overwriting populated local state with an empty/stale server snapshot
          const check = reconcileRemoteWithLocal(msg.state);
          if (check.action === 'reject_push_local' || !check.stateToApply) {
            void pushStateToServer({ isSeed: false });
            return;
          }

          if (incomingVersion > currentServerVersion || (incomingVersion >= currentServerVersion && msg.type === 'state:updated')) {
            currentServerVersion = incomingVersion;
            applyRemoteStateSnapshot(check.stateToApply);
            onRemoteUpdateCb?.(check.stateToApply, incomingVersion);
            if (check.shouldPushMergedBack) {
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
    if (hasPendingLocalMutation()) {
      void pushStateToServer();
    } else {
      void pullServerState(true);
    }
    connectWebSocket();
  }
};

const handleOnline = () => {
  if (isStopped) return;
  if (hasPendingLocalMutation()) {
    void pushStateToServer();
  } else {
    void pullServerState(true);
  }
  connectWebSocket();
};

const handlePageHide = () => {
  flushPushStateToServerKeepalive();
  flushAutoBackupToGasOnHide();
};

export async function startLiveSync(onRemoteUpdate: RemoteUpdateHandler): Promise<void> {
  isStopped = false;
  onRemoteUpdateCb = onRemoteUpdate;

  // 1. If device has unpushed local mutations (e.g., offline edit before reload), push them FIRST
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

  // 3. Bind foreground / online / unload handlers once
  if (!listenersBound && typeof window !== 'undefined') {
    listenersBound = true;
    document.addEventListener('visibilitychange', handleForeground);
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
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (listenersBound && typeof window !== 'undefined') {
    listenersBound = false;
    document.removeEventListener('visibilitychange', handleForeground);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('pagehide', handlePageHide);
    window.removeEventListener('beforeunload', handlePageHide);
  }
  if (socket) {
    socket.close();
    socket = null;
  }
}
