import React, { useState } from 'react';
import { Client } from '../types/isp';
import {
  getClientDiscountAmount,
  getClientTotalDue,
  getEffectiveMonthlyBill,
  getEffectiveMonthlyBillForMonth,
} from '../utils/storage';
import { X, Save, CheckCircle2, Coins } from 'lucide-react';

interface QuickDueEditModalProps {
  client: Client;
  currentMonth: string;
  onSave: (updatedClient: Client) => void;
  onClose: () => void;
}

export const QuickDueEditModal: React.FC<QuickDueEditModalProps> = ({
  client,
  currentMonth,
  onSave,
  onClose,
}) => {
  const disc = getClientDiscountAmount(client);
  const netMonthly = getEffectiveMonthlyBill(client);
  const effectiveMonthly = getEffectiveMonthlyBillForMonth(client, currentMonth);

  const [previousDue, setPreviousDue] = useState<number>(Math.max(0, client.previousDue || 0));
  const [paidThisMonth, setPaidThisMonth] = useState<number>(Math.max(0, client.paidThisMonth || 0));
  const [advanceBalance, setAdvanceBalance] = useState<number>(Math.max(0, client.advanceBalance || 0));
  const [totalDueInput, setTotalDueInput] = useState<number>(() =>
    getClientTotalDue(client, currentMonth)
  );

  const recomputeTotal = (prev: number, paid: number, adv: number) => {
    const owed = Math.max(0, prev) + effectiveMonthly;
    const credits = Math.max(0, paid) + Math.max(0, adv);
    return Math.max(0, owed - credits);
  };

  const handlePreviousDueChange = (val: number) => {
    const clean = Math.max(0, Math.round(val || 0));
    setPreviousDue(clean);
    setTotalDueInput(recomputeTotal(clean, paidThisMonth, advanceBalance));
  };

  const handlePaidChange = (val: number) => {
    const clean = Math.max(0, Math.round(val || 0));
    setPaidThisMonth(clean);
    setTotalDueInput(recomputeTotal(previousDue, clean, advanceBalance));
  };

  const handleTotalDueDirectChange = (val: number) => {
    const targetDue = Math.max(0, Math.round(val || 0));
    setTotalDueInput(targetDue);
    const neededOwed = targetDue + paidThisMonth;
    if (neededOwed >= effectiveMonthly) {
      setPreviousDue(neededOwed - effectiveMonthly);
      setAdvanceBalance(0);
    } else {
      setPreviousDue(0);
      setAdvanceBalance(effectiveMonthly - neededOwed);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...client,
      previousDue: Math.max(0, Math.round(previousDue || 0)),
      paidThisMonth: Math.max(0, Math.round(paidThisMonth || 0)),
      advanceBalance: Math.max(0, Math.round(advanceBalance || 0)),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 backdrop-blur-sm">
      <div className="bg-white border border-blue-200 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="bg-gradient-to-r from-[#0b3b8c] to-[#1354b8] text-white px-5 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 rounded-xl bg-white/15 text-amber-300 shrink-0">
              <Coins className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold truncate">গ্রাহকের বকেয়া (Due) এডিট</h2>
              <p className="text-[11px] text-sky-100 truncate">
                {client.clientName} ({client.id}) · {currentMonth}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-sky-200 hover:text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {/* Monthly Fee Info Strip */}
          <div className="p-3 rounded-2xl bg-[#f8fbff] border border-blue-200 flex items-center justify-between tabular-nums">
            <div>
              <div className="text-[10px] font-bold text-slate-500">চলতি মাসের নেট বিল</div>
              <div className="text-sm font-black text-[#092b6b]">
                ৳{effectiveMonthly}
                {disc > 0 && (
                  <span className="ml-1.5 text-[10px] text-emerald-700 font-bold">(-৳{disc} ছাড়)</span>
                )}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold text-slate-500">স্ট্যাটাস</div>
              <span
                className={`inline-block px-2 py-0.5 rounded text-[10px] font-black text-white ${
                  client.status === 'active' ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              >
                {client.status === 'active' ? 'ON' : 'OFF'}
              </span>
            </div>
          </div>

          {/* Direct Total Due Edit */}
          <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="font-extrabold text-rose-950">
                মোট বকেয়া সরাসরি লিখুন (Total Due ৳)
              </label>
              <button
                type="button"
                onClick={() => handleTotalDueDirectChange(0)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black cursor-pointer"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>৳0 (Paid) করুন</span>
              </button>
            </div>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={totalDueInput}
              onChange={(e) => handleTotalDueDirectChange(Number(e.target.value))}
              className="w-full min-h-[46px] bg-white border-2 border-rose-300 focus:border-[#0b3b8c] rounded-xl px-3.5 py-2 text-lg font-black text-rose-700 tabular-nums focus:outline-none"
            />
            <p className="text-[11px] text-rose-900/80">
              এখানে সরাসরি মোট বকেয়া লিখলে পূর্বের বকেয়া/অগ্রিম ব্যালেন্স স্বয়ংক্রিয়ভাবে সমন্বয় হবে।
            </p>
          </div>

          {/* Detailed breakdown fields */}
          <div className="grid grid-cols-2 gap-3 tabular-nums">
            <div>
              <label className="block font-bold text-slate-700 mb-1">পূর্বের বকেয়া (Prev Due ৳)</label>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={previousDue}
                onChange={(e) => handlePreviousDueChange(Number(e.target.value))}
                className="w-full min-h-[42px] bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 font-black text-amber-700 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">চলতি মাসে জমা (Paid ৳)</label>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={paidThisMonth}
                onChange={(e) => handlePaidChange(Number(e.target.value))}
                className="w-full min-h-[42px] bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 font-black text-emerald-700 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="min-h-[42px] flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0b3b8c] hover:bg-blue-800 text-white font-black shadow cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>বকেয়া সেভ করুন</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
