import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Landmark,
  Download,
  Upload,
  Printer,
  DatabaseBackup,
  CheckCircle2,
  AlertTriangle,
  Wallet,
  Calendar,
} from 'lucide-react';
import {
  AppSyncState,
  BusinessLine,
  CollectionRecord,
  CollectorSettlement,
  ExpenseRecord,
  MonthlySnapshot,
} from '../types/isp';
import {
  applyRemoteStateSnapshot,
  exportFullStateSnapshot,
  getLastBackupAt,
  setLastBackupAt,
} from '../utils/storage';
import { mergeAppSyncStates } from '../utils/stateMerge';

interface DailyClosingBackupModalProps {
  businessLine: BusinessLine;
  collections: CollectionRecord[];
  monthlySnapshots: MonthlySnapshot[];
  expenses: ExpenseRecord[];
  settlements: CollectorSettlement[];
  initialTab?: 'closing' | 'backup';
  onStateRestored: () => void;
  onClose: () => void;
}

function getTodayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function toYmd(isoOrDate: string): string {
  if (!isoOrDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate.trim())) return isoOrDate.trim();
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const DailyClosingBackupModal: React.FC<DailyClosingBackupModalProps> = ({
  businessLine,
  collections,
  monthlySnapshots,
  expenses,
  settlements,
  initialTab = 'closing',
  onStateRestored,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'closing' | 'backup'>(initialTab);
  const [selectedDate, setSelectedDate] = useState<string>(getTodayYmd());
  const [lastBackup, setLastBackup] = useState<string>(() => getLastBackupAt());
  const [pendingRestoreState, setPendingRestoreState] = useState<Partial<AppSyncState> | null>(
    null
  );
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [backupMessage, setBackupMessage] = useState<string>('');
  const [backupError, setBackupError] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allCollections = useMemo(() => {
    const map = new Map<string, CollectionRecord>();
    collections.forEach((c) => {
      if (c && c.id) map.set(c.id, c);
    });
    monthlySnapshots.forEach((s) => {
      (s.collections || []).forEach((c) => {
        if (c && c.id && !map.has(c.id)) map.set(c.id, c);
      });
    });
    return Array.from(map.values());
  }, [collections, monthlySnapshots]);

  const dailyData = useMemo(() => {
    const dayCollections = allCollections.filter((c) => toYmd(c.date) === selectedDate);
    const dayExpenses = expenses.filter((e) => toYmd(e.date) === selectedDate);
    const daySettlements = settlements.filter((s) => toYmd(s.date) === selectedDate);

    let cash = 0;
    let bkash = 0;
    let nagad = 0;
    let bank = 0;
    const byCollector = new Map<string, { name: string; count: number; total: number }>();

    dayCollections.forEach((r) => {
      const amt = Number(r.amount) || 0;
      if (r.method === 'Cash') cash += amt;
      else if (r.method === 'bKash') bkash += amt;
      else if (r.method === 'Nagad') nagad += amt;
      else bank += amt;

      const cName = r.collectorName || 'Admin';
      const prev = byCollector.get(cName) || { name: cName, count: 0, total: 0 };
      prev.count += 1;
      prev.total += amt;
      byCollector.set(cName, prev);
    });

    const totalCollected = cash + bkash + nagad + bank;
    const totalExpense = dayExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const netCashInHand = cash - totalExpense;
    const netTotalBalance = totalCollected - totalExpense;
    const verifiedSettlementTotal = daySettlements
      .filter((s) => s.status === 'verified')
      .reduce((s, x) => s + (Number(x.amount) || 0), 0);

    return {
      dayCollections,
      dayExpenses,
      daySettlements,
      cash,
      bkash,
      nagad,
      bank,
      totalCollected,
      totalExpense,
      netCashInHand,
      netTotalBalance,
      verifiedSettlementTotal,
      collectors: Array.from(byCollector.values()).sort((a, b) => b.total - a.total),
    };
  }, [allCollections, expenses, settlements, selectedDate]);

  const handleExportClosingCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows: string[] = [
      ['Type', 'Time/Category', 'ID/Title', 'Person/Collector', 'Method', 'Amount']
        .map(esc)
        .join(','),
    ];
    dailyData.dayCollections.forEach((c) => {
      rows.push(
        ['Collection', c.date, c.id, `${c.clientName} (${c.collectorName})`, c.method, c.amount]
          .map(esc)
          .join(',')
      );
    });
    dailyData.dayExpenses.forEach((e) => {
      rows.push(['Expense', e.category, e.title, e.addedBy, 'Cash', -e.amount].map(esc).join(','));
    });
    const csv = '\uFEFF' + rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SCN_Daily_Closing_${businessLine}_${selectedDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBackupJson = () => {
    const nowIso = new Date().toISOString();
    setLastBackupAt(nowIso);
    setLastBackup(nowIso);
    const snapshot = exportFullStateSnapshot();
    const json = JSON.stringify(snapshot, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SCN_Full_Backup_${getTodayYmd()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupError('');
    setBackupMessage('সম্পূর্ণ সিস্টেম ব্যাকআপ JSON ফাইল ডাউনলোড হয়েছে!');
    onStateRestored();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError('');
    setBackupMessage('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '')) as Partial<AppSyncState>;
        if (!parsed || typeof parsed !== 'object' || (!parsed.wifi && !parsed.dish)) {
          setBackupError('এটি সঠিক SCN ব্যাকআপ JSON ফাইল নয়।');
          setPendingRestoreState(null);
          return;
        }
        setPendingRestoreState(parsed);
      } catch {
        setBackupError('JSON ফাইলটি পড়া যায়নি বা ফরম্যাট ত্রুটিপূর্ণ।');
        setPendingRestoreState(null);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = () => {
    if (!pendingRestoreState) return;
    if (restoreMode === 'merge') {
      const merged = mergeAppSyncStates(exportFullStateSnapshot(), pendingRestoreState);
      applyRemoteStateSnapshot(merged);
    } else {
      applyRemoteStateSnapshot(pendingRestoreState);
    }
    setPendingRestoreState(null);
    setBackupError('');
    setBackupMessage(
      restoreMode === 'merge'
        ? 'ব্যাকআপের সাথে বর্তমান ডাটা সফলভাবে মার্জ ও রিস্টোর হয়েছে!'
        : 'ব্যাকআপ ফাইল থেকে সম্পূর্ণ ডাটা রিস্টোর হয়েছে!'
    );
    onStateRestored();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden print-container">
        {/* Header */}
        <div className="no-print bg-gradient-to-r from-[#061838] via-[#0b3b8c] to-[#0f52ba] text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
              <Landmark className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold">
                দৈনিক ক্যাশ/ব্যাংক ক্লোজিং ও পূর্ণ ব্যাকআপ
              </h2>
              <p className="text-xs text-blue-100">
                প্রতিদিনের ক্যাশ/বিকাশ/নগদ/ব্যাংক হিসাব মিলানো এবং এক ক্লিকে JSON ব্যাকআপ ও রিস্টোর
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

        {/* Sub-tabs */}
        <div className="no-print bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('closing')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'closing'
                  ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>দৈনিক ক্যাশ ক্লোজিং</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('backup')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'backup'
                  ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              <DatabaseBackup className="w-4 h-4" />
              <span>JSON ব্যাকআপ ও রিস্টোর</span>
            </button>
          </div>

          {activeTab === 'closing' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                <Calendar className="w-3.5 h-3.5 text-[#0b3b8c]" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="font-bold text-slate-800 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-extrabold text-slate-800 flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>প্রিন্ট</span>
              </button>
              <button
                type="button"
                onClick={handleExportClosingCsv}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 bg-white">
          {activeTab === 'closing' ? (
            <>
              <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-black uppercase text-[#0b3b8c]">
                    SCN · DAILY CASH & BANK CLOSING REPORT ({businessLine.toUpperCase()})
                  </div>
                  <div className="text-lg font-black text-slate-900">
                    তারিখ: {selectedDate}
                  </div>
                </div>
                <div className="text-right text-xs">
                  <div className="text-slate-500 font-bold">মোট লেনদেন</div>
                  <div className="font-black text-[#0b3b8c] tabular-nums">
                    {dailyData.dayCollections.length} টি রিসিপ্ট
                  </div>
                </div>
              </div>

              {/* Channel Breakdown KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="font-bold text-emerald-800">নগদ (Cash)</div>
                  <div className="text-lg font-black text-emerald-700 tabular-nums">
                    ৳{dailyData.cash.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-pink-50 border border-pink-200">
                  <div className="font-bold text-pink-800">bKash</div>
                  <div className="text-lg font-black text-pink-700 tabular-nums">
                    ৳{dailyData.bkash.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-orange-50 border border-orange-200">
                  <div className="font-bold text-orange-800">Nagad</div>
                  <div className="text-lg font-black text-orange-700 tabular-nums">
                    ৳{dailyData.nagad.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                  <div className="font-bold text-indigo-800">Bank</div>
                  <div className="text-lg font-black text-indigo-700 tabular-nums">
                    ৳{dailyData.bank.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="font-bold text-rose-800">দৈনিক খরচ (-)</div>
                  <div className="text-lg font-black text-rose-700 tabular-nums">
                    ৳{dailyData.totalExpense.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0b3b8c] text-white">
                  <div className="font-bold text-blue-100">নেট হাতে ক্যাশ</div>
                  <div className="text-lg font-black tabular-nums">
                    ৳{dailyData.netCashInHand.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-blue-200 tabular-nums">
                    মোট নেট: ৳{dailyData.netTotalBalance.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Collector-wise Closing */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-black text-slate-900">
                    কালেক্টর-ভিত্তিক আজকের আদায় ও হ্যান্ডওভার
                  </h3>
                  <span className="text-xs font-bold text-emerald-700 tabular-nums">
                    ভেরিফায়েড সেটেলমেন্ট: ৳{dailyData.verifiedSettlementTotal.toLocaleString()}
                  </span>
                </div>
                {dailyData.collectors.length === 0 ? (
                  <p className="text-xs text-slate-500 font-bold py-2">
                    এই তারিখে কোনো কালেকশন এন্ট্রি নেই।
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {dailyData.collectors.map((col) => (
                      <div
                        key={col.name}
                        className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-extrabold text-slate-900">{col.name}</div>
                          <div className="text-[11px] text-slate-500">{col.count}টি রিসিপ্ট</div>
                        </div>
                        <div className="text-base font-black text-[#0b3b8c] tabular-nums">
                          ৳{col.total.toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Expenses Table on Selected Date */}
              {dailyData.dayExpenses.length > 0 && (
                <div className="border border-rose-200 rounded-2xl overflow-hidden">
                  <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs font-black text-rose-900">
                    এই দিনের খরচের বিবরণ ({dailyData.dayExpenses.length}টি)
                  </div>
                  <div className="divide-y divide-rose-100 text-xs">
                    {dailyData.dayExpenses.map((exp) => (
                      <div key={exp.id} className="px-4 py-2 flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-900">{exp.title}</span>{' '}
                          <span className="text-slate-500">({exp.category})</span>
                        </div>
                        <span className="font-black text-rose-700 tabular-nums">
                          -৳{exp.amount.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {backupMessage && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{backupMessage}</span>
                </div>
              )}
              {backupError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-extrabold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{backupError}</span>
                </div>
              )}

              {/* Export Card */}
              <div className="border border-blue-200 bg-blue-50/50 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-black text-[#092b6b]">
                    সম্পূর্ণ সিস্টেম JSON ব্যাকআপ ডাউনলোড
                  </h3>
                  <p className="text-xs text-slate-600">
                    সকল WiFi ও Dish গ্রাহক, কালেকশন, খরচ, ইনভেন্টরি, অভিযোগ ও সেটিংস একটি নিরাপদ JSON ফাইলে সংরক্ষণ করুন।
                  </p>
                  <p className="text-[11px] font-bold text-[#0b3b8c]">
                    সর্বশেষ ব্যাকআপ:{' '}
                    {lastBackup
                      ? new Date(lastBackup).toLocaleString('bn-BD')
                      : 'এখনো নেওয়া হয়নি'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadBackupJson}
                  className="px-4 py-2.5 rounded-xl bg-[#0b3b8c] hover:bg-[#092b6b] text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>ফুল ব্যাকআপ ডাউনলোড (.json)</span>
                </button>
              </div>

              {/* Restore Card */}
              <div className="border border-slate-200 bg-slate-50 rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">
                      ব্যাকআপ ফাইল থেকে ডাটা রিস্টোর (Restore)
                    </h3>
                    <p className="text-xs text-slate-600">
                      আগের সংরক্ষিত `.json` ব্যাকআপ ফাইল আপলোড করে মার্জ অথবা সম্পূর্ণ রিপ্লেস করুন।
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-extrabold flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-[#0b3b8c]" />
                    <span>ব্যাকআপ ফাইল বেছে নিন</span>
                  </button>
                </div>

                {pendingRestoreState && (
                  <div className="bg-white border border-amber-300 rounded-xl p-4 space-y-3 text-xs">
                    <div className="font-extrabold text-amber-900 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span>
                        ফাইল লোড হয়েছে: WiFi ({pendingRestoreState.wifi?.clients?.length || 0} জন), Dish (
                        {pendingRestoreState.dish?.clients?.length || 0} জন)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                        <input
                          type="radio"
                          name="restoreMode"
                          checked={restoreMode === 'merge'}
                          onChange={() => setRestoreMode('merge')}
                        />
                        <span>নিরাপদ মার্জ (বর্তমান ডাটার সাথে যুক্ত/আপডেট হবে)</span>
                      </label>
                      <label className="flex items-center gap-1.5 font-bold text-rose-700 cursor-pointer">
                        <input
                          type="radio"
                          name="restoreMode"
                          checked={restoreMode === 'replace'}
                          onChange={() => setRestoreMode('replace')}
                        />
                        <span>সম্পূর্ণ রিপ্লেস (ব্যাকআপ দিয়ে ওভাররাইট)</span>
                      </label>
                    </div>
                    <div className="flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setPendingRestoreState(null)}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 font-bold cursor-pointer"
                      >
                        বাতিল
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmRestore}
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                      >
                        নিশ্চিত রিস্টোর করুন
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
