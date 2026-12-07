import React, { useState } from 'react';
import { Client } from '../types/isp';
import { X, Ban, CheckCircle2 } from 'lucide-react';

export const DISH_OFF_REASON_PRESETS = [
  'টিভি নষ্ট',
  'সাময়িক বন্ধ',
  'স্থায়ীভাবে লাইন ক্লোজ',
  'বকেয়া কারণে লাইন কাটা',
] as const;

interface DishOffReasonModalProps {
  client: Client;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

export const DishOffReasonModal: React.FC<DishOffReasonModalProps> = ({
  client,
  onConfirm,
  onCancel,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<string>(
    client.inactiveReason || DISH_OFF_REASON_PRESETS[0]
  );
  const [customReason, setCustomReason] = useState<string>(
    client.inactiveReason &&
      !DISH_OFF_REASON_PRESETS.includes(
        client.inactiveReason as (typeof DISH_OFF_REASON_PRESETS)[number]
      )
      ? client.inactiveReason
      : ''
  );

  const finalReason = customReason.trim() || selectedPreset;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(finalReason || 'সাময়িক বন্ধ');
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-rose-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="bg-gradient-to-r from-[#881337] to-[#be123c] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Ban className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black truncate">
                ডিশ লাইন বন্ধের কারণ লিখুন
              </h2>
              <p className="text-[11px] text-rose-100 truncate">
                {client.clientName} ({client.id} · কার্ড {client.pppoeUsername})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <label className="block font-extrabold text-slate-800 mb-2">
              কেন লাইন OFF করা হচ্ছে? (যেকোনো একটি বেছে নিন):
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DISH_OFF_REASON_PRESETS.map((preset) => {
                const isSelected = !customReason.trim() && selectedPreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(preset);
                      setCustomReason('');
                    }}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-left font-bold flex items-center justify-between gap-2 transition cursor-pointer ${
                      isSelected
                        ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                        : 'bg-rose-50/50 text-slate-800 border-rose-200 hover:border-rose-400'
                    }`}
                  >
                    <span>{preset}</span>
                    {isSelected && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              অথবা নিজস্ব নোট লিখুন (ঐচ্ছিক):
            </label>
            <input
              type="text"
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="যেমন: বাড়ি খালি করেছে / টিভি মেরামতে..."
              className="w-full min-h-[42px] bg-[#fff5f6] border border-rose-200 rounded-xl px-3.5 py-2 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
            সংরক্ষিত হবে: <strong className="text-rose-700">{finalReason}</strong>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black shadow cursor-pointer flex items-center gap-1.5"
            >
              <Ban className="w-4 h-4" />
              <span>লাইন OFF করুন</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
