import React, { useState, useMemo, useEffect } from 'react';
import { BusinessLine, Client, ClientStatus } from '../types/isp';
import {
  getClientDiscountAmount,
  getEffectiveMonthlyBill,
  getClientTotalDue,
  getClientAdvanceBalance,
  getClientDueMonthsCount,
  isClientTwoOrMoreMonthsDue,
  getSubAreasMap,
} from '../utils/storage';
import { ClientAvatar } from './ClientAvatar';
import { formatClientAddress } from '../utils/institutionalBill';
import {
  Search,
  Download,
  Plus,
  ExternalLink,
  Edit,
  Eye,
  ArrowUpDown,
  Shield,
  CheckCircle,
  FileSpreadsheet,
  Router,
  Phone,
  Upload,
  MapPin,
  Trash2,
  Percent,
  MessageCircle,
  AlertTriangle,
  History,
} from 'lucide-react';

interface ExcelSheetViewProps {
  businessLine?: BusinessLine;
  clients: Client[];
  areas?: string[];
  currentMonth: string;
  onUpdateClient: (updated: Client) => void;
  onToggleClientStatus?: (client: Client) => void;
  onAddClient: () => void;
  onEditClient: (client: Client) => void;
  onDeleteClient?: (client: Client) => void;
  onClearAllClients?: () => void;
  onViewClientKYC: (client: Client) => void;
  onOpenExcelImport?: () => void;
  onOpenAreaManager?: () => void;
  onOpenDiscountManager?: () => void;
  onViewDueCard?: (client: Client) => void;
  onEditClientDue?: (client: Client) => void;
  onClearAllDues?: () => void;
  onViewStatement?: (client: Client) => void;
}

