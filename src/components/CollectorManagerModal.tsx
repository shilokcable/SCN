import React, { useState } from 'react';
import { Collector } from '../types/isp';
import { Users, Plus, Edit3, Save, Trash2, X, KeyRound, Phone, MapPin, Check } from 'lucide-react';

interface CollectorManagerModalProps {
  collectors: Collector[];
  onAddCollector: (data: { name: string; phone: string; pin: string; areaAssigned: string }) => void;
  onUpdateCollector: (updated: Collector) => void;
  onDeleteCollector: (collectorId: string) => void;
  onClose: () => void;
}

export const CollectorManagerModal: React.FC<CollectorManagerModalProps> = ({
  collectors,
  onAddCollector,
  onUpdateCollector,
  onDeleteCollector,
  onClose,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    name: string;
    phone: string;
    pin: string;
    areaAssigned: string;
  }>({ name: '', phone: '', pin: '', areaAssigned: '' });

  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPin, setNewPin] = useState('1234');
  const [newArea, setNewArea] = useState('সকল এলাকা');

  const startEdit = (col: Collector) => {
    setEditingId(col.id);
    setEditForm({
      name: col.name,
      phone: col.phone,
      pin: col.pin,
      areaAssigned: col.areaAssigned,
    });
  };

  const handleSaveEdit = (col: Collector) => {
    if (!editForm.name.trim()) return;
    onUpdateCollector({
      ...col,
      name: editForm.name.trim(),
      phone: editForm.phone.trim() || '-',
      pin: editForm.pin.trim() || '1234',
      areaAssigned: editForm.areaAssigned.trim() || 'সকল এলাকা',
    });
    setEditingId(null);
  };

  const handleAddNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddCollector({
      name: newName.trim(),
      phone: newPhone.trim(),
      pin: newPin.trim() || '1234',
      areaAssigned: newArea.trim() || 'সকল এলাকা',
    });
    setNewName('');
    setNewPhone('');
    setNewPin('1234');
    setNewArea('সকল এলাকা');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white border border-blue-200 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        <div className="bg-gradient-to-r from-[#0b3b8c] to-[#1354b8] text-white px-5 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-sm sm:text-base font-black">কালেকশন ম্যান ম্যানেজমেন্ট (Collectors)</h2>
              <p className="text-[11px] text-sky-100">
                কালেক্টরের নাম, মোবাইল, পিন পরিবর্তন করুন অথবা নতুন কালেক্টর যোগ করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-sky-200 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto text-xs">
          {/* Existing Collectors List */}
          <div className="space-y-2.5">
            <h3 className="font-extrabold text-[#092b6b] text-xs uppercase tracking-wider">
              সক্রিয় কালেক্টর তালিকা ({collectors.length} জন)
            </h3>

            {collectors.map((col) => {
              const isEditing = editingId === col.id;
              return (
                <div
                  key={col.id}
                  className="p-3.5 rounded-2xl bg-[#f8fbff] border border-blue-200 space-y-3"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            কালেক্টরের নাম *
                          </label>
                          <input
                            type="text"
                            value={editForm.name}
                            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                            className="w-full min-h-[40px] bg-white border border-blue-300 rounded-xl px-3 py-1.5 font-bold text-slate-900"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            লগইন পিন / পাসওয়ার্ড *
                          </label>
                          <input
                            type="text"
                            value={editForm.pin}
                            onChange={(e) => setEditForm({ ...editForm, pin: e.target.value })}
                            className="w-full min-h-[40px] bg-white border border-blue-300 rounded-xl px-3 py-1.5 font-mono font-bold text-slate-900"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">মোবাইল</label>
                          <input
                            type="text"
                            value={editForm.phone}
                            onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                            className="w-full min-h-[40px] bg-white border border-blue-300 rounded-xl px-3 py-1.5 font-mono text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">এলাকা</label>
                          <input
                            type="text"
                            value={editForm.areaAssigned}
                            onChange={(e) =>
                              setEditForm({ ...editForm, areaAssigned: e.target.value })
                            }
                            className="w-full min-h-[40px] bg-white border border-blue-300 rounded-xl px-3 py-1.5 text-slate-900"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-xl bg-slate-200 text-slate-700 font-bold cursor-pointer"
                        >
                          বাতিল
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(col)}
                          className="flex items-center gap-1 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>সেভ করুন</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-lg bg-[#0b3b8c] text-white font-mono font-black text-[11px]">
                            {col.id}
                          </span>
                          <span className="font-black text-sm text-slate-900 truncate">{col.name}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Phone className="w-3 h-3 text-emerald-600" />
                            {col.phone || '-'}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <KeyRound className="w-3 h-3 text-amber-600" />
                            PIN: <strong className="text-slate-900">{col.pin}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-blue-600" />
                            {col.areaAssigned || 'সকল এলাকা'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(col)}
                          className="min-h-[38px] flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>নাম/তথ্য এডিট</span>
                        </button>
                        {collectors.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`"${col.name}" কে কালেক্টর তালিকা থেকে বাদ দিতে চান?`)) {
                                onDeleteCollector(col.id);
                              }
                            }}
                            className="min-h-[38px] p-2 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 cursor-pointer transition"
                            title="কালেক্টর বাদ দিন"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add New Collector Form */}
          <form
            onSubmit={handleAddNew}
            className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3"
          >
            <h3 className="font-extrabold text-emerald-950 text-xs flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-700" />
              <span>নতুন কালেকশন ম্যান যোগ করুন</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">নতুন কালেক্টরের নাম *</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="যেমন: Md. Karim"
                  className="w-full min-h-[40px] bg-white border border-emerald-300 rounded-xl px-3 py-1.5 text-slate-900 font-bold"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">লগইন PIN / পাসওয়ার্ড *</label>
                <input
                  type="text"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="যেমন: 9012"
                  className="w-full min-h-[40px] bg-white border border-emerald-300 rounded-xl px-3 py-1.5 font-mono font-bold text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">মোবাইল নম্বর</label>
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="018XX-XXXXXX"
                  className="w-full min-h-[40px] bg-white border border-emerald-300 rounded-xl px-3 py-1.5 font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">দায়িত্বপ্রাপ্ত এলাকা</label>
                <input
                  type="text"
                  value={newArea}
                  onChange={(e) => setNewArea(e.target.value)}
                  placeholder="সকল এলাকা"
                  className="w-full min-h-[40px] bg-white border border-emerald-300 rounded-xl px-3 py-1.5 text-slate-900"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="min-h-[40px] flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold shadow cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>নতুন কালেক্টর যোগ করুন</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
