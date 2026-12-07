import React, { useMemo, useState } from 'react';
import { BusinessLine, Client } from '../types/isp';
import { getClientDiscountAmount } from '../utils/storage';
import {
  X,
  Search,
  Percent,
  CheckCircle2,
  Trash2,
  Tag,
  Wifi,
  Tv,
  AlertCircle,
} from 'lucide-react';

interface DiscountManagerModalProps {
  businessLine: BusinessLine;
  clients: Client[];
  onSaveDiscount: (clientId: string, discountAmount: number, discountNote?: string) => void;
  onClose: () => void;
}

const QUICK_DISCOUNT_AMOUNTS = [50, 100, 150, 200, 300];

export const DiscountManagerModal: React.FC<DiscountManagerModalProps> = ({
  businessLine,
  clients,
  onSaveDiscount,
  onClose,
}) => {
  const isDish = businessLine === 'dish';
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'all' | 'discounted'>('all');
  const [selectedClientId, setSelectedClientId] = useState<string>(
    clients.find((c) => getClientDiscountAmount(c) > 0)?.id || clients[0]?.id || ''
  );
  const [discountInput, setDiscountInput] = useState<string>(() => {
    const first =
      clients.find((c) => getClientDiscountAmount(c) > 0) || clients[0];
    return first ? String(getClientDiscountAmount(first) || '') : '';
  });
  const [noteInput, setNoteInput] = useState<string>(() => {
    const first =
      clients.find((c) => getClientDiscountAmount(c) > 0) || clients[0];
    return first?.discountNote || '';
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const discountedClients = useMemo(
    () => clients.filter((c) => getClientDiscountAmount(c) > 0),
    [clients]
  );

  const totalMonthlyDiscount = useMemo(
    () => discountedClients.reduce((sum, c) => sum + getClientDiscountAmount(c), 0),
    [discountedClients]
  );

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  const filteredClients = useMemo(() => {
    const base = viewMode === 'discounted' ? discountedClients : clients;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (c) =>
        c.clientName.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.pppoeUsername.toLowerCase().includes(q) ||
        c.mobile.includes(q) ||
        c.area.toLowerCase().includes(q)
    );
  }, [clients, discountedClients, viewMode, searchQuery]);

  const handleSelectClient = (client: Client) => {
    setSelectedClientId(client.id);
    const existing = getClientDiscountAmount(client);
    setDiscountInput(existing > 0 ? String(existing) : '');
    setNoteInput(client.discountNote || '');
    setErrorMsg('');
    setSavedMsg('');
  };

  const handleApplyDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    const raw = Number(discountInput);
    if (isNaN(raw) || raw < 0) {
      setErrorMsg('সঠিক ডিসকাউন্ট টাকার পরিমাণ লিখুন।');
      return;
    }
    if (raw > selectedClient.monthlyFee) {
      setErrorMsg(
        `ডিসকাউন্ট মূল প্যাকেজ ফি (৳${selectedClient.monthlyFee})-এর বেশি হতে পারবে না।`
      );
      return;
    }
    const cleanDiscount = Math.round(raw);
    const netBill = Math.max(0, (selectedClient.monthlyFee || 0) - cleanDiscount);
    setErrorMsg('');
    onSaveDiscount(selectedClient.id, cleanDiscount, noteInput.trim() || undefined);
    setSavedMsg(
      cleanDiscount > 0
        ? `${selectedClient.clientName}-এর ডিসকাউন্ট -৳${cleanDiscount} (নেট বিল: ৳${netBill}) স্থায়ীভাবে সেভ ও সব পোর্টালে আপডেট হয়েছে!`
        : `${selectedClient.clientName}-এর ডিসকাউন্ট মুছে ফেলা হয়েছে এবং সব পোর্টালে আপডেট হয়েছে!`
    );
  };

  const handleDeleteDiscount = (client: Client) => {
    setErrorMsg('');
    onSaveDiscount(client.id, 0, undefined);
    setSavedMsg(`${client.clientName}-এর ডিসকাউন্ট মুছে ফেলা হয়েছে এবং সব পোর্টালে আপডেট হয়েছে!`);
    if (selectedClient?.id === client.id) {
      setDiscountInput('');
      setNoteInput('');
    }
  };

  const previewDiscount = selectedClient
    ? Math.max(0, Math.min(Number(discountInput) || 0, selectedClient.monthlyFee || 0))
    : 0;
  const previewNetFee = selectedClient
    ? Math.max(0, (selectedClient.monthlyFee || 0) - previewDiscount)
    : 0;

  return (
    <div className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white w-full sm:max-w-4xl rounded-t-3xl sm:rounded-3xl border border-blue-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div
          className={`px-5 py-4 text-white flex items-center justify-between shrink-0 ${
            isDish
              ? 'bg-gradient-to-r from-[#3b0764] to-[#6d28d9]'
              : 'bg-gradient-to-r from-[#092b6b] to-[#1354b8]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-[#092b6b] flex items-center justify-center shrink-0">
              <Percent className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black flex items-center gap-2">
                <span>মাসিক ডিসকাউন্ট ম্যানেজমেন্ট (Admin Only)</span>
                <span className="px-2 py-0.5 rounded-md bg-white/20 text-[10px] font-bold inline-flex items-center gap-1">
                  {isDish ? <Tv className="w-3 h-3" /> : <Wifi className="w-3 h-3" />}
                  {isDish ? 'Dish' : 'WiFi'}
                </span>
              </h2>
              <p className="text-[11px] text-sky-100 truncate">
                ডিসকাউন্ট সেট করলে প্রতি মাসেই চলবে — শুধুমাত্র অ্যাডমিন পরিবর্তন বা ডিলিট করতে পারবেন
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

        {/* Summary Bar */}
        <div className="px-5 py-3 bg-[#eff6ff] border-b border-blue-200 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 tabular-nums">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold text-[#092b6b]">
              ডিসকাউন্ট পাচ্ছেন:{' '}
              <strong className="text-emerald-700">{discountedClients.length} জন গ্রাহক</strong>
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-bold text-[#092b6b]">
              মোট মাসিক ছাড়:{' '}
              <strong className="text-rose-600">৳{totalMonthlyDiscount.toLocaleString('en-IN')} / মাস</strong>
            </span>
          </div>

          <div className="flex items-center bg-white p-1 rounded-xl border border-blue-200 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`min-h-[32px] px-3 rounded-lg cursor-pointer transition ${
                viewMode === 'all' ? 'bg-[#0b3b8c] text-white' : 'text-slate-600'
              }`}
            >
              সব গ্রাহক ({clients.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('discounted')}
              className={`min-h-[32px] px-3 rounded-lg cursor-pointer transition ${
                viewMode === 'discounted' ? 'bg-emerald-600 text-white' : 'text-slate-600'
              }`}
            >
              ডিসকাউন্ট চালু ({discountedClients.length})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Client Picker */}
          <div className="lg:col-span-6 space-y-3 flex flex-col">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="নাম, আইডি, IP/PPPoE বা এলাকা দিয়ে খুঁজুন..."
                className="w-full min-h-[42px] bg-[#f8fbff] border border-blue-200 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {filteredClients.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
                  {viewMode === 'discounted'
                    ? 'এখনো কোনো গ্রাহকের মাসিক ডিসকাউন্ট চালু নেই।'
                    : 'কোনো গ্রাহক পাওয়া যায়নি।'}
                </div>
              ) : (
                filteredClients.map((c) => {
                  const disc = getClientDiscountAmount(c);
                  const netFee = Math.max(0, c.monthlyFee - disc);
                  const isSel = selectedClient?.id === c.id;
                  return (
                    <div
                      key={c.id}
                      onClick={() => handleSelectClient(c)}
                      className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between gap-2 ${
                        isSel
                          ? 'bg-blue-50 border-blue-600 ring-2 ring-blue-200'
                          : 'bg-white border-slate-200 hover:border-blue-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-xs text-slate-900 truncate flex items-center gap-1.5">
                          <span>{c.clientName}</span>
                          {disc > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black shrink-0">
                              -৳{disc} ছাড়
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-[#0d47a1] font-bold truncate">
                          {c.id} · {c.pppoeUsername}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {c.area} · প্যাকেজ: {c.packageSpeed}
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums flex items-center gap-2">
                        <div>
                          {disc > 0 ? (
                            <>
                              <div className="text-[10px] line-through text-slate-400">
                                ৳{c.monthlyFee}
                              </div>
                              <div className="text-xs font-black text-emerald-700">৳{netFee}</div>
                            </>
                          ) : (
                            <div className="text-xs font-black text-slate-800">৳{c.monthlyFee}</div>
                          )}
                        </div>
                        {disc > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteDiscount(c);
                            }}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                            title="ডিসকাউন্ট ডিলিট করুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Discount Editor */}
          <div className="lg:col-span-6">
            {selectedClient ? (
              <form
                onSubmit={handleApplyDiscount}
                className="p-4 rounded-2xl bg-[#f8fbff] border border-blue-200 space-y-4 text-xs"
              >
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-blue-200">
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase text-[#0d47a1]">
                      নির্বাচিত গ্রাহক
                    </span>
                    <h3 className="text-base font-black text-[#092b6b] truncate">
                      {selectedClient.clientName}
                    </h3>
                    <div className="text-[11px] font-mono text-slate-600">
                      {selectedClient.id} · {selectedClient.pppoeUsername} · {selectedClient.area}
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-[10px] text-slate-500">প্যাকেজ মূল্য</div>
                    <div className="text-base font-black text-[#092b6b]">
                      ৳{selectedClient.monthlyFee}
                    </div>
                  </div>
                </div>

                {savedMsg && (
                  <div className="p-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-950 font-bold flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{savedMsg}</span>
                  </div>
                )}

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-bold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div>
                  <label className="block font-extrabold text-[#092b6b] mb-1.5">
                    প্রতি মাসে ডিসকাউন্টের পরিমাণ (৳) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-black">
                      ৳
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={selectedClient.monthlyFee}
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      placeholder="যেমন: 200 বা 100"
                      className="w-full min-h-[46px] bg-white border border-blue-300 rounded-xl pl-8 pr-4 py-2 text-base font-black text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="text-[10px] font-bold text-slate-500">দ্রুত নির্বাচন:</span>
                    {QUICK_DISCOUNT_AMOUNTS.filter((amt) => amt <= selectedClient.monthlyFee).map(
                      (amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setDiscountInput(String(amt))}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer transition ${
                            Number(discountInput) === amt
                              ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                          }`}
                        >
                          -৳{amt}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Live Calculation Preview */}
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5 tabular-nums">
                  <div className="flex items-center justify-between text-slate-700 font-bold">
                    <span>মূল প্যাকেজ ({selectedClient.packageSpeed}):</span>
                    <span>৳{selectedClient.monthlyFee}</span>
                  </div>
                  <div className="flex items-center justify-between text-rose-700 font-bold">
                    <span>মাসিক ডিসকাউন্ট:</span>
                    <span>-৳{previewDiscount}</span>
                  </div>
                  <div className="pt-1.5 border-t border-emerald-200 flex items-center justify-between text-sm font-black text-emerald-800">
                    <span>কালেক্টর ও ক্লায়েন্ট পোর্টালে প্রদেয় বিল:</span>
                    <span>৳{previewNetFee} / মাস</span>
                  </div>
                  <p className="text-[10px] text-emerald-900 font-semibold pt-1">
                    কালেক্টর ৳{previewNetFee} জমা নিলে কোনো বকেয়া (Due) দেখাবে না এবং প্রতি মাসে এই ছাড় অটো চলতে থাকবে।
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    ডিসকাউন্টের কারণ / নোট (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="যেমন: অ্যাডমিন বিশেষ ছাড় / মাসিক কনসেশন"
                    className="w-full min-h-[42px] bg-white border border-blue-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0b3b8c] to-[#1d6ef2] hover:brightness-110 text-white font-black text-xs shadow cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {getClientDiscountAmount(selectedClient) > 0
                        ? 'ডিসকাউন্ট আপডেট করুন'
                        : 'ডিসকাউন্ট চালু করুন'}
                    </span>
                  </button>

                  {getClientDiscountAmount(selectedClient) > 0 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDiscount(selectedClient)}
                      className="min-h-[44px] flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-xs cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>ডিলিট করুন</span>
                    </button>
                  )}
                </div>

                <div className="text-[10px] text-slate-500 flex items-center gap-1.5 pt-1">
                  <Tag className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>
                    পরিবর্তন বা ডিলিট করতে চাইলে যেকোনো সময় অ্যাডমিন প্যানেল থেকে এডিট করতে পারবেন।
                  </span>
                </div>
              </form>
            ) : (
              <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
                ডিসকাউন্ট সেট করতে বাম পাশ থেকে একজন গ্রাহক নির্বাচন করুন।
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