export const ExcelSheetView: React.FC<ExcelSheetViewProps> = ({
  businessLine = 'wifi',
  clients,
  areas: savedAreas = [],
  currentMonth,
  onUpdateClient,
  onToggleClientStatus,
  onAddClient,
  onEditClient,
  onDeleteClient,
  onClearAllClients,
  onViewClientKYC,
  onOpenExcelImport,
  onOpenAreaManager,
  onOpenDiscountManager,
  onViewDueCard,
  onEditClientDue,
  onClearAllDues,
  onViewStatement,
}) => {
  const isDish = businessLine === 'dish';
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterArea, setFilterArea] = useState<string>('all');
  const [filterSubArea, setFilterSubArea] = useState<string>('all');
  const [sortField, setSortField] = useState<keyof Client>('serial');
  const [sortAsc, setSortAsc] = useState(true);

  useEffect(() => {
    setFilterArea('all');
    setFilterSubArea('all');
  }, [businessLine]);

  const areas = Array.from(
    new Set([...savedAreas, ...clients.map((c) => c.area)])
  ).filter(Boolean);

  const subAreas = useMemo(() => {
    const map = getSubAreasMap(businessLine);
    const seen = new Set<string>();
    const list: string[] = [];
    const addSub = (raw?: string) => {
      const val = (raw || '').trim();
      if (!val || seen.has(val.toLowerCase())) return;
      seen.add(val.toLowerCase());
      list.push(val);
    };

    if (filterArea !== 'all') {
      const targetKey = filterArea.trim().toLowerCase();
      Object.entries(map).forEach(([k, vals]) => {
        if (k.trim().toLowerCase() === targetKey) {
          vals.forEach(addSub);
        }
      });
      clients.forEach((c) => {
        if ((c.area || '').trim().toLowerCase() === targetKey) {
          addSub(c.subArea);
        }
      });
    } else {
      Object.values(map).forEach((vals) => vals.forEach(addSub));
      clients.forEach((c) => addSub(c.subArea));
    }
    return list;
  }, [businessLine, clients, filterArea]);

  const filtered = clients.filter((c) => {
    if (filterStatus === 'due_2plus') {
      if (!isClientTwoOrMoreMonthsDue(c, currentMonth)) return false;
    } else if (filterStatus === 'due') {
      if (getClientTotalDue(c, currentMonth) <= 0) return false;
    } else if (filterStatus !== 'all' && c.status !== filterStatus) {
      return false;
    }
    if (
      filterArea !== 'all' &&
      (c.area || '').trim().toLowerCase() !== filterArea.trim().toLowerCase()
    ) {
      return false;
    }
    if (
      filterSubArea !== 'all' &&
      (c.subArea || '').trim().toLowerCase() !== filterSubArea.trim().toLowerCase()
    ) {
      return false;
    }

    if (search.trim() !== '') {
      const q = search.toLowerCase();
      return (
        c.clientName.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.pppoeUsername.toLowerCase().includes(q) ||
        c.mobile.includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.ipAddress.includes(q) ||
        c.fatherName.toLowerCase().includes(q) ||
        (c.subArea || '').toLowerCase().includes(q) ||
        c.boxNo.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    const aVal = a[sortField];
    const bVal = b[sortField];
    if (typeof aVal === 'string') {
      return sortAsc
        ? (aVal as string).localeCompare(bVal as string)
        : (bVal as string).localeCompare(aVal as string);
    }
    if (typeof aVal === 'number') {
      return sortAsc ? (aVal as number) - (bVal as number) : (bVal as number) - (aVal as number);
    }
    return 0;
  });

  const toggleSort = (field: keyof Client) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const handleToggleStatus = (client: Client) => {
    if (onToggleClientStatus) {
      onToggleClientStatus(client);
      return;
    }
    const newStatus: ClientStatus = client.status === 'active' ? 'inactive' : 'active';
    const updated: Client = {
      ...client,
      status: newStatus,
      inactiveReason: newStatus === 'active' ? undefined : client.inactiveReason,
      currentMonthBill: getEffectiveMonthlyBill({ ...client, status: newStatus }),
    };
    onUpdateClient(updated);
  };

  const handleExportCSV = () => {
    const headers = isDish
      ? [
          'Serial', 'Client ID', 'Card No', 'Status', 'OFF Reason', 'Client Name', "Father's Name",
          'Mobile', 'Area', 'Address', 'Package', 'Package Fee', 'Monthly Discount', 'Net Monthly Bill',
          'Previous Due', 'Paid This Month', 'Total Due', 'Due Months', 'Paid Until', 'Notes',
        ]
      : [
          'Serial', 'Client ID', 'Status', 'Client Name', "Father's Name", 'Mobile',
          'Area', 'Address', 'Box No', 'IP Address', 'PPPoE Username',
          'Connection Date', 'Package', 'Package Fee', 'Monthly Discount', 'Net Monthly Bill',
          'Previous Due', 'Paid This Month',
          'Total Due', 'Router Model', 'Router IP', 'Router Pass', 'NID Number', 'Emergency Contact',
        ];

    const rows = sorted.map((c) =>
      isDish
        ? [
            c.serial,
            `"${c.id}"`,
            `"${c.pppoeUsername || c.id}"`,
            c.status === 'active' ? 'ACTIVE (ON)' : 'INACTIVE (OFF)',
            `"${(c.inactiveReason || '').replace(/"/g, '""')}"`,
            `"${c.clientName}"`,
            `"${c.fatherName}"`,
            `"${c.mobile}"`,
            `"${c.area}"`,
            `"${formatClientAddress(c).replace(/"/g, '""')}"`,
            `"${c.packageSpeed}"`,
            c.monthlyFee,
            getClientDiscountAmount(c),
            getEffectiveMonthlyBill(c),
            c.previousDue || 0,
            c.paidThisMonth || 0,
            getClientTotalDue(c, currentMonth),
            getClientDueMonthsCount(c, currentMonth),
            `"${c.paidUntilMonth || ''}"`,
            `"${(c.kyc?.notes || '').replace(/"/g, '""')}"`,
          ]
        : [
            c.serial,
            `"${c.id}"`,
            c.status === 'active' ? 'ACTIVE (ON)' : 'INACTIVE (OFF)',
            `"${c.clientName}"`,
            `"${c.fatherName}"`,
            `"${c.mobile}"`,
            `"${c.area}"`,
            `"${formatClientAddress(c).replace(/"/g, '""')}"`,
            `"${c.subArea?.trim() || c.boxNo || ''}"`,
            `"${c.ipAddress}"`,
            `"${c.pppoeUsername}"`,
            c.connectionDate,
            `"${c.packageSpeed}"`,
            c.monthlyFee,
            getClientDiscountAmount(c),
            getEffectiveMonthlyBill(c),
            c.previousDue || 0,
            c.paidThisMonth || 0,
            getClientTotalDue(c, currentMonth),
            `"${c.router?.model || ''}"`,
            `"${c.router?.ip || ''}"`,
            `"${c.router?.password || ''}"`,
            `"${c.kyc?.nidNumber || ''}"`,
            `"${c.kyc?.emergencyContact || ''}"`,
          ]
    );

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `SCN_${isDish ? 'Dish' : 'WiFi'}_Clients_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const twoPlusDueCount = clients.filter((c) => isClientTwoOrMoreMonthsDue(c, currentMonth)).length;

  const totalMonthlyBilling = clients.reduce((sum, c) => sum + getEffectiveMonthlyBill(c), 0);
  const totalCollectedSoFar = clients.reduce((sum, c) => sum + (c.paidThisMonth || 0), 0);
  const totalPendingBalance = clients.reduce((sum, c) => sum + getClientTotalDue(c, currentMonth), 0);

  return (
    <div className="max-w-[1600px] mx-auto p-3 sm:p-5 space-y-4 sm:space-y-5">
      {/* Header Control Card */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-[#0b3b8c] to-[#1354b8] text-white px-4 sm:px-5 py-3.5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <h1 className="text-sm sm:text-lg font-extrabold">
                {isDish ? 'ডিশ ক্লায়েন্ট ডেটাবেজ শিট (৳২০০/মাস)' : 'ক্লায়েন্ট ডেটাবেজ ও ফুল KYC শিট'}
              </h1>
              <p className="text-[11px] text-sky-100">
                {isDish
                  ? 'কার্ড নং/ID, নাম, পিতার নাম, মোবাইল, ঠিকানা, ৳৫০০=৩ মাস Paid ও লাইন OFF কারণ'
                  : 'গ্রাহক তথ্য, ON/OFF স্ট্যাটাস, বকেয়া ও রাউটার এক্সেস'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            {onOpenDiscountManager && (
              <button
                type="button"
                onClick={onOpenDiscountManager}
                className="min-h-[40px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-white font-bold text-xs cursor-pointer transition"
              >
                <Percent className="w-3.5 h-3.5 text-amber-200" />
                <span>ডিসকাউন্ট</span>
              </button>
            )}

            {onOpenAreaManager && (
              <button
                type="button"
                onClick={onOpenAreaManager}
                className="min-h-[40px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs cursor-pointer transition"
              >
                <MapPin className="w-3.5 h-3.5 text-amber-300" />
                <span>এলাকা ম্যানেজ</span>
              </button>
            )}

            {onOpenExcelImport && (
              <button
                type="button"
                onClick={onOpenExcelImport}
                className="min-h-[40px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#092b6b] font-extrabold text-xs shadow-xs cursor-pointer transition"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Excel ইমপোর্ট</span>
              </button>
            )}

            <span className="min-h-[40px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 text-[#092b6b] font-extrabold text-xs shadow-xs">
              <span>চলতি মাস: {currentMonth}</span>
            </span>

            <button
              type="button"
              onClick={handleExportCSV}
              className="min-h-[40px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs shadow-xs cursor-pointer transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV এক্সপোর্ট</span>
            </button>

            <button
              type="button"
              onClick={onAddClient}
              className="min-h-[40px] w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 text-[#092b6b] font-extrabold text-xs shadow-xs cursor-pointer transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>নতুন ক্লায়েন্ট</span>
            </button>

            {onClearAllDues && totalPendingBalance > 0 && (
              <button
                type="button"
                onClick={onClearAllDues}
                className="min-h-[40px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#092b6b] font-extrabold text-xs shadow-xs cursor-pointer transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>সকল বকেয়া মুছুন (৳০)</span>
              </button>
            )}

            {onClearAllClients && clients.length > 0 && (
              <button
                type="button"
                onClick={onClearAllClients}
                className="min-h-[40px] flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs cursor-pointer transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>সব ডিলিট</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-3.5 sm:p-4 space-y-4">
          {/* Metric Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 tabular-nums">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-bold text-slate-600 block">মোট ক্লায়েন্ট</span>
              <span className="text-base sm:text-lg font-black text-[#092b6b]">{clients.length} জন</span>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <span className="text-[11px] font-bold text-emerald-700 block">সক্রিয় (ON)</span>
              <span className="text-base sm:text-lg font-black text-emerald-700">{clients.filter((c) => c.status === 'active').length} জন</span>
            </div>
            <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200">
              <span className="text-[11px] font-bold text-rose-700 block">বন্ধ (OFF)</span>
              <span className="text-base sm:text-lg font-black text-rose-700">{clients.filter((c) => c.status === 'inactive').length} জন</span>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200">
              <span className="text-[11px] font-bold text-indigo-700 block">মাসিক বিল</span>
              <span className="text-base sm:text-lg font-black text-indigo-900">৳{totalMonthlyBilling.toLocaleString('en-IN')}</span>
            </div>
            <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200">
              <span className="text-[11px] font-bold text-teal-700 block">মোট আদায়</span>
              <span className="text-base sm:text-lg font-black text-teal-700">৳{totalCollectedSoFar.toLocaleString('en-IN')}</span>
            </div>
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
              <span className="text-[11px] font-bold text-amber-800 block">মোট বকেয়া</span>
              <span className="text-base sm:text-lg font-black text-amber-700">৳{totalPendingBalance.toLocaleString('en-IN')}</span>
              {isDish && twoPlusDueCount > 0 && (
                <span className="text-[10px] font-extrabold text-rose-700 block">
                  ⚠️ {twoPlusDueCount} জন ২+ মাস বকেয়া
                </span>
              )}
            </div>
          </div>

          {/* Search & Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  isDish
                    ? 'নাম, পিতার নাম, কার্ড নং, ID, মোবাইল বা ঠিকানা দিয়ে খুঁজুন...'
                    : 'নাম, মোবাইল, PPPoE, আইপি, বক্স বা ঠিকানা দিয়ে খুঁজুন...'
                }
                className="w-full min-h-[44px] bg-[#f8fbff] border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm sm:text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full min-h-[44px] bg-[#f8fbff] border border-slate-200 rounded-xl px-3 py-2 text-sm sm:text-xs text-slate-800 font-semibold focus:outline-none focus:border-blue-500"
            >
              <option value="all">সব স্ট্যাটাস (All)</option>
              <option value="due">বকেয়া বাকি আছে (Due)</option>
              {isDish && (
                <option value="due_2plus">⚠️ পরপর ২+ মাস বকেয়া ({twoPlusDueCount} জন)</option>
              )}
              <option value="active">শুধুমাত্র সক্রিয় (ON)</option>
              <option value="inactive">শুধুমাত্র বন্ধ (OFF)</option>
            </select>

            <select
              value={filterArea}
              onChange={(e) => {
                setFilterArea(e.target.value);
                setFilterSubArea('all');
              }}
              className="w-full min-h-[44px] bg-[#f8fbff] border border-slate-200 rounded-xl px-3 py-2 text-sm sm:text-xs text-slate-800 font-semibold focus:outline-none focus:border-blue-500"
            >
              <option value="all">সব এলাকা ({areas.length} টি)</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <select
              value={filterSubArea}
              onChange={(e) => setFilterSubArea(e.target.value)}
              className="w-full min-h-[44px] bg-[#f8fbff] border border-emerald-200 rounded-xl px-3 py-2 text-sm sm:text-xs text-slate-800 font-semibold focus:outline-none focus:border-emerald-600"
            >
              <option value="all">
                {filterArea !== 'all'
                  ? `${filterArea} — সব পাড়া (${subAreas.length})`
                  : `সব পাড়া / সাব-এলাকা (${subAreas.length})`}
              </option>
              {subAreas.map((sa) => (
                <option key={sa} value={sa}>
                  {sa}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* MOBILE CARD LIST (< md) */}
      <div className="md:hidden space-y-3">
        {sorted.map((client) => {
          const disc = getClientDiscountAmount(client);
          const netFee = Math.max(0, client.monthlyFee - disc);
          const totalDue = getClientTotalDue(client, currentMonth);
          const advCredit = getClientAdvanceBalance(client, currentMonth);
          const dueMonths = getClientDueMonthsCount(client, currentMonth);
          const isTwoPlusDue = isDish && dueMonths >= 2;
          const routerHref = client.router.ip.startsWith('http')
            ? client.router.ip
            : `http://${client.router.ip}`;

          return (
            <div
              key={client.id}
              className={`bg-white border rounded-2xl p-3.5 shadow-xs space-y-3 ${
                client.status === 'inactive'
                  ? 'border-rose-300 bg-rose-50/40'
                  : isTwoPlusDue
                  ? 'border-amber-400 bg-amber-50/40'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onEditClient(client)}
                    title="গ্রাহকের তথ্য ও প্যাকেজ সম্পাদনা"
                    className="shrink-0 rounded-xl cursor-pointer hover:opacity-90 transition focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <ClientAvatar
                      name={client.clientName}
                      src={client.kyc.photoUrl}
                      sizeClass="w-11 h-11 rounded-xl"
                      accent={isDish ? 'purple' : 'blue'}
                    />
                  </button>
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-slate-900 truncate flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditClient(client)}
                        title="গ্রাহকের তথ্য ও প্যাকেজ সম্পাদনা"
                        className="truncate text-left hover:text-[#0d47a1] hover:underline cursor-pointer"
                      >
                        {client.clientName}
                      </button>
                      {isTwoPlusDue && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-800 text-[10px] font-black shrink-0">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          <span>{dueMonths}+ মাস বকেয়া</span>
                        </span>
                      )}
                      {disc > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black shrink-0">
                          -৳{disc} ছাড়
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">পিতা: {client.fatherName}</div>
                    <button
                      type="button"
                      onClick={() => onEditClient(client)}
                      title="গ্রাহকের তথ্য ও প্যাকেজ সম্পাদনা"
                      className="block max-w-full text-left text-[11px] font-mono font-bold text-[#0d47a1] truncate hover:underline cursor-pointer"
                    >
                      {isDish ? `${client.id} · কার্ড: ${client.pppoeUsername}` : `${client.id} · ${client.pppoeUsername}`}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(client)}
                    className={`min-h-[36px] min-w-[54px] px-3 rounded-xl text-xs font-black text-white cursor-pointer ${
                      client.status === 'active' ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  >
                    {client.status === 'active' ? 'ON' : 'OFF'}
                  </button>
                  {isDish && client.status !== 'active' && client.inactiveReason && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold max-w-[110px] truncate">
                      {client.inactiveReason}
                    </span>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>{formatClientAddress(client)}</span>
                {!isDish && (
                  <>
                    <span>·</span>
                      <button
                        type="button"
                        onClick={() => onEditClient(client)}
                        title="গ্রাহকের তথ্য ও প্যাকেজ সম্পাদনা"
                        className="font-mono font-bold text-[#0d47a1] hover:underline cursor-pointer"
                      >
                        {client.ipAddress}
                      </button>
                  </>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-xl p-2.5 text-center border border-slate-100 tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-500">প্যাকেজ/নেট বিল</div>
                  <div className="text-xs font-black text-slate-900">
                    ৳{netFee}
                    {disc > 0 && (
                      <span className="ml-1 text-[10px] line-through text-slate-400">৳{client.monthlyFee}</span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">জমা</div>
                  <div className="text-xs font-black text-emerald-700">
                    {client.paidThisMonth > 0 ? `৳${client.paidThisMonth}` : '৳0'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">মোট বকেয়া</div>
                  {onEditClientDue ? (
                    <button
                      type="button"
                      onClick={() => onEditClientDue(client)}
                      title="বকেয়া এডিট করুন"
                      className={`text-xs font-black underline decoration-dotted cursor-pointer ${
                        totalDue > 0 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {totalDue > 0 ? `৳${totalDue} ✎` : advCredit > 0 ? `অগ্রিম ৳${advCredit} ✎` : 'Paid ✎'}
                    </button>
                  ) : (
                    <div className={`text-xs font-black ${totalDue > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                      {totalDue > 0 ? `৳${totalDue}` : advCredit > 0 ? `অগ্রিম ৳${advCredit}` : 'Paid'}
                    </div>
                  )}
                </div>
              </div>

              <div className={`grid gap-2 ${
                isDish
                  ? onDeleteClient
                    ? 'grid-cols-4'
                    : 'grid-cols-3'
                  : onDeleteClient
                  ? 'grid-cols-5'
                  : 'grid-cols-4'
              }`}>
                <a
                  href={`tel:${client.mobile}`}
                  className="min-h-[44px] flex flex-col items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold"
                >
                  <Phone className="w-3.5 h-3.5 mb-0.5" />
                  <span>কল</span>
                </a>
                {!isDish && (
                  <a
                    href={routerHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] flex flex-col items-center justify-center rounded-xl bg-blue-50 text-[#0d47a1] border border-blue-200 text-[10px] font-bold"
                  >
                    <Router className="w-3.5 h-3.5 mb-0.5" />
                    <span>রাউটার</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onEditClient(client)}
                  className="min-h-[44px] flex flex-col items-center justify-center rounded-xl bg-slate-100 text-slate-800 border border-slate-200 text-[10px] font-bold cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5 mb-0.5" />
                  <span>এডিট</span>
                </button>
                <button
                  type="button"
                  onClick={() => onViewClientKYC(client)}
                  className="min-h-[44px] flex flex-col items-center justify-center rounded-xl bg-[#0b3b8c] text-white text-[10px] font-bold cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 mb-0.5" />
                  <span>{isDish ? 'প্রোফাইল' : 'KYC'}</span>
                </button>
                {onDeleteClient && (
                  <button
                    type="button"
                    onClick={() => onDeleteClient(client)}
                    className="min-h-[44px] flex flex-col items-center justify-center rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 mb-0.5" />
                    <span>ডিলিট</span>
                  </button>
                )}
              </div>
              {(onViewStatement || (client.status === 'active' && totalDue > 0 && onViewDueCard)) && (
                <div className="flex flex-wrap gap-2">
                  {onViewStatement && (
                    <button
                      type="button"
                      onClick={() => onViewStatement(client)}
                      className="flex-1 min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer transition"
                    >
                      <History className="w-3.5 h-3.5 text-amber-300" />
                      <span>পেমেন্ট স্টেটমেন্ট</span>
                    </button>
                  )}
                  {client.status === 'active' && totalDue > 0 && onViewDueCard && (
                    <button
                      type="button"
                      onClick={() => onViewDueCard(client)}
                      className="flex-1 min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-extrabold cursor-pointer transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>বকেয়া কার্ড</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {sorted.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl py-10 text-center text-slate-500 text-xs">
            কোনো গ্রাহক মেলেনি।
          </div>
        )}
      </div>

      {/* DESKTOP SPREADSHEET TABLE (md+) */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto max-h-[650px] overflow-y-auto">
          <table className="w-full text-left text-xs whitespace-nowrap border-collapse tabular-nums">
            <thead className="sticky top-0 z-20 bg-[#0b3b8c] text-white font-bold shadow">
              <tr className="divide-x divide-blue-800">
                <th className="py-3 px-3 text-center cursor-pointer hover:bg-blue-900 w-12" onClick={() => toggleSort('serial')}>
                  <div className="flex items-center justify-center gap-1">
                    <span>SL</span>
                    <ArrowUpDown className="w-3 h-3 text-sky-300" />
                  </div>
                </th>
                <th className="py-3 px-3 cursor-pointer hover:bg-blue-900" onClick={() => toggleSort('id')}>
                  <div className="flex items-center gap-1">
                    <span>{isDish ? 'ID ও কার্ড নং' : 'Client ID'}</span>
                    <ArrowUpDown className="w-3 h-3 text-sky-300" />
                  </div>
                </th>
                <th className="py-3 px-3 text-center">{isDish ? 'Status ও কারণ' : 'Status'}</th>
                <th className="py-3 px-3 cursor-pointer hover:bg-blue-900" onClick={() => toggleSort('clientName')}>
                  <div className="flex items-center gap-1">
                    <span>Client &amp; Father Name</span>
                    <ArrowUpDown className="w-3 h-3 text-sky-300" />
                  </div>
                </th>
                <th className="py-3 px-3">Mobile</th>
                <th className="py-3 px-3">{isDish ? 'এলাকা ও পাড়া' : 'Area & Box/Para'}</th>
                {!isDish && <th className="py-3 px-3">PPPoE</th>}
                {!isDish && <th className="py-3 px-3">IP Address</th>}
                <th className="py-3 px-3">Package</th>
                <th className="py-3 px-3 text-right cursor-pointer hover:bg-blue-900" onClick={() => toggleSort('monthlyFee')}>
                  Fee
                </th>
                <th className="py-3 px-3 text-right">Prev Due</th>
                <th className="py-3 px-3 text-right">Paid</th>
                <th className="py-3 px-3 text-right bg-[#092b6b]">Total Due</th>
                {!isDish && <th className="py-3 px-3">Router Remote Access</th>}
                {!isDish && <th className="py-3 px-3 text-center">KYC</th>}
                <th className="py-3 px-3 text-center sticky right-0 bg-[#0b3b8c] z-10">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-800">
              {sorted.map((client, idx) => {
                const disc = getClientDiscountAmount(client);
                const netFee = Math.max(0, client.monthlyFee - disc);
                const totalDue = getClientTotalDue(client, currentMonth);
                const advCredit = getClientAdvanceBalance(client, currentMonth);
                const dueMonths = getClientDueMonthsCount(client, currentMonth);
                const isTwoPlusDue = isDish && dueMonths >= 2;

                return (
                  <tr
                    key={client.id}
                    className={`divide-x divide-slate-100 transition ${
                      client.status === 'inactive'
                        ? 'bg-rose-50/70'
                        : isTwoPlusDue
                        ? 'bg-amber-50/70 hover:bg-amber-100/60'
                        : idx % 2 === 0
                        ? 'bg-white hover:bg-blue-50/60'
                        : 'bg-[#f8fbff] hover:bg-blue-50/80'
                    }`}
                  >
                    <td className="py-2.5 px-3 text-center font-bold text-slate-500">{client.serial}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#0d47a1]">
                      <button
                        type="button"
                        onClick={() => onEditClient(client)}
                        title="গ্রাহকের তথ্য ও প্যাকেজ সম্পাদনা"
                        className="hover:underline cursor-pointer text-left"
                      >
                        <div>{client.id}</div>
                        {isDish && client.pppoeUsername && client.pppoeUsername !== client.id && (
                          <div className="text-[10px] font-semibold text-purple-800">
                            কার্ড: {client.pppoeUsername}
                          </div>
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(client)}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-black text-white transition cursor-pointer ${
                          client.status === 'active' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                        }`}
                      >
                        <span>{client.status === 'active' ? 'ON' : 'OFF'}</span>
                      </button>
                      {isDish && client.status !== 'active' && client.inactiveReason && (
                        <div className="mt-1 text-[10px] font-bold text-rose-800 bg-rose-100 border border-rose-200 px-1.5 py-0.5 rounded max-w-[140px] truncate mx-auto" title={client.inactiveReason}>
                          {client.inactiveReason}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => onEditClient(client)}
                        title="গ্রাহকের তথ্য ও প্যাকেজ সম্পাদনা"
                        className="flex items-center gap-2.5 text-left group cursor-pointer"
                      >
                        <ClientAvatar
                          name={client.clientName}
                          src={client.kyc.photoUrl}
                          sizeClass="w-8 h-8 rounded-lg"
                          textClass="text-[11px]"
                          accent={isDish ? 'purple' : 'blue'}
                        />
                        <div>
                          <div className="font-bold text-slate-900 group-hover:text-[#0d47a1] group-hover:underline flex items-center gap-1.5">
                            <span>{client.clientName}</span>
                            {isTwoPlusDue && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-800 text-[10px] font-black">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                <span>{dueMonths}+ মাস</span>
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500">পিতা: {client.fatherName}</div>
                        </div>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{client.mobile}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{client.area}</div>
                      {(() => {
                        const boxOrPara = client.subArea?.trim() || client.boxNo?.trim() || '';
                        const formattedAddr = formatClientAddress(client);
                        return (
                          <>
                            {boxOrPara ? (
                              <span className="text-[10px] font-bold text-blue-700 block">
                                {boxOrPara}
                              </span>
                            ) : null}
                            <span
                              className="text-[10px] text-slate-500 max-w-[200px] truncate block"
                              title={formattedAddr}
                            >
                              {formattedAddr}
                            </span>
                          </>
                        );
                      })()}
                    </td>
                    {!isDish && (
                      <td className="py-2.5 px-3 font-mono font-bold text-[#0d47a1]">
                        <button
                          type="button"
                          onClick={() => onEditClient(client)}
                          title="গ্রাহকের তথ্য ও প্যাকেজ সম্পাদনা"
                          className="hover:underline cursor-pointer text-left"
                        >
                          {client.pppoeUsername}
                        </button>
                      </td>
                    )}
                    {!isDish && (
                      <td className="py-2.5 px-3 font-mono text-slate-600">
                        <button
                          type="button"
                          onClick={() => onEditClient(client)}
                          title="গ্রাহকের তথ্য ও প্যাকেজ সম্পাদনা"
                          className="font-mono text-[#0d47a1] hover:underline cursor-pointer text-left"
                        >
                          {client.ipAddress}
                        </button>
                      </td>
                    )}
                    <td className="py-2.5 px-3 font-semibold text-slate-700">
                      <div>{client.packageSpeed}</div>
                      {isDish && (
                        <div className="text-[9px] text-purple-700 font-bold">৳৫০০ = ৩ মাস</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                      <div>৳{netFee}</div>
                      {disc > 0 && (
                        <div className="text-[9px] font-bold text-emerald-700">
                          ৳{client.monthlyFee} - ৳{disc} ছাড়
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-amber-600">
                      {client.previousDue > 0 ? `৳${client.previousDue}` : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-600">
                      <div>{client.paidThisMonth > 0 ? `৳${client.paidThisMonth}` : '-'}</div>
                      {client.paidUntilMonth && (
                        <div className="text-[9px] font-bold text-purple-800">{client.paidUntilMonth} পর্যন্ত</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right bg-slate-50">
                      {onEditClientDue ? (
                        <button
                          type="button"
                          onClick={() => onEditClientDue(client)}
                          title="বকেয়া (Due) সরাসরি এডিট করুন"
                          className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          {totalDue > 0 ? (
                            <span className="font-black text-rose-600 text-sm">৳{totalDue} ✎</span>
                          ) : advCredit > 0 ? (
                            <span className="text-emerald-700 font-black text-xs inline-flex items-center gap-1">
                              <CheckCircle className="w-3.5 h-3.5" /> অগ্রিম ৳{advCredit} ✎
                            </span>
                          ) : (
                            <span className="text-emerald-600 font-bold text-xs inline-flex items-center gap-1">
                              <CheckCircle className="w-3.5 h-3.5" /> Paid ✎
                            </span>
                          )}
                        </button>
                      ) : totalDue > 0 ? (
                        <span className="font-black text-rose-600 text-sm">৳{totalDue}</span>
                      ) : advCredit > 0 ? (
                        <span className="text-emerald-700 font-black text-xs inline-flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" /> অগ্রিম ৳{advCredit}
                        </span>
                      ) : (
                        <span className="text-emerald-600 font-bold text-xs inline-flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" /> Paid
                        </span>
                      )}
                    </td>
                    {!isDish && (
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <a
                            href={client.router.ip.startsWith('http') ? client.router.ip : `http://${client.router.ip}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 text-[#0d47a1] font-mono text-[11px] border border-blue-200 transition"
                          >
                            <Router className="w-3 h-3" />
                            <span>{client.router.ip}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                          <span className="text-[10px] text-slate-500 font-mono truncate max-w-[70px]">
                            {client.router.password}
                          </span>
                        </div>
                      </td>
                    )}
                    {!isDish && (
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => onViewClientKYC(client)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#092b6b] text-[11px] font-bold border border-blue-200 cursor-pointer"
                        >
                          <Shield className="w-3 h-3 text-blue-600" />
                          <span>{client.kyc.nidNumber ? 'NID ✓' : 'View'}</span>
                        </button>
                      </td>
                    )}
                    <td className="py-2.5 px-3 text-center sticky right-0 bg-white z-10 shadow-sm">
                      <div className="flex items-center justify-center gap-1.5">
                        {onViewStatement && (
                          <button
                            type="button"
                            onClick={() => onViewStatement(client)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white cursor-pointer"
                            title="গ্রাহকের পেমেন্ট স্টেটমেন্ট (৬ মাস / ১২ মাস / কাস্টম)"
                          >
                            <History className="w-3.5 h-3.5 text-amber-300" />
                          </button>
                        )}
                        {client.status === 'active' && totalDue > 0 && onViewDueCard && (
                          <button
                            type="button"
                            onClick={() => onViewDueCard(client)}
                            className="p-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white cursor-pointer"
                            title="বকেয়া কার্ড (WhatsApp)"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditClient(client)}
                          className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                          title="সম্পাদনা"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onViewClientKYC(client)}
                          className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                          title="বিস্তারিত"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {onDeleteClient && (
                          <button
                            type="button"
                            onClick={() => onDeleteClient(client)}
                            className="p-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                            title="গ্রাহক ডিলিট"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {sorted.length === 0 && (
          <div className="py-12 text-center text-slate-500 text-xs">কোনো গ্রাহক মেলেনি।</div>
        )}
      </div>
    </div>
  );
};
