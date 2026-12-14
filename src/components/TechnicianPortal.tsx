import React, { useState } from 'react';
import { BusinessLine, Complaint, ComplaintStatus } from '../types/isp';
import {
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Wifi,
  Tv,
  Phone,
  MapPin,
  MessageSquareWarning,
  PlayCircle,
  CheckCheck,
  Search,
  Activity,
} from 'lucide-react';

interface TechnicianPortalProps {
  complaints: Complaint[];
  onUpdateStatus: (complaintId: string, status: ComplaintStatus, resolutionNote?: string) => void;
  onOpenFiberMonitor?: () => void;
}

export const TechnicianPortal: React.FC<TechnicianPortalProps> = ({
  complaints,
  onUpdateStatus,
  onOpenFiberMonitor,
}) => {
  const [businessFilter, setBusinessFilter] = useState<'all' | BusinessLine>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'solved'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  const pendingCount = complaints.filter((c) => c.status === 'pending' || c.status === 'in_progress').length;
  const notSolvedCount = complaints.filter((c) => c.status === 'not_solved').length;
  const solvedCount = complaints.filter((c) => c.status === 'solved').length;

  const filteredComplaints = complaints
    .filter((c) => {
      if (businessFilter !== 'all' && c.businessLine !== businessFilter) return false;
      if (statusFilter === 'active' && c.status === 'solved') return false;
      if (statusFilter === 'solved' && c.status !== 'solved') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          c.clientName.toLowerCase().includes(q) ||
          c.clientId.toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q) ||
          c.area.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.mobile.includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      const order: Record<ComplaintStatus, number> = {
        not_solved: 0,
        pending: 1,
        in_progress: 2,
        solved: 3,
      };
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  const handleSolveSuccess = (complaintId: string) => {
    const note = notesById[complaintId]?.trim() || 'সমস্যা পরীক্ষা করে সম্পূর্ণ সমাধান করা হয়েছে (Solve Success)।';
    onUpdateStatus(complaintId, 'solved', note);
    setNotesById((prev) => ({ ...prev, [complaintId]: '' }));
  };

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-4 sm:space-y-5">
      {/* Technician Hero Banner */}
      <div className="bg-gradient-to-r from-[#061d4a] via-[#0b3b8c] to-[#082d6f] text-white rounded-3xl p-4 sm:p-6 shadow-lg border border-blue-800/60">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-amber-400 text-[#092b6b] flex items-center justify-center shadow shrink-0">
              <Wrench className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div>
              <h1 className="text-lg sm:text-2xl font-black">Technician Service Portal</h1>
              <p className="text-xs text-sky-100 mt-0.5">
                Admin, Collector ও Client-এর সব অভিযোগ হাইলাইট আকারে দেখুন। সমাধান শেষে Solve Success চাপুন।
              </p>
            </div>
          </div>
          {onOpenFiberMonitor && (
            <button
              type="button"
              onClick={onOpenFiberMonitor}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#092b6b] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-sm"
            >
              <Activity className="w-4 h-4" />
              <span>ফাইবার / TJ-Box ও OLT সিগন্যাল</span>
            </button>
          )}
        </div>

        {/* KPI Counters */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5 mt-4 pt-4 border-t border-white/15 tabular-nums">
          <div className="bg-rose-500/25 border border-rose-300/40 p-3 rounded-xl flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] sm:text-xs text-rose-100 font-bold block">সমাধান হয়নি</span>
              <span className="text-lg sm:text-2xl font-black text-white">{notSolvedCount} টি</span>
            </div>
            <MessageSquareWarning className="w-6 h-6 sm:w-7 sm:h-7 text-rose-200 shrink-0" />
          </div>

          <div className="bg-amber-400/20 border border-amber-300/40 p-3 rounded-xl flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] sm:text-xs text-amber-100 font-bold block">নতুন / চলমান</span>
              <span className="text-lg sm:text-2xl font-black text-amber-300">{pendingCount} টি</span>
            </div>
            <AlertTriangle className="w-6 h-6 sm:w-7 sm:h-7 text-amber-300 shrink-0" />
          </div>

          <div className="bg-emerald-500/20 border border-emerald-300/40 p-3 rounded-xl flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] sm:text-xs text-emerald-100 font-bold block">সমাধান সম্পন্ন</span>
              <span className="text-lg sm:text-2xl font-black text-emerald-300">{solvedCount} টি</span>
            </div>
            <CheckCircle2 className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-300 shrink-0" />
          </div>
        </div>
      </div>

      {/* Urgent Highlight Alert */}
      {(notSolvedCount > 0 || pendingCount > 0) && (
        <div className="bg-rose-50 border-2 border-rose-400 rounded-2xl p-4 shadow-xs flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-rose-600 text-white shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xs sm:text-sm font-black text-rose-950 tabular-nums">
              জরুরি দৃষ্টি আকর্ষণ: {notSolvedCount + pendingCount} টি অভিযোগ সমাধানের অপেক্ষায়!
            </h2>
            <p className="text-xs text-rose-800 mt-0.5">
              {notSolvedCount > 0
                ? `${notSolvedCount} টি অভিযোগে ক্লায়েন্ট "সমাধান হয়নি" লিখে মন্তব্য করেছেন — সবার উপরে লাল বর্ডারে হাইলাইট করা আছে।`
                : 'নিচের হাইলাইট করা অভিযোগগুলো সমাধান করে "Solve Success / Complete" বাটনে ক্লিক করুন।'}
            </p>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-3 sm:flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter('active')}
            className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition tabular-nums ${
              statusFilter === 'active'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            খোলা ({pendingCount + notSolvedCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('solved')}
            className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition tabular-nums ${
              statusFilter === 'solved'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Solved ({solvedCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition tabular-nums ${
              statusFilter === 'all'
                ? 'bg-[#0b3b8c] text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            সব ({complaints.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBusinessFilter('all')}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              businessFilter === 'all'
                ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            সব
          </button>
          <button
            type="button"
            onClick={() => setBusinessFilter('wifi')}
            className={`min-h-[40px] flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              businessFilter === 'wifi'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-blue-700 border-slate-200'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>WiFi</span>
          </button>
          <button
            type="button"
            onClick={() => setBusinessFilter('dish')}
            className={`min-h-[40px] flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              businessFilter === 'dish'
                ? 'bg-purple-600 text-white border-purple-600'
                : 'bg-white text-purple-700 border-slate-200'
            }`}
          >
            <Tv className="w-3.5 h-3.5" />
            <span>Dish</span>
          </button>

          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="খুঁজুন..."
              className="w-full sm:w-44 min-h-[40px] bg-[#f8fbff] border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-sm sm:text-xs text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Complaint Cards */}
      <div className="space-y-4">
        {filteredComplaints.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500 text-sm font-semibold">
            এই ফিল্টারে কোনো অভিযোগ পাওয়া যায়নি।
          </div>
        ) : (
          filteredComplaints.map((cmp) => {
            const isNotSolved = cmp.status === 'not_solved';
            const isPending = cmp.status === 'pending';
            const isInProgress = cmp.status === 'in_progress';
            const isSolved = cmp.status === 'solved';

            const cardBorder = isNotSolved
              ? 'border-2 border-rose-500 bg-rose-50/40 ring-2 ring-rose-100'
              : isPending
              ? 'border-2 border-amber-400 bg-amber-50/30 ring-2 ring-amber-100/70'
              : isInProgress
              ? 'border-2 border-sky-500 bg-sky-50/30'
              : 'border border-emerald-200 bg-white';

            return (
              <div key={cmp.id} className={`rounded-2xl shadow-sm overflow-hidden transition ${cardBorder}`}>
                {/* Card Top Header */}
                <div
                  className={`px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 ${
                    isNotSolved
                      ? 'bg-rose-700 text-white'
                      : isPending
                      ? 'bg-amber-600 text-white'
                      : isInProgress
                      ? 'bg-sky-700 text-white'
                      : 'bg-emerald-700 text-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-black bg-black/25 px-2 py-0.5 rounded-lg">{cmp.id}</span>
                    <span className="inline-flex items-center gap-1 font-black">
                      {cmp.businessLine === 'dish' ? <Tv className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
                      <span>{cmp.businessLine === 'dish' ? 'DISH LINE' : 'WIFI'}</span>
                    </span>
                    {cmp.priority === 'urgent' && !isSolved && (
                      <span className="px-2 py-0.5 rounded bg-yellow-300 text-slate-950 text-[10px] font-black uppercase">
                        URGENT
                      </span>
                    )}
                    <span className="text-white/90 font-semibold">· {cmp.submittedByName}</span>
                  </div>

                  <div className="text-xs font-black">
                    {isNotSolved && (
                      <span className="px-2.5 py-1 rounded-lg bg-white text-rose-700 inline-block">
                        সমাধান হয়নি (Client Commented)
                      </span>
                    )}
                    {isPending && (
                      <span className="px-2.5 py-1 rounded-lg bg-white text-amber-800 inline-block">
                        নতুন অভিযোগ (Pending)
                      </span>
                    )}
                    {isInProgress && (
                      <span className="px-2.5 py-1 rounded-lg bg-white text-sky-800 inline-block">
                        কাজ চলছে (In Progress)
                      </span>
                    )}
                    {isSolved && (
                      <span className="px-2.5 py-1 rounded-lg bg-white text-emerald-800 inline-block">
                        ✓ Solve Success
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 text-xs">
                  {/* Left: Client & Problem Info */}
                  <div className="lg:col-span-7 space-y-3">
                    <div>
                      <h3 className="text-base font-black text-slate-900">{cmp.title}</h3>
                      <p className="text-slate-700 mt-1 leading-relaxed">{cmp.description}</p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3.5 rounded-xl bg-white border border-slate-200">
                      <div>
                        <span className="text-[10px] text-slate-500 block">গ্রাহক ও আইডি</span>
                        <span className="font-extrabold text-[#092b6b]">
                          {cmp.clientName} ({cmp.clientId})
                        </span>
                        <div className="font-mono text-[11px] text-blue-700">{cmp.pppoeUsername}</div>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">মোবাইল ও বক্স</span>
                        <a
                          href={`tel:${cmp.mobile}`}
                          className="min-h-[36px] inline-flex items-center gap-1.5 font-mono font-black text-emerald-700 hover:underline"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>{cmp.mobile}</span>
                        </a>
                        <div className="text-[11px] text-slate-600">{cmp.boxNo}</div>
                      </div>
                      <div className="sm:col-span-2 flex items-start gap-1.5 text-slate-700 pt-1.5 border-t border-slate-100">
                        <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                        <span>
                          <strong>{cmp.area}:</strong> {cmp.address}
                        </span>
                      </div>
                    </div>

                    {/* Comment History Thread */}
                    {cmp.comments && cmp.comments.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-[11px] font-extrabold text-[#092b6b]">অভিযোগ ও মন্তব্যের ইতিহাস:</div>
                        <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                          {cmp.comments.map((cmt) => (
                            <div
                              key={cmt.id}
                              className={`p-3 rounded-xl border ${
                                cmt.type === 'not_solved_feedback'
                                  ? 'bg-rose-100 border-rose-300 text-rose-950'
                                  : cmt.type === 'resolution'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                                  : 'bg-slate-50 border-slate-200 text-slate-800'
                              }`}
                            >
                              <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                                <span>
                                  {cmt.authorName}
                                  {cmt.type === 'not_solved_feedback' && ' · [সমাধান হয়নি মন্তব্য]'}
                                  {cmt.type === 'resolution' && ' · [টেকনিশিয়ান সমাধান]'}
                                </span>
                                <span className="opacity-70">{new Date(cmt.createdAt).toLocaleString('en-GB')}</span>
                              </div>
                              <p className="text-xs font-medium">{cmt.text}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right: Technician Action Panel */}
                  <div className="lg:col-span-5 flex flex-col justify-between bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                    <div className="space-y-3">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Clock className="w-3.5 h-3.5" />
                        <span>আপডেট: {new Date(cmp.updatedAt).toLocaleString('en-GB')}</span>
                      </div>

                      {!isSolved ? (
                        <>
                          <div>
                            <label className="block font-bold text-[#092b6b] mb-1">
                              টেকনিশিয়ান সমাধানের নোট (কী কাজ করা হয়েছে):
                            </label>
                            <textarea
                              rows={3}
                              value={notesById[cmp.id] || ''}
                              onChange={(e) => setNotesById({ ...notesById, [cmp.id]: e.target.value })}
                              placeholder="যেমন: ফাইবার জয়েন্ট রি-স্প্লাইসিং / ডিশ কানেক্টর পরিবর্তন করে সিগন্যাল ঠিক করা হয়েছে..."
                              className="w-full bg-[#f8fbff] border border-slate-300 rounded-xl p-3 text-sm sm:text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            {!isInProgress && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateStatus(
                                    cmp.id,
                                    'in_progress',
                                    notesById[cmp.id]?.trim() || 'টেকনিশিয়ান কাজ শুরু করেছেন।'
                                  )
                                }
                                className="min-h-[46px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-xs cursor-pointer transition"
                              >
                                <PlayCircle className="w-4 h-4" />
                                <span>কাজ শুরু করুন</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleSolveSuccess(cmp.id)}
                              className={`min-h-[48px] flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 hover:brightness-110 text-white font-black text-xs shadow-md cursor-pointer transition ${
                                isInProgress ? 'sm:col-span-2' : ''
                              }`}
                            >
                              <CheckCheck className="w-4 h-4" />
                              <span>Solve Success / Complete</span>
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5 text-emerald-950">
                          <div className="font-black text-sm flex items-center gap-1.5 text-emerald-700">
                            <CheckCircle2 className="w-5 h-5" />
                            <span>সমাধান সম্পন্ন হয়েছে!</span>
                          </div>
                          {cmp.resolutionNote && (
                            <p className="text-xs text-slate-700">নোট: {cmp.resolutionNote}</p>
                          )}
                          {cmp.solvedAt && (
                            <div className="text-[10px] text-emerald-700">
                              সময়: {new Date(cmp.solvedAt).toLocaleString('en-GB')}
                            </div>
                          )}
                          <p className="text-[11px] text-slate-600 pt-1">
                            Admin, Collection Man ও Client পোর্টালে এখন এটি "Solved" দেখাচ্ছে।
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
