import React, { useState } from 'react';
import { BusinessLine, Client } from '../types/isp';
import { MapPin, Plus, Trash2, X, CheckCircle2 } from 'lucide-react';

interface AreaManagerModalProps {
  businessLine: BusinessLine;
  areas: string[];
  clients: Client[];
  onAddArea: (areaName: string) => void;
  onDeleteArea: (areaName: string) => void;
  onClose: () => void;
}

export const AreaManagerModal: React.FC<AreaManagerModalProps> = ({
  businessLine,
  areas,
  clients,
  onAddArea,
  onDeleteArea,
  onClose,
}) => {
  const [newAreaName, setNewAreaName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newAreaName.trim();
    if (!trimmed) {
      setErrorMsg('অনুগ্রহ করে এলাকার নাম লিখুন।');
      return;
    }
    if (areas.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      setErrorMsg('এই এলাকার নামটি ইতিমধ্যে সেভ করা আছে।');
      return;
    }
    onAddArea(trimmed);
    setNewAreaName('');
    setErrorMsg('');
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-blue-200 shadow-2xl overflow-hidden pb-safe">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3 sm:hidden" />

        <div className="bg-gradient-to-r from-[#0b3b8c] to-[#1354b8] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/15 text-amber-300">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black">এলাকা / জোন ম্যানেজ করুন (Client Areas)</h3>
              <p className="text-[11px] text-sky-100">
                {businessLine === 'dish' ? 'Dish লাইন' : 'WiFi ইন্টারনেট'} • নতুন গ্রাহক যোগ করার সময় রেডিও বাটন হিসেবে দেখাবে
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          {/* Add New Area Form */}
          <form onSubmit={handleAdd} className="space-y-2">
            <label className="block font-extrabold text-[#092b6b]">নতুন এলাকা যোগ করুন</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newAreaName}
                onChange={(e) => {
                  setNewAreaName(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="যেমন: উত্তর শিলক, রাঙ্গুনিয়া সদর, মাস্টার পাড়া..."
                className="flex-1 min-h-[46px] bg-[#f8fbff] border border-blue-200 rounded-xl px-3.5 py-2 text-sm sm:text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                className="min-h-[46px] px-4 rounded-xl bg-[#0b3b8c] hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 shadow cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>যোগ করুন</span>
              </button>
            </div>
            {errorMsg && <p className="text-rose-600 font-bold text-[11px]">{errorMsg}</p>}
          </form>

          {/* Saved Areas List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between font-extrabold text-slate-700">
              <span>সংরক্ষিত এলাকাসমূহ ({areas.length} টি)</span>
              <span className="text-[11px] text-slate-500 font-normal">গ্রাহক সংখ্যা সহ</span>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/50">
              {areas.map((area) => {
                const count = clients.filter((c) => c.area === area).length;
                return (
                  <div
                    key={area}
                    className="flex items-center justify-between px-3.5 py-2.5 bg-white hover:bg-blue-50/40"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-bold text-slate-900 truncate">{area}</span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0d47a1] text-[10px] font-black tabular-nums">
                        {count} জন
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteArea(area)}
                      disabled={count > 0}
                      title={
                        count > 0
                          ? `এই এলাকায় ${count} জন গ্রাহক থাকায় মুছা যাবে না — আগে গ্রাহকের এলাকা পরিবর্তন করুন`
                          : 'এলাকাটি স্থায়ীভাবে মুছে ফেলুন'
                      }
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold cursor-pointer"
          >
            সম্পন্ন
          </button>
        </div>
      </div>
    </div>
  );
};
