import React, { useState } from 'react';
import { NoticeTarget, PortalNotice } from '../types/isp';
import { Megaphone, Plus, Trash2, X, CheckCircle2, PauseCircle } from 'lucide-react';

interface NoticeManagerModalProps {
  notices: PortalNotice[];
  onCreateNotice: (data: { title: string; message: string; target: NoticeTarget }) => void;
  onToggleNotice: (notice: PortalNotice) => void;
  onDeleteNotice: (noticeId: string) => void;
  onClose: () => void;
}

const TARGET_OPTIONS: { value: NoticeTarget; label: string }[] = [
  { value: 'all', label: 'মূল পোর্টাল ও সকল ইউজার (All)' },
  { value: 'collector', label: 'শুধুমাত্র বিল কালেক্টর' },
  { value: 'client', label: 'শুধুমাত্র গ্রাহক পোর্টাল' },
  { value: 'wifi', label: 'WiFi হিসাব' },
  { value: 'dish', label: 'Dish হিসাব' },
];

export const NoticeManagerModal: React.FC<NoticeManagerModalProps> = ({
  notices,
  onCreateNotice,
  onToggleNotice,
  onDeleteNotice,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState<NoticeTarget>('all');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    onCreateNotice({ title: title.trim(), message: message.trim(), target });
    setTitle('');
    setMessage('');
    setTarget('all');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-blue-200 overflow-hidden max-h-[92vh] flex flex-col">
        <div className="bg-gradient-to-r from-[#082d6f] to-[#1354b8] px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400 text-[#092b6b] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black">মূল পোর্টাল নোটিশ বোর্ড ম্যানেজার</h2>
              <p className="text-[11px] text-sky-200">
                এখান থেকে নোটিশ দিলে মূল লগইন পোর্টাল ও সবার ফোনে সাথে সাথে দেখাবে
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
          <form onSubmit={handleSubmit} className="bg-[#f8fbff] border border-blue-200 rounded-2xl p-4 space-y-3 text-xs">
            <div className="font-black text-[#092b6b] text-sm">নতুন নোটিশ প্রকাশ করুন</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">নোটিশ শিরোনাম *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="যেমন: ১ তারিখের মধ্যে বিল পরিশোধের অনুরোধ"
                  className="w-full min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-600"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">কোথায় দেখাবে?</label>
                <select
                  value={target}
                  onChange={(e) => setTarget(e.target.value as NoticeTarget)}
                  className="w-full min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-semibold focus:outline-none focus:border-blue-600"
                >
                  {TARGET_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">নোটিশের বিস্তারিত *</label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="সকল গ্রাহক ও কালেক্টরদের উদ্দেশ্যে বিস্তারিত লিখুন..."
                className="w-full bg-white border border-slate-300 rounded-xl p-3 text-slate-900 focus:outline-none focus:border-blue-600"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#0b3b8c] hover:bg-blue-800 text-white font-black text-xs shadow cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>নোটিশ প্রকাশ করুন</span>
            </button>
          </form>

          <div className="space-y-2.5">
            <div className="text-xs font-black text-[#092b6b]">
              প্রকাশিত নোটিশ সমূহ ({notices.length})
            </div>

            {notices.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
                এখনো কোনো নোটিশ যোগ করা হয়নি।
              </div>
            ) : (
              notices.map((n) => (
                <div
                  key={n.id}
                  className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
                    n.isActive
                      ? 'bg-amber-50/70 border-amber-300'
                      : 'bg-slate-50 border-slate-200 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-black text-slate-900 text-sm">{n.title}</div>
                      <div className="text-[10px] text-slate-500">
                        {TARGET_OPTIONS.find((t) => t.value === n.target)?.label || n.target} ·{' '}
                        {new Date(n.createdAt).toLocaleDateString('en-GB')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleNotice({ ...n, isActive: !n.isActive })}
                        className={`min-h-[34px] px-2.5 py-1 rounded-xl font-bold flex items-center gap-1 cursor-pointer ${
                          n.isActive
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {n.isActive ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>সচল</span>
                          </>
                        ) : (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>বন্ধ</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteNotice(n.id)}
                        className="min-h-[34px] px-2.5 py-1 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ডিলিট</span>
                      </button>
                    </div>
                  </div>
                  <p className="text-slate-700 whitespace-pre-line">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
