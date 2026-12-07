import React, { useMemo, useState } from 'react';
import { Client } from '../types/isp';
import { getRouterManagementUrl } from '../utils/storage';
import {
  X,
  Router,
  Search,
  RefreshCw,
  Edit3,
  ExternalLink,
  Copy,
  Check,
  Eye,
  EyeOff,
  Save,
  Wifi,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';

interface RouterManagementModalProps {
  clients: Client[];
  onUpdateClient: (updated: Client) => void;
  onBulkSyncPppoe: (overwriteCustom: boolean) => void;
  onClose: () => void;
}

const COMMON_ROUTER_MODELS = [
  'TP-Link Archer C6',
  'TP-Link WR840N / C20',
  'Tenda F3 / AC10',
  'Mercusys MW305R / AC10',
  'Netis WF2409E',
  'Huawei EchoLife ONU',
  'ZTE GPON ONU',
  'Xiaomi / Mi Router',
  'D-Link DIR Series',
  'General Router',
];

export const RouterManagementModal: React.FC<RouterManagementModalProps> = ({
  clients,
  onUpdateClient,
  onBulkSyncPppoe,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'pppoe_match' | 'custom' | 'no_ssid'>('all');
  const [showPasswords, setShowPasswords] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmOverwriteAll, setConfirmOverwriteAll] = useState(false);

  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [editIp, setEditIp] = useState('');
  const [editPort, setEditPort] = useState('');
  const [editUser, setEditUser] = useState('');
  const [editPass, setEditPass] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editSsid, setEditSsid] = useState('');
  const [editWifiPass, setEditWifiPass] = useState('');

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const openEditor = (c: Client) => {
    const pppoe = (c.pppoeUsername || '').trim();
    setEditingClient(c);
    setEditIp(c.router?.ip || '192.168.0.1');
    setEditPort(c.router?.webPort || '');
    setEditUser(c.router?.username || pppoe);
    setEditPass(c.router?.password || pppoe);
    setEditModel(c.router?.model || 'TP-Link Router');
    setEditSsid(c.router?.wifiSsid || '');
    setEditWifiPass(c.router?.wifiPassword || '');
  };

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;
    const pppoe = (editingClient.pppoeUsername || '').trim();
    const updated: Client = {
      ...editingClient,
      router: {
        ...editingClient.router,
        ip: editIp.trim() || '192.168.0.1',
        webPort: editPort.trim() || undefined,
        username: editUser.trim() || pppoe,
        password: editPass.trim() || pppoe,
        model: editModel.trim() || 'General Router',
        wifiSsid: editSsid.trim(),
        wifiPassword: editWifiPass.trim() || undefined,
        updatedBy: 'admin',
      },
    };
    onUpdateClient(updated);
    setEditingClient(null);
  };

  const stats = useMemo(() => {
    let pppoeMatched = 0;
    let customCreds = 0;
    let withSsid = 0;
    clients.forEach((c) => {
      const p = (c.pppoeUsername || '').trim();
      const u = (c.router?.username || '').trim();
      const pw = (c.router?.password || '').trim();
      if (p && u === p && pw === p) {
        pppoeMatched++;
      } else {
        customCreds++;
      }
      if ((c.router?.wifiSsid || '').trim()) {
        withSsid++;
      }
    });
    return { total: clients.length, pppoeMatched, customCreds, withSsid };
  }, [clients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      const p = (c.pppoeUsername || '').trim();
      const u = (c.router?.username || '').trim();
      const pw = (c.router?.password || '').trim();
      const isMatch = Boolean(p && u === p && pw === p);
      const hasSsid = Boolean((c.router?.wifiSsid || '').trim());

      if (filterMode === 'pppoe_match' && !isMatch) return false;
      if (filterMode === 'custom' && isMatch) return false;
      if (filterMode === 'no_ssid' && hasSsid) return false;

      if (!q) return true;
      return (
        c.clientName.toLowerCase().includes(q) ||
        c.pppoeUsername.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        (c.router?.ip || '').toLowerCase().includes(q) ||
        (c.router?.wifiSsid || '').toLowerCase().includes(q) ||
        (c.router?.model || '').toLowerCase().includes(q)
      );
    });
  }, [clients, search, filterMode]);

  return (
    <div className="fixed inset-0 z-[72] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white w-full sm:max-w-5xl rounded-t-3xl sm:rounded-3xl border border-blue-200 shadow-2xl overflow-hidden flex flex-col max-h-[93vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#092b6b] to-[#1354b8] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-[#092b6b] flex items-center justify-center shrink-0">
              <Router className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black truncate">
                রাউটার ম্যানেজমেন্ট ও PPPoE লগইন ক্রেডেনশিয়াল
              </h2>
              <p className="text-[11px] text-sky-100 truncate">
                প্রতিটি গ্রাহকের Router Login User ও Password = PPPoE ID; ভিন্ন থাকলে যেকোনো সময় পরিবর্তন করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto text-xs flex-1">
          {/* Stats & Bulk Sync Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
            <div className="p-3 rounded-2xl bg-[#eff6ff] border border-blue-200">
              <span className="text-[10px] font-bold text-slate-500 block">মোট WiFi রাউটার</span>
              <span className="text-lg font-black text-[#092b6b]">{stats.total} টি</span>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
              <span className="text-[10px] font-bold text-emerald-700 block">PPPoE = User/Pass</span>
              <span className="text-lg font-black text-emerald-800">{stats.pppoeMatched} টি</span>
            </div>
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200">
              <span className="text-[10px] font-bold text-amber-800 block">কাস্টম (ভিন্ন)</span>
              <span className="text-lg font-black text-amber-900">{stats.customCreds} টি</span>
            </div>
            <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200">
              <span className="text-[10px] font-bold text-sky-800 block">WiFi SSID সেভকৃত</span>
              <span className="text-lg font-black text-sky-900">{stats.withSsid} টি</span>
            </div>
          </div>

          {/* Bulk PPPoE Sync Banner */}
          <div className="p-3.5 rounded-2xl bg-[#f8fbff] border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-extrabold text-[#092b6b] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>বাল্ক PPPoE লগইন সেটআপ</span>
              </div>
              <p className="text-[11px] text-slate-600">
                যেসব গ্রাহকের রাউটার User/Pass এখনো ডিফল্ট আছে তাদের সবার লগইন User ও Password = PPPoE ID সেট করুন।
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onBulkSyncPppoe(false)}
                className="min-h-[38px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0b3b8c] hover:bg-blue-800 text-white font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>ডিফল্টগুলো PPPoE করুন</span>
              </button>

              {!confirmOverwriteAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmOverwriteAll(true)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-bold cursor-pointer"
                >
                  সবগুলো রিসেট করে PPPoE দিন
                </button>
              ) : (
                <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-300 rounded-xl px-2.5 py-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  <span className="text-[10px] font-bold text-rose-800">কাস্টমগুলোও বদলাবে?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onBulkSyncPppoe(true);
                      setConfirmOverwriteAll(false);
                    }}
                    className="px-2 py-1 rounded-lg bg-rose-600 text-white font-black text-[10px] cursor-pointer"
                  >
                    হ্যাঁ
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmOverwriteAll(false)}
                    className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold text-[10px] cursor-pointer"
                  >
                    না
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Inline Editor Form when editing a single client */}
          {editingClient && (
            <form
              onSubmit={handleSaveEditor}
              className="p-4 rounded-2xl bg-amber-50/70 border-2 border-amber-300 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-black text-[#092b6b] text-sm">
                    রাউটার তথ্য এডিট: {editingClient.clientName} ({editingClient.pppoeUsername})
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    কোনো গ্রাহকের রাউটার ইউজার/পাসওয়ার্ড PPPoE থেকে ভিন্ন হলে এখান থেকে সেট করুন।
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditUser(editingClient.pppoeUsername);
                      setEditPass(editingClient.pppoeUsername);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-blue-100 hover:bg-blue-200 text-[#092b6b] text-[11px] font-bold cursor-pointer"
                  >
                    User/Pass = PPPoE বসান
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingClient(null)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer"
                  >
                    বন্ধ
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Router IP</label>
                  <input
                    type="text"
                    value={editIp}
                    onChange={(e) => setEditIp(e.target.value)}
                    placeholder="192.168.0.1 বা 10.10.x.x"
                    className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-mono font-bold text-[#0d47a1]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Web Port (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    value={editPort}
                    onChange={(e) => setEditPort(e.target.value)}
                    placeholder="যেমন: 8080"
                    className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Login User ID</label>
                  <input
                    type="text"
                    value={editUser}
                    onChange={(e) => setEditUser(e.target.value)}
                    className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Login Password</label>
                  <input
                    type="text"
                    value={editPass}
                    onChange={(e) => setEditPass(e.target.value)}
                    className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">রাউটার মডেল</label>
                  <input
                    type="text"
                    list="scn-router-models"
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5"
                  />
                  <datalist id="scn-router-models">
                    {COMMON_ROUTER_MODELS.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">WiFi SSID নাম</label>
                  <input
                    type="text"
                    value={editSsid}
                    onChange={(e) => setEditSsid(e.target.value)}
                    placeholder="যেমন: Taleb_Home_5G"
                    className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-semibold"
                  />
                </div>
                <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">WiFi পাসওয়ার্ড</label>
                    <input
                      type="text"
                      value={editWifiPass}
                      onChange={(e) => setEditWifiPass(e.target.value)}
                      placeholder="WiFi Key..."
                      className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>সেভ</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Filter & Search Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নাম, PPPoE ID, Router IP, WiFi SSID বা মডেল খুঁজুন..."
                className="w-full min-h-[40px] bg-[#f8fbff] border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'সব' },
                  { id: 'pppoe_match', label: 'PPPoE মিল' },
                  { id: 'custom', label: 'ভিন্ন/কাস্টম' },
                  { id: 'no_ssid', label: 'SSID নেই' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`min-h-[36px] px-3 rounded-xl font-bold text-[11px] cursor-pointer border transition ${
                    filterMode === tab.id
                      ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowPasswords(!showPasswords)}
                className="min-h-[36px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
              >
                {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPasswords ? 'পাসওয়ার্ড লুকান' : 'সব দেখুন'}</span>
              </button>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((c) => {
              const pppoe = (c.pppoeUsername || '').trim();
              const u = c.router?.username || pppoe;
              const pw = c.router?.password || pppoe;
              const isMatch = Boolean(pppoe && u === pppoe && pw === pppoe);
              const url = getRouterManagementUrl(c.router, c.ipAddress);

              return (
                <div key={c.id} className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold text-slate-900 truncate">{c.clientName}</div>
                      <div className="font-mono text-[11px] font-bold text-[#0d47a1]">
                        {c.pppoeUsername} · {c.router?.ip || '192.168.0.1'}
                        {c.router?.webPort ? `:${c.router.webPort}` : ''}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 ${
                        isMatch ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {isMatch ? '= PPPoE' : 'কাস্টম'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-[#f8fbff] p-2.5 rounded-xl border border-blue-100">
                    <div>
                      <span className="text-slate-500 block">লগইন ইউজার</span>
                      <span className="font-mono font-bold text-slate-900">{u}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">লগইন পাসওয়ার্ড</span>
                      <span className="font-mono font-bold text-amber-700">
                        {showPasswords ? pw : '••••••••'}
                      </span>
                    </div>
                    <div className="col-span-2 pt-1 border-t border-blue-100 flex items-center justify-between">
                      <span className="text-slate-600 truncate">
                        <Wifi className="w-3 h-3 inline mr-1 text-blue-600" />
                        {c.router?.wifiSsid || 'SSID সেভ নেই'}
                      </span>
                      <span className="text-[10px] text-slate-500">{c.router?.model}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] flex items-center justify-center gap-1 rounded-xl bg-[#0b3b8c] text-white font-bold"
                    >
                      <span>Router Open</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => openEditor(c)}
                      className="min-h-[38px] flex items-center justify-center gap-1 rounded-xl bg-amber-100 text-amber-950 border border-amber-300 font-bold cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>এডিট</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block border border-slate-200 rounded-2xl overflow-hidden">
            <div className="max-h-[340px] overflow-auto">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="sticky top-0 bg-[#e8f0fe] text-[#092b6b] font-extrabold border-b border-blue-200">
                  <tr>
                    <th className="py-2.5 px-3">গ্রাহক ও PPPoE</th>
                    <th className="py-2.5 px-3">Router IP / Port</th>
                    <th className="py-2.5 px-3">লগইন ইউজার</th>
                    <th className="py-2.5 px-3">লগইন পাসওয়ার্ড</th>
                    <th className="py-2.5 px-3">WiFi SSID & মডেল</th>
                    <th className="py-2.5 px-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-800">
                  {filtered.map((c) => {
                    const pppoe = (c.pppoeUsername || '').trim();
                    const u = c.router?.username || pppoe;
                    const pw = c.router?.password || pppoe;
                    const isMatch = Boolean(pppoe && u === pppoe && pw === pppoe);
                    const url = getRouterManagementUrl(c.router, c.ipAddress);

                    return (
                      <tr key={c.id} className="hover:bg-blue-50/50">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{c.clientName}</div>
                          <div className="font-mono text-[11px] font-bold text-[#0d47a1]">
                            {c.pppoeUsername}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                          {c.router?.ip || '192.168.0.1'}
                          {c.router?.webPort ? `:${c.router.webPort}` : ''}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold">{u}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(u, `${c.id}_u`)}
                              className="text-slate-400 hover:text-blue-600 cursor-pointer"
                            >
                              {copiedKey === `${c.id}_u` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                                isMatch ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {isMatch ? '=PPPoE' : 'ভিন্ন'}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-amber-800">
                              {showPasswords ? pw : '••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(pw, `${c.id}_p`)}
                              className="text-slate-400 hover:text-blue-600 cursor-pointer"
                            >
                              {copiedKey === `${c.id}_p` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">
                            {c.router?.wifiSsid || (
                              <span className="text-slate-400 font-normal">SSID সেভ করা নেই</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                            <span>{c.router?.model || 'General Router'}</span>
                            {c.router?.updatedBy === 'client' && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">
                                ক্লায়েন্ট সেভড
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-[#0b3b8c] hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1"
                            >
                              <span>Open</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              type="button"
                              onClick={() => openEditor(c)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>এডিট</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filtered.length === 0 && (
                <div className="py-8 text-center text-slate-500 text-xs">
                  কোনো রাউটার রেকর্ড পাওয়া যায়নি।
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
