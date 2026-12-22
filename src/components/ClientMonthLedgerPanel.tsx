import React, { useEffect, useMemo, useState } from 'react';
import {
  BusinessLine,
  Client,
  CollectionRecord,
  Collector,
} from '../types/isp';
import {
  AdminClientLedgerInput,
  MonthLedgerCellState,
  computeClientMonthLedgerPreview,
  getClientDiscountAmount,
} from '../utils/storage';
import {
  compareMonths,
  formatSerialToMonth,
  getDhakaDateStr,
  getNextMonthName,
  parseMonthToSerial,
  toBanglaDigits,
} from '../utils/months';
import {
  Calendar,
  CheckCircle2,
  Coins,
  PauseCircle,
  Power,
  RotateCcw,
  Save,
  UserCheck,
  Wallet,
} from 'lucide-react';

interface ClientMonthLedgerPanelProps {
  client: Client;
  businessLine: BusinessLine;
  currentMonth: string;
  collectors: Collector[];
  existingCollections?: CollectionRecord[];
  onApplyLedger: (
    input: Omit<AdminClientLedgerInput, 'clientId' | 'businessLine' | 'activeMonth'>
  ) => void;
  onResetCollection?: () => void;
  highlighted?: boolean;
}

const getDefaultStartMonth = (client: Client, activeMonth: string): string => {
  if (client.billingStartMonth && parseMonthToSerial(client.billingStartMonth) !== null) {
    return client.billingStartMonth;
  }
  const activeSerial = parseMonthToSerial(activeMonth);
  const jun2026 = 'জুন ২০২৬';
  const junSerial = parseMonthToSerial(jun2026);
  if (activeSerial !== null && junSerial !== null && activeSerial >= junSerial) {
    return jun2026;
  }
  return getNextMonthName(activeMonth, -5);
};

const buildInitialMonthStates = (
  client: Client,
  activeMonth: string,
  startMonth: string
): Record<string, MonthLedgerCellState> => {
  const states: Record<string, MonthLedgerCellState> = {};
  const activeSerial = parseMonthToSerial(activeMonth) ?? 2026 * 12 + 10;
  const startSerial = Math.min(parseMonthToSerial(startMonth) ?? activeSerial, activeSerial);
  const paidUntilSerial = client.paidUntilMonth ? parseMonthToSerial(client.paidUntilMonth) : null;
  const offSet = new Set(client.billingOffMonths || []);

  const netMonthly = Math.max(0, (client.monthlyFee || 0) - getClientDiscountAmount(client));
  const estPrevDueMonths =
    netMonthly > 0 ? Math.max(0, Math.round((client.previousDue || 0) / netMonthly)) : 0;

  for (let s = startSerial; s <= activeSerial; s++) {
    const label = formatSerialToMonth(s);
    if (offSet.has(label)) {
      states[label] = 'off';
    } else if (paidUntilSerial !== null && s <= paidUntilSerial) {
      states[label] = 'paid';
    } else if (s === activeSerial) {
      if (client.status !== 'active') {
        states[label] = 'off';
      } else if ((client.paidThisMonth || 0) >= netMonthly && netMonthly > 0 && (client.previousDue || 0) === 0) {
        states[label] = 'paid';
      } else {
        states[label] = 'on';
      }
    } else {
      states[label] = 'on';
    }
  }

  // If no explicit billingStartMonth/paidUntilMonth yet and previousDue only covers e.g. 1 month (Oct),
  // default earlier months before that as 'paid' so existing due matches cleanly.
  if (!client.billingStartMonth && !client.paidUntilMonth && !client.billingOffMonths?.length) {
    const pastMonthsCount = Math.max(0, activeSerial - startSerial);
    if (estPrevDueMonths < pastMonthsCount) {
      const paidCutoff = activeSerial - estPrevDueMonths - 1;
      for (let s = startSerial; s <= paidCutoff; s++) {
        states[formatSerialToMonth(s)] = 'paid';
      }
    }
  }

  return states;
};

