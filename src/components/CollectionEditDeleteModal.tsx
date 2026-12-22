import React, { useState } from 'react';
import { BusinessLine, CollectionRecord, Collector } from '../types/isp';
import { getMonthOptionsAround } from '../utils/months';
import {
  X,
  Save,
  Trash2,
  Edit3,
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
} from 'lucide-react';

interface CollectionEditDeleteModalProps {
  receipt: CollectionRecord;
  businessLine: BusinessLine;
  collectors?: Collector[];
  onSaveEdit: (data: {
    receiptId: string;
    newAmount: number;
    method: 'Cash' | 'bKash' | 'Nagad' | 'Bank';
    transactionId?: string;
    paidUntilMonth?: string;
    settleRemainingDue?: boolean;
    notes?: string;
    collectorId?: string;
    collectorName?: string;
  }) => void;
  onDelete: (receiptId: string) => void;
  onClose: () => void;
}

export const CollectionEditDeleteModal: React.FC<CollectionEditDeleteModalProps> = ({
  receipt,
  businessLine,
  collectors = [],
  onSaveEdit,
  onDelete,
  onClose,
}) => {
  const [amountInput, setAmountInput] = useState<string>(String(receipt.amount));
  const [method, setMethod] = useState<'Cash' | 'bKash' | 'Nagad' | 'Bank'>(receipt.method);
  const [collectorId, setCollectorId] = useState<string>(receipt.collectorId || '');
  const [trxId, setTrxId] = useState<string>(receipt.transactionId || '');
  const [paidUntilMonth, setPaidUntilMonth] = useState<string>(
    receipt.paidUntilMonth || receipt.month
  );
  const [settleRemainingDue, setSettleRemainingDue] = useState<boolean>(
    Boolean(receipt.settledWithDiscount)
  );
  const [notes, setNotes] = useState<string>(receipt.notes || '');
  const [confirmDeleteStep, setConfirmDeleteStep] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isDish = (receipt.businessLine || businessLine) === 'dish';
  const monthOptions = getMonthOptionsAround(receipt.month, 6, 12);
  const numericAmount = Number(amountInput) || 0;
  const totalAtPayment = receipt.previousDueAtPayment ?? receipt.amount;
  const showDishPaidUntil =
    isDish && (numericAmount > 200 || Boolean(receipt.paidUntilMonth) || totalAtPayment >= 500);
  const previewRemainingDue = settleRemainingDue
    ? 0
    : Math.max(0, totalAtPayment - numericAmount);

  const selectedCollectorObj = collectors.find(
    (c) => c.id.trim().toUpperCase() === collectorId.trim().toUpperCase()
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isNaN(numericAmount) || numericAmount <= 0) {
      setErrorMsg('সঠিক টাকার পরিমাণ দিন (ন্যূনতম ১ টাকা)।');
      return;
    }
    setErrorMsg('');
    onSaveEdit({
      receiptId: receipt.id,
      newAmount: numericAmount,
      method,
      transactionId: method !== 'Cash' ? trxId.trim() : '',
      paidUntilMonth: showDishPaidUntil ? paidUntilMonth : undefined,
      settleRemainingDue: showDishPaidUntil ? settleRemainingDue : false,
      notes: notes.trim(),
      collectorId: selectedCollectorObj?.id || collectorId.trim() || receipt.collectorId,
      collectorName: selectedCollectorObj?.name || (collectorId === receipt.collectorId ? receipt.collectorName : undefined),
    });
    onClose();
  };

  const handleConfirmDelete = () => {
    onDelete(receipt.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-blue-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#092b6b] to-[#1354b8] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400 text-[#092b6b] flex items-center justify-center shrink-0">
              <Edit3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black truncate">
                ভুল এন্ট্রি এডিট / ডিলিট করুন
              </h2>
              <div className="text-[11px] text-sky-200 font-mono truncate">
                {receipt.id} · {receipt.clientName} ({receipt.clientId})
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto text-xs">
          {/* Receipt Summary */}
          <div className="p-3.5 rounded-2xl bg-[#eff6ff] border border-blue-200 grid grid-cols-2 gap-2.5 tabular-nums">
            <div>
              <span className="text-[10px] text-slate-500 block">গ্রাহক ও PPPoE</span>
              <span className="font-extrabold text-[#092b6b] block truncate">
                {receipt.clientName}
              </span>
              <span className="text-[10px] font-mono text-[#0d47a1]">{receipt.pppoeUsername}</span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-500 block">বিলের মাস ও কালেক্টর</span>
              <span className="font-bold text-slate-900 block">{receipt.month}</span>
              <span className="text-[10px] text-slate-600">{receipt.collectorName}</span>
            </div>
            <div className="pt-2 border-t border-blue-200">
              <span className="text-[10px] text-slate-500 block">মোট প্রদেয় ছিল</span>
              <span className="font-black text-slate-900">৳{totalAtPayment}</span>
            </div>
            <div className="pt-2 border-t border-blue-200 text-right">
              <span className="text-[10px] text-slate-500 block">বর্তমান এন্ট্রি</span>
              <span className="font-black text-emerald-700">
                ৳{receipt.amount} ({receipt.method})
              </span>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-bold">
              {errorMsg}
            </div>
          )}

          {/* Edit Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  সঠিক টাকার পরিমাণ (৳) *
                </label>
                <input
                  type="number"
                  min={1}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full min-h-[44px] bg-[#f8fbff] border border-blue-300 rounded-xl px-3.5 py-2 text-base font-black text-slate-900 focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">পেমেন্ট মাধ্যম</label>
                <select
                  value={method}
                  onChange={(e) =>
                    setMethod(e.target.value as 'Cash' | 'bKash' | 'Nagad' | 'Bank')
                  }
                  className="w-full min-h-[44px] bg-[#f8fbff] border border-blue-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                >
                  <option value="Cash">ক্যাশ নগদ (Cash)</option>
                  <option value="bKash">বিকাশ (bKash)</option>
                  <option value="Nagad">নগদ (Nagad)</option>
                  <option value="Bank">ব্যাংক (Bank)</option>
                </select>
              </div>
            </div>

            {collectors.length > 0 && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  কালেক্টর পরিবর্তন করুন
                </label>
                <select
                  value={collectorId}
                  onChange={(e) => setCollectorId(e.target.value)}
                  className="w-full min-h-[44px] bg-[#f8fbff] border border-blue-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                >
                  {collectors.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name} ({col.id})
                    </option>
                  ))}
                  {!collectors.some(
                    (col) => col.id.trim().toUpperCase() === collectorId.trim().toUpperCase()
                  ) &&
                    collectorId && (
                      <option value={collectorId}>
                        {receipt.collectorName || collectorId} ({collectorId})
                      </option>
                    )}
                </select>
              </div>
            )}

            {method !== 'Cash' && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">ট্রানজেকশন আইডি (TrxID)</label>
                <input
                  type="text"
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder="যেমন: BK9X87214"
                  className="w-full min-h-[42px] bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>
            )}

            {showDishPaidUntil && (
              <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 space-y-2.5">
                <div className="flex items-center gap-1.5 font-extrabold text-purple-950">
                  <CalendarCheck className="w-4 h-4 text-purple-700" />
                  <span>কোন মাস পর্যন্ত পেইড?</span>
                </div>
                <select
                  value={paidUntilMonth}
                  onChange={(e) => setPaidUntilMonth(e.target.value)}
                  className="w-full min-h-[40px] bg-white border border-purple-300 rounded-xl px-3 py-1.5 text-xs font-bold text-purple-950"
                >
                  {monthOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {totalAtPayment > numericAmount && (
                  <label className="flex items-center gap-2 text-[11px] font-bold text-purple-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settleRemainingDue}
                      onChange={(e) => setSettleRemainingDue(e.target.checked)}
                      className="w-4 h-4 accent-purple-700"
                    />
                    <span>ফুল সেটেলড করুন (বাকি ৳{totalAtPayment - numericAmount} মওকুফ)</span>
                  </label>
                )}
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-1">সংশোধন নোট / মন্তব্য</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="যেমন: টাকার অংক সংশোধন করা হয়েছে"
                className="w-full min-h-[42px] bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>

            {/* Live Preview */}
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs font-bold tabular-nums">
              <span className="text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>সংশোধনের পর অবশিষ্ট বকেয়া:</span>
              </span>
              <span
                className={`font-black ${
                  previewRemainingDue === 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                ৳{previewRemainingDue}
              </span>
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#0b3b8c] to-[#1d6ef2] hover:brightness-110 text-white font-black text-xs shadow cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>পরিবর্তন সেভ / আপডেট করুন</span>
            </button>
          </form>

          {/* Delete Wrong Entry Section */}
          <div className="pt-3 border-t border-slate-200">
            {!confirmDeleteStep ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteStep(true)}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-extrabold text-xs cursor-pointer transition"
              >
                <Trash2 className="w-4 h-4" />
                <span>ভুল এন্ট্রিটি সম্পূর্ণ ডিলিট করুন (Delete Entry)</span>
              </button>
            ) : (
              <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-300 space-y-2.5">
                <div className="flex items-start gap-2 text-rose-900 font-bold">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>
                    আপনি কি নিশ্চিতভাবে <strong>{receipt.clientName}</strong>-এর{' '}
                    <strong>৳{receipt.amount}</strong> এন্ট্রি ({receipt.id}) ডিলিট করতে চান?
                    ডিলিট করলে এই মাসের বিল আবার নেওয়ার সুযোগ খুলে যাবে।
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteStep(false)}
                    className="min-h-[40px] px-3 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                  >
                    না, থাকুক
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    className="min-h-[40px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>হ্যাঁ, ডিলিট করুন</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
