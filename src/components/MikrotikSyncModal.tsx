import React, { useEffect, useMemo, useState } from 'react';
import { Client, MikrotikConfig } from '../types/isp';
import { getClientTotalDue, getEffectiveMonthlyBill } from '../utils/storage';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  RefreshCw,
  Router,
  Save,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';

interface MikrotikSyncModalProps {
  clients: Client[];
  currentMonth: string;
  config: MikrotikConfig;
  adminPassword: string;
  sessionPassword: string;
  onSessionPasswordChange: (pw: string) => void;
  onSaveConfig: (cfg: MikrotikConfig) => void;
  onUpdateClient: (client: Client) => void;
  onToggleClientStatus: (client: Client) => void;
  onImportFromMikrotik: (newClients: Client[]) => void;
  onClose: () => void;
}

type ModalTab = 'mikrotik' | 'cutoff' | 'inactive' | 'olt_mac';

interface MikrotikSecretItem {
  id: string;
  name: string;
  profile: string;
  service: string;
  disabled: boolean;
  callerId: string;
  address: string;
  uptime: string;
  online: boolean;
  comment: string;
}

interface EnvStatusResponse {
  envConfigured: boolean;
  envHost: string;
  envPort: string;
  envUsername: string;
  envUseHttps: boolean;
}

const OLT_BRAND_PRESETS = [
  'VSOL EPON / GPON OLT',
  'BDCOM EPON / GPON OLT',
  'C-Data OLT',
  'DBC / Syrotech OLT',
  'Huawei MA5608T / SmartAX',
];

function normalizeExternalUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

function buildWinboxCliScript(inactiveClients: Client[]): string {
  const users = inactiveClients
    .map((c) => c.pppoeUsername?.trim())
    .filter((u): u is string => Boolean(u));
  if (users.length === 0) {
    return '# বর্তমানে কোনো OFF/বন্ধ WiFi গ্রাহক নেই';
  }
  return users
    .map(
      (u) =>
        `/ppp secret disable [find name="${u.replace(/"/g, '')}"]; /ppp active remove [find name="${u.replace(/"/g, '')}"]`
    )
    .join('\n');
}

