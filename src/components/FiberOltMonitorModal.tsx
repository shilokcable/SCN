import React, { useMemo, useState } from 'react';
import {
  X,
  Activity,
  Search,
  CheckCircle2,
  Edit3,
  Save,
  Radio,
} from 'lucide-react';
import { BusinessLine, Client } from '../types/isp';
import { updateClientSignalInfo } from '../utils/storage';

interface FiberOltMonitorModalProps {
  clients: Client[];
  areas: string[];
  businessLine: BusinessLine;
  onRefresh: () => void;
  onClose: () => void;
}

type SignalTier = 'good' | 'weak' | 'critical' | 'unmeasured';

function getSignalTier(rx?: number): SignalTier {
  if (rx === undefined || rx === null || Number.isNaN(rx)) return 'unmeasured';
  if (rx >= -24) return 'good';
  if (rx >= -27.5) return 'weak';
  return 'critical';
}

export const FiberOltMonitorModal: React.FC<FiberOltMonitorModalProps> = ({
  clients,
  areas,
  businessLine,
  onRefresh,
  onClose,
}) => {
  const [groupBy, setGroupBy] = useState<'area' | 'olt' | 'tjbox'>('area');
  const [healthFilter, setHealthFilter] = useState<'all' | SignalTier>('all');
  const [areaFilter, setAreaFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftRx, setDraftRx] = useState<string>('');
  const [draftTjBox, setDraftTjBox] = useState<string>('');
  const [draftOlt, setDraftOlt] = useState<string>('');
  const [draftMac, setDraftMac] = useState<string>('');
  const [draftNote, setDraftNote] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string>('');

  const stats = useMemo(() => {
    let good = 0;
    let weak = 0;
    let critical = 0;
    let unmeasured = 0;
    clients.forEach((c) => {
      const t = getSignalTier(c.onuRxPower);
      if (t === 'good') good++;
      else if (t === 'weak') weak++;
      else if (t === 'critical') critical++;
      else unmeasured++;
    });
    return { good, weak, critical, unmeasured, total: clients.length };
  }, [clients]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      if (areaFilter !== 'ALL' && (c.area || '').trim() !== areaFilter) return false;
      const tier = getSignalTier(c.onuRxPower);
      if (healthFilter !== 'all' && tier !== healthFilter) return false;
      if (!q) return true;
      return (
        c.clientName.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        (c.pppoeUsername || '').toLowerCase().includes(q) ||
        (c.oltPort || '').toLowerCase().includes(q) ||
        (c.tjBoxCode || '').toLowerCase().includes(q) ||
        (c.onuMac || '').toLowerCase().includes(q)
      );
    });
  }, [clients, areaFilter, healthFilter, searchQuery]);

  const groupedSections = useMemo(() => {
    const map = new Map<string, Client[]>();
    filteredClients.forEach((c) => {
      let key = c.area || 'অনির্ধারিত এলাকা';
      if (groupBy === 'area') {
        key = c.subArea ? `${c.area} (${c.subArea})` : c.area || 'অনির্ধারিত এলাকা';
      } else if (groupBy === 'olt') {
        key = c.oltPort?.trim() || 'OLT PON সেট করা নেই';
      } else if (groupBy === 'tjbox') {
        key = c.tjBoxCode?.trim() || c.boxNo?.trim() || 'TJ-Box সেট করা নেই';
      }
      const list = map.get(key) || [];
      list.push(c);
      map.set(key, list);
    });
    return Array.from(map.entries());
  }, [filteredClients, groupBy]);

  const startEdit = (c: Client) => {
    setEditingId(c.id);
    setDraftRx(c.onuRxPower !== undefined ? String(c.onuRxPower) : '');
    setDraftTjBox(c.tjBoxCode || c.boxNo || '');
    setDraftOlt(c.oltPort || '');
    setDraftMac(c.onuMac || '');
    setDraftNote(c.signalNote || '');
  };

  const handleSaveEdit = (clientId: string) => {
    const parsedRx = draftRx.trim() === '' ? null : Number(draftRx);
    updateClientSignalInfo(
      clientId,
      {
        onuRxPower: parsedRx !== null && !Number.isNaN(parsedRx) ? parsedRx : null,
        tjBoxCode: draftTjBox,
        oltPort: draftOlt,
        onuMac: draftMac,
        signalNote: draftNote,
      },
      businessLine
    );
    setEditingId(null);
    setSavedNotice('ONU Rx সিগন্যাল ও TJ-Box তথ্য আপডেট হয়েছে!');
    onRefresh();
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const renderBadge = (rx?: number) => {
    const tier = getSignalTier(rx);
    if (tier === 'good') {
      return (
        <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 font-mono font-black text-[11px]">
          {rx} dBm (ভালো)
        </span>
      );
    }
    if (tier === 'weak') {
      return (
        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200 font-mono font-black text-[11px]">
          {rx} dBm (দুর্বল)
        </span>
      );
    }
    if (tier === 'critical') {
      return (
        <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-200 font-mono font-black text-[11px]">
          {rx} dBm (ক্রিটিক্যাল/LOS)
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 border border-slate-200 font-bold text-[11px]">
        মাপা হয়নি
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#061838] via-[#0b3b8c] to-[#0f52ba] text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
              <Radio className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold">
                ফাইবার / TJ-Box ম্যাপ ও OLT/ONU অপটিক্যাল সিগন্যাল (dBm)
              </h2>
              <p className="text-xs text-blue-100">
                এলাকা, TJ-Box এবং OLT PON অনুযায়ী ফাইবার সিগন্যাল স্বাস্থ্য ও ক্রিটিক্যাল লাইন পর্যবেক্ষণ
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

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 bg-slate-50/50">
          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{savedNotice}</span>
            </div>
          )}

          {/* Health Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <button
              type="button"
              onClick={() => setHealthFilter('good')}
              className="text-left p-3 rounded-xl bg-emerald-50 border border-emerald-200 hover:border-emerald-400 cursor-pointer"
            >
              <div className="font-bold text-emerald-800">ভালো সিগন্যাল (≥ -২৪ dBm)</div>
              <div className="text-xl font-black text-emerald-700 tabular-nums mt-0.5">
                {stats.good}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setHealthFilter('weak')}
              className="text-left p-3 rounded-xl bg-amber-50 border border-amber-200 hover:border-amber-400 cursor-pointer"
            >
              <div className="font-bold text-amber-800">দুর্বল (-২৪.১ ~ -২৭.৫)</div>
              <div className="text-xl font-black text-amber-700 tabular-nums mt-0.5">
                {stats.weak}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setHealthFilter('critical')}
              className="text-left p-3 rounded-xl bg-rose-50 border border-rose-200 hover:border-rose-400 cursor-pointer"
            >
              <div className="font-bold text-rose-800">ক্রিটিক্যাল / LOS (&lt; -২৭.৫)</div>
              <div className="text-xl font-black text-rose-700 tabular-nums mt-0.5">
                {stats.critical}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setHealthFilter('all')}
              className="text-left p-3 rounded-xl bg-blue-50 border border-blue-200 hover:border-blue-400 cursor-pointer"
            >
              <div className="font-bold text-[#0b3b8c]">মোট / অ-পরিমাপকৃত</div>
              <div className="text-xl font-black text-[#0b3b8c] tabular-nums mt-0.5">
                {stats.total}{' '}
                <span className="text-xs font-bold text-slate-500">({stats.unmeasured} বাকি)</span>
              </div>
            </button>
          </div>

          {/* Filter & Grouping Bar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-wrap items-center gap-2 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="নাম, PPPoE, TJ-Box কোড, OLT PON বা ONU MAC..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800"
            >
              <option value="ALL">সকল এলাকা</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <select
              value={healthFilter}
              onChange={(e) => setHealthFilter(e.target.value as 'all' | SignalTier)}
              className="px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800"
            >
              <option value="all">সকল সিগন্যাল</option>
              <option value="good">ভালো (Good)</option>
              <option value="weak">দুর্বল (Weak)</option>
              <option value="critical">ক্রিটিক্যাল / LOS</option>
              <option value="unmeasured">মাপা হয়নি</option>
            </select>

            <div className="flex rounded-xl border border-slate-200 overflow-hidden">
              {(
                [
                  { id: 'area', label: 'এলাকা/পাড়া' },
                  { id: 'tjbox', label: 'TJ-Box' },
                  { id: 'olt', label: 'OLT PON' },
                ] as { id: 'area' | 'tjbox' | 'olt'; label: string }[]
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroupBy(g.id)}
                  className={`px-3 py-2 font-bold cursor-pointer ${
                    groupBy === g.id ? 'bg-[#0b3b8c] text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grouped Tree List */}
          <div className="space-y-3">
            {groupedSections.map(([groupTitle, list]) => (
              <div
                key={groupTitle}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs font-black text-slate-900">
                  <span className="flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-[#0b3b8c]" />
                    <span>{groupTitle}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 tabular-nums">
                    {list.length} জন
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {list.map((c) => {
                    const isEditing = editingId === c.id;
                    return (
                      <div key={c.id} className="px-4 py-3 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-extrabold text-slate-900 flex flex-wrap items-center gap-2">
                              <span>
                                #{c.serial} · {c.clientName}
                              </span>
                              <span className="font-mono text-[11px] text-[#0b3b8c]">
                                {c.pppoeUsername || c.id}
                              </span>
                              {renderBadge(c.onuRxPower)}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap gap-x-3">
                              <span>TJ-Box: {c.tjBoxCode || c.boxNo || '-'}</span>
                              <span>OLT PON: {c.oltPort || '-'}</span>
                              <span>ONU MAC: {c.onuMac || '-'}</span>
                              {c.signalNote && <span className="text-amber-700">নোট: {c.signalNote}</span>}
                            </div>
                          </div>

                          {!isEditing && (
                            <button
                              type="button"
                              onClick={() => startEdit(c)}
                              className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0b3b8c] font-extrabold border border-blue-200 flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>সিগন্যাল / বক্স আপডেট</span>
                            </button>
                          )}
                        </div>

                        {isEditing && (
                          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-5 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                Rx Power (dBm, যেমন -19.5)
                              </label>
                              <input
                                type="number"
                                step="0.1"
                                value={draftRx}
                                onChange={(e) => setDraftRx(e.target.value)}
                                placeholder="-19.5"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white font-mono font-bold"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                TJ-Box / স্প্লিটার কোড
                              </label>
                              <input
                                type="text"
                                value={draftTjBox}
                                onChange={(e) => setDraftTjBox(e.target.value)}
                                placeholder="TJ-04 / Spl-8"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white font-bold"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                OLT PON পোর্ট
                              </label>
                              <input
                                type="text"
                                value={draftOlt}
                                onChange={(e) => setDraftOlt(e.target.value)}
                                placeholder="EPON 0/1:12"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white font-bold"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                ONU MAC
                              </label>
                              <input
                                type="text"
                                value={draftMac}
                                onChange={(e) => setDraftMac(e.target.value)}
                                placeholder="AA:BB:CC..."
                                className="w-full px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white font-mono"
                              />
                            </div>
                            <div className="flex items-end gap-1.5">
                              <input
                                type="text"
                                value={draftNote}
                                onChange={(e) => setDraftNote(e.target.value)}
                                placeholder="নোট..."
                                className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-blue-200 bg-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(c.id)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>সেভ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="px-2 py-1.5 rounded-lg bg-slate-200 text-slate-700 font-bold cursor-pointer shrink-0"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
