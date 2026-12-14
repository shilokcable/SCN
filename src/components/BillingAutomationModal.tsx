import React, { useMemo, useState } from 'react';
import {
  X,
  CalendarClock,
  PowerOff,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  BillingAutomationConfig,
  BusinessLine,
  Client,
  MikrotikConfig,
} from '../types/isp';
import {
  executeBillingCutoffForClients,
  getBillingAutomationConfig,
  getClientTotalDue,
  getMikrotikConfig,
  saveBillingAutomationConfig,
} from '../utils/storage';

interface BillingAutomationModalProps {
  clients: Client[];
  currentMonth: string;
  businessLine: BusinessLine;
  onRefresh: () => void;
  onClose: () => void;
}

export const BillingAutomationModal: React.FC<BillingAutomationModalProps> = ({
  clients,
  currentMonth,
  businessLine,
  onRefresh,
  onClose,
}) => {
  const [config, setConfig] = useState<BillingAutomationConfig>(() =>
    getBillingAutomationConfig()
  );
  const [scope, setScope] = useState<'prev_due' | 'all_due'>('prev_due');
  const [reason, setReason] = useState<string>('অটো কাটঅফ: মেয়াদোত্তীর্ণ বকেয়া বিল');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmMode, setConfirmMode] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [isRunning, setIsRunning] = useState(false);

  const overdueRows = useMemo(() => {
    return clients
      .filter((c) => c.status === 'active')
      .map((c) => {
        const totalDue = getClientTotalDue(c, currentMonth);
        const prevDue = Math.max(0, c.previousDue || 0);
        return { client: c, totalDue, prevDue };
      })
      .filter((row) => (scope === 'prev_due' ? row.prevDue > 0 : row.totalDue > 0))
      .sort((a, b) => b.totalDue - a.totalDue);
  }, [clients, currentMonth, scope]);

  const effectiveSelected = useMemo(() => {
    const validIds = new Set(overdueRows.map((r) => r.client.id));
    return Array.from(selectedIds).filter((id) => validIds.has(id));
  }, [overdueRows, selectedIds]);

  const toggleAll = () => {
    if (effectiveSelected.length === overdueRows.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(overdueRows.map((r) => r.client.id)));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveSettings = () => {
    const saved = saveBillingAutomationConfig(config);
    setConfig(saved);
    setStatusBanner('অটো বিলিং সাইকেল সেটিংস সংরক্ষণ করা হয়েছে!');
    onRefresh();
  };

  const handleRunCutoff = async () => {
    if (effectiveSelected.length === 0) return;
    setIsRunning(true);
    setStatusBanner('');
    try {
      const savedCfg = saveBillingAutomationConfig(config);
      const res = executeBillingCutoffForClients(
        effectiveSelected,
        reason.trim() || 'অটো কাটঅফ: মেয়াদোত্তীর্ণ বকেয়া বিল',
        businessLine
      );

      let mikrotikNote = '';
      if (savedCfg.autoMikrotikDisable && businessLine === 'wifi' && res.affectedClients.length > 0) {
        const mkCfg: MikrotikConfig = getMikrotikConfig();
        if (mkCfg.host && mkCfg.username) {
          try {
            const resp = await fetch('/api/mikrotik/sync', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                host: mkCfg.host,
                port: mkCfg.port,
                username: mkCfg.username,
                password: mkCfg.password,
                useHttps: mkCfg.useHttps,
                actions: res.affectedClients
                  .filter((c) => Boolean(c.pppoeUsername))
                  .map((c) => ({ pppoeUsername: c.pppoeUsername, disabled: true })),
              }),
            });
            const data = (await resp.json()) as { ok?: boolean; updatedCount?: number; message?: string };
            mikrotikNote = data.ok
              ? ` • MikroTik-এ ${data.updatedCount || 0} টি PPPoE নিষ্ক্রিয় হয়েছে।`
              : ` • MikroTik সিঙ্ক করা যায়নি (${data.message || 'অফলাইন'})।`;
          } catch {
            mikrotikNote = ' • MikroTik লোকাল সার্ভার সংযোগ পাওয়া যায়নি।';
          }
        }
      }

      setConfig(getBillingAutomationConfig());
      setSelectedIds(new Set());
      setConfirmMode(false);
      onRefresh();
      setStatusBanner(
        `সফল! ${res.updatedCount} জন বকেয়া গ্রাহকের সংযোগ OFF করা হয়েছে${mikrotikNote}`
      );
    } finally {
      setIsRunning(false);
    }
  };

  const todayDay = new Date().getDate();
  const isPastCutoffDay = todayDay >= config.cutoffDay;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#061838] via-[#0b3b8c] to-[#0f52ba] text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
              <CalendarClock className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold">
                অটো বিলিং সাইকেল ও ওভারডিউ কাটঅফ
              </h2>
              <p className="text-xs text-blue-100">
                নির্দিষ্ট তারিখের পর বকেয়া লাইন চিহ্নিত করে এক ক্লিকে OFF / MikroTik PPPoE নিয়ন্ত্রণ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 bg-slate-50/50">
          {statusBanner && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusBanner}</span>
            </div>
          )}

          {/* Automation Policy Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-black text-slate-900 text-sm">বিলিং কাটঅফ নীতিমালা</h3>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                  isPastCutoffDay
                    ? 'bg-amber-100 text-amber-900 border border-amber-200'
                    : 'bg-blue-50 text-[#0b3b8c] border border-blue-200'
                }`}
              >
                আজ মাসের {todayDay} তারিখ (কাটঅফ সীমা: প্রতি মাসের {config.cutoffDay} তারিখ)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">
                  মাসের কাটঅফ তারিখ (১–২৮)
                </label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={config.cutoffDay}
                  onChange={(e) =>
                    setConfig((p) => ({
                      ...p,
                      cutoffDay: Math.max(1, Math.min(28, Number(e.target.value) || 10)),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-black text-slate-900"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => setConfig((p) => ({ ...p, enabled: e.target.checked }))}
                  className="w-4 h-4 accent-[#0b3b8c]"
                />
                <div>
                  <div className="font-extrabold text-slate-900">অটো রিমাইন্ডার সক্রিয়</div>
                  <div className="text-[11px] text-slate-500">কাটঅফ তারিখ পেরোলে সতর্কতা দেখাবে</div>
                </div>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.autoMikrotikDisable}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, autoMikrotikDisable: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#0b3b8c]"
                />
                <div>
                  <div className="font-extrabold text-slate-900">MikroTik PPPoE বন্ধ</div>
                  <div className="text-[11px] text-slate-500">
                    কাটঅফের সাথে রাউটারে সিঙ্ক করবে
                  </div>
                </div>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="text-[11px] text-slate-500">
                {config.lastCutoffRunAt
                  ? `সর্বশেষ কাটঅফ: ${new Date(config.lastCutoffRunAt).toLocaleString('bn-BD')} (${
                      config.lastCutoffDetails || ''
                    })`
                  : 'এখনো কোনো অটো কাটঅফ চালানো হয়নি।'}
              </div>
              <button
                type="button"
                onClick={handleSaveSettings}
                className="px-4 py-2 rounded-xl bg-[#0b3b8c] hover:bg-[#092b6b] text-white text-xs font-extrabold cursor-pointer"
              >
                নীতিমালা সেভ করুন
              </button>
            </div>
          </div>

          {/* Overdue Queue */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-black text-slate-900 text-sm flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  <span>কাটঅফযোগ্য সক্রিয় (ACTIVE) বকেয়া গ্রাহক ({overdueRows.length} জন)</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  সতর্কতা: সংযোগ OFF করা হলে অ্যাডমিন পুনরায় চালু না করা পর্যন্ত বিল কালেকশন বন্ধ থাকবে।
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setScope('prev_due')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    scope === 'prev_due'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  পূর্বের বকেয়া (২+ মাস)
                </button>
                <button
                  type="button"
                  onClick={() => setScope('all_due')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    scope === 'all_due'
                      ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  যেকোনো বকেয়া ({currentMonth})
                </button>
              </div>
            </div>

            {overdueRows.length === 0 ? (
              <div className="py-8 text-center text-slate-500 text-xs font-bold">
                এই ফিল্টারে কোনো সক্রিয় বকেয়া গ্রাহক নেই।
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
                  <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        overdueRows.length > 0 && effectiveSelected.length === overdueRows.length
                      }
                      onChange={toggleAll}
                      className="w-4 h-4 accent-rose-600"
                    />
                    <span>সবাইকে সিলেক্ট করুন ({effectiveSelected.length}/{overdueRows.length})</span>
                  </label>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="OFF করার কারণ..."
                    className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs w-full sm:w-64"
                  />
                </div>

                <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {overdueRows.map(({ client, totalDue, prevDue }) => {
                    const checked = selectedIds.has(client.id);
                    return (
                      <label
                        key={client.id}
                        className={`flex items-center justify-between gap-3 px-3 py-2.5 text-xs cursor-pointer hover:bg-rose-50/40 ${
                          checked ? 'bg-rose-50/60' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOne(client.id)}
                            className="w-4 h-4 accent-rose-600 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-extrabold text-slate-900 truncate">
                              #{client.serial} · {client.clientName}{' '}
                              <span className="font-mono text-[11px] text-[#0b3b8c]">
                                ({client.pppoeUsername || client.id})
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {client.area}
                              {client.subArea ? ` (${client.subArea})` : ''} · {client.mobile}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-black text-rose-700 tabular-nums">
                            মোট বকেয়া: ৳{totalDue.toLocaleString()}
                          </div>
                          {prevDue > 0 && (
                            <div className="text-[10px] font-bold text-amber-700 tabular-nums">
                              পূর্বের: ৳{prevDue.toLocaleString()}
                            </div>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {confirmMode ? (
                    <>
                      <span className="text-xs font-extrabold text-rose-700 flex items-center gap-1">
                        <ShieldAlert className="w-4 h-4" />
                        নিশ্চিত? {effectiveSelected.length} জনের লাইন OFF হবে!
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmMode(false)}
                        className="px-3 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        বাতিল
                      </button>
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={handleRunCutoff}
                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {isRunning ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <PowerOff className="w-4 h-4" />
                        )}
                        <span>হ্যাঁ, লাইন OFF করুন</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={effectiveSelected.length === 0}
                      onClick={() => setConfirmMode(true)}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <PowerOff className="w-4 h-4" />
                      <span>নির্বাচিত {effectiveSelected.length}টি সংযোগ OFF করুন</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
