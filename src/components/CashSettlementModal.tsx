import React, { useMemo, useState } from 'react';
import {
  BusinessLine,
  Collector,
  CollectorSettlement,
  CollectionRecord,
} from '../types/isp';
import {
  Banknote,
  CheckCircle2,
  Clock,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';

interface CashSettlementModalProps {
  businessLine: BusinessLine;
  currentMonth: string;
  collectors: Collector[];
  collections: CollectionRecord[];
  settlements: CollectorSettlement[];
  onCreateSettlement: (data: {
    month: string;
    date: string;
    collectorId: string;
    collectorName: string;
    amount: number;
    notes?: string;
  }) => void;
  onVerifySettlement: (settlementId: string) => void;
  onDeleteSettlement: (settlementId: string) => void;
  onClose: () => void;
}

export const CashSettlementModal: React.FC<CashSettlementModalProps> = ({
  businessLine,
  currentMonth,
  collectors,
  collections,
  settlements,
  onCreateSettlement,
  onVerifySettlement,
  onDeleteSettlement,
  onClose,
}) => {
  const [selectedCollectorId, setSelectedCollectorId] = useState<string>(
    collectors[0]?.id || 'C1'
  );
  const [amount, setAmount] = useState<string>('');
  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState<string>('');

  const isDish = businessLine === 'dish';

  const collectorBalances = useMemo(() => {
    const monthCols = collections.filter((c) => c.month === currentMonth);
    const monthSets = settlements.filter((s) => s.month === currentMonth);

    return collectors.map((col) => {
      const myCols = monthCols.filter((c) => c.collectorId === col.id);
      const totalCollected = myCols.reduce((s, c) => s + c.amount, 0);
      const cashCollected = myCols
        .filter((c) => c.method === 'Cash')
        .reduce((s, c) => s + c.amount, 0);
      const digitalCollected = totalCollected - cashCollected;

      const mySets = monthSets.filter((s) => s.collectorId === col.id);
      const verifiedHandover = mySets
        .filter((s) => s.status === 'verified')
        .reduce((s, item) => s + item.amount, 0);
      const pendingHandover = mySets
        .filter((s) => s.status === 'pending')
        .reduce((s, item) => s + item.amount, 0);

      const cashInHand = Math.max(0, cashCollected - verifiedHandover);

      return {
        collector: col,
        totalCollected,
        cashCollected,
        digitalCollected,
        verifiedHandover,
        pendingHandover,
        cashInHand,
      };
    });
  }, [collectors, collections, settlements, currentMonth]);

  const monthSettlementLogs = useMemo(
    () => settlements.filter((s) => s.month === currentMonth),
    [settlements, currentMonth]
  );

  const totalCashInHand = collectorBalances.reduce((s, b) => s + b.cashInHand, 0);
  const totalVerified = collectorBalances.reduce((s, b) => s + b.verifiedHandover, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.round(Number(amount) || 0);
    if (num <= 0) return;
    const col = collectors.find((c) => c.id === selectedCollectorId) || collectors[0];
    if (!col) return;
    onCreateSettlement({
      month: currentMonth,
      date,
      collectorId: col.id,
      collectorName: col.name,
      amount: num,
      notes: notes.trim() || undefined,
    });
    setAmount('');
    setNotes('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/75 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
        <div
          className={`px-5 py-4 text-white flex items-center justify-between ${
            isDish ? 'bg-[#2d1054]' : 'bg-[#0f2347]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Banknote className="w-5 h-5 text-emerald-300" />
            <div>
              <h2 className="text-sm sm:text-base font-bold">
                কালেক্টর দৈনিক ক্যাশ হ্যান্ডওভার ({isDish ? 'Dish' : 'WiFi'} · {currentMonth})
              </h2>
              <p className="text-xs text-slate-300">
                কালেক্টরের হাতে থাকা নগদ টাকা ও অ্যাডমিনের নিকট ক্যাশ জমা হিসাব
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500 font-medium">মোট ক্যাশ আদায় (এই মাস)</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                ৳
                {collectorBalances
                  .reduce((s, b) => s + b.cashCollected, 0)
                  .toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-xs text-emerald-800 font-medium">অ্যাডমিনের নিকট জমা (Verified)</div>
              <div className="text-lg font-bold text-emerald-700 mt-0.5">
                ৳{totalVerified.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-xs text-amber-800 font-medium">কালেক্টরদের হাতে বাকি (Cash in Hand)</div>
              <div className="text-lg font-bold text-amber-700 mt-0.5">
                ৳{totalCashInHand.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          {/* Per-Collector Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {collectorBalances.map((b) => (
              <div
                key={b.collector.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5 tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {b.collector.name}{' '}
                      <span className="text-xs font-mono text-slate-400">({b.collector.id})</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      মোট আদায়: ৳{b.totalCollected.toLocaleString('en-IN')} (Cash ৳{b.cashCollected.toLocaleString('en-IN')} · Digital ৳{b.digitalCollected.toLocaleString('en-IN')})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCollectorId(b.collector.id);
                      if (b.cashInHand > 0) setAmount(String(b.cashInHand));
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    হ্যান্ডওভার এন্ট্রি
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs text-center">
                  <div>
                    <div className="text-[11px] text-slate-500">হাতে আছে</div>
                    <div className="font-bold text-amber-700">৳{b.cashInHand.toLocaleString('en-IN')}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">জমা দিয়েছেন</div>
                    <div className="font-bold text-emerald-700">
                      ৳{b.verifiedHandover.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">অনুমোদনের অপেক্ষায়</div>
                    <div className="font-bold text-blue-700">
                      ৳{b.pendingHandover.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Record Verified Handover Form */}
          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
          >
            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">কালেক্টর</label>
              <select
                value={selectedCollectorId}
                onChange={(e) => setSelectedCollectorId(e.target.value)}
                className="w-full min-h-[40px] bg-white border border-slate-300 rounded-lg px-2.5 font-semibold text-slate-900"
              >
                {collectors.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.name} ({col.id})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">টাকা (৳) *</label>
              <input
                type="number"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="৳0"
                className="w-full min-h-[40px] bg-white border border-slate-300 rounded-lg px-3 font-bold tabular-nums text-slate-900"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">তারিখ</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[40px] bg-white border border-slate-300 rounded-lg px-2 text-slate-900"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">নোট (ঐচ্ছিক)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="যেমন: বিকালের ক্যাশ জমা"
                className="w-full min-h-[40px] bg-white border border-slate-300 rounded-lg px-3 text-slate-900"
              />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <button
                type="submit"
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                + ক্যাশ জমা নিন
              </button>
            </div>
          </form>

          {/* Handover Log */}
          <div>
            <h3 className="text-xs font-bold text-slate-700 mb-2">
              হ্যান্ডওভার ও সেটেলমেন্ট ইতিহাস ({monthSettlementLogs.length})
            </h3>
            {monthSettlementLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                এই মাসে এখনো কোনো ক্যাশ হ্যান্ডওভার এন্ট্রি করা হয়নি।
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {monthSettlementLogs.map((s) => (
                  <div
                    key={s.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs bg-white"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">
                        {s.collectorName} ({s.collectorId}) ·{' '}
                        <span className="font-mono text-slate-500">{s.id}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        তারিখ: {s.date}
                        {s.notes ? ` · ${s.notes}` : ''}
                        {s.verifiedBy ? ` · Verified: ${s.verifiedBy}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-sm font-bold text-slate-900">
                        ৳{s.amount.toLocaleString('en-IN')}
                      </span>
                      {s.status === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onVerifySettlement(s.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Verify করুন</span>
                        </button>
                      )}
                      {s.status === 'pending' && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-700">
                          <Clock className="w-3 h-3" /> Pending
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteSettlement(s.id)}
                        className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="ডিলিট করুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