export const MikrotikSyncModal: React.FC<MikrotikSyncModalProps> = ({
  clients,
  currentMonth,
  config,
  adminPassword,
  sessionPassword,
  onSessionPasswordChange,
  onSaveConfig,
  onUpdateClient,
  onToggleClientStatus,
  onImportFromMikrotik,
  onClose,
}) => {
  // MikroTik RouterOS REST API state
  const [host, setHost] = useState(config.host || '');
  const [port, setPort] = useState(config.port || '80');
  const [username, setUsername] = useState(config.username || 'admin');
  const [showRouterPass, setShowRouterPass] = useState(false);
  const [useHttps, setUseHttps] = useState(Boolean(config.useHttps));
  const [autoDisableOnOffStatus, setAutoDisableOnOffStatus] = useState(
    Boolean(config.autoDisableOnOffStatus)
  );
  const [envStatus, setEnvStatus] = useState<EnvStatusResponse | null>(null);

  // OLT & Upstream ISP Per-MAC Portal state
  const [ispPortalName, setIspPortalName] = useState(
    config.ispPortalName || 'Upstream ISP MAC Portal'
  );
  const [ispPortalUrl, setIspPortalUrl] = useState(config.ispPortalUrl || '');
  const [ispPortalUsername, setIspPortalUsername] = useState(config.ispPortalUsername || '');
  const [oltBrand, setOltBrand] = useState(config.oltBrand || 'VSOL EPON / GPON OLT');
  const [oltLocalIp, setOltLocalIp] = useState(config.oltLocalIp || '');
  const [perMacCost, setPerMacCost] = useState(String(config.perMacCost || ''));

  const [activeTab, setActiveTab] = useState<ModalTab>('mikrotik');
  const [search, setSearch] = useState('');
  const [dueThreshold, setDueThreshold] = useState('500');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // Live MikroTik API interaction state
  const [isTesting, setIsTesting] = useState(false);
  const [isLoadingSecrets, setIsLoadingSecrets] = useState(false);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [togglingUser, setTogglingUser] = useState<string | null>(null);
  const [apiNotice, setApiNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [routerIdentity, setRouterIdentity] = useState<{
    identity: string;
    totalSecrets: number;
    activeCount: number;
    disabledCount: number;
  } | null>(null);
  const [liveSecrets, setLiveSecrets] = useState<MikrotikSecretItem[] | null>(null);
  const [secretFilter, setSecretFilter] = useState<'all' | 'online' | 'disabled' | 'unmatched'>(
    'all'
  );
  const [showCliScript, setShowCliScript] = useState(false);

  // Inline MAC + OLT Port editor state
  const [macDrafts, setMacDrafts] = useState<Record<string, { onuMac: string; oltPort: string }>>(
    {}
  );

  useEffect(() => {
    fetch('/api/mikrotik/status')
      .then((r) => r.json())
      .then((data: EnvStatusResponse) => {
        setEnvStatus(data);
        if (!host && data.envHost) setHost(data.envHost);
        if ((!port || port === '80') && data.envPort) setPort(data.envPort);
        if ((!username || username === 'admin') && data.envUsername) setUsername(data.envUsername);
        if (!config.host && data.envUseHttps) setUseHttps(true);
      })
      .catch(() => {
        setEnvStatus(null);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeClients = useMemo(() => clients.filter((c) => c.status === 'active'), [clients]);
  const inactiveClients = useMemo(() => clients.filter((c) => c.status !== 'active'), [clients]);
  const macConfiguredCount = useMemo(
    () => clients.filter((c) => Boolean(c.onuMac?.trim())).length,
    [clients]
  );

  const clientByPppoeLower = useMemo(() => {
    const map = new Map<string, Client>();
    for (const c of clients) {
      const p = (c.pppoeUsername || '').trim().toLowerCase();
      if (p) map.set(p, c);
    }
    return map;
  }, [clients]);

  const perMacRate = Math.max(0, Math.round(Number(perMacCost) || 0));
  const totalIspMacBill = activeClients.length * perMacRate;
  const totalActiveClientBilling = useMemo(
    () => activeClients.reduce((sum, c) => sum + getEffectiveMonthlyBill(c), 0),
    [activeClients]
  );
  const estimatedMargin = totalActiveClientBilling - totalIspMacBill;

  const matchesSearch = (c: Client) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.clientName.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q) ||
      c.pppoeUsername.toLowerCase().includes(q) ||
      (c.onuMac || '').toLowerCase().includes(q) ||
      (c.oltPort || '').toLowerCase().includes(q) ||
      c.area.toLowerCase().includes(q)
    );
  };

  const overdueActiveClients = useMemo(() => {
    const minDue = Math.max(1, Number(dueThreshold) || 1);
    return activeClients
      .filter((c) => getClientTotalDue(c, currentMonth) >= minDue && matchesSearch(c))
      .sort((a, b) => getClientTotalDue(b, currentMonth) - getClientTotalDue(a, currentMonth));
  }, [activeClients, currentMonth, dueThreshold, search]);

  const filteredInactiveClients = useMemo(
    () => inactiveClients.filter(matchesSearch),
    [inactiveClients, search]
  );

  const filteredAllClients = useMemo(() => clients.filter(matchesSearch), [clients, search]);

  const filteredLiveSecrets = useMemo(() => {
    if (!liveSecrets) return [];
    const q = search.trim().toLowerCase();
    return liveSecrets.filter((s) => {
      if (secretFilter === 'online' && !s.online) return false;
      if (secretFilter === 'disabled' && !s.disabled) return false;
      if (secretFilter === 'unmatched' && clientByPppoeLower.has(s.name.toLowerCase())) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.profile.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q) ||
        s.callerId.toLowerCase().includes(q) ||
        s.comment.toLowerCase().includes(q)
      );
    });
  }, [liveSecrets, secretFilter, search, clientByPppoeLower]);

  const unmatchedSecrets = useMemo(() => {
    if (!liveSecrets) return [];
    return liveSecrets.filter((s) => s.name && !clientByPppoeLower.has(s.name.toLowerCase()));
  }, [liveSecrets, clientByPppoeLower]);

  const copyText = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const buildAuthPayload = () => ({
    host: host.trim(),
    port: port.trim() || (useHttps ? '443' : '80'),
    username: username.trim() || 'admin',
    password: sessionPassword,
    useHttps,
  });

  const persistCurrentConfig = (lastSyncedAt?: string) => {
    onSaveConfig({
      ...config,
      host: host.trim(),
      port: port.trim() || (useHttps ? '443' : '80'),
      username: username.trim() || 'admin',
      password: '',
      useHttps,
      autoDisableOnOffStatus,
      ...(lastSyncedAt ? { lastSyncedAt } : {}),
      ispPortalName: ispPortalName.trim() || 'Upstream ISP MAC Portal',
      ispPortalUrl: ispPortalUrl.trim(),
      ispPortalUsername: ispPortalUsername.trim(),
      oltBrand: oltBrand.trim() || 'VSOL EPON / GPON OLT',
      oltLocalIp: oltLocalIp.trim(),
      perMacCost: perMacRate,
    });
  };

  const handleSaveSettings = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    persistCurrentConfig();
    setSaveFeedback('MikroTik ও OLT সেটিংস সেভ করা হয়েছে (রাউটার পাসওয়ার্ড ব্রাউজারে সেভ করা হয়নি)।');
    setTimeout(() => setSaveFeedback(null), 3500);
  };

  const handleTestMikrotik = async () => {
    setIsTesting(true);
    setApiNotice(null);
    persistCurrentConfig();
    try {
      const res = await fetch('/api/mikrotik/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': adminPassword,
        },
        body: JSON.stringify(buildAuthPayload()),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        identity?: string;
        totalSecrets?: number;
        activeCount?: number;
        disabledCount?: number;
      };
      if (!res.ok || !data.ok) {
        setRouterIdentity(null);
        setApiNotice({
          ok: false,
          text: data.message || 'MikroTik সংযোগ পরীক্ষা ব্যর্থ হয়েছে।',
        });
        return;
      }
      setRouterIdentity({
        identity: data.identity || host || 'MikroTik',
        totalSecrets: data.totalSecrets || 0,
        activeCount: data.activeCount || 0,
        disabledCount: data.disabledCount || 0,
      });
      setApiNotice({
        ok: true,
        text: `সংযোগ সফল! রাউটার: ${data.identity} · মোট PPPoE: ${data.totalSecrets || 0} · অনলাইন: ${data.activeCount || 0}`,
      });
    } catch {
      setApiNotice({
        ok: false,
        text: 'সার্ভারের সাথে সংযোগ করা যায়নি।',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleFetchSecrets = async () => {
    setIsLoadingSecrets(true);
    setApiNotice(null);
    try {
      const res = await fetch('/api/mikrotik/secrets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': adminPassword,
        },
        body: JSON.stringify(buildAuthPayload()),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        secrets?: MikrotikSecretItem[];
        activeCount?: number;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.secrets)) {
        setApiNotice({
          ok: false,
          text: data.message || 'PPPoE তালিকা লোড করা যায়নি।',
        });
        return;
      }
      setLiveSecrets(data.secrets);
      setApiNotice({
        ok: true,
        text: `MikroTik থেকে ${data.secrets.length}টি PPPoE Secret লোড হয়েছে (অনলাইন: ${data.activeCount || 0})।`,
      });
    } catch {
      setApiNotice({ ok: false, text: 'PPPoE তালিকা আনার সময় নেটওয়ার্ক এরর হয়েছে।' });
    } finally {
      setIsLoadingSecrets(false);
    }
  };

  const handleToggleRemotePppoe = async (
    pppoeName: string,
    action: 'enable' | 'disable'
  ) => {
    setTogglingUser(pppoeName);
    setApiNotice(null);
    try {
      const res = await fetch('/api/mikrotik/toggle-pppoe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': adminPassword,
        },
        body: JSON.stringify({
          ...buildAuthPayload(),
          pppoeUsername: pppoeName,
          action,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        disabled?: boolean;
        kickedActive?: boolean;
      };
      if (!res.ok || !data.ok) {
        setApiNotice({
          ok: false,
          text: data.message || `PPPoE (${pppoeName}) পরিবর্তন ব্যর্থ হয়েছে।`,
        });
        return;
      }
      setLiveSecrets((prev) =>
        prev
          ? prev.map((s) =>
              s.name.toLowerCase() === pppoeName.toLowerCase()
                ? {
                    ...s,
                    disabled: Boolean(data.disabled),
                    online: data.disabled ? false : s.online,
                  }
                : s
            )
          : prev
      );
      setApiNotice({
        ok: true,
        text:
          action === 'disable'
            ? `MikroTik-এ "${pppoeName}" Disable করা হয়েছে${data.kickedActive ? ' এবং লাইভ কানেকশন ডিসকানেক্ট হয়েছে' : ''}।`
            : `MikroTik-এ "${pppoeName}" Enable করা হয়েছে।`,
      });
    } catch {
      setApiNotice({ ok: false, text: 'সার্ভার এরর — MikroTik কমান্ড পাঠানো যায়নি।' });
    } finally {
      setTogglingUser(null);
    }
  };

  const handleBulkSyncStatusToMikrotik = async () => {
    const syncList = clients
      .filter((c) => Boolean(c.pppoeUsername?.trim()))
      .map((c) => ({
        pppoeUsername: c.pppoeUsername.trim(),
        status: c.status,
      }));
    if (syncList.length === 0) {
      setApiNotice({ ok: false, text: 'কোনো গ্রাহকের PPPoE ইউজারনেম সেট করা নেই।' });
      return;
    }

    setIsSyncingAll(true);
    setApiNotice(null);
    try {
      const res = await fetch('/api/mikrotik/sync-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': adminPassword,
        },
        body: JSON.stringify({
          ...buildAuthPayload(),
          clients: syncList,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        updatedCount?: number;
        alreadySyncedCount?: number;
        totalNotFound?: number;
      };
      if (!res.ok || !data.ok) {
        setApiNotice({
          ok: false,
          text: data.message || 'MikroTik সিঙ্ক ব্যর্থ হয়েছে।',
        });
        return;
      }
      const nowIso = new Date().toISOString();
      persistCurrentConfig(nowIso);
      setApiNotice({
        ok: true,
        text: `সিঙ্ক সম্পন্ন! আপডেট হয়েছে: ${data.updatedCount || 0} জন · আগে থেকেই মিল ছিল: ${data.alreadySyncedCount || 0} জন${data.totalNotFound ? ` · Router-এ পাওয়া যায়নি: ${data.totalNotFound}` : ''}`,
      });
      if (liveSecrets) {
        void handleFetchSecrets();
      }
    } catch {
      setApiNotice({ ok: false, text: 'সিঙ্ক করার সময় নেটওয়ার্ক সমস্যা হয়েছে।' });
    } finally {
      setIsSyncingAll(false);
    }
  };

  const handleImportSecretsToApp = (secretsToImport: MikrotikSecretItem[]) => {
    if (secretsToImport.length === 0) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    const maxSerial = clients.reduce((max, c) => Math.max(max, Number(c.serial) || 0), 0);
    const created: Client[] = secretsToImport.map((s, idx) => ({
      id: `SCN-MT-${Date.now().toString().slice(-5)}-${idx + 1}`,
      serial: maxSerial + idx + 1,
      businessLine: 'wifi',
      clientName: s.comment?.trim() || s.name,
      fatherName: '',
      address: 'Shilok',
      boxNo: 'BOX-1',
      mobile: '',
      area: 'Shilok Main',
      ipAddress: s.address || 'Auto (PPPoE)',
      pppoeUsername: s.name,
      onuMac: s.callerId ? s.callerId.toUpperCase() : undefined,
      monthlyFee: 500,
      monthlyDiscount: 0,
      previousDue: 0,
      currentMonthBill: s.disabled ? 0 : 500,
      paidThisMonth: 0,
      status: s.disabled ? 'inactive' : 'active',
      packageSpeed: s.profile || '10 Mbps',
      connectionDate: todayIso,
      updatedAt: Date.now(),
      router: {
        ip: s.address || '192.168.0.1',
        username: s.name,
        password: s.name,
        wifiSsid: s.comment?.trim() || s.name,
        model: 'WiFi Router',
      },
      kyc: {
        nidNumber: '',
        photoUrl: '',
        emergencyContact: '',
      },
    }));
    onImportFromMikrotik(created);
    setApiNotice({
      ok: true,
      text: `${created.length} জন নতুন PPPoE গ্রাহক WiFi তালিকায় ইমপোর্ট করা হয়েছে (ডিফল্ট মাসিক বিল ৳500, পরে এডিট করতে পারবেন)।`,
    });
  };

  const getDraftForClient = (c: Client) =>
    macDrafts[c.id] || {
      onuMac: c.onuMac || '',
      oltPort: c.oltPort || '',
    };

  const handleSaveInlineMac = (c: Client) => {
    const draft = getDraftForClient(c);
    onUpdateClient({
      ...c,
      onuMac: draft.onuMac.trim() ? draft.onuMac.trim().toUpperCase() : undefined,
      oltPort: draft.oltPort.trim() || undefined,
    });
    setCopiedKey(`saved-${c.id}`);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const offMacListText = useMemo(() => {
    const rows = inactiveClients
      .map((c) => {
        const mac = c.onuMac?.trim();
        const pon = c.oltPort?.trim();
        return `${c.clientName} | ${c.pppoeUsername} | MAC: ${mac || 'N/A'}${pon ? ` | ${pon}` : ''}`;
      })
      .join('\n');
    return rows || '# কোনো OFF সংযোগ নেই';
  }, [inactiveClients]);

  const winboxCliScript = useMemo(
    () => buildWinboxCliScript(inactiveClients),
    [inactiveClients]
  );

  const resolvedIspUrl = normalizeExternalUrl(ispPortalUrl);
  const resolvedOltUrl = normalizeExternalUrl(oltLocalIp);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/75 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-5xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0f2347] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Server className="w-5 h-5 text-sky-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                MikroTik রাউটার, OLT ও ISP MAC কন্ট্রোল
              </h2>
              <p className="text-xs text-slate-300 truncate">
                RouterOS v7 REST API অটো PPPoE সিঙ্ক, WinBox স্ক্রিপ্ট, OLT PON ও বকেয়া কাট-অফ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[85vh] overflow-y-auto">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-semibold text-slate-500">
                সচল সংযোগ ও MAC সেটআপ
              </div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {activeClients.length} জন ON{' '}
                <span className="text-xs font-semibold text-blue-700">
                  ({macConfiguredCount} টি MAC সেভড)
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200">
              <div className="text-[11px] font-semibold text-blue-900">
                মাসিক ISP MAC খরচ ({activeClients.length} × ৳{perMacRate})
              </div>
              <div className="text-lg font-bold text-[#0f2347] mt-0.5">
                ৳{totalIspMacBill.toLocaleString('en-IN')}
                {perMacRate > 0 && (
                  <span className="text-xs font-semibold text-emerald-700 ml-2">
                    (মার্জিন ৳{estimatedMargin.toLocaleString('en-IN')})
                  </span>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200">
              <div className="text-[11px] font-semibold text-rose-800">
                বন্ধ (OFF) সংযোগ
              </div>
              <div className="text-lg font-bold text-rose-700 mt-0.5">
                {inactiveClients.length} জন OFF
              </div>
            </div>
          </div>

          {/* Tabs + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 text-xs font-semibold gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('mikrotik')}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  activeTab === 'mikrotik'
                    ? 'bg-[#0f2347] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Router className="w-3.5 h-3.5" />
                <span>MikroTik রাউটার</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('cutoff')}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                  activeTab === 'cutoff'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                বকেয়া কাট-অফ ({overdueActiveClients.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('inactive')}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                  activeTab === 'inactive'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                OFF MAC যাচাই ({inactiveClients.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('olt_mac')}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                  activeTab === 'olt_mac'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                OLT ও MAC ম্যাপিং ({clients.length})
              </button>
            </div>

            <div className="flex items-center gap-2 flex-1 sm:flex-initial">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="নাম, PPPoE, MAC বা PON খুঁজুন..."
                  className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg pl-8 pr-3 text-xs text-slate-900"
                />
              </div>
              {activeTab === 'cutoff' && (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-600 hidden sm:inline">ন্যূনতম ৳</span>
                  <input
                    type="number"
                    value={dueThreshold}
                    onChange={(e) => setDueThreshold(e.target.value)}
                    className="w-20 min-h-[38px] bg-white border border-slate-300 rounded-lg px-2 font-bold tabular-nums text-slate-900"
                  />
                </div>
              )}
            </div>
          </div>

          {saveFeedback && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{saveFeedback}</span>
            </div>
          )}

          {/* TAB 1: MIKROTIK ROUTEROS v7 REST API */}
          {activeTab === 'mikrotik' && (
            <div className="space-y-4">
              {envStatus?.envConfigured && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      সার্ভার এনভায়রনমেন্ট থেকে MikroTik ক্রেডেনশিয়াল সেট করা আছে ({envStatus.envHost})
                    </span>
                  </div>
                  <span className="text-[11px] text-emerald-700">
                    পাসওয়ার্ড খালি রেখেই সরাসরি টেস্ট/সিঙ্ক করতে পারবেন
                  </span>
                </div>
              )}

              <form
                onSubmit={handleSaveSettings}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Router className="w-4 h-4 text-indigo-700" />
                    <span>MikroTik RouterOS v7 REST API সংযোগ</span>
                  </div>
                  {config.lastSyncedAt && (
                    <span className="text-[11px] text-slate-500 font-medium">
                      সর্বশেষ সিঙ্ক: {new Date(config.lastSyncedAt).toLocaleString('bn-BD')}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  <div className="lg:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Public IP / MikroTik Cloud DDNS
                    </label>
                    <input
                      type="text"
                      value={host}
                      onChange={(e) => setHost(e.target.value)}
                      placeholder="103.x.x.x অথবা xxxx.sn.mynetname.net"
                      className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-3 font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      REST Port (www/ssl)
                    </label>
                    <input
                      type="text"
                      value={port}
                      onChange={(e) => setPort(e.target.value)}
                      placeholder={useHttps ? '443' : '80'}
                      className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2.5 font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      API Username
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="admin"
                      className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2.5 font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      API Password (সেশন)
                    </label>
                    <div className="relative">
                      <input
                        type={showRouterPass ? 'text' : 'password'}
                        value={sessionPassword}
                        onChange={(e) => onSessionPasswordChange(e.target.value)}
                        placeholder={envStatus?.envConfigured ? 'সার্ভারে সেট আছে' : 'রাউটার পাসওয়ার্ড'}
                        className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg pl-2.5 pr-9 font-mono text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRouterPass(!showRouterPass)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label="Toggle router password"
                      >
                        {showRouterPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={useHttps}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setUseHttps(checked);
                          if (checked && port === '80') setPort('443');
                          if (!checked && port === '443') setPort('80');
                        }}
                        className="w-4 h-4 accent-[#0f2347] rounded cursor-pointer"
                      />
                      <span>HTTPS (www-ssl) ব্যবহার করুন</span>
                    </label>

                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-indigo-900">
                      <input
                        type="checkbox"
                        checked={autoDisableOnOffStatus}
                        onChange={(e) => setAutoDisableOnOffStatus(e.target.checked)}
                        className="w-4 h-4 accent-indigo-700 rounded cursor-pointer"
                      />
                      <span>অ্যাপে ON/OFF করলে MikroTik-এ অটো Enable/Disable হবে</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>সেটিংস সেভ</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleTestMikrotik}
                      disabled={isTesting}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Activity className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                      <span>{isTesting ? 'টেস্ট হচ্ছে...' : 'কানেকশন টেস্ট'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleFetchSecrets}
                      disabled={isLoadingSecrets}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSecrets ? 'animate-spin' : ''}`} />
                      <span>{isLoadingSecrets ? 'লোড হচ্ছে...' : 'PPPoE লাইভ দেখুন'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleBulkSyncStatusToMikrotik}
                      disabled={isSyncingAll}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Wifi className={`w-3.5 h-3.5 ${isSyncingAll ? 'animate-pulse' : ''}`} />
                      <span>{isSyncingAll ? 'সিঙ্ক হচ্ছে...' : 'সব ON/OFF সিঙ্ক করুন'}</span>
                    </button>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950 space-y-1">
                  <div className="font-bold">MikroTik সেটআপ টিপস:</div>
                  <div>
                    ১. RouterOS v7-এ <strong>IP → Services</strong> থেকে <code>www</code> বা <code>www-ssl</code> চালু রাখুন।
                    ২. ক্লাউড সার্ভার থেকে কানেক্ট করতে MikroTik-এ <strong>Public IP</strong> অথবা <strong>IP → Cloud (DDNS) + Port Forward</strong> ব্যবহার করুন (লোকাল <code>192.168.x.x</code> আইপি সরাসরি ক্লাউড থেকে কাজ করবে না; লোকাল রাউটারের জন্য নিচের WinBox স্ক্রিপ্ট ব্যবহার করুন)।
                    ৩. স্থায়ী সেটআপের জন্য সার্ভার এনভায়রনমেন্টে <code>MIKROTIK_HOST</code>, <code>MIKROTIK_USERNAME</code>, <code>MIKROTIK_PASSWORD</code> বসাতে পারেন।
                  </div>
                </div>
              </form>

              {apiNotice && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                    apiNotice.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {apiNotice.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{apiNotice.text}</span>
                </div>
              )}

              {routerIdentity && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                    <div className="text-[11px] text-blue-800">Router Identity</div>
                    <div className="font-bold text-slate-900 truncate">{routerIdentity.identity}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500">মোট PPPoE Secret</div>
                    <div className="font-bold text-slate-900">{routerIdentity.totalSecrets}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="text-[11px] text-emerald-800">বর্তমানে অনলাইন</div>
                    <div className="font-bold text-emerald-700">{routerIdentity.activeCount}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                    <div className="text-[11px] text-rose-800">Disabled Secret</div>
                    <div className="font-bold text-rose-700">{routerIdentity.disabledCount}</div>
                  </div>
                </div>
              )}

              {/* Live PPPoE Secrets List */}
              {liveSecrets && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: `সব (${liveSecrets.length})` },
                          {
                            id: 'online',
                            label: `অনলাইন (${liveSecrets.filter((s) => s.online).length})`,
                          },
                          {
                            id: 'disabled',
                            label: `Disabled (${liveSecrets.filter((s) => s.disabled).length})`,
                          },
                          { id: 'unmatched', label: `অ্যাপে নেই (${unmatchedSecrets.length})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSecretFilter(f.id)}
                          className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                            secretFilter === f.id
                              ? 'bg-[#0f2347] text-white'
                              : 'bg-white text-slate-700 border border-slate-300'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    {unmatchedSecrets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleImportSecretsToApp(unmatchedSecrets)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>অ্যাপে না থাকা {unmatchedSecrets.length} জন ইমপোর্ট করুন</span>
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100 max-h-[260px] overflow-y-auto">
                    {filteredLiveSecrets.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        এই ফিল্টারে কোনো PPPoE ইউজার পাওয়া যায়নি।
                      </div>
                    ) : (
                      filteredLiveSecrets.slice(0, 120).map((s) => {
                        const matchedClient = clientByPppoeLower.get(s.name.toLowerCase());
                        const isBusy = togglingUser === s.name;
                        return (
                          <div
                            key={s.id || s.name}
                            className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    s.disabled
                                      ? 'bg-rose-500'
                                      : s.online
                                      ? 'bg-emerald-500'
                                      : 'bg-slate-300'
                                  }`}
                                />
                                <span className="font-mono font-bold text-slate-900">{s.name}</span>
                                <span className="text-[11px] text-slate-500">({s.profile})</span>
                                {matchedClient ? (
                                  <span className="text-[11px] font-semibold text-blue-700">
                                    → {matchedClient.clientName}
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-semibold text-amber-700">
                                    • অ্যাপে যুক্ত নেই
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 flex flex-wrap gap-3 mt-0.5 pl-4">
                                {s.online && <span className="text-emerald-700">Online · {s.uptime}</span>}
                                {s.address && <span>IP: {s.address}</span>}
                                {s.callerId && <span>MAC: {s.callerId}</span>}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {!matchedClient && (
                                <button
                                  type="button"
                                  onClick={() => handleImportSecretsToApp([s])}
                                  className="px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-semibold cursor-pointer"
                                >
                                  অ্যাপে যোগ
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleToggleRemotePppoe(s.name, s.disabled ? 'enable' : 'disable')
                                }
                                className={`px-2.5 py-1 rounded-md font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                  s.disabled
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                    : 'bg-rose-600 hover:bg-rose-700 text-white'
                                }`}
                              >
                                {s.disabled ? (
                                  <>
                                    <Wifi className="w-3 h-3" /> Enable
                                  </>
                                ) : (
                                  <>
                                    <WifiOff className="w-3 h-3" /> Disable
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Local WinBox CLI Script Generator */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowCliScript(!showCliScript)}
                  className="w-full px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between text-xs font-semibold cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-sky-400" />
                    <span>
                      লোকাল MikroTik (WinBox Terminal) OFF স্ক্রিপ্ট ({inactiveClients.length} জন)
                    </span>
                  </span>
                  <span className="text-[11px] text-sky-300">
                    {showCliScript ? 'লুকান' : 'স্ক্রিপ্ট দেখুন'}
                  </span>
                </button>
                {showCliScript && (
                  <div className="bg-slate-950 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                      <span>
                        লোকাল নেটওয়ার্কে থাকলে নিচের কমান্ডগুলো WinBox → New Terminal-এ পেস্ট করুন:
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(winboxCliScript, 'cli-script')}
                        className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedKey === 'cli-script' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" /> কপিড
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> কপি করুন
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-36">
                      {winboxCliScript}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Overdue Active Cutoff Queue */}
          {activeTab === 'cutoff' && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              {overdueActiveClients.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  এই বকেয়া সীমার উপরে কোনো সচল গ্রাহক নেই।
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
                  {overdueActiveClients.slice(0, 80).map((c) => {
                    const due = getClientTotalDue(c, currentMonth);
                    return (
                      <div
                        key={c.id}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {c.clientName}{' '}
                            <span className="text-[11px] font-mono text-slate-400">({c.id})</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-600 flex flex-wrap items-center gap-2">
                            <span>PPPoE: {c.pppoeUsername}</span>
                            {c.onuMac && (
                              <button
                                type="button"
                                onClick={() => copyText(c.onuMac || '', `mac-${c.id}`)}
                                className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 inline-flex items-center gap-1 cursor-pointer hover:bg-blue-100"
                                title="ONU MAC কপি করে ISP পোর্টালে সার্চ করুন"
                              >
                                <span>MAC: {c.onuMac}</span>
                                {copiedKey === `mac-${c.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            )}
                            {c.oltPort && <span className="text-slate-500">OLT: {c.oltPort}</span>}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="font-bold text-rose-700">বকেয়া ৳{due}</span>
                          <button
                            type="button"
                            onClick={() => onToggleClientStatus(c)}
                            className="px-2.5 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <WifiOff className="w-3 h-3" /> OFF করুন
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Inactive / OFF Clients MAC Verification */}
          {activeTab === 'inactive' && (
            <div className="space-y-3">
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                {filteredInactiveClients.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    কোনো বন্ধ (OFF) সংযোগ নেই।
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-[250px] overflow-y-auto">
                    {filteredInactiveClients.map((c) => (
                      <div
                        key={c.id}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{c.clientName}</div>
                          <div className="text-[11px] font-mono text-slate-600 flex flex-wrap items-center gap-2">
                            <span>{c.pppoeUsername}</span>
                            {c.onuMac ? (
                              <button
                                type="button"
                                onClick={() => copyText(c.onuMac || '', `off-mac-${c.id}`)}
                                className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>MAC: {c.onuMac}</span>
                                {copiedKey === `off-mac-${c.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            ) : (
                              <span className="text-amber-700">MAC সেট নেই</span>
                            )}
                            {c.oltPort && <span>OLT: {c.oltPort}</span>}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onToggleClientStatus(c)}
                          className="px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Wifi className="w-3 h-3" /> ON করুন
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2 bg-slate-900 text-white flex items-center justify-between text-xs">
                  <span className="font-semibold">
                    ISP পোর্টালে বন্ধ রাখার MAC তালিকা ({inactiveClients.length} জন)
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(offMacListText, 'off-all')}
                    className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'off-all' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" /> কপি হয়েছে
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> সব কপি করুন
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 bg-slate-950 text-sky-300 text-[11px] font-mono overflow-x-auto max-h-32">
                  {offMacListText}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 4: OLT & Upstream ISP Per-MAC Portal + Inline MAC Editor */}
          {activeTab === 'olt_mac' && (
            <div className="space-y-4">
              <form
                onSubmit={handleSaveSettings}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-blue-700" />
                    <span>OLT প্যানেল ও আপস্ট্রিম ISP Per-MAC পোর্টাল তথ্য</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {resolvedIspUrl && (
                      <a
                        href={resolvedIspUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-[#0f2347] hover:bg-slate-800 text-white font-semibold inline-flex items-center gap-1.5"
                      >
                        <span>ISP পোর্টাল খুলুন</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {resolvedOltUrl && (
                      <a
                        href={resolvedOltUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-semibold inline-flex items-center gap-1.5"
                      >
                        <Router className="w-3.5 h-3.5" />
                        <span>OLT খুলুন</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Quick OLT Model Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-500">OLT মডেল:</span>
                  {OLT_BRAND_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setOltBrand(preset)}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                        oltBrand === preset
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                  <div className="lg:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      ISP পোর্টাল লিংক (URL)
                    </label>
                    <input
                      type="text"
                      value={ispPortalUrl}
                      onChange={(e) => setIspPortalUrl(e.target.value)}
                      placeholder="https://reseller.yourisp.com"
                      className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-3 font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      ISP পোর্টাল ইউজার
                    </label>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={ispPortalUsername}
                        onChange={(e) => setIspPortalUsername(e.target.value)}
                        placeholder="reseller_id"
                        className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2.5 font-mono text-slate-900"
                      />
                      {ispPortalUsername && (
                        <button
                          type="button"
                          onClick={() => copyText(ispPortalUsername, 'isp-user')}
                          className="px-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 cursor-pointer"
                          title="ইউজার কপি"
                        >
                          {copiedKey === 'isp-user' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      OLT মডেল / নাম
                    </label>
                    <input
                      type="text"
                      value={oltBrand}
                      onChange={(e) => setOltBrand(e.target.value)}
                      placeholder="VSOL 8-Port / BDCOM"
                      className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2.5 text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      OLT আইপি / URL
                    </label>
                    <input
                      type="text"
                      value={oltLocalIp}
                      onChange={(e) => setOltLocalIp(e.target.value)}
                      placeholder="192.168.10.100"
                      className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2.5 font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      প্রতি MAC খরচ (৳/মাস)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={perMacCost}
                      onChange={(e) => setPerMacCost(e.target.value)}
                      placeholder="যেমন: 200"
                      className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2.5 font-bold tabular-nums text-slate-900"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <input
                    type="text"
                    value={ispPortalName}
                    onChange={(e) => setIspPortalName(e.target.value)}
                    placeholder="পোর্টালের নাম (যেমন: Upstream ISP)"
                    className="min-h-[36px] w-60 bg-white border border-slate-300 rounded-lg px-2.5 text-slate-800"
                  />
                  <button
                    type="submit"
                    className="min-h-[36px] px-4 py-1.5 rounded-lg bg-[#0f2347] hover:bg-slate-800 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>OLT ও MAC সেটিংস সেভ</span>
                  </button>
                </div>
              </form>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="divide-y divide-slate-100 max-h-[290px] overflow-y-auto">
                  {filteredAllClients.slice(0, 80).map((c) => {
                    const draft = getDraftForClient(c);
                    return (
                      <div
                        key={c.id}
                        className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-white"
                      >
                        <div className="min-w-0 sm:w-56">
                          <div className="font-bold text-slate-900 truncate">{c.clientName}</div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            {c.id} · {c.pppoeUsername}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 flex-1">
                          <input
                            type="text"
                            value={draft.onuMac}
                            onChange={(e) =>
                              setMacDrafts((prev) => ({
                                ...prev,
                                [c.id]: { ...draft, onuMac: e.target.value },
                              }))
                            }
                            placeholder="ONU MAC (AA:BB:CC:DD:EE:FF)"
                            className="flex-1 min-w-[165px] min-h-[34px] bg-slate-50 border border-slate-300 rounded-lg px-2.5 font-mono text-[11px] uppercase text-slate-900"
                          />
                          <input
                            type="text"
                            value={draft.oltPort}
                            onChange={(e) =>
                              setMacDrafts((prev) => ({
                                ...prev,
                                [c.id]: { ...draft, oltPort: e.target.value },
                              }))
                            }
                            placeholder="OLT PON-1 / ONU-5"
                            className="w-36 min-h-[34px] bg-slate-50 border border-slate-300 rounded-lg px-2.5 font-mono text-[11px] text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveInlineMac(c)}
                            className="min-h-[34px] px-3 rounded-lg bg-[#0f2347] hover:bg-slate-800 text-white font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedKey === `saved-${c.id}` ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" /> সেভড
                              </>
                            ) : (
                              <>
                                <Save className="w-3.5 h-3.5" /> সেভ
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
