import React, { useMemo, useState } from 'react';
import {
  X,
  FileText,
  Printer,
  Download,
  Calendar,
  UserCheck,
  Wallet,
  MessageCircle,
  CheckCircle2,
  MapPin,
  Search,
} from 'lucide-react';
import {
  BusinessLine,
  Client,
  CollectionRecord,
  MonthlySnapshot,
} from '../types/isp';
import { getClientTotalDue, getPublicWebsiteUrl } from '../utils/storage';
import { formatClientAddress } from '../utils/institutionalBill';
import { formatBdWhatsAppNumber } from '../utils/receiptImage';

interface ClientStatementModalProps {
  client: Client;
  allClients?: Client[];
  collections: CollectionRecord[];
  monthlySnapshots: MonthlySnapshot[];
  currentMonth: string;
  businessLine: BusinessLine;
  onSelectClient?: (nextClient: Client) => void;
  onClose: () => void;
}

type StatementPeriod = '6m' | '12m' | 'all' | 'custom';

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDefaultRangeForPreset(monthsBack: number): { from: string; to: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - monthsBack, now.getDate());
  return {
    from: toLocalDateStr(start),
    to: toLocalDateStr(now),
  };
}

function formatDateTimeBn(isoOrDate: string): { dateStr: string; timeStr: string; ymd: string } {
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) {
    return { dateStr: isoOrDate.slice(0, 10) || '-', timeStr: '-', ymd: isoOrDate.slice(0, 10) };
  }
  const dateStr = parsed.toLocaleDateString('bn-BD', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeStr = parsed.toLocaleTimeString('bn-BD', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  const ymd = toLocalDateStr(parsed);
  return { dateStr, timeStr, ymd };
}

export const ClientStatementModal: React.FC<ClientStatementModalProps> = ({
  client,
  allClients,
  collections,
  monthlySnapshots,
  currentMonth,
  businessLine,
  onSelectClient,
  onClose,
}) => {
  const [period, setPeriod] = useState<StatementPeriod>('6m');
  const default6m = useMemo(() => getDefaultRangeForPreset(6), []);
  const [customFrom, setCustomFrom] = useState<string>(default6m.from);
  const [customTo, setCustomTo] = useState<string>(default6m.to);
  const [clientFilterQuery, setClientFilterQuery] = useState<string>('');
  const [copiedNotice, setCopiedNotice] = useState(false);

  const isDish = (client.businessLine || businessLine) === 'dish';
  const fullAddress = useMemo(() => formatClientAddress(client), [client]);
  const currentDue = useMemo(
    () => getClientTotalDue(client, currentMonth),
    [client, currentMonth]
  );

  // Merge active collections + monthlySnapshots (deduplicated by receipt ID)
  const allClientCollections = useMemo(() => {
    const map = new Map<string, CollectionRecord>();
    const addRec = (r: CollectionRecord) => {
      if (!r || !r.id || r.clientId !== client.id) return;
      if (!map.has(r.id)) {
        map.set(r.id, r);
      }
    };
    collections.forEach(addRec);
    monthlySnapshots.forEach((snap) => {
      if (Array.isArray(snap.collections)) {
        snap.collections.forEach(addRec);
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );
  }, [collections, monthlySnapshots, client.id]);

  const effectiveRange = useMemo(() => {
    const now = new Date();
    if (period === '6m') {
      return getDefaultRangeForPreset(6);
    }
    if (period === '12m') {
      return getDefaultRangeForPreset(12);
    }
    if (period === 'custom') {
      return {
        from: customFrom || '2000-01-01',
        to: customTo || toLocalDateStr(now),
      };
    }
    return { from: '', to: '' };
  }, [period, customFrom, customTo]);

  const filteredRecords = useMemo(() => {
    if (period === 'all') return allClientCollections;
    const { from, to } = effectiveRange;
    return allClientCollections.filter((rec) => {
      const { ymd } = formatDateTimeBn(rec.date || '');
      if (!ymd) return true;
      if (from && ymd < from) return false;
      if (to && ymd > to) return false;
      return true;
    });
  }, [allClientCollections, period, effectiveRange]);

  const summary = useMemo(() => {
    const totalPaid = filteredRecords.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const collectorMap = new Map<string, { name: string; count: number; total: number }>();
    const methodMap = new Map<string, number>();

    filteredRecords.forEach((r) => {
      const cName = (r.collectorName || 'Admin').trim();
      const prev = collectorMap.get(cName) || { name: cName, count: 0, total: 0 };
      prev.count += 1;
      prev.total += Number(r.amount) || 0;
      collectorMap.set(cName, prev);

      const m = r.method || 'Cash';
      methodMap.set(m, (methodMap.get(m) || 0) + (Number(r.amount) || 0));
    });

    const latest = filteredRecords[0];
    return {
      count: filteredRecords.length,
      totalPaid,
      collectors: Array.from(collectorMap.values()).sort((a, b) => b.total - a.total),
      methods: Array.from(methodMap.entries()),
      latest,
    };
  }, [filteredRecords]);

  const periodLabelBn = useMemo(() => {
    if (period === '6m') return `গত ৬ মাস (${effectiveRange.from} থেকে ${effectiveRange.to})`;
    if (period === '12m') return `গত ১২ মাস (${effectiveRange.from} থেকে ${effectiveRange.to})`;
    if (period === 'custom') return `কাস্টম সময় (${effectiveRange.from} থেকে ${effectiveRange.to})`;
    return 'সর্বকালীন (সমস্ত লেনদেন)';
  }, [period, effectiveRange]);

  const filteredSwitchClients = useMemo(() => {
    if (!allClients || allClients.length === 0) return [];
    const q = clientFilterQuery.trim().toLowerCase();
    if (!q) return allClients.slice(0, 80);
    return allClients
      .filter(
        (c) =>
          c.clientName.toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q) ||
          c.pppoeUsername.toLowerCase().includes(q) ||
          c.mobile.toLowerCase().includes(q)
      )
      .slice(0, 80);
  }, [allClients, clientFilterQuery]);

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Time',
      'Billing Month',
      'Receipt No',
      'Collector Paid To',
      'Method',
      'TrxID',
      'Paid Amount',
      'Remaining Due',
      'Advance Balance',
      'Notes',
    ];
    const escapeCell = (v: string | number | undefined) => {
      const s = String(v ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows = filteredRecords.map((r) => {
      const dt = formatDateTimeBn(r.date || '');
      return [
        dt.ymd,
        dt.timeStr,
        r.month,
        r.id,
        r.collectorName,
        r.method,
        r.transactionId || '',
        r.amount,
        r.newDueRemaining ?? 0,
        r.newAdvanceBalance ?? 0,
        r.notes || '',
      ]
        .map(escapeCell)
        .join(',');
    });
    const csv = '\uFEFF' + [headers.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SCN_Statement_${client.id}_${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildStatementWhatsAppText = (): string => {
    const father = client.fatherName && client.fatherName.trim() !== '-' ? client.fatherName.trim() : '';
    const recentRows = filteredRecords.slice(0, 15).map((r, i) => {
      const dt = formatDateTimeBn(r.date || '');
      return `${i + 1}. ${r.month} | ৳${r.amount} (${r.method}) | তারিখ: ${dt.dateStr}, ${dt.timeStr} | আদায়কারী: ${r.collectorName} (${r.id})`;
    });
    const lines = [
      `*SCN - Shilok Cable Network* (${isDish ? 'Dish TV' : 'WiFi Internet'})`,
      `📊 *গ্রাহক পেমেন্ট স্টেটমেন্ট*`,
      ``,
      `👤 গ্রাহক: *${client.clientName}* (${client.id})`,
      ...(father ? [`👨‍👦 পিতার নাম: *${father}*`] : []),
      `📍 ঠিকানা: ${fullAddress}`,
      `🔌 ${isDish ? 'কার্ড নং' : 'PPPoE/IP'}: ${client.pppoeUsername}`,
      `🗓 সময়কাল: ${periodLabelBn}`,
      `💰 মোট পরিশোধিত (${summary.count} বার): *৳${summary.totalPaid.toLocaleString()}*`,
      ...(currentDue > 0 ? [`📌 বর্তমান বকেয়া: *৳${currentDue}*`] : [`✅ বর্তমান বকেয়া: ৳0`]),
      ...(recentRows.length > 0 ? ['', '*লেনদেনের বিবরণ:*', ...recentRows] : ['', 'এই সময়কালে কোনো লেনদেন পাওয়া যায়নি।']),
      ...(filteredRecords.length > 15 ? [`...এবং আরও ${filteredRecords.length - 15}টি লেনদেন রয়েছে।`] : []),
      ``,
      `🌐 ওয়েবসাইট ও অনলাইন বিল: ${getPublicWebsiteUrl()}`,
    ];
    return lines.join('\n');
  };

  const handleCopyStatementText = async () => {
    try {
      await navigator.clipboard.writeText(buildStatementWhatsAppText());
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const waDigits = formatBdWhatsAppNumber(client.mobile);
  const waHref = waDigits
    ? `https://api.whatsapp.com/send?phone=${waDigits}&text=${encodeURIComponent(
        buildStatementWhatsAppText()
      )}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(buildStatementWhatsAppText())}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden print-container">
        {/* Modal Header (no-print) */}
        <div className="no-print bg-gradient-to-r from-[#061838] via-[#0b3b8c] to-[#0f52ba] text-white px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                গ্রাহক পেমেন্ট স্টেটমেন্ট (Payment Ledger)
              </h2>
              <p className="text-xs text-blue-100 truncate">
                কোন মাসে, কোন তারিখ ও সময়ে, কাকে কত টাকা পেমেন্ট করেছেন — সম্পূর্ণ হিসাব
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl bg-white text-[#0b3b8c] hover:bg-blue-50 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>প্রিন্ট (A4)</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter & Client Switcher Bar (no-print) */}
        <div className="no-print bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-3 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Period Preset Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: '6m', label: '৬ মাস (6M)' },
                  { id: '12m', label: '১২ মাস (12M)' },
                  { id: 'all', label: 'সবসময় (All)' },
                  { id: 'custom', label: 'কাস্টম তারিখ' },
                ] as { id: StatementPeriod; label: string }[]
              ).map((tab) => {
                const active = period === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPeriod(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0b3b8c] text-white border-[#0b3b8c] shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={handleCopyStatementText}
                className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer flex items-center gap-1"
              >
                {copiedNotice ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">কপি হয়েছে</span>
                  </>
                ) : (
                  <span>টেক্সট কপি</span>
                )}
              </button>
            </div>

            {/* Optional quick client switcher */}
            {allClients && allClients.length > 1 && onSelectClient && (
              <div className="flex items-center gap-1.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={clientFilterQuery}
                    onChange={(e) => setClientFilterQuery(e.target.value)}
                    placeholder="অন্য গ্রাহক খুঁজুন..."
                    className="pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs w-40 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <select
                  value={client.id}
                  onChange={(e) => {
                    const found = allClients.find((c) => c.id === e.target.value);
                    if (found) onSelectClient(found);
                  }}
                  className="py-1.5 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 max-w-[210px] focus:outline-none focus:border-blue-500"
                >
                  {!filteredSwitchClients.some((c) => c.id === client.id) && (
                    <option value={client.id}>
                      {client.clientName} ({client.id})
                    </option>
                  )}
                  {filteredSwitchClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      #{c.serial} · {c.clientName} ({c.pppoeUsername || c.id})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 pt-1 bg-white border border-blue-200 rounded-xl px-3 py-2">
              <Calendar className="w-4 h-4 text-[#0b3b8c]" />
              <span className="text-xs font-bold text-slate-700">তারিখ সীমা:</span>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-bold text-slate-800"
              />
              <span className="text-xs font-bold text-slate-500">থেকে</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-bold text-slate-800"
              />
            </div>
          )}
        </div>

        {/* Printable & Scrollable Statement Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-white">
          {/* Print Header Banner */}
          <div className="border-b-2 border-[#0b3b8c] pb-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-[11px] font-black uppercase tracking-wider text-[#0b3b8c]">
                SCN · SHILOK CABLE NETWORK ({isDish ? 'DISH TV' : 'WIFI BROADBAND'})
              </div>
              <h3 className="text-xl font-black text-slate-900 mt-0.5">
                {client.clientName}{' '}
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-blue-50 text-[#0b3b8c] border border-blue-200 ml-1">
                  {client.id}
                </span>
                <span
                  className={`text-[11px] font-black px-2 py-0.5 rounded-md ml-1.5 ${
                    client.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {client.status === 'active' ? 'ACTIVE' : 'OFF'}
                </span>
              </h3>
              <div className="mt-1.5 text-xs text-slate-700 space-y-0.5">
                {client.fatherName && client.fatherName !== '-' && (
                  <div>
                    পিতার নাম: <strong className="text-slate-900">{client.fatherName}</strong>
                  </div>
                )}
                <div className="flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#0b3b8c] mt-0.5 shrink-0" />
                  <span>{fullAddress}</span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-slate-600 pt-0.5">
                  <span>
                    {isDish ? 'কার্ড নং' : 'PPPoE/IP'}:{' '}
                    <strong className="font-mono text-slate-900">{client.pppoeUsername}</strong>
                  </span>
                  <span>
                    মোবাইল: <strong className="font-mono text-slate-900">{client.mobile}</strong>
                  </span>
                  <span>
                    প্যাকেজ: <strong className="text-slate-900">{client.packageSpeed}</strong> (৳
                    {client.monthlyFee}/মাস)
                  </span>
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs">
              <div className="font-bold text-slate-500">স্টেটমেন্ট সময়কাল</div>
              <div className="font-extrabold text-[#0b3b8c] mt-0.5">{periodLabelBn}</div>
              <div className="text-[11px] text-slate-500 mt-1">
                তৈরির তারিখ: {new Date().toLocaleDateString('bn-BD')}
              </div>
            </div>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3">
              <div className="text-[11px] font-bold text-blue-800">মোট পরিশোধ ({summary.count} বার)</div>
              <div className="text-xl font-black text-[#0b3b8c] tabular-nums mt-0.5">
                ৳{summary.totalPaid.toLocaleString()}
              </div>
            </div>
            <div
              className={`rounded-xl border p-3 ${
                currentDue > 0
                  ? 'border-rose-200 bg-rose-50/70'
                  : 'border-emerald-200 bg-emerald-50/70'
              }`}
            >
              <div
                className={`text-[11px] font-bold ${
                  currentDue > 0 ? 'text-rose-800' : 'text-emerald-800'
                }`}
              >
                বর্তমান বকেয়া
              </div>
              <div
                className={`text-xl font-black tabular-nums mt-0.5 ${
                  currentDue > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                ৳{currentDue.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-bold text-slate-600">অগ্রিম ব্যালেন্স</div>
              <div className="text-xl font-black text-teal-700 tabular-nums mt-0.5">
                ৳{Math.max(0, client.advanceBalance || 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-bold text-slate-600">সর্বশেষ পেমেন্ট</div>
              <div className="text-xs font-extrabold text-slate-900 mt-1 truncate">
                {summary.latest
                  ? `${formatDateTimeBn(summary.latest.date).dateStr} · ৳${summary.latest.amount}`
                  : 'কোনো তথ্য নেই'}
              </div>
              {summary.latest && (
                <div className="text-[11px] text-slate-500 truncate">
                  গ্রাহক দিয়েছেন: {summary.latest.collectorName}
                </div>
              )}
            </div>
          </div>

          {(client.billingLedgerNote || client.paidUntilMonth || (client.billingOffMonths && client.billingOffMonths.length > 0)) && (
            <div className="rounded-xl border border-purple-200 bg-purple-50/70 px-3.5 py-2.5 text-xs text-purple-950 flex flex-wrap items-center gap-x-4 gap-y-1">
              {client.paidUntilMonth && (
                <span>
                  <strong>পেইড পর্যন্ত:</strong> {client.paidUntilMonth}
                </span>
              )}
              {client.billingOffMonths && client.billingOffMonths.length > 0 && (
                <span>
                  <strong>বন্ধ (OFF) মাস:</strong> {client.billingOffMonths.join(', ')}
                </span>
              )}
              {client.billingLedgerNote && (
                <span className="text-slate-700">{client.billingLedgerNote}</span>
              )}
            </div>
          )}

          {/* Collector-wise breakdown */}
          {summary.collectors.length > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5 mb-2">
                <UserCheck className="w-4 h-4 text-[#0b3b8c]" />
                <span>কাকে কত টাকা পরিশোধ করেছেন (কালেক্টর / মাধ্যম ভিত্তিক সারসংক্ষেপ):</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {summary.collectors.map((col) => (
                  <div
                    key={col.name}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs flex items-center gap-2"
                  >
                    <span className="font-bold text-slate-800">{col.name}</span>
                    <span className="text-slate-500">({col.count} বার)</span>
                    <span className="font-black text-emerald-700 tabular-nums">
                      ৳{col.total.toLocaleString()}
                    </span>
                  </div>
                ))}
                {summary.methods.map(([method, amt]) => (
                  <div
                    key={method}
                    className="px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] font-bold text-[#0b3b8c] flex items-center gap-1.5"
                  >
                    <Wallet className="w-3 h-3" />
                    <span>{method}:</span>
                    <span className="tabular-nums font-black">৳{amt.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Transactions Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0b3b8c] text-white">
                    <th className="py-2.5 px-3 font-extrabold">ক্রম</th>
                    <th className="py-2.5 px-3 font-extrabold">তারিখ ও সময়</th>
                    <th className="py-2.5 px-3 font-extrabold">বিলের মাস</th>
                    <th className="py-2.5 px-3 font-extrabold">রিসিপ্ট নং</th>
                    <th className="py-2.5 px-3 font-extrabold">কাকে দিয়েছে (আদায়কারী)</th>
                    <th className="py-2.5 px-3 font-extrabold">মাধ্যম</th>
                    <th className="py-2.5 px-3 font-extrabold text-right">পরিশোধ (৳)</th>
                    <th className="py-2.5 px-3 font-extrabold text-right">অবশিষ্ট বকেয়া</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-500 font-bold">
                        নির্বাচিত সময়কালে এই গ্রাহকের কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি।
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((rec, index) => {
                      const dt = formatDateTimeBn(rec.date || '');
                      return (
                        <tr key={rec.id} className="hover:bg-blue-50/40 transition-colors">
                          <td className="py-2.5 px-3 font-bold text-slate-500 tabular-nums">
                            {index + 1}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-900">{dt.dateStr}</div>
                            <div className="text-[11px] font-mono text-slate-500">{dt.timeStr}</div>
                          </td>
                          <td className="py-2.5 px-3 font-extrabold text-[#0b3b8c]">
                            {rec.month}
                            {rec.paidUntilMonth && rec.paidUntilMonth !== rec.month && (
                              <div className="text-[10px] text-emerald-700 font-bold">
                                মেয়াদ: {rec.paidUntilMonth}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-700">
                            {rec.id}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-800">
                            {rec.collectorName}
                            {rec.notes && (
                              <div className="text-[10px] text-slate-500 font-normal truncate max-w-[180px]">
                                {rec.notes}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-bold text-slate-700">
                              {rec.method}
                            </span>
                            {rec.transactionId && (
                              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                                {rec.transactionId}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-emerald-700 tabular-nums text-sm">
                            ৳{(Number(rec.amount) || 0).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                            {rec.newAdvanceBalance && rec.newAdvanceBalance > 0 ? (
                              <span className="text-teal-700">
                                অগ্রিম ৳{rec.newAdvanceBalance}
                              </span>
                            ) : (
                              <span
                                className={
                                  (rec.newDueRemaining || 0) > 0
                                    ? 'text-rose-600'
                                    : 'text-slate-500'
                                }
                              >
                                ৳{(rec.newDueRemaining || 0).toLocaleString()}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filteredRecords.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                      <td colSpan={6} className="py-2.5 px-3 text-right">
                        সর্বমোট পরিশোধ ({filteredRecords.length}টি রিসিপ্ট):
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-800 tabular-nums text-sm">
                        ৳{summary.totalPaid.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right text-rose-700 tabular-nums">
                        বকেয়া: ৳{currentDue.toLocaleString()}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
