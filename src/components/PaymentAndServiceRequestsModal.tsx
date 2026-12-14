import React, { useMemo, useState } from 'react';
import {
  X,
  CreditCard,
  PackageCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Receipt,
  Phone,
  AlertCircle,
} from 'lucide-react';
import { ClientServiceRequest, OnlinePaymentRequest } from '../types/isp';

interface PaymentAndServiceRequestsModalProps {
  onlineRequests: OnlinePaymentRequest[];
  serviceRequests: ClientServiceRequest[];
  initialTab?: 'payments' | 'services';
  onApprovePayment: (requestId: string) => void;
  onRejectPayment: (requestId: string, reason: string) => void;
  onApproveService: (requestId: string, note: string) => void;
  onRejectService: (requestId: string, note: string) => void;
  onViewReceiptId?: (receiptId: string) => void;
  onClose: () => void;
}

export const PaymentAndServiceRequestsModal: React.FC<PaymentAndServiceRequestsModalProps> = ({
  onlineRequests,
  serviceRequests,
  initialTab = 'payments',
  onApprovePayment,
  onRejectPayment,
  onApproveService,
  onRejectService,
  onViewReceiptId,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'payments' | 'services'>(initialTab);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'all'>('pending');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reasonInput, setReasonInput] = useState<string>('');
  const [serviceNoteMap, setServiceNoteMap] = useState<Record<string, string>>({});

  const pendingPayCount = useMemo(
    () => onlineRequests.filter((r) => r.status === 'pending').length,
    [onlineRequests]
  );
  const pendingSrvCount = useMemo(
    () => serviceRequests.filter((r) => r.status === 'pending').length,
    [serviceRequests]
  );

  const visiblePayments = useMemo(() => {
    const base =
      statusFilter === 'pending'
        ? onlineRequests.filter((r) => r.status === 'pending')
        : onlineRequests;
    return base.slice().sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
  }, [onlineRequests, statusFilter]);

  const visibleServices = useMemo(() => {
    const base =
      statusFilter === 'pending'
        ? serviceRequests.filter((r) => r.status === 'pending')
        : serviceRequests;
    return base.slice().sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
  }, [serviceRequests, statusFilter]);

  const formatDt = (iso?: string) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('bn-BD', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#061838] via-[#0b3b8c] to-[#0f52ba] text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold">
                গ্রাহক অনলাইন পেমেন্ট ও প্যাকেজ অনুরোধ
              </h2>
              <p className="text-xs text-blue-100">
                bKash / Nagad TrxID যাচাই করে অটো রিসিপ্ট তৈরি এবং প্যাকেজ/রাউটার অর্ডার অনুমোদন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs & Status Filter */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 border cursor-pointer transition ${
                activeTab === 'payments'
                  ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>অনলাইন পেমেন্ট (TrxID)</span>
              {pendingPayCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black tabular-nums">
                  {pendingPayCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('services')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 border cursor-pointer transition ${
                activeTab === 'services'
                  ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
              }`}
            >
              <PackageCheck className="w-4 h-4" />
              <span>প্যাকেজ / রাউটার অনুরোধ</span>
              {pendingSrvCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black tabular-nums">
                  {pendingSrvCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                statusFilter === 'pending'
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              অপেক্ষমাণ
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-slate-800 text-white border-slate-800'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              সকল তালিকা
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-3 bg-slate-50/40">
          {activeTab === 'payments' ? (
            visiblePayments.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-slate-500 font-bold text-sm">
                এই তালিকায় কোনো অনলাইন পেমেন্ট অনুরোধ নেই।
              </div>
            ) : (
              visiblePayments.map((req) => (
                <div
                  key={req.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-slate-900 text-sm">{req.clientName}</span>
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-blue-50 text-[#0b3b8c] border border-blue-200">
                          {req.clientId} · {req.pppoeUsername}
                        </span>
                        <span
                          className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md ${
                            req.status === 'pending'
                              ? 'bg-amber-100 text-amber-800'
                              : req.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {req.status === 'pending'
                            ? 'অপেক্ষমাণ'
                            : req.status === 'approved'
                            ? 'অনুমোদিত'
                            : 'বাতিল'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                        <span>এলাকা: {req.area}{req.subArea ? ` (${req.subArea})` : ''}</span>
                        <span className="flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {req.mobile}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {formatDt(req.submittedAt)}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xl font-black text-emerald-700 tabular-nums">
                        ৳{req.amount.toLocaleString()}
                      </div>
                      <div className="text-[11px] font-bold text-[#0b3b8c]">{req.month}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                    <div>
                      <div className="text-slate-500 font-bold">পেমেন্ট মাধ্যম</div>
                      <div className="font-black text-slate-900">{req.method}</div>
                    </div>
                    <div>
                      <div className="text-slate-500 font-bold">Transaction ID (TrxID)</div>
                      <div className="font-mono font-black text-[#0b3b8c] select-all">
                        {req.transactionId}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 font-bold">সেন্ডার নম্বর</div>
                      <div className="font-mono font-bold text-slate-900">{req.senderNumber}</div>
                    </div>
                  </div>

                  {req.notes && (
                    <div className="text-xs text-slate-600 bg-blue-50/50 border border-blue-100 rounded-lg px-3 py-1.5">
                      গ্রাহকের নোট: {req.notes}
                    </div>
                  )}

                  {req.status === 'pending' ? (
                    rejectingId === req.id ? (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={reasonInput}
                          onChange={(e) => setReasonInput(e.target.value)}
                          placeholder="বাতিলের কারণ লিখুন (যেমন: TrxID মেলেনি)..."
                          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-rose-300 text-xs focus:outline-none focus:border-rose-500"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onRejectPayment(req.id, reasonInput);
                            setRejectingId(null);
                            setReasonInput('');
                          }}
                          className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                        >
                          নিশ্চিত বাতিল
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingId(null);
                            setReasonInput('');
                          }}
                          className="px-3 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          ফিরে যান
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingId(req.id);
                            setReasonInput('');
                          }}
                          className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>বাতিল করুন</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onApprovePayment(req.id)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>যাচাই হয়েছে — অনুমোদন ও রিসিপ্ট</span>
                        </button>
                      </div>
                    )
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1 border-t border-slate-100">
                      <span>
                        রিভিউ করেছেন: <strong>{req.reviewedBy || 'Admin'}</strong> ({formatDt(req.reviewedAt)})
                        {req.rejectionReason ? ` · কারণ: ${req.rejectionReason}` : ''}
                      </span>
                      {req.receiptId && onViewReceiptId && (
                        <button
                          type="button"
                          onClick={() => onViewReceiptId(req.receiptId!)}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#0b3b8c] font-bold border border-blue-200 flex items-center gap-1 cursor-pointer hover:bg-blue-100"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>রিসিপ্ট ({req.receiptId})</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )
          ) : visibleServices.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-slate-500 font-bold text-sm">
              কোনো প্যাকেজ পরিবর্তন বা রাউটার অর্ডার অনুরোধ নেই।
            </div>
          ) : (
            visibleServices.map((srv) => (
              <div
                key={srv.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[11px] font-black px-2 py-0.5 rounded-md ${
                          srv.requestType === 'package_change'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-teal-100 text-teal-800'
                        }`}
                      >
                        {srv.requestType === 'package_change'
                          ? 'প্যাকেজ আপগ্রেড / পরিবর্তন'
                          : 'নতুন রাউটার / ডিভাইস অর্ডার'}
                      </span>
                      <span className="font-black text-slate-900 text-sm">{srv.clientName}</span>
                      <span className="text-[11px] font-mono font-bold text-slate-500">
                        {srv.clientId} · {srv.pppoeUsername}
                      </span>
                      <span
                        className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md ${
                          srv.status === 'pending'
                            ? 'bg-amber-100 text-amber-800'
                            : srv.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {srv.status === 'pending'
                          ? 'অপেক্ষমাণ'
                          : srv.status === 'approved'
                          ? 'অনুমোদিত'
                          : 'বাতিল'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-1 flex flex-wrap gap-4">
                      <span>এলাকা: {srv.area}</span>
                      <span>মোবাইল: {srv.mobile}</span>
                      <span>সময়: {formatDt(srv.submittedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                  {srv.requestType === 'package_change' ? (
                    <div className="flex flex-wrap items-center gap-2 font-bold text-slate-800">
                      <span>বর্তমান প্যাকেজ: {srv.currentPackage || '-'}</span>
                      <span>→</span>
                      <span className="text-[#0b3b8c] font-black">
                        চাহিদা: {srv.requestedPackage}{' '}
                        {srv.requestedFee ? `(৳${srv.requestedFee}/মাস)` : ''}
                      </span>
                    </div>
                  ) : (
                    <div className="font-bold text-slate-800">
                      ডিভাইস / রাউটার মডেল: <strong className="text-[#0b3b8c]">{srv.itemName}</strong>
                    </div>
                  )}
                  {srv.notes && <div className="text-slate-600">মন্তব্য: {srv.notes}</div>}
                </div>

                {srv.status === 'pending' ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={serviceNoteMap[srv.id] || ''}
                      onChange={(e) =>
                        setServiceNoteMap((prev) => ({ ...prev, [srv.id]: e.target.value }))
                      }
                      placeholder="অ্যাডমিন নোট (ঐচ্ছিক)..."
                      className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => onRejectService(srv.id, serviceNoteMap[srv.id] || '')}
                      className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold cursor-pointer"
                    >
                      বাতিল
                    </button>
                    <button
                      type="button"
                      onClick={() => onApproveService(srv.id, serviceNoteMap[srv.id] || '')}
                      className="px-4 py-2 rounded-xl bg-[#0b3b8c] hover:bg-[#092b6b] text-white text-xs font-extrabold cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {srv.requestType === 'package_change'
                          ? 'অনুমোদন ও প্যাকেজ আপডেট'
                          : 'অর্ডার অনুমোদন করুন'}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 flex items-center gap-1.5 pt-1 border-t border-slate-100">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>
                      সিদ্ধান্ত: {srv.reviewedBy || 'Admin'} ({formatDt(srv.reviewedAt)})
                      {srv.adminNote ? ` · নোট: ${srv.adminNote}` : ''}
                    </span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
