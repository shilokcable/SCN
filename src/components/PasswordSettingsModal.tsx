import React, { useState } from 'react';
import { PortalPasswords } from '../types/isp';
import { KeyRound, Save, X } from 'lucide-react';

interface PasswordSettingsModalProps {
  passwords: PortalPasswords;
  onSave: (updated: PortalPasswords) => void;
  onClose: () => void;
}

export const PasswordSettingsModal: React.FC<PasswordSettingsModalProps> = ({
  passwords,
  onSave,
  onClose,
}) => {
  const [form, setForm] = useState<PortalPasswords>({ ...passwords });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      admin: form.admin.trim() || 'admin123',
      collector_1: form.collector_1.trim() || '1234',
      collector_2: form.collector_2.trim() || '5678',
      technician: form.technician.trim() || 'tech123',
      clientDefault: form.clientDefault.trim() || 'client123',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-sm">
      <div className="bg-white border border-blue-200 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="bg-gradient-to-r from-[#0b3b8c] to-[#1354b8] text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-sm font-black">পোর্টাল পাসওয়ার্ড ম্যানেজমেন্ট</h2>
              <p className="text-[11px] text-sky-100">৪টি আলাদা পোর্টালের পাসওয়ার্ড পরিবর্তন করুন</p>
            </div>
          </div>
          <button onClick={onClose} className="text-sky-200 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-3.5 text-xs">
          <div>
            <label className="block font-bold text-[#092b6b] mb-1">Admin পাসওয়ার্ড</label>
            <input
              type="text"
              value={form.admin}
              onChange={(e) => setForm({ ...form, admin: e.target.value })}
              className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3.5 py-2 font-mono font-bold text-slate-900"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#092b6b] mb-1">Collector-1 PIN/Pass</label>
              <input
                type="text"
                value={form.collector_1}
                onChange={(e) => setForm({ ...form, collector_1: e.target.value })}
                className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3.5 py-2 font-mono font-bold text-slate-900"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#092b6b] mb-1">Collector-2 PIN/Pass</label>
              <input
                type="text"
                value={form.collector_2}
                onChange={(e) => setForm({ ...form, collector_2: e.target.value })}
                className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3.5 py-2 font-mono font-bold text-slate-900"
                required
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#092b6b] mb-1">Technician পাসওয়ার্ড</label>
            <input
              type="text"
              value={form.technician}
              onChange={(e) => setForm({ ...form, technician: e.target.value })}
              className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3.5 py-2 font-mono font-bold text-slate-900"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-[#092b6b] mb-1">Client ডিফল্ট পাসওয়ার্ড</label>
            <input
              type="text"
              value={form.clientDefault}
              onChange={(e) => setForm({ ...form, clientDefault: e.target.value })}
              className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3.5 py-2 font-mono font-bold text-slate-900"
              required
            />
            <span className="text-[10px] text-slate-500 mt-1 block">
              গ্রাহকরা এই ডিফল্ট পাসওয়ার্ড অথবা নিজের মোবাইল নম্বর দিয়েও লগইন করতে পারবেন।
            </span>
          </div>

          <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0b3b8c] hover:bg-blue-700 text-white font-bold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>সংরক্ষণ করুন</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
