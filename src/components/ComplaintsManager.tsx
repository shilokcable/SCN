import React, { useState } from 'react';
import { BusinessLine, Client, Complaint, UserRole, isCollectorUserRole } from '../types/isp';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageSquareWarning,
  Plus,
  Send,
  Tv,
  Wifi,
  Wrench,
} from 'lucide-react';

interface ComplaintsManagerProps {
  activeBusinessLine: BusinessLine;
  wifiClients: Client[];
  dishClients: Client[];
  complaints: Complaint[];
  currentRole: UserRole;
  actorName: string;
  onCreateComplaint: (data: {
    businessLine: BusinessLine;
    client: Client;
    title: string;
    description: string;
    priority: 'normal' | 'urgent';
  }) => void;
}

export const ComplaintsManager: React.FC<ComplaintsManagerProps> = ({
  activeBusinessLine,
  wifiClients,
  dishClients,
  complaints,
  currentRole,
  onCreateComplaint,
}) => {
  const isCollector = isCollectorUserRole(currentRole);
  const [selectedBusiness, setSelectedBusiness] = useState<BusinessLine>(activeBusinessLine);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [filterLine, setFilterLine] = useState<'all' | BusinessLine>('all');

  const effectiveBusiness = isCollector ? activeBusinessLine : selectedBusiness;
  const effectiveFilter = isCollector ? activeBusinessLine : filterLine;
  const clientPool = effectiveBusiness === 'dish' ? dishClients : wifiClients;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetClient = clientPool.find((c) => c.id === selectedClientId) || clientPool[0];
    if (!targetClient) return;

    onCreateComplaint({
      businessLine: effectiveBusiness,
      client: targetClient,
      title,
      description,
      priority,
    });

    setTitle('');
    setDescription('');
    setPriority('normal');
    setSelectedClientId('');
  };

  const visibleComplaints = complaints.filter((c) =>
    effectiveFilter === 'all' ? true : c.businessLine === effectiveFilter
  );

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-4 sm:space-y-5">
      {/* Header */}
      <div
        className={`text-white rounded-2xl p-4 sm:p-5 shadow-md flex flex-wrap items-center justify-between gap-4 ${
          isCollector && activeBusinessLine === 'dish'
            ? 'bg-gradient-to-r from-[#3b0764] to-[#6d28d9]'
            : 'bg-gradient-to-r from-[#0b3b8c] to-[#1354b8]'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-400 text-[#092b6b] shadow">
            <Wrench className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black">
              {isCollector
                ? activeBusinessLine === 'dish'
                  ? 'Dish অভিযোগ কেন্দ্র ও টেকনিশিয়ান স্ট্যাটাস'
                  : 'WiFi অভিযোগ কেন্দ্র ও টেকনিশিয়ান স্ট্যাটাস'
                : 'অভিযোগ কেন্দ্র ও টেকনিশিয়ান স্ট্যাটাস'}
            </h1>
            <p className="text-xs text-sky-100">
              {isCollector
                ? activeBusinessLine === 'dish'
                  ? 'শুধুমাত্র Dish (কেবল টিভি) গ্রাহকদের অভিযোগ টেকনিশিয়ান পোর্টালে পাঠান এবং লাইভ অবস্থা দেখুন।'
                  : 'শুধুমাত্র WiFi (ইন্টারনেট) গ্রাহকদের অভিযোগ টেকনিশিয়ান পোর্টালে পাঠান এবং লাইভ অবস্থা দেখুন।'
                : 'এখান থেকে অভিযোগ পাঠালে সরাসরি Technician পোর্টালে হাইলাইট হয়ে দেখাবে এবং সমাধান হলে সাথে সাথে এখানে দেখতে পাবেন।'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Submit New Complaint Form */}
        <div className="lg:col-span-5 bg-white border border-blue-200 rounded-2xl shadow-lg overflow-hidden h-fit">
          <div className="bg-[#0b3b8c] text-white px-5 py-3 flex items-center gap-2">
            <Plus className="w-4 h-4 text-amber-300" />
            <h2 className="text-sm font-bold">নতুন অভিযোগ / সার্ভিস টিকিট পাঠান</h2>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
            {!isCollector ? (
              <div>
                <label className="block font-bold text-[#092b6b] mb-1.5">সার্ভিসের ধরন (WiFi / Dish)</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBusiness('wifi');
                      setSelectedClientId('');
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border font-bold cursor-pointer ${
                      selectedBusiness === 'wifi'
                        ? 'bg-blue-600 text-white border-blue-600 shadow'
                        : 'bg-[#f8fbff] text-slate-700 border-blue-200'
                    }`}
                  >
                    <Wifi className="w-4 h-4" />
                    <span>WiFi (Internet)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBusiness('dish');
                      setSelectedClientId('');
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border font-bold cursor-pointer ${
                      selectedBusiness === 'dish'
                        ? 'bg-purple-600 text-white border-purple-600 shadow'
                        : 'bg-[#f8fbff] text-slate-700 border-purple-200'
                    }`}
                  >
                    <Tv className="w-4 h-4" />
                    <span>Dish (Cable TV)</span>
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={`px-3 py-2 rounded-xl border font-extrabold flex items-center gap-2 ${
                  activeBusinessLine === 'dish'
                    ? 'bg-purple-50 border-purple-200 text-purple-900'
                    : 'bg-blue-50 border-blue-200 text-[#092b6b]'
                }`}
              >
                {activeBusinessLine === 'dish' ? (
                  <>
                    <Tv className="w-4 h-4 text-purple-700" />
                    <span>সার্ভিস: Dish (Cable TV)</span>
                  </>
                ) : (
                  <>
                    <Wifi className="w-4 h-4 text-blue-700" />
                    <span>সার্ভিস: WiFi (Internet)</span>
                  </>
                )}
              </div>
            )}

            <div>
              <label className="block font-bold text-[#092b6b] mb-1">গ্রাহক নির্বাচন করুন *</label>
              <select
                value={selectedClientId || clientPool[0]?.id || ''}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="w-full min-h-[44px] bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2.5 text-slate-900 font-semibold"
                required
              >
                {clientPool.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.clientName} ({c.id} • {c.area})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#092b6b] mb-1">সমস্যার শিরোনাম *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  effectiveBusiness === 'dish'
                    ? 'যেমন: ডিশ লাইনে ছবি আসছে না / তার ছিঁড়ে গেছে'
                    : 'যেমন: রাউটারে লাল বাতি (LOS) / নেট স্পিড কম'
                }
                className="w-full min-h-[44px] bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2.5 text-slate-900"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-[#092b6b] mb-1">জরুরি মাত্রা</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'normal' | 'urgent')}
                className="w-full min-h-[44px] bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
              >
                <option value="normal">সাধারণ (Normal)</option>
                <option value="urgent">জরুরি (Urgent — হাইলাইট হবে)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#092b6b] mb-1">বিস্তারিত বিবরণ *</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="সমস্যার বিস্তারিত লিখুন যাতে টেকনিশিয়ান সহজে সমাধান করতে পারেন..."
                className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl p-3 text-slate-900"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-[#0b3b8c] to-[#1d6ef2] hover:brightness-110 text-white font-black text-xs shadow-lg cursor-pointer transition"
            >
              <Send className="w-4 h-4" />
              <span>টেকনিশিয়ানের কাছে পাঠান</span>
            </button>
          </form>
        </div>

        {/* Right: Live Complaint List */}
        <div className="lg:col-span-7 bg-white border border-blue-200 rounded-2xl shadow-lg overflow-hidden">
          <div className="bg-[#0b3b8c] text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold">
              {isCollector
                ? `${activeBusinessLine === 'dish' ? 'Dish' : 'WiFi'} অভিযোগের তালিকা (${visibleComplaints.length})`
                : `সকল অভিযোগ ও সমাধানের লাইভ অবস্থা (${visibleComplaints.length})`}
            </h2>
            {!isCollector && (
              <div className="flex gap-1.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setFilterLine('all')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    filterLine === 'all' ? 'bg-amber-400 text-[#092b6b]' : 'bg-white/15 text-white'
                  }`}
                >
                  সব
                </button>
                <button
                  type="button"
                  onClick={() => setFilterLine('wifi')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    filterLine === 'wifi' ? 'bg-sky-400 text-[#092b6b]' : 'bg-white/15 text-white'
                  }`}
                >
                  WiFi
                </button>
                <button
                  type="button"
                  onClick={() => setFilterLine('dish')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    filterLine === 'dish' ? 'bg-purple-400 text-[#092b6b]' : 'bg-white/15 text-white'
                  }`}
                >
                  Dish
                </button>
              </div>
            )}
          </div>

          <div className="p-4 space-y-3 max-h-[680px] overflow-y-auto">
            {visibleComplaints.length === 0 ? (
              <div className="text-center py-10 text-slate-500 text-xs">কোন অভিযোগ নেই।</div>
            ) : (
              visibleComplaints.map((cmp) => {
                const isSolved = cmp.status === 'solved';
                const isNotSolved = cmp.status === 'not_solved';
                return (
                  <div
                    key={cmp.id}
                    className={`p-4 rounded-2xl border space-y-2 text-xs ${
                      isSolved
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : isNotSolved
                        ? 'bg-rose-50 border-rose-300'
                        : 'bg-[#f8fbff] border-blue-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#0d47a1]">{cmp.id}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black text-white ${
                            cmp.businessLine === 'dish' ? 'bg-purple-600' : 'bg-blue-600'
                          }`}
                        >
                          {cmp.businessLine === 'dish' ? 'DISH' : 'WIFI'}
                        </span>
                        <span className="font-bold text-slate-900">
                          {cmp.clientName} ({cmp.clientId})
                        </span>
                      </div>

                      {isSolved ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Solve Success</span>
                        </span>
                      ) : isNotSolved ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                          <MessageSquareWarning className="w-3 h-3" />
                          <span>সমাধান হয়নি (Client Comment)</span>
                        </span>
                      ) : cmp.status === 'in_progress' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-black">
                          <Clock className="w-3 h-3" />
                          <span>কাজ চলছে</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black">
                          <AlertTriangle className="w-3 h-3" />
                          <span>অপেক্ষমাণ</span>
                        </span>
                      )}
                    </div>

                    <div className="font-extrabold text-slate-900 text-sm">{cmp.title}</div>
                    <p className="text-slate-600">{cmp.description}</p>

                    {cmp.resolutionNote && isSolved && (
                      <div className="p-2.5 rounded-xl bg-emerald-100/70 border border-emerald-200 text-emerald-900">
                        <strong>টেকনিশিয়ান সমাধান:</strong> {cmp.resolutionNote}
                      </div>
                    )}

                    {cmp.comments &&
                      cmp.comments
                        .filter((m) => m.type === 'not_solved_feedback')
                        .map((m) => (
                          <div
                            key={m.id}
                            className="p-2.5 rounded-xl bg-rose-100 border border-rose-300 text-rose-950"
                          >
                            <strong>ক্লায়েন্টের মন্তব্য (সমাধান হয়নি):</strong> {m.text}
                          </div>
                        ))}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