export const ClientMonthLedgerPanel: React.FC<ClientMonthLedgerPanelProps> = ({
  client,
  businessLine,
  currentMonth,
  collectors,
  existingCollections = [],
  onApplyLedger,
  onResetCollection,
  highlighted = false,
}) => {
  const isDish = (client.businessLine || businessLine) === 'dish';
  const activeSerial = parseMonthToSerial(currentMonth) ?? 2026 * 12 + 10;

  const [startMonth, setStartMonth] = useState<string>(() =>
    getDefaultStartMonth(client, currentMonth)
  );
  const [monthStates, setMonthStates] = useState<Record<string, MonthLedgerCellState>>(() =>
    buildInitialMonthStates(client, currentMonth, getDefaultStartMonth(client, currentMonth))
  );
  const [paidUntilMonth, setPaidUntilMonth] = useState<string>(client.paidUntilMonth || '');
  const [collectorId, setCollectorId] = useState<string>(
    client.assignedCollectorId || collectors[0]?.id || 'C1'
  );
  const [updateAssignedCollector, setUpdateAssignedCollector] = useState<boolean>(true);
  const [paymentAmountStr, setPaymentAmountStr] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'bKash' | 'Nagad' | 'Bank'>('Cash');
  const [transactionId, setTransactionId] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(() => getDhakaDateStr());
  const [recordAsCurrentMonth, setRecordAsCurrentMonth] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string>('');
  const [confirmResetOpen, setConfirmResetOpen] = useState<boolean>(false);

  useEffect(() => {
    const nextStart = getDefaultStartMonth(client, currentMonth);
    setStartMonth(nextStart);
    setMonthStates(buildInitialMonthStates(client, currentMonth, nextStart));
    setPaidUntilMonth(client.paidUntilMonth || '');
    setCollectorId(client.assignedCollectorId || collectors[0]?.id || 'C1');
    setPaymentAmountStr('');
    setRecordAsCurrentMonth(true);
  }, [client.id, client.updatedAt, currentMonth]);

  const startMonthOptions = useMemo(() => {
    const opts: string[] = [];
    for (let offset = -12; offset <= 0; offset++) {
      opts.push(formatSerialToMonth(activeSerial + offset));
    }
    return opts;
  }, [activeSerial]);

  const paidUntilOptions = useMemo(() => {
    const startSerial = parseMonthToSerial(startMonth) ?? activeSerial - 5;
    const opts: { value: string; label: string }[] = [];
    for (let s = startSerial; s <= activeSerial + 12; s++) {
      const m = formatSerialToMonth(s);
      let hint = '';
      if (s === activeSerial) hint = ' (চলতি মাস)';
      else if (s > activeSerial) hint = ` (+${toBanglaDigits(s - activeSerial)} মাস অগ্রিম)`;
      opts.push({ value: m, label: `${m}${hint}` });
    }
    return opts;
  }, [startMonth, activeSerial]);

  const parsedPaymentAmount = Math.max(0, Math.round(Number(paymentAmountStr) || 0));

  const preview = useMemo(
    () =>
      computeClientMonthLedgerPreview(client, {
        activeMonth: currentMonth,
        startMonth,
        monthStates,
        paidUntilMonth,
        paymentAmount: parsedPaymentAmount,
        recordAsCurrentMonth,
      }),
    [client, currentMonth, startMonth, monthStates, paidUntilMonth, parsedPaymentAmount, recordAsCurrentMonth]
  );

  const selectedCollectorObj = collectors.find((c) => c.id === collectorId);
  const selectedCollectorName =
    collectorId === 'ADMIN'
      ? 'Admin (অফিস)'
      : selectedCollectorObj?.name || client.lastPaymentCollector || collectorId || 'Admin';

  const handleStartMonthChange = (nextStart: string) => {
    setStartMonth(nextStart);
    const nextStartSerial = parseMonthToSerial(nextStart) ?? activeSerial;
    const nextStates: Record<string, MonthLedgerCellState> = { ...monthStates };
    for (let s = nextStartSerial; s <= activeSerial; s++) {
      const m = formatSerialToMonth(s);
      if (!nextStates[m]) {
        nextStates[m] = 'on';
      }
    }
    setMonthStates(nextStates);
  };

  const handlePaidUntilChange = (nextPaidUntil: string) => {
    setPaidUntilMonth(nextPaidUntil);
    const pSerial = nextPaidUntil ? parseMonthToSerial(nextPaidUntil) : null;
    if (pSerial !== null) {
      const nextStates: Record<string, MonthLedgerCellState> = { ...monthStates };
      const sStart = parseMonthToSerial(startMonth) ?? activeSerial - 5;
      for (let s = sStart; s <= Math.max(activeSerial, pSerial); s++) {
        const m = formatSerialToMonth(s);
        if (s <= pSerial) {
          if (nextStates[m] !== 'off') nextStates[m] = 'paid';
        } else if (nextStates[m] === 'paid') {
          nextStates[m] = 'on';
        }
      }
      setMonthStates(nextStates);
    }
  };

  const handleCycleMonthCell = (monthLabel: string) => {
    const curEff = preview.effectiveStates[monthLabel] || 'on';
    const mSerial = parseMonthToSerial(monthLabel);
    const pSerial = paidUntilMonth ? parseMonthToSerial(paidUntilMonth) : null;
    const nextStates = { ...monthStates };

    if (curEff === 'on') {
      nextStates[monthLabel] = 'off';
    } else if (curEff === 'off') {
      nextStates[monthLabel] = 'paid';
    } else {
      // Currently 'paid'
      if (pSerial !== null && mSerial !== null && mSerial <= pSerial) {
        // Covered by paidUntilMonth -> cycle to 'off', or allow clearing paidUntil
        nextStates[monthLabel] = 'off';
      } else {
        nextStates[monthLabel] = 'on';
      }
    }
    setMonthStates(nextStates);
  };

  const shortMonthLabel = (m: string): string => {
    const parts = m.split(' ');
    if (parts.length >= 2) {
      return `${parts[0]} '${parts[1].slice(-2)}`;
    }
    return m;
  };

  const clientExistingReceipts = useMemo(
    () => existingCollections.filter((r) => r.clientId === client.id),
    [existingCollections, client.id]
  );

  const handleSaveLedger = () => {
    onApplyLedger({
      startMonth,
      monthStates: preview.effectiveStates,
      paidUntilMonth: paidUntilMonth.trim() || undefined,
      paymentAmount: parsedPaymentAmount,
      collectorId: collectorId || 'ADMIN',
      collectorName: selectedCollectorName,
      paymentMethod,
      transactionId: transactionId.trim() || undefined,
      recordAsCurrentMonth,
      paymentDate,
      notes: notes.trim() || undefined,
      assignedCollectorId: updateAssignedCollector && collectorId !== 'ADMIN' ? collectorId : undefined,
    });
    setPaymentAmountStr('');
    setTransactionId('');
    setNotes('');
    setSavedNotice(
      parsedPaymentAmount > 0
        ? `৳${parsedPaymentAmount} (${selectedCollectorName}) ও মাসভিত্তিক হিসাব সেভ হয়েছে!`
        : `মাসভিত্তিক হিসাব সেভ হয়েছে (মোট বকেয়া: ৳${preview.expectedRemainingDue})।`
    );
    setTimeout(() => setSavedNotice(''), 5000);
  };

  const isPaidUntilPast = Boolean(
    paidUntilMonth && (compareMonths(paidUntilMonth, currentMonth) ?? 0) < 0
  );

  return (
    <div
      className={`rounded-2xl border-2 p-4 space-y-4 transition-all ${
        highlighted
          ? 'border-amber-400 bg-gradient-to-br from-purple-50 via-white to-blue-50 shadow-md ring-2 ring-amber-300/60'
          : isDish
          ? 'border-purple-300 bg-gradient-to-br from-purple-50/90 via-white to-indigo-50/60'
          : 'border-blue-300 bg-gradient-to-br from-blue-50/80 via-white to-slate-50'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-purple-200/80">
        <div className="flex items-center gap-2">
          <span className="p-2 rounded-xl bg-[#4c1d95] text-amber-300 shrink-0">
            <Calendar className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-xs sm:text-sm font-black text-[#2e1065]">
              {isDish
                ? 'ডিশ মাসভিত্তিক হিসাব, কালেক্টর ও পেমেন্ট এন্ট্রি'
                : 'মাসভিত্তিক হিসাব, কালেক্টর ও পেমেন্ট এন্ট্রি'}
            </h3>
            <p className="text-[11px] text-slate-600">
              হাতে পেমেন্ট লিখে কোন মাস পর্যন্ত Paid এবং কোন কোন মাস OFF/চালু তা সহজেই সেট করুন
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {clientExistingReceipts.length > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-extrabold">
              মোট রশিদ: {toBanglaDigits(clientExistingReceipts.length)}টি
            </span>
          )}
          {onResetCollection &&
            ((client.paidThisMonth || 0) > 0 ||
              clientExistingReceipts.length > 0 ||
              Boolean(client.paidUntilMonth)) && (
              <button
                type="button"
                onClick={() => setConfirmResetOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-[11px] font-extrabold cursor-pointer transition"
                title="এই গ্রাহকের কালেকশন এন্ট্রি ও পেইড মেয়াদ রিসেট করুন"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>কালেকশন এন্ট্রি রিসেট</span>
              </button>
            )}
        </div>
      </div>

      {confirmResetOpen && onResetCollection && (
        <div className="p-3 rounded-xl bg-amber-50 border-2 border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="font-bold text-amber-950">
            {client.clientName}-এর বর্তমান কালেকশন এন্ট্রি ({toBanglaDigits(clientExistingReceipts.length)}টি রশিদ / জমা ৳{client.paidThisMonth || 0}) রিসেট করতে চান? রিসেট করলে আবার নতুনভাবে এন্ট্রি দেওয়া যাবে।
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(false)}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmResetOpen(false);
                onResetCollection();
                setSavedNotice('কালেকশন এন্ট্রি সফলভাবে রিসেট হয়েছে!');
                setTimeout(() => setSavedNotice(''), 4000);
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer"
            >
              হ্যাঁ, রিসেট করুন
            </button>
          </div>
        </div>
      )}

      {savedNotice && (
        <div className="p-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Row 1: Collector + Hand-typed Amount + Paid Until Month */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-extrabold text-slate-700 mb-1 flex items-center gap-1">
            <UserCheck className="w-3.5 h-3.5 text-blue-600" />
            <span>কালেক্টর সিলেক্ট করুন *</span>
          </label>
          <select
            value={collectorId}
            onChange={(e) => setCollectorId(e.target.value)}
            className="w-full min-h-[42px] bg-white border border-purple-200 focus:border-[#4c1d95] rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
          >
            {collectors.map((col) => (
              <option key={col.id} value={col.id}>
                {col.name} ({col.id})
              </option>
            ))}
            <option value="ADMIN">Admin (সরাসরি অফিস)</option>
          </select>
          {collectorId !== 'ADMIN' && (
            <label className="mt-1.5 inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={updateAssignedCollector}
                onChange={(e) => setUpdateAssignedCollector(e.target.checked)}
                className="accent-[#4c1d95] rounded"
              />
              <span>গ্রাহকের নির্ধারিত কালেক্টর হিসেবেও সেট করুন</span>
            </label>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-extrabold text-slate-700 mb-1 flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-emerald-600" />
            <span>জমা / পেমেন্ট টাকা (হাতে লিখুন ৳)</span>
          </label>
          <input
            type="number"
            min={0}
            inputMode="numeric"
            value={paymentAmountStr}
            onChange={(e) => setPaymentAmountStr(e.target.value)}
            placeholder="যেমন: 500 বা 200 (না থাকলে 0)"
            className="w-full min-h-[42px] bg-white border-2 border-emerald-300 focus:border-emerald-600 rounded-xl px-3 py-2 text-sm font-black text-emerald-800 tabular-nums focus:outline-none"
          />
          {isDish && (
            <div className="mt-1 flex flex-wrap gap-1">
              {[200, 400, 500].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setPaymentAmountStr(String(amt))}
                  className="px-2 py-0.5 rounded bg-purple-100 hover:bg-purple-200 text-purple-900 text-[10px] font-extrabold cursor-pointer"
                >
                  ৳{amt}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-extrabold text-slate-700 mb-1 flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5 text-purple-700" />
            <span>কোন মাস পর্যন্ত Paid হলো? *</span>
          </label>
          <select
            value={paidUntilMonth}
            onChange={(e) => handlePaidUntilChange(e.target.value)}
            className="w-full min-h-[42px] bg-white border-2 border-purple-300 focus:border-[#4c1d95] rounded-xl px-3 py-2 text-xs font-extrabold text-purple-950 focus:outline-none"
          >
            <option value="">নির্ধারিত নয় (শুধু নিচের মাস দেখে হিসাব)</option>
            {paidUntilOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {paidUntilMonth && (
            <button
              type="button"
              onClick={() => handlePaidUntilChange('')}
              className="mt-1 text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
            >
              পেইড মাস ক্লিয়ার করুন
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Payment method, date, and Opening vs Current Month toggle (shown when payment > 0) */}
      {parsedPaymentAmount > 0 && (
        <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">পেমেন্ট মাধ্যম</label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as 'Cash' | 'bKash' | 'Nagad' | 'Bank')
                }
                className="w-full min-h-[38px] bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900"
              >
                <option value="Cash">নগদ (Cash)</option>
                <option value="bKash">bKash</option>
                <option value="Nagad">Nagad</option>
                <option value="Bank">Bank</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">তারিখ</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full min-h-[38px] bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">মন্তব্য / নোট (ঐচ্ছিক)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="যেমন: জুন-আগস্ট ৩ মাসের ৳৫০০ জমা"
                className="w-full min-h-[38px] bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-extrabold text-emerald-950">এই ৳{parsedPaymentAmount} কোথায় যোগ হবে?</span>
            <button
              type="button"
              onClick={() => setRecordAsCurrentMonth(true)}
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                recordAsCurrentMonth
                  ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              চলতি মাস ({currentMonth}) কালেকশনে যোগ করুন ✓
            </button>
            <button
              type="button"
              onClick={() => setRecordAsCurrentMonth(false)}
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                !recordAsCurrentMonth
                  ? 'bg-[#4c1d95] text-white border-[#4c1d95] shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              শুধু পুরনো হিসাব (কালেকশন ক্যাশে যোগ হবে না)
            </button>
          </div>
          {recordAsCurrentMonth ? (
            <p className="text-[10px] font-semibold text-emerald-800 bg-white border border-emerald-200 rounded-lg px-2.5 py-1">
              ✓ এই ৳{parsedPaymentAmount} নির্বাচিত কালেক্টর ({selectedCollectorName})-এর {currentMonth} মাসের মোট কালেকশন অ্যামাউন্টে যোগ হবে।
              {isPaidUntilPast ? ` (${paidUntilMonth} পর্যন্ত Paid মেয়াদ সেভ থাকবে)` : ''}
            </p>
          ) : (
            <p className="text-[10px] font-semibold text-purple-900 bg-purple-50 border border-purple-200 rounded-lg px-2.5 py-1">
              নোট: এটি শুধু গ্রাহকের স্টেটমেন্টে পুরনো পেমেন্ট হিসেবে থাকবে — {currentMonth}-এর কালেকশন ক্যাশে যোগ হবে না।
            </p>
          )}
        </div>
      )}

      {/* Row 3: Month-by-Month Interactive Grid */}
      <div className="p-3 rounded-xl bg-white border border-purple-200 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-extrabold text-[#2e1065]">
              হিসাব শুরুর মাস:
            </label>
            <select
              value={startMonth}
              onChange={(e) => handleStartMonthChange(e.target.value)}
              className="bg-[#f8fbff] border border-purple-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900"
            >
              {startMonthOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <span className="text-[10px] font-bold text-slate-500">
            যেকোনো মাসে ক্লিক করে <span className="text-rose-700">ON (বকেয়া)</span> ↔{' '}
            <span className="text-slate-700">OFF (বন্ধ)</span> ↔{' '}
            <span className="text-emerald-700">Paid</span> সেট করুন
          </span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {preview.orderedMonths.map((m) => {
            const eff = preview.effectiveStates[m] || 'on';
            const isCurrent = m === currentMonth;
            const styleMap: Record<MonthLedgerCellState, string> = {
              paid: 'bg-emerald-50 border-emerald-400 text-emerald-900 hover:bg-emerald-100',
              on: 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100',
              off: 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200',
            };
            const labelMap: Record<MonthLedgerCellState, string> = {
              paid: 'Paid ✓',
              on: `ON ৳${preview.netMonthly}`,
              off: 'OFF (৳0)',
            };
            return (
              <button
                key={m}
                type="button"
                onClick={() => handleCycleMonthCell(m)}
                className={`p-2 rounded-xl border-2 text-center cursor-pointer transition-all ${styleMap[eff]} ${
                  isCurrent ? 'ring-2 ring-blue-500/40' : ''
                }`}
              >
                <div className="text-[11px] font-black truncate">
                  {shortMonthLabel(m)}
                  {isCurrent ? ' *' : ''}
                </div>
                <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-[10px] font-extrabold">
                  {eff === 'paid' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                  {eff === 'on' && <Power className="w-3 h-3 text-rose-600" />}
                  {eff === 'off' && <PauseCircle className="w-3 h-3 text-slate-500" />}
                  <span>{labelMap[eff]}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Preview Summary + Direct Save Button */}
      <div className="p-3 rounded-xl bg-[#1e1b4b] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] tabular-nums flex-1">
          <div>
            <span className="text-indigo-200 block text-[10px]">
              পূর্বের বকেয়া ({toBanglaDigits(preview.pastUnpaidOnMonths.length)} মাস)
            </span>
            <strong className="text-sm font-black text-amber-300">
              ৳{preview.pastUnpaidDue}
            </strong>
          </div>
          <div>
            <span className="text-indigo-200 block text-[10px]">চলতি ({shortMonthLabel(currentMonth)})</span>
            <strong className="text-sm font-black text-white">
              {preview.currentMonthState === 'off'
                ? 'OFF (৳0)'
                : preview.currentMonthState === 'paid'
                ? 'Paid'
                : `৳${preview.currentMonthBillPreview}`}
            </strong>
          </div>
          <div>
            <span className="text-indigo-200 block text-[10px]">OFF মাস</span>
            <strong className="text-xs font-bold text-sky-200 truncate block">
              {preview.offMonths.length > 0
                ? preview.offMonths.map(shortMonthLabel).join(', ')
                : 'নেই'}
            </strong>
          </div>
          <div>
            <span className="text-indigo-200 block text-[10px]">চূড়ান্ত মোট বকেয়া</span>
            <strong
              className={`text-sm font-black ${
                preview.expectedRemainingDue > 0 ? 'text-rose-300' : 'text-emerald-300'
              }`}
            >
              {preview.expectedRemainingDue > 0 ? `৳${preview.expectedRemainingDue}` : 'Paid (৳0)'}
            </strong>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSaveLedger}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1e1b4b] font-black text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer shrink-0 transition"
        >
          <Save className="w-4 h-4" />
          <span>
            {parsedPaymentAmount > 0 ? 'পেমেন্ট ও হিসাব সেভ করুন' : 'এই হিসাব সেভ করুন'}
          </span>
        </button>
      </div>
    </div>
  );
};
