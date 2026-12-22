import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  BusinessLine,
  Client,
  Collector,
  CollectionRecord,
  Complaint,
  EditRequest,
  ExpenseRecord,
  MonthlySnapshot,
  PortalNotice,
} from '../types/isp';
import {
  EXPENSE_CATEGORIES,
  getClientDiscountAmount,
  getEffectiveMonthlyBillForMonth,
  getClientTotalDue,
  getClientAdvanceBalance,
  getClientDueMonthsCount,
  isClientTwoOrMoreMonthsDue,
  getSubAreasMap,
} from '../utils/storage';
import {
  compareMonths,
  getCalendarCurrentMonthBn,
  getDishCollectionMonthBn,
  parseMonthToSerial,
} from '../utils/months';
import { formatClientAddress } from '../utils/institutionalBill';
import { SCNLogo } from './SCNLogo';
import { ClientAvatar } from './ClientAvatar';
import { PWAInstallButton } from './PWAInstallButton';
import { NoticeBanner } from './NoticeBanner';
import {
  Users,
  Wifi,
  Tv,
  Ban,
  BadgeDollarSign,
  CheckCircle2,
  Clock,
  Plus,
  Printer,
  Edit,
  Eye,
  BarChart3,
  Receipt,
  User,
  Settings,
  FileSpreadsheet,
  FileEdit,
  Search,
  QrCode,
  Wrench,
  Phone,
  ArrowUpRight,
  Smartphone,
  Upload,
  MapPin,
  Trash2,
  UserCog,
  MessageCircle,
  Percent,
  Edit3,
  Router,
  Calendar,
  Wallet,
  TrendingDown,
  Megaphone,
  History,
  LayoutGrid,
  ChevronRight,
  Banknote,
  BellRing,
  Package,
  AlertTriangle,
  Building2,
  FileText,
  CreditCard,
  CalendarClock,
  Send,
  Activity,
  DatabaseBackup,
  RotateCcw,
  Globe,
  Facebook,
} from 'lucide-react';

interface AdminDashboardProps {
  businessLine: BusinessLine;
  clients: Client[];
  collectors: Collector[];
  collections: CollectionRecord[];
  editRequests: EditRequest[];
  expenses: ExpenseRecord[];
  monthlySnapshots: MonthlySnapshot[];
  complaints: Complaint[];
  notices?: PortalNotice[];
  currentMonth: string;
  onNavigateToExcel: () => void;
  onNavigateToPrint: (month?: string) => void;
  onNavigateToCollector: (collectorId: string) => void;
  onNavigateToComplaints: () => void;
  onOpenEditModal: (receipt: CollectionRecord, request: EditRequest) => void;
  onAddClient: () => void;
  onEditClient: (client: Client) => void;
  onOpenClientBilling?: (client: Client) => void;
  onDeleteClient?: (client: Client) => void;
  onViewClientKYC: (client: Client) => void;
  onToggleClientStatus: (client: Client) => void;
  onViewReceipt: (receipt: CollectionRecord) => void;
  onOpenGasModal: () => void;
  onOpenClientAppModal?: () => void;
  onOpenExcelImport?: () => void;
  onOpenAreaManager?: () => void;
  onOpenCollectorManager?: () => void;
  onOpenWhatsAppModal?: () => void;
  onOpenDiscountManager?: () => void;
  onOpenRouterManager?: () => void;
  onOpenNoticeModal?: () => void;
  onOpenWebsiteSettingsModal?: () => void;
  onOpenFacebookCardsModal?: () => void;
  onOpenSettlementModal?: () => void;
  onOpenReminderModal?: () => void;
  onOpenInventoryModal?: () => void;
  onOpenMikrotikModal?: () => void;
  onOpenInstitutionalBill?: (client?: Client) => void;
  onEditOrDeleteCollection?: (record: CollectionRecord) => void;
  onViewDueCard?: (client: Client) => void;
  onEditClientDue?: (client: Client) => void;
  onResetClientBill?: (client: Client) => void;
  onResetCollectionEntry?: (receipt: CollectionRecord) => void;
  onResetCollectionsBatch?: (receipts: CollectionRecord[]) => void;
  onClearAllDues?: () => void;
  pendingOnlinePayCount?: number;
  pendingServiceReqCount?: number;
  lowStockCount?: number;
  onViewStatement?: (client?: Client) => void;
  onOpenPaymentServiceRequests?: () => void;
  onOpenBillingAutomation?: () => void;
  onOpenBulkBroadcast?: () => void;
  onOpenFiberMonitor?: () => void;
  onOpenDailyClosingBackup?: () => void;
  onAddExpense: (data: {
    month: string;
    date: string;
    category: string;
    title: string;
    amount: number;
    notes?: string;
  }) => void;
  onUpdateExpense: (expense: ExpenseRecord) => void;
  onDeleteExpense: (expenseId: string) => void;
}

type DashboardSection = 'overview' | 'clients' | 'expenses' | 'collections';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  businessLine,
  clients,
  collectors,
  collections,
  editRequests,
  expenses,
  monthlySnapshots,
  complaints,
  notices = [],
  currentMonth,
  onNavigateToExcel,
  onNavigateToPrint,
  onNavigateToCollector,
  onNavigateToComplaints,
  onOpenEditModal,
  onAddClient,
  onEditClient,
  onOpenClientBilling,
  onDeleteClient,
  onViewClientKYC,
  onToggleClientStatus,
  onViewReceipt,
  onOpenGasModal,
  onOpenClientAppModal,
  onOpenExcelImport,
  onOpenAreaManager,
  onOpenCollectorManager,
  onOpenWhatsAppModal,
  onOpenDiscountManager,
  onOpenRouterManager,
  onOpenNoticeModal,
  onOpenWebsiteSettingsModal,
  onOpenFacebookCardsModal,
  onOpenSettlementModal,
  onOpenReminderModal,
  onOpenInventoryModal,
  onOpenMikrotikModal,
  onOpenInstitutionalBill,
  onEditOrDeleteCollection,
  onViewDueCard,
  onEditClientDue,
  onResetClientBill,
  onResetCollectionEntry,
  onResetCollectionsBatch,
  onClearAllDues,
  pendingOnlinePayCount = 0,
  pendingServiceReqCount = 0,
  lowStockCount = 0,
  onViewStatement,
  onOpenPaymentServiceRequests,
  onOpenBillingAutomation,
  onOpenBulkBroadcast,
  onOpenFiberMonitor,
  onOpenDailyClosingBackup,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [activeSection, setActiveSection] = useState<DashboardSection>('overview');
  const [tableSearch, setTableSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [subAreaFilter, setSubAreaFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'due' | 'due_2plus' | 'active' | 'inactive'>('all');

  useEffect(() => {
    setAreaFilter('all');
    setSubAreaFilter('all');
  }, [businessLine]);
  const [collectionSearch, setCollectionSearch] = useState('');
  const [collectionCollectorFilter, setCollectionCollectorFilter] = useState<string>('all');
  const [activeKpiKey, setActiveKpiKey] = useState<string | null>(null);
  const [resetConfirmClient, setResetConfirmClient] = useState<Client | null>(null);
  const [singleResetConfirmReceipt, setSingleResetConfirmReceipt] = useState<CollectionRecord | null>(null);
  const [batchResetConfirmOpen, setBatchResetConfirmOpen] = useState(false);

  const workspaceRef = useRef<HTMLDivElement | null>(null);

  // Expense form states
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);

  useEffect(() => {
    setSelectedMonth(currentMonth);
    setCollectionCollectorFilter('all');
    setAreaFilter('all');
    setActiveKpiKey(null);
  }, [currentMonth, businessLine]);

  // All selectable months: ONLY current calendar month and past months (never unstarted future months)
  const availableMonths = useMemo(() => {
    const calendarMonth = getCalendarCurrentMonthBn();
    const set = new Set<string>([currentMonth]);
    monthlySnapshots.forEach((s) => {
      if (s.month) set.add(s.month);
    });
    collections.forEach((c) => {
      if (c.month) set.add(c.month);
    });
    expenses.forEach((e) => {
      if (e.month) set.add(e.month);
    });
    return Array.from(set)
      .filter((m) => {
        const cmp = compareMonths(m, calendarMonth);
        return cmp === null || cmp <= 0;
      })
      .sort((a, b) => {
        const sa = parseMonthToSerial(a) ?? 0;
        const sb = parseMonthToSerial(b) ?? 0;
        return sb - sa;
      });
  }, [currentMonth, monthlySnapshots, collections, expenses]);

  const isViewingCurrentMonth = selectedMonth === currentMonth;
  const activeSnapshot = useMemo(
    () =>
      !isViewingCurrentMonth
        ? monthlySnapshots.find((s) => s.month === selectedMonth) || null
        : null,
    [isViewingCurrentMonth, monthlySnapshots, selectedMonth]
  );

  // Resolve active dataset for selectedMonth
  const viewClients = useMemo(() => {
    if (isViewingCurrentMonth) return clients;
    if (activeSnapshot) return activeSnapshot.clients;
    const recs = collections.filter((c) => c.month === selectedMonth);
    return clients.map((c) => {
      const paidForMonth = recs
        .filter((r) => r.clientId === c.id)
        .reduce((sum, r) => sum + r.amount, 0);
      return {
        ...c,
        paidThisMonth: paidForMonth,
      };
    });
  }, [isViewingCurrentMonth, activeSnapshot, clients, collections, selectedMonth]);

  const viewCollections = useMemo(() => {
    const fromAll = collections.filter((c) => c.month === selectedMonth);
    if (isViewingCurrentMonth) return fromAll;
    if (activeSnapshot && activeSnapshot.collections.length >= fromAll.length) {
      return activeSnapshot.collections;
    }
    return fromAll;
  }, [isViewingCurrentMonth, activeSnapshot, collections, selectedMonth]);

  const viewExpenses = useMemo(() => {
    const fromAll = expenses.filter((e) => e.month === selectedMonth);
    if (isViewingCurrentMonth) return fromAll;
    if (activeSnapshot && fromAll.length === 0) return activeSnapshot.expenses;
    return fromAll;
  }, [isViewingCurrentMonth, activeSnapshot, expenses, selectedMonth]);

  const activeClients = viewClients.filter((c) => c.status === 'active');
  const inactiveClients = viewClients.filter((c) => c.status === 'inactive');
  const dueClients = useMemo(
    () =>
      viewClients
        .filter((c) => getClientTotalDue(c, selectedMonth) > 0)
        .sort((a, b) => getClientTotalDue(b, selectedMonth) - getClientTotalDue(a, selectedMonth)),
    [viewClients, selectedMonth]
  );
  const twoPlusDueClients = useMemo(
    () => viewClients.filter((c) => isClientTwoOrMoreMonthsDue(c, selectedMonth)),
    [viewClients, selectedMonth]
  );

  const clientAreas = useMemo(() => {
    const set = new Set<string>();
    viewClients.forEach((c) => {
      if (c.area?.trim()) set.add(c.area.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [viewClients]);

  const clientSubAreas = useMemo(() => {
    const map = getSubAreasMap(businessLine);
    const seen = new Set<string>();
    const list: string[] = [];
    const addSub = (raw?: string) => {
      const val = (raw || '').trim();
      if (!val || seen.has(val.toLowerCase())) return;
      seen.add(val.toLowerCase());
      list.push(val);
    };

    if (areaFilter !== 'all') {
      const targetKey = areaFilter.trim().toLowerCase();
      Object.entries(map).forEach(([k, vals]) => {
        if (k.trim().toLowerCase() === targetKey) {
          vals.forEach(addSub);
        }
      });
      viewClients.forEach((c) => {
        if ((c.area || '').trim().toLowerCase() === targetKey) {
          addSub(c.subArea);
        }
      });
    } else {
      Object.values(map).forEach((vals) => vals.forEach(addSub));
      viewClients.forEach((c) => addSub(c.subArea));
    }
    return list;
  }, [businessLine, viewClients, areaFilter]);

  const totalMonthlyBilled = activeClients.reduce(
    (sum, c) => sum + getEffectiveMonthlyBillForMonth(c, selectedMonth),
    0
  );
  const totalArrears = viewClients.reduce((sum, c) => sum + (c.previousDue || 0), 0);
  const totalExpectedRevenue = totalMonthlyBilled + totalArrears;

  const totalCollectedSoFar = viewCollections.reduce((sum, c) => sum + c.amount, 0);
  const totalExpenseAmount = viewExpenses.reduce((sum, e) => sum + e.amount, 0);
  const netCashBalance = totalCollectedSoFar - totalExpenseAmount;
  const totalPendingDue = viewClients.reduce(
    (sum, c) => sum + getClientTotalDue(c, selectedMonth),
    0
  );
  const collectionPct =
    totalExpectedRevenue > 0
      ? Math.min(100, Math.round((totalCollectedSoFar / totalExpectedRevenue) * 100))
      : 0;
  const activePct =
    viewClients.length > 0 ? Math.round((activeClients.length / viewClients.length) * 100) : 0;

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    viewExpenses.forEach((exp) => {
      map.set(exp.category, (map.get(exp.category) || 0) + exp.amount);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [viewExpenses]);

  const collectorTotals = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        isKnownCollector: boolean;
        total: number;
        count: number;
        cash: number;
        bkash: number;
        nagad: number;
        bank: number;
      }
    >();

    collectors.forEach((col) => {
      map.set(col.id, {
        id: col.id,
        name: col.name,
        isKnownCollector: true,
        total: 0,
        count: 0,
        cash: 0,
        bkash: 0,
        nagad: 0,
        bank: 0,
      });
    });

    viewCollections.forEach((rec) => {
      const rawCid = (rec.collectorId || '').trim();
      const upperCid = rawCid.toUpperCase();
      const mappedCid =
        upperCid === 'COLLECTOR_1' || upperCid === 'COLLECTOR-1'
          ? 'C1'
          : upperCid === 'COLLECTOR_2' || upperCid === 'COLLECTOR-2'
          ? 'C2'
          : rawCid;
      const matchedCollector =
        collectors.find((c) => c.id.trim().toUpperCase() === mappedCid.toUpperCase()) ||
        collectors.find(
          (c) =>
            rec.collectorName &&
            c.name.trim().toLowerCase() === rec.collectorName.trim().toLowerCase()
        );
      const key = matchedCollector?.id || mappedCid || rec.collectorName || 'ADMIN';
      const existing = map.get(key) || {
        id: key,
        name: rec.collectorName || key,
        isKnownCollector: false,
        total: 0,
        count: 0,
        cash: 0,
        bkash: 0,
        nagad: 0,
        bank: 0,
      };
      existing.total += rec.amount;
      existing.count += 1;
      if (rec.method === 'Cash') existing.cash += rec.amount;
      else if (rec.method === 'bKash') existing.bkash += rec.amount;
      else if (rec.method === 'Nagad') existing.nagad += rec.amount;
      else if (rec.method === 'Bank') existing.bank += rec.amount;
      map.set(key, existing);
    });

    return Array.from(map.values());
  }, [collectors, viewCollections]);

  const pendingRequests = editRequests.filter((r) => r.status === 'pending');

  const filteredClients = useMemo(
    () =>
      viewClients.filter((c) => {
        if (
          areaFilter !== 'all' &&
          (c.area || '').trim().toLowerCase() !== areaFilter.trim().toLowerCase()
        ) {
          return false;
        }
        if (
          subAreaFilter !== 'all' &&
          (c.subArea || '').trim().toLowerCase() !== subAreaFilter.trim().toLowerCase()
        ) {
          return false;
        }
        if (statusFilter === 'due_2plus') {
          if (!isClientTwoOrMoreMonthsDue(c, selectedMonth)) return false;
        } else if (statusFilter === 'due') {
          if (getClientTotalDue(c, selectedMonth) <= 0) return false;
        } else if (statusFilter !== 'all' && c.status !== statusFilter) {
          return false;
        }
        if (!tableSearch.trim()) return true;
        const q = tableSearch.toLowerCase();
        return (
          c.clientName.toLowerCase().includes(q) ||
          (c.fatherName || '').toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q) ||
          c.pppoeUsername.toLowerCase().includes(q) ||
          c.mobile.includes(q) ||
          c.area.toLowerCase().includes(q) ||
          (c.subArea || '').toLowerCase().includes(q) ||
          (c.address || '').toLowerCase().includes(q)
        );
      }),
    [viewClients, areaFilter, subAreaFilter, statusFilter, selectedMonth, tableSearch]
  );

  const maxVal = Math.max(totalExpectedRevenue, totalCollectedSoFar, totalExpenseAmount, 1);
  const billBarPct = Math.max(10, Math.round((totalExpectedRevenue / maxVal) * 100));
  const colBarPct = Math.max(6, Math.round((totalCollectedSoFar / maxVal) * 100));
  const expBarPct = Math.max(6, Math.round((totalExpenseAmount / maxVal) * 100));
  const dueBarPct = Math.max(6, Math.round((totalPendingDue / maxVal) * 100));

  const latestReceipt: CollectionRecord | null = viewCollections[0] || null;
  const openComplaints = complaints.filter((c) => c.status !== 'solved');
  const solvedComplaints = complaints.filter((c) => c.status === 'solved');
  const isDish = businessLine === 'dish';

  const scrollToWorkspace = () => {
    window.setTimeout(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleKpiAction = (
    key: 'all' | 'active' | 'inactive' | 'demand' | 'collected' | 'expense' | 'net' | 'due'
  ) => {
    setActiveKpiKey(key);
    if (key === 'all' || key === 'demand') {
      setStatusFilter('all');
      setActiveSection('clients');
      scrollToWorkspace();
    } else if (key === 'active') {
      setStatusFilter('active');
      setActiveSection('clients');
      scrollToWorkspace();
    } else if (key === 'inactive') {
      setStatusFilter('inactive');
      setActiveSection('clients');
      scrollToWorkspace();
    } else if (key === 'due') {
      setStatusFilter('due');
      setActiveSection('clients');
      scrollToWorkspace();
    } else if (key === 'collected') {
      setCollectionCollectorFilter('all');
      setActiveSection('collections');
      scrollToWorkspace();
    } else if (key === 'expense' || key === 'net') {
      setActiveSection('expenses');
      scrollToWorkspace();
    }
  };

  // Progress ring math
  const ringRadius = 28;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (collectionPct / 100) * ringCircumference;

  const handleSaveExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.round(Number(expAmount) || 0);
    if (!expTitle.trim() || num <= 0) return;

    if (editingExpense) {
      onUpdateExpense({
        ...editingExpense,
        title: expTitle.trim(),
        category: expCategory,
        amount: num,
        date: expDate,
        notes: expNotes.trim() || undefined,
      });
      setEditingExpense(null);
    } else {
      onAddExpense({
        month: selectedMonth,
        date: expDate,
        category: expCategory,
        title: expTitle.trim(),
        amount: num,
        notes: expNotes.trim() || undefined,
      });
    }
    setExpTitle('');
    setExpAmount('');
    setExpNotes('');
  };

  const filteredMonthlyCollections = useMemo(() => {
    const qCol = collectionSearch.trim().toLowerCase();
    return viewCollections.filter((c) => {
      if (collectionCollectorFilter !== 'all') {
        const key = c.collectorId || c.collectorName || 'ADMIN';
        if (key !== collectionCollectorFilter) return false;
      }
      if (!qCol) return true;
      return (
        c.clientName.toLowerCase().includes(qCol) ||
        c.pppoeUsername.toLowerCase().includes(qCol) ||
        c.clientId.toLowerCase().includes(qCol) ||
        c.id.toLowerCase().includes(qCol) ||
        c.collectorName.toLowerCase().includes(qCol)
      );
    });
  }, [viewCollections, collectionCollectorFilter, collectionSearch]);

  const filteredCollectorTotal = filteredMonthlyCollections.reduce((sum, r) => sum + r.amount, 0);

  return (
    <div className="p-3 sm:p-5 lg:p-6 space-y-5 max-w-[1440px] mx-auto">
      {/* EXECUTIVE WORKSPACE HEADER */}
      <section
        className={`rounded-xl p-4 sm:p-5 text-white border ${
          isDish
            ? 'bg-[#2d1054] border-purple-900'
            : 'bg-[#0f2347] border-slate-800'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 border ${
                isDish
                  ? 'bg-purple-500/20 border-purple-400/30 text-purple-200'
                  : 'bg-blue-500/20 border-blue-400/30 text-sky-200'
              }`}
            >
              {isDish ? <Tv className="w-5 h-5" /> : <Wifi className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 font-medium">
                <span>{isDish ? 'Dish Cable TV' : 'WiFi Broadband'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {isDish
                    ? `বিল: ${selectedMonth} (আদায়: ${getDishCollectionMonthBn(selectedMonth)})`
                    : selectedMonth}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">সক্রিয় হার {activePct}%</span>
              </div>
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white mt-0.5 leading-snug">
                {isDish ? 'ডিশ লাইন ড্যাশবোর্ড ও বিলিং' : 'ওয়াইফাই ইন্টারনেট ড্যাশবোর্ড'}
              </h1>
              <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
                মোট {viewClients.length} গ্রাহক · {activeClients.length} সচল · {inactiveClients.length} বন্ধ · বকেয়া {dueClients.length} জন
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 pt-3 lg:pt-0 border-t border-white/10 lg:border-t-0">
            {/* Month Selector */}
            <div className="flex items-center gap-2 bg-white/10 border border-white/15 rounded-lg px-3 py-2">
              <Calendar className="w-4 h-4 text-amber-300 shrink-0" />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="মাস নির্বাচন করুন"
                className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer"
              >
                {availableMonths.map((m) => (
                  <option key={m} value={m} className="text-slate-900">
                    {m}{' '}
                    {m === currentMonth
                      ? isDish
                        ? `(চলতি বিল • ${getDishCollectionMonthBn(m)}-এ আদায়)`
                        : '(চলতি মাস)'
                      : '(পূর্ববর্তী)'}
                  </option>
                ))}
              </select>
            </div>

            {/* Collection Progress Ring + Cash Readout */}
            <div className="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-black/20 border border-white/10">
              <div className="relative w-[62px] h-[62px] shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 72 72">
                  <circle
                    cx="36"
                    cy="36"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.16)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="36"
                    cy="36"
                    r={ringRadius}
                    fill="none"
                    stroke={isDish ? '#c4b5fd' : '#34d399'}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center font-bold text-xs tabular-nums">
                  {collectionPct}%
                </div>
              </div>
              <div className="text-left tabular-nums">
                <div className="text-[11px] text-slate-300">আদায় · নিট জমা</div>
                <div className="text-base font-bold text-white leading-tight">
                  ৳{totalCollectedSoFar.toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-emerald-300 font-semibold">
                  নিট: ৳{netCashBalance.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Complaints Shortcut */}
            <button
              type="button"
              onClick={onNavigateToComplaints}
              className="min-h-[42px] flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Wrench className="w-4 h-4 text-amber-600" />
              <span className="tabular-nums">
                অভিযোগ: {openComplaints.length} খোলা / {solvedComplaints.length} সমাধান
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Historical Month Indicator Banner */}
      {!isViewingCurrentMonth && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-indigo-950 font-semibold">
            <History className="w-4 h-4 text-indigo-700 shrink-0" />
            <span className="tabular-nums">
              পূর্ববর্তী মাসের হিসাব দেখছেন: <strong>{selectedMonth}</strong> · আয় ৳{totalCollectedSoFar.toLocaleString('en-IN')} − খরচ ৳{totalExpenseAmount.toLocaleString('en-IN')} = নিট ৳{netCashBalance.toLocaleString('en-IN')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedMonth(currentMonth)}
            className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-semibold cursor-pointer whitespace-nowrap"
          >
            চলতি মাসে ফিরুন ({currentMonth})
          </button>
        </div>
      )}

      {/* Active Notice Board & PWA Install */}
      <NoticeBanner notices={notices} viewer="admin" businessLine={businessLine} compact />
      <PWAInstallButton variant="banner" />

      {/* Pending Edit Request Alert */}
      {pendingRequests.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
              <FileEdit className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-amber-950 text-xs sm:text-sm">
                {pendingRequests.length} টি বিল সংশোধন অনুমোদনের অপেক্ষায়
              </h3>
              <p className="text-xs text-amber-800 tabular-nums">
                {pendingRequests[0].collectorName} · {pendingRequests[0].clientName} (৳{pendingRequests[0].originalAmount} &rarr; ৳{pendingRequests[0].requestedAmount})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const rec = collections.find((c) => c.id === pendingRequests[0].receiptId);
              if (rec) onOpenEditModal(rec, pendingRequests[0]);
            }}
            className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            পর্যালোচনা ও অনুমোদন
          </button>
        </div>
      )}

      {/* KPI OVERVIEW — 2 CLEAN 4-COLUMN ROWS, FULL VISIBILITY, ZERO TRUNCATION */}
      <section aria-label="মূল পরিসংখ্যান" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => handleKpiAction('all')}
          className={`text-left bg-white rounded-xl border p-4 hover:border-blue-400 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
            activeKpiKey === 'all' ? 'border-blue-600 ring-2 ring-blue-100' : 'border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">মোট গ্রাহক</div>
            <div className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {viewClients.length} <span className="text-sm font-semibold text-slate-500">জন</span>
            </div>
            <div className="text-[11px] font-medium text-blue-700 mt-1.5 flex items-center gap-0.5">
              <span>তালিকা দেখুন</span>
              <ChevronRight className="w-3 h-3" />
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleKpiAction('active')}
          className={`text-left bg-white rounded-xl border p-4 hover:border-emerald-400 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
            activeKpiKey === 'active' ? 'border-emerald-600 ring-2 ring-emerald-100' : 'border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">সচল সংযোগ (ON)</div>
            <div className="text-xl sm:text-2xl font-bold text-emerald-700 tabular-nums mt-1">
              {activeClients.length} <span className="text-sm font-semibold text-emerald-600/80">জন</span>
            </div>
            <div className="text-[11px] font-medium text-slate-500 mt-1.5 tabular-nums">
              সক্রিয় {activePct}% · দেখুন &rarr;
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            {isDish ? <Tv className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleKpiAction('inactive')}
          className={`text-left bg-white rounded-xl border p-4 hover:border-rose-400 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
            activeKpiKey === 'inactive' ? 'border-rose-600 ring-2 ring-rose-100' : 'border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">বন্ধ সংযোগ (OFF)</div>
            <div className="text-xl sm:text-2xl font-bold text-rose-700 tabular-nums mt-1">
              {inactiveClients.length} <span className="text-sm font-semibold text-rose-600/80">জন</span>
            </div>
            <div className="text-[11px] font-medium text-rose-700 mt-1.5">
              বন্ধ তালিকা দেখুন &rarr;
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
            <Ban className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleKpiAction('demand')}
          className={`text-left bg-white rounded-xl border p-4 hover:border-indigo-400 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
            activeKpiKey === 'demand' ? 'border-indigo-600 ring-2 ring-indigo-100' : 'border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">মোট দাবি (Demand)</div>
            <div className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1">
              ৳{totalExpectedRevenue.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] font-medium text-slate-500 mt-1.5 tabular-nums">
              মাসিক ৳{totalMonthlyBilled.toLocaleString('en-IN')} + বকেয়া ৳{totalArrears.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <BadgeDollarSign className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleKpiAction('collected')}
          className={`text-left bg-white rounded-xl border p-4 hover:border-emerald-400 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
            activeKpiKey === 'collected' ? 'border-emerald-600 ring-2 ring-emerald-100' : 'border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">মোট আয় (Collected)</div>
            <div className="text-xl sm:text-2xl font-bold text-emerald-700 tabular-nums mt-1">
              ৳{totalCollectedSoFar.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] font-medium text-emerald-700 mt-1.5 tabular-nums">
              {viewCollections.length} টি রশিদ ({collectionPct}%) &rarr;
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleKpiAction('expense')}
          className={`text-left bg-white rounded-xl border p-4 hover:border-rose-400 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
            activeKpiKey === 'expense' ? 'border-rose-600 ring-2 ring-rose-100' : 'border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">মোট খরচ (Expense)</div>
            <div className="text-xl sm:text-2xl font-bold text-rose-700 tabular-nums mt-1">
              ৳{totalExpenseAmount.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] font-medium text-rose-700 mt-1.5 tabular-nums">
              {viewExpenses.length} টি ভাউচার দেখুন &rarr;
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
            <TrendingDown className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleKpiAction('net')}
          className={`text-left bg-white rounded-xl border p-4 hover:border-blue-400 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
            activeKpiKey === 'net' ? 'border-blue-700 ring-2 ring-blue-100' : 'border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">নিট জমা (আয় − খরচ)</div>
            <div
              className={`text-xl sm:text-2xl font-bold tabular-nums mt-1 ${
                netCashBalance >= 0 ? 'text-[#0f2347]' : 'text-rose-700'
              }`}
            >
              ৳{netCashBalance.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] font-medium text-blue-700 mt-1.5">
              আয়-ব্যয় হিসাব দেখুন &rarr;
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#0f2347] flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleKpiAction('due')}
          className={`text-left bg-white rounded-xl border p-4 hover:border-amber-400 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
            activeKpiKey === 'due' ? 'border-amber-600 ring-2 ring-amber-100' : 'border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">বকেয়া বাকি (Due)</div>
            <div className="text-xl sm:text-2xl font-bold text-amber-700 tabular-nums mt-1">
              ৳{totalPendingDue.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] font-medium text-amber-700 mt-1.5 tabular-nums">
              {dueClients.length} জন বকেয়া গ্রাহক
              {isDish && twoPlusDueClients.length > 0
                ? ` · ${twoPlusDueClients.length} জন ২+ মাস`
                : ''}{' '}
              &rarr;
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
        </button>
      </section>

      {/* ORGANIZED WORKSPACE SWITCHER BAR */}
      <div
        ref={workspaceRef}
        className="scroll-mt-16 bg-white rounded-xl border border-slate-200 p-2 flex flex-col md:flex-row md:items-center justify-between gap-2.5"
      >
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveSection('overview')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'overview'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>সারসংক্ষেপ (Overview)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('clients')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              activeSection === 'clients'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>গ্রাহক তালিকা ({viewClients.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('expenses')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              activeSection === 'expenses'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5" />
            <span>খরচ ও আয়-ব্যয় ({viewExpenses.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('collections')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              activeSection === 'collections'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>কালেকশন লগ ({viewCollections.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateToCollector(collectors[0]?.id || 'C1')}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#0f2347] hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Receipt className="w-3.5 h-3.5 text-amber-300" />
            <span>বিল আদায়</span>
          </button>

          <button
            type="button"
            onClick={onAddClient}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>নতুন গ্রাহক</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateToPrint(selectedMonth)}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span>PDF রিপোর্ট</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: OVERVIEW WORKSPACE */}
      {activeSection === 'overview' && (
        <div className="space-y-5">
          {/* Clean Professional Tool & Shortcut Strip */}
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">দ্রুত টুলস ও পরিচালনা</h2>
                <p className="text-xs text-slate-500">গ্রাহক, ডিসকাউন্ট, এলাকা, কালেক্টর ও সিস্টেম সেটিংস</p>
              </div>
              {onOpenExcelImport && (
                <button
                  type="button"
                  onClick={onOpenExcelImport}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Excel ইমপোর্ট</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
              {onOpenSettlementModal && (
                <button
                  type="button"
                  onClick={onOpenSettlementModal}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Banknote className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span className="truncate">ক্যাশ হ্যান্ডওভার</span>
                </button>
              )}

              {onOpenReminderModal && (
                <button
                  type="button"
                  onClick={onOpenReminderModal}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="truncate">বকেয়া রিমাইন্ডার</span>
                </button>
              )}

              {onOpenInstitutionalBill && (
                <button
                  type="button"
                  onClick={() => onOpenInstitutionalBill()}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-[#0f2347] shrink-0" />
                  <span className="truncate">প্রাতিষ্ঠানিক বিল</span>
                </button>
              )}

              {onOpenInventoryModal && (
                <button
                  type="button"
                  onClick={onOpenInventoryModal}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Package className="w-4 h-4 text-blue-700 shrink-0" />
                    <span className="truncate">স্টক ও মালামাল</span>
                  </span>
                  {lowStockCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black tabular-nums shrink-0">
                      {lowStockCount}
                    </span>
                  )}
                </button>
              )}

              {onOpenPaymentServiceRequests && (
                <button
                  type="button"
                  onClick={onOpenPaymentServiceRequests}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <CreditCard className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="truncate">অনলাইন পেমেন্ট ও রিকোয়েস্ট</span>
                  </span>
                  {pendingOnlinePayCount + pendingServiceReqCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black tabular-nums shrink-0">
                      {pendingOnlinePayCount + pendingServiceReqCount}
                    </span>
                  )}
                </button>
              )}

              {onViewStatement && (
                <button
                  type="button"
                  onClick={() => onViewStatement()}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <History className="w-4 h-4 text-[#0f2347] shrink-0" />
                  <span className="truncate">গ্রাহক স্টেটমেন্ট</span>
                </button>
              )}

              {onOpenBillingAutomation && (
                <button
                  type="button"
                  onClick={onOpenBillingAutomation}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <CalendarClock className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="truncate">অটো বিলিং কাটঅফ</span>
                </button>
              )}

              {onOpenBulkBroadcast && (
                <button
                  type="button"
                  onClick={onOpenBulkBroadcast}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate">বাল্ক WhatsApp</span>
                </button>
              )}

              {onOpenFiberMonitor && (
                <button
                  type="button"
                  onClick={onOpenFiberMonitor}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Activity className="w-4 h-4 text-sky-700 shrink-0" />
                  <span className="truncate">ফাইবার ও OLT সিগন্যাল</span>
                </button>
              )}

              {onOpenDailyClosingBackup && (
                <button
                  type="button"
                  onClick={onOpenDailyClosingBackup}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <DatabaseBackup className="w-4 h-4 text-indigo-700 shrink-0" />
                  <span className="truncate">দৈনিক ক্লোজিং ও ব্যাকআপ</span>
                </button>
              )}

              {!isDish && onOpenMikrotikModal && (
                <button
                  type="button"
                  onClick={onOpenMikrotikModal}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Router className="w-4 h-4 text-indigo-700 shrink-0" />
                  <span className="truncate">MikroTik ও OLT পোর্টাল</span>
                </button>
              )}

              {onOpenDiscountManager && (
                <button
                  type="button"
                  onClick={onOpenDiscountManager}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Percent className="w-4 h-4 text-teal-600 shrink-0" />
                  <span className="truncate">ডিসকাউন্ট</span>
                </button>
              )}

              {onOpenAreaManager && (
                <button
                  type="button"
                  onClick={onOpenAreaManager}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="truncate">এলাকা ম্যানেজ</span>
                </button>
              )}

              {onOpenCollectorManager && (
                <button
                  type="button"
                  onClick={onOpenCollectorManager}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <UserCog className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="truncate">কালেক্টর ম্যানেজ</span>
                </button>
              )}

              {!isDish && onOpenRouterManager && (
                <button
                  type="button"
                  onClick={onOpenRouterManager}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Router className="w-4 h-4 text-cyan-700 shrink-0" />
                  <span className="truncate">রাউটার ম্যানেজ</span>
                </button>
              )}

              {onOpenWhatsAppModal && (
                <button
                  type="button"
                  onClick={onOpenWhatsAppModal}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate">WhatsApp রশিদ</span>
                </button>
              )}

              {onOpenNoticeModal && (
                <button
                  type="button"
                  onClick={onOpenNoticeModal}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Megaphone className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="truncate">নোটিশ বোর্ড</span>
                </button>
              )}

              {onOpenWebsiteSettingsModal && (
                <button
                  type="button"
                  onClick={onOpenWebsiteSettingsModal}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[#092b6b] text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Globe className="w-4 h-4 text-[#0b3b8c] shrink-0" />
                  <span className="truncate">ওয়েবসাইট ও অফার</span>
                </button>
              )}

              {onOpenFacebookCardsModal && (
                <button
                  type="button"
                  onClick={onOpenFacebookCardsModal}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-[#1877F2]/10 hover:bg-[#1877F2]/20 border border-[#1877F2]/30 text-[#0b4ca8] text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Facebook className="w-4 h-4 text-[#1877F2] shrink-0" />
                  <span className="truncate">Facebook ফটো কার্ড</span>
                </button>
              )}

              <button
                type="button"
                onClick={onNavigateToExcel}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-blue-700 shrink-0" />
                <span className="truncate">Excel ও KYC</span>
              </button>

              <button
                type="button"
                onClick={onNavigateToComplaints}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Wrench className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="truncate">সাপোর্ট ও অভিযোগ</span>
              </button>

              {onOpenClientAppModal && (
                <button
                  type="button"
                  onClick={onOpenClientAppModal}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-purple-700 shrink-0" />
                  <span className="truncate">গ্রাহক App &amp; QR</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenGasModal}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4 text-slate-600 shrink-0" />
                <span className="truncate">Sheet Script</span>
              </button>
            </div>
          </div>

          {/* 2-Column Balanced Analytics + Collectors & Latest Receipt */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Financial Flow + Collector Breakdown */}
            <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 flex flex-col">
              <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                  <BarChart3 className="w-4 h-4 text-blue-700" />
                  <span>মাসিক আর্থিক প্রবাহ ও কালেক্টর রিপোর্ট</span>
                </div>
                <span className="text-xs font-medium text-slate-500">{selectedMonth}</span>
              </div>

              <div className="p-4 flex-1 grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
                {/* Bar Chart */}
                <div className="sm:col-span-6 space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-blue-600"></span> দাবি
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600"></span> আয়
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-rose-600"></span> খরচ
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-amber-500"></span> বকেয়া
                    </span>
                  </div>

                  <div className="h-48 border-b border-l border-slate-200 px-3 pt-6 flex items-end justify-around gap-2 bg-slate-50/70 rounded-tr-lg">
                    <div className="flex flex-col items-center w-14 h-full justify-end">
                      <span className="text-[10px] font-bold text-slate-700 mb-1 tabular-nums">
                        ৳{totalExpectedRevenue.toLocaleString('en-IN')}
                      </span>
                      <div style={{ height: `${billBarPct}%` }} className="w-full rounded-t bg-blue-600" />
                    </div>
                    <div className="flex flex-col items-center w-14 h-full justify-end">
                      <span className="text-[10px] font-bold text-emerald-700 mb-1 tabular-nums">
                        ৳{totalCollectedSoFar.toLocaleString('en-IN')}
                      </span>
                      <div style={{ height: `${colBarPct}%` }} className="w-full rounded-t bg-emerald-600" />
                    </div>
                    <div className="flex flex-col items-center w-14 h-full justify-end">
                      <span className="text-[10px] font-bold text-rose-700 mb-1 tabular-nums">
                        ৳{totalExpenseAmount.toLocaleString('en-IN')}
                      </span>
                      <div style={{ height: `${expBarPct}%` }} className="w-full rounded-t bg-rose-600" />
                    </div>
                    <div className="flex flex-col items-center w-14 h-full justify-end">
                      <span className="text-[10px] font-bold text-amber-700 mb-1 tabular-nums">
                        ৳{totalPendingDue.toLocaleString('en-IN')}
                      </span>
                      <div style={{ height: `${dueBarPct}%` }} className="w-full rounded-t bg-amber-500" />
                    </div>
                  </div>
                </div>

                {/* Collector-wise Summary List */}
                <div className="sm:col-span-6 divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden max-h-[250px] overflow-y-auto">
                  {collectorTotals.map((entry) => (
                    <div key={entry.id} className="p-3 bg-white hover:bg-slate-50 transition-colors space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                            <User className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {entry.name}{' '}
                              <span className="text-[11px] font-mono text-slate-400">({entry.id})</span>
                            </div>
                            <div className="text-sm font-bold text-emerald-700 tabular-nums">
                              ৳{entry.total.toLocaleString('en-IN')}{' '}
                              <span className="text-[11px] font-medium text-slate-500">
                                · {entry.count} রশিদ
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setCollectionCollectorFilter(entry.id);
                              setActiveSection('collections');
                              scrollToWorkspace();
                            }}
                            className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition-colors"
                          >
                            রশিদ
                          </button>
                          {entry.isKnownCollector && (
                            <button
                              type="button"
                              onClick={() => onNavigateToCollector(entry.id)}
                              title="কালেক্টর পোর্টাল খুলুন"
                              className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums pl-10">
                        <span>Cash ৳{entry.cash.toLocaleString('en-IN')}</span>
                        {entry.bkash > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>bKash ৳{entry.bkash.toLocaleString('en-IN')}</span>
                          </>
                        )}
                        {entry.nagad > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Nagad ৳{entry.nagad.toLocaleString('en-IN')}</span>
                          </>
                        )}
                        {entry.bank > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Bank ৳{entry.bank.toLocaleString('en-IN')}</span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Latest Payment Receipt */}
            <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 flex flex-col">
              <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                  <Receipt className="w-4 h-4 text-blue-700" />
                  <span>সর্বশেষ পেমেন্ট রশিদ</span>
                </div>
                {latestReceipt && (
                  <div className="flex items-center gap-2">
                    {onEditOrDeleteCollection && (
                      <button
                        type="button"
                        onClick={() => onEditOrDeleteCollection(latestReceipt)}
                        className="px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold cursor-pointer"
                      >
                        এডিট / ডিলিট
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onViewReceipt(latestReceipt)}
                      className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      QR প্রিন্ট &rarr;
                    </button>
                  </div>
                )}
              </div>

              {latestReceipt ? (
                <div
                  onClick={() => onViewReceipt(latestReceipt)}
                  className="p-4 flex-1 flex flex-col justify-between bg-slate-50/50 cursor-pointer hover:bg-slate-50 transition-colors space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <SCNLogo variant="receipt" size="sm" showTagline={false} />
                    <div className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-800">
                      <QrCode className="w-8 h-8" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs bg-white p-3.5 rounded-lg border border-slate-200 tabular-nums">
                    <div>
                      <div className="text-[11px] text-slate-500">রশিদ নং</div>
                      <div className="font-mono font-bold text-slate-900 truncate">{latestReceipt.id}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">তারিখ · মাধ্যম</div>
                      <div className="font-semibold text-slate-800">
                        {new Date(latestReceipt.date).toLocaleDateString('en-GB')} · {latestReceipt.method}
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-100">
                      <div className="text-[11px] text-slate-500">গ্রাহক · কালেক্টর</div>
                      <div className="font-bold text-slate-900 truncate">{latestReceipt.clientName}</div>
                      <div className="text-[11px] text-slate-500 truncate">{latestReceipt.collectorName}</div>
                    </div>
                    <div className="pt-2 border-t border-slate-100 text-right">
                      <div className="text-[11px] text-slate-500">পরিশোধিত</div>
                      <div className="text-base font-bold text-emerald-700">
                        ৳{latestReceipt.amount.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-6 flex-1 flex flex-col items-center justify-center text-center bg-slate-50/50 text-slate-500 space-y-2">
                  <Receipt className="w-8 h-8 text-slate-300" />
                  <div className="text-xs font-semibold text-slate-700">এখনো কোনো পেমেন্ট রশিদ নেই</div>
                  <p className="text-[11px] text-slate-500">বিল আদায় করলে এখানে সর্বশেষ QR রশিদ দেখাবে।</p>
                </div>
              )}
            </div>
          </div>

          {/* Actionable Preview: Top Due Clients & Quick Jump */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  বকেয়া বিল সারসংক্ষেপ ({dueClients.length} জন)
                </h3>
                <p className="text-xs text-slate-500">সর্বোচ্চ বকেয়া থাকা গ্রাহকদের দ্রুত তালিকা</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter(dueClients.length > 0 ? 'due' : 'all');
                  setActiveSection('clients');
                  scrollToWorkspace();
                }}
                className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                সব গ্রাহক দেখুন ({viewClients.length}) &rarr;
              </button>
            </div>

            {dueClients.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                এই মাসে কোনো গ্রাহকের বকেয়া বাকি নেই।
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {dueClients.slice(0, 5).map((c) => {
                  const due = getClientTotalDue(c, selectedMonth);
                  return (
                    <div
                      key={c.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ClientAvatar
                          name={c.clientName}
                          src={c.kyc.photoUrl}
                          sizeClass="w-9 h-9 rounded-lg"
                          accent={isDish ? 'purple' : 'blue'}
                        />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                            {c.clientName}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate tabular-nums">
                            <span className="font-mono">{c.id}</span> · {c.area} · {c.mobile}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span className="text-sm font-bold text-rose-700">৳{due.toLocaleString('en-IN')}</span>
                        {isViewingCurrentMonth && onEditClientDue && (
                          <button
                            type="button"
                            onClick={() => onEditClientDue(c)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            এডিট
                          </button>
                        )}
                        {c.status === 'active' && onViewDueCard && (
                          <button
                            type="button"
                            onClick={() => onViewDueCard(c)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            WhatsApp
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: CLIENT DIRECTORY WORKSPACE */}
      {activeSection === 'clients' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900 text-sm sm:text-base tabular-nums">
                গ্রাহক তালিকা – {selectedMonth} ({filteredClients.length} জন)
              </h2>
              <p className="text-xs text-slate-500">
                {isViewingCurrentMonth
                  ? 'নাম/আইডি সার্চ করুন, এলাকা ফিল্টার করুন অথবা সংযোগ ON/OFF পরিবর্তন করুন'
                  : 'পূর্ববর্তী মাসের সংরক্ষিত স্ন্যাপশট রেকর্ড দেখছেন'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="নাম, আইডি, PPPoE, মোবাইল..."
                  className="w-full sm:w-56 min-h-[40px] bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 text-xs rounded-lg pl-9 pr-3 focus:outline-none focus:border-blue-600"
                />
              </div>

              {clientAreas.length > 0 && (
                <select
                  value={areaFilter}
                  onChange={(e) => {
                    setAreaFilter(e.target.value);
                    setSubAreaFilter('all');
                  }}
                  aria-label="এলাকা ফিল্টার"
                  className="min-h-[40px] bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold rounded-lg px-2.5 focus:outline-none focus:border-blue-600 cursor-pointer"
                >
                  <option value="all">সকল এলাকা</option>
                  {clientAreas.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
              )}

              {(clientSubAreas.length > 0 || areaFilter !== 'all') && (
                <select
                  value={subAreaFilter}
                  onChange={(e) => setSubAreaFilter(e.target.value)}
                  aria-label="সাব-এলাকা / পাড়া ফিল্টার"
                  className="min-h-[40px] bg-emerald-50/70 border border-emerald-200 text-slate-800 text-xs font-semibold rounded-lg px-2.5 focus:outline-none focus:border-emerald-600 cursor-pointer"
                >
                  <option value="all">
                    {areaFilter !== 'all'
                      ? `${areaFilter} — সব পাড়া (${clientSubAreas.length})`
                      : `সকল পাড়া (${clientSubAreas.length})`}
                  </option>
                  {clientSubAreas.map((sa) => (
                    <option key={sa} value={sa}>
                      {sa}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                {(isDish
                  ? (['all', 'due', 'due_2plus', 'active', 'inactive'] as const)
                  : (['all', 'due', 'active', 'inactive'] as const)
                ).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`min-h-[32px] px-2.5 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                      statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {st === 'all'
                      ? 'সব'
                      : st === 'due'
                      ? 'বকেয়া'
                      : st === 'due_2plus'
                      ? `⚠️ ২+ মাস (${twoPlusDueClients.length})`
                      : st === 'active'
                      ? 'ON'
                      : 'OFF'}
                  </button>
                ))}
              </div>

              {isViewingCurrentMonth && onClearAllDues && totalPendingDue > 0 && (
                <button
                  type="button"
                  onClick={onClearAllDues}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
                  title="এই তালিকার সব বকেয়া মুছে ৳০ করুন"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>সকল বকেয়া মুছুন (৳০)</span>
                </button>
              )}
            </div>
          </div>

          {/* MOBILE CARD FEED (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {filteredClients.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">কোনো গ্রাহক পাওয়া যায়নি।</div>
            ) : (
              filteredClients.map((c) => {
                const disc = getClientDiscountAmount(c);
                const netFee = Math.max(0, c.monthlyFee - disc);
                const due = getClientTotalDue(c, selectedMonth);
                const adv = getClientAdvanceBalance(c, selectedMonth);
                const dueMonths = getClientDueMonthsCount(c, selectedMonth);
                const isTwoPlusDue = isDish && dueMonths >= 2;

                return (
                  <div
                    key={c.id}
                    className={`p-3.5 space-y-3 ${
                      c.status === 'inactive'
                        ? 'bg-rose-50/40'
                        : isTwoPlusDue
                        ? 'bg-amber-50/50'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => onEditClient(c)}
                          className="shrink-0 rounded-lg cursor-pointer"
                        >
                          <ClientAvatar
                            name={c.clientName}
                            src={c.kyc.photoUrl}
                            sizeClass="w-11 h-11 rounded-lg"
                            accent={isDish ? 'purple' : 'blue'}
                          />
                        </button>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 truncate flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditClient(c)}
                              className="truncate text-left hover:text-blue-700 cursor-pointer"
                            >
                              {c.clientName}
                            </button>
                            {isTwoPlusDue && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-800 text-[10px] font-black shrink-0">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                <span>{dueMonths}+ মাস বকেয়া</span>
                              </span>
                            )}
                          </div>
                          {isDish && c.fatherName && c.fatherName !== '-' && (
                            <div className="text-[11px] text-slate-500 truncate">পিতা: {c.fatherName}</div>
                          )}
                          <div className="text-[11px] font-mono text-blue-700 font-semibold truncate">
                            {isDish && c.pppoeUsername && c.pppoeUsername !== c.id
                              ? `${c.id} · কার্ড: ${c.pppoeUsername}`
                              : `${c.id} · ${c.pppoeUsername}`}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate" title={formatClientAddress(c)}>
                            {formatClientAddress(c)}
                            {disc > 0 ? ` · ছাড় -৳${disc}` : ''}
                            {c.paidUntilMonth ? ` · পেইড: ${c.paidUntilMonth}` : ''}
                            {adv > 0 ? ` · অগ্রিম: ৳${adv}` : ''}
                          </div>
                          {c.billingLedgerNote && (
                            <div className="text-[10px] font-semibold text-purple-800 truncate">
                              {c.billingLedgerNote}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleClientStatus(c)}
                          className={`min-h-[36px] min-w-[52px] px-3 rounded-lg text-xs font-bold text-white cursor-pointer transition-colors ${
                            c.status === 'active' ? 'bg-emerald-600' : 'bg-rose-600'
                          }`}
                        >
                          {c.status === 'active' ? 'ON' : 'OFF'}
                        </button>
                        {isDish && c.status !== 'active' && c.inactiveReason && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold max-w-[110px] truncate">
                            {c.inactiveReason}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-lg p-2.5 text-center border border-slate-100 tabular-nums">
                      <div>
                        <div className="text-[11px] text-slate-500">মাসিক বিল</div>
                        <div className="text-xs font-bold text-slate-900">
                          ৳{netFee}
                          {disc > 0 && (
                            <span className="ml-1 text-[10px] line-through text-slate-400">
                              ৳{c.monthlyFee}
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">পরিশোধিত</div>
                        <div className="text-xs font-bold text-emerald-700">
                          {c.paidThisMonth > 0 ? `৳${c.paidThisMonth}` : '৳0'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">{adv > 0 ? 'অগ্রিম' : 'বকেয়া'}</div>
                        {isViewingCurrentMonth && onEditClientDue ? (
                          <button
                            type="button"
                            onClick={() => onEditClientDue(c)}
                            className={`text-xs font-bold underline decoration-dotted cursor-pointer ${
                              due > 0 ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                          >
                            {adv > 0 ? `৳${adv} ✎` : `৳${due} ✎`}
                          </button>
                        ) : (
                          <div className={`text-xs font-bold ${due > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {adv > 0 ? `৳${adv}` : `৳${due}`}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className={`grid gap-2 ${onDeleteClient ? 'grid-cols-4' : 'grid-cols-3'}`}>
                      <a
                        href={`tel:${c.mobile}`}
                        className="min-h-[44px] flex items-center justify-center gap-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>কল</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => onEditClient(c)}
                        className="min-h-[44px] flex items-center justify-center gap-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-xs font-semibold cursor-pointer"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        <span>এডিট</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewClientKYC(c)}
                        className="min-h-[44px] flex items-center justify-center gap-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>KYC</span>
                      </button>
                      {onDeleteClient && (
                        <button
                          type="button"
                          onClick={() => onDeleteClient(c)}
                          className="min-h-[44px] flex items-center justify-center gap-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ডিলিট</span>
                        </button>
                      )}
                    </div>

                    {(onOpenClientBilling ||
                      onOpenInstitutionalBill ||
                      onViewStatement ||
                      (c.status === 'active' && due > 0 && onViewDueCard)) && (
                      <div className="flex flex-wrap gap-2">
                        {onOpenClientBilling && (
                          <button
                            type="button"
                            onClick={() => onOpenClientBilling(c)}
                            className="flex-1 min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg bg-[#4c1d95] hover:bg-[#5b21b6] text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            <Wallet className="w-3.5 h-3.5 text-amber-300" />
                            <span>হিসাব ও পেমেন্ট</span>
                          </button>
                        )}
                        {onViewStatement && (
                          <button
                            type="button"
                            onClick={() => onViewStatement(c)}
                            className="flex-1 min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition-colors"
                          >
                            <History className="w-3.5 h-3.5 text-amber-300" />
                            <span>স্টেটমেন্ট</span>
                          </button>
                        )}
                        {onOpenInstitutionalBill && (
                          <button
                            type="button"
                            onClick={() => onOpenInstitutionalBill(c)}
                            className="flex-1 min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg bg-[#0f2347] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5 text-amber-300" />
                            <span>অফিশিয়াল বিল</span>
                          </button>
                        )}
                        {c.status === 'active' && due > 0 && onViewDueCard && (
                          <button
                            type="button"
                            onClick={() => onViewDueCard(c)}
                            className="flex-1 min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>বকেয়া কার্ড</span>
                          </button>
                        )}
                        {isViewingCurrentMonth &&
                          onResetClientBill &&
                          (c.paidThisMonth > 0 ||
                            viewCollections.some((r) => r.clientId === c.id) ||
                            Boolean(c.paidUntilMonth)) && (
                            <button
                              type="button"
                              onClick={() => setResetConfirmClient(c)}
                              className="flex-1 min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold cursor-pointer transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>বিল রিসেট</span>
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* DESKTOP HIGH-DENSITY DATA TABLE (md+) */}
          <div className="hidden md:block overflow-x-auto max-h-[560px] overflow-y-auto">
            <table className="w-full text-left text-xs whitespace-nowrap border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 text-center">SL</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3">{isDish ? 'ID / কার্ড নং' : 'ID / PPPoE'}</th>
                  <th className="py-2.5 px-3">{isDish ? 'নাম ও পিতার নাম' : 'Client Name'}</th>
                  <th className="py-2.5 px-3">{isDish ? 'এলাকা / পাড়া' : 'এলাকা / বক্স-পাড়া'}</th>
                  <th className="py-2.5 px-3">Mobile</th>
                  <th className="py-2.5 px-3 text-right">Fee</th>
                  <th className="py-2.5 px-3 text-right">Prev Due</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Due</th>
                  <th className="py-2.5 px-3 text-center">Collector</th>
                  <th className="py-2.5 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800 tabular-nums">
                {filteredClients.map((c) => {
                  const disc = getClientDiscountAmount(c);
                  const netFee = Math.max(0, c.monthlyFee - disc);
                  const due = getClientTotalDue(c, selectedMonth);
                  const adv = getClientAdvanceBalance(c, selectedMonth);
                  const dueMonths = getClientDueMonthsCount(c, selectedMonth);
                  const isTwoPlusDue = isDish && dueMonths >= 2;

                  return (
                    <tr
                      key={c.id}
                      className={`transition-colors ${
                        c.status === 'inactive'
                          ? 'bg-rose-50/50 hover:bg-rose-50/80'
                          : isTwoPlusDue
                          ? 'bg-amber-50/70 hover:bg-amber-100/60'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-3 text-center font-medium text-slate-500">{c.serial}</td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => onToggleClientStatus(c)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold text-white cursor-pointer transition-colors ${
                            c.status === 'active'
                              ? 'bg-emerald-600 hover:bg-emerald-700'
                              : 'bg-rose-600 hover:bg-rose-700'
                          }`}
                        >
                          {c.status === 'active' ? 'ON' : 'OFF'}
                        </button>
                        {isDish && c.status !== 'active' && c.inactiveReason && (
                          <div
                            className="mt-1 text-[10px] font-bold text-rose-800 bg-rose-100 border border-rose-200 px-1.5 py-0.5 rounded max-w-[130px] truncate mx-auto"
                            title={c.inactiveReason}
                          >
                            {c.inactiveReason}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-blue-700">
                        <button
                          type="button"
                          onClick={() => onEditClient(c)}
                          className="text-left hover:underline cursor-pointer"
                        >
                          {isDish ? (
                            <div>
                              {c.id}
                              {c.pppoeUsername && c.pppoeUsername !== c.id ? (
                                <span className="text-slate-400"> · {c.pppoeUsername}</span>
                              ) : null}
                            </div>
                          ) : (
                            <>
                              <div>
                                {c.id} <span className="text-slate-300">·</span> {c.pppoeUsername}
                              </div>
                              {c.ipAddress && c.ipAddress !== c.pppoeUsername && (
                                <div className="text-[10px] text-slate-500 font-normal">IP: {c.ipAddress}</div>
                              )}
                            </>
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => onEditClient(c)}
                          className="text-left font-bold text-slate-900 hover:text-blue-700 hover:underline cursor-pointer flex items-center gap-1.5"
                        >
                          <span>{c.clientName}</span>
                          {isTwoPlusDue && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-800 text-[10px] font-black">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              <span>{dueMonths}+ মাস</span>
                            </span>
                          )}
                        </button>
                        {isDish && c.fatherName && c.fatherName !== '-' && (
                          <div className="text-[10px] text-slate-500">পিতা: {c.fatherName}</div>
                        )}
                        {(c.paidUntilMonth || adv > 0) && (
                          <div className="text-[11px] text-emerald-700 font-medium">
                            {c.paidUntilMonth ? `পেইড: ${c.paidUntilMonth}` : ''}
                            {c.paidUntilMonth && adv > 0 ? ' · ' : ''}
                            {adv > 0 ? `অগ্রিম: ৳${adv}` : ''}
                          </div>
                        )}
                        {c.billingLedgerNote && (
                          <div className="text-[10px] font-semibold text-purple-800 max-w-[230px] truncate" title={c.billingLedgerNote}>
                            {c.billingLedgerNote}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {(() => {
                          const boxOrPara = c.subArea?.trim() || c.boxNo?.trim() || '';
                          const formattedAddr = formatClientAddress(c);
                          return (
                            <div>
                              <div className="font-semibold text-slate-800">{c.area}</div>
                              {boxOrPara ? (
                                <div className="text-[10px] font-bold text-blue-700">{boxOrPara}</div>
                              ) : null}
                              <div
                                className="text-[10px] text-slate-500 max-w-[200px] truncate"
                                title={formattedAddr}
                              >
                                {formattedAddr}
                              </div>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{c.mobile}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                        <div>৳{netFee}</div>
                        {disc > 0 && (
                          <div className="text-[10px] font-semibold text-emerald-700">
                            ৳{c.monthlyFee} − ৳{disc} ছাড়
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right text-amber-700 font-medium">
                        {c.previousDue || 0}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">
                        {c.paidThisMonth > 0 ? c.paidThisMonth : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold">
                        {isViewingCurrentMonth && onEditClientDue ? (
                          <button
                            type="button"
                            onClick={() => onEditClientDue(c)}
                            title="বকেয়া সরাসরি এডিট করুন"
                            className="hover:underline cursor-pointer"
                          >
                            {due > 0 ? (
                              <span className="text-rose-600">৳{due} ✎</span>
                            ) : adv > 0 ? (
                              <span className="text-teal-700">অগ্রিম ৳{adv} ✎</span>
                            ) : (
                              <span className="text-emerald-700">৳0 ✎</span>
                            )}
                          </button>
                        ) : due > 0 ? (
                          <span className="text-rose-600">৳{due}</span>
                        ) : adv > 0 ? (
                          <span className="text-teal-700">অগ্রিম ৳{adv}</span>
                        ) : (
                          <span className="text-emerald-700">৳0</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center font-medium text-slate-600">
                        {collectors.find((col) => col.id === c.assignedCollectorId)?.name.split(' ')[0] ||
                          c.assignedCollectorId ||
                          'C1'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {onOpenClientBilling && (
                            <button
                              type="button"
                              onClick={() => onOpenClientBilling(c)}
                              className="p-1.5 rounded-md bg-purple-100 hover:bg-[#4c1d95] text-[#4c1d95] hover:text-white cursor-pointer transition-colors"
                              title="কালেক্টর, পেমেন্ট ও মাসভিত্তিক হিসাব এন্ট্রি"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onViewStatement && (
                            <button
                              type="button"
                              onClick={() => onViewStatement(c)}
                              className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-900 text-slate-800 hover:text-white cursor-pointer transition-colors"
                              title="গ্রাহক পেমেন্ট স্টেটমেন্ট (৬ মাস / ১২ মাস / কাস্টম)"
                            >
                              <History className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onOpenInstitutionalBill && (
                            <button
                              type="button"
                              onClick={() => onOpenInstitutionalBill(c)}
                              className="p-1.5 rounded-md bg-slate-100 hover:bg-[#0f2347] text-[#0f2347] hover:text-white cursor-pointer transition-colors"
                              title="প্রাতিষ্ঠানিক অফিশিয়াল বিল / Invoice তৈরি করুন"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {c.status === 'active' && due > 0 && onViewDueCard && (
                            <button
                              type="button"
                              onClick={() => onViewDueCard(c)}
                              className="p-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition-colors"
                              title="বকেয়া কার্ড (WhatsApp)"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditClient(c)}
                            className="p-1.5 rounded-md bg-slate-100 hover:bg-blue-600 text-slate-700 hover:text-white cursor-pointer transition-colors"
                            title="এডিট করুন"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          {isViewingCurrentMonth &&
                            onResetClientBill &&
                            (c.paidThisMonth > 0 ||
                              viewCollections.some((r) => r.clientId === c.id) ||
                              Boolean(c.paidUntilMonth)) && (
                              <button
                                type="button"
                                onClick={() => setResetConfirmClient(c)}
                                className="p-1.5 rounded-md bg-amber-50 hover:bg-amber-600 text-amber-800 hover:text-white border border-amber-300 cursor-pointer transition-colors"
                                title="বিল কালেকশন রিসেট করুন (আগের বকেয়া অবস্থায় ফিরবে)"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => onViewClientKYC(c)}
                            className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-800 text-slate-700 hover:text-white cursor-pointer transition-colors"
                            title="KYC ও রাউটার দেখুন"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {onDeleteClient && (
                            <button
                              type="button"
                              onClick={() => onDeleteClient(c)}
                              className="p-1.5 rounded-md bg-slate-100 hover:bg-rose-600 text-rose-600 hover:text-white cursor-pointer transition-colors"
                              title="গ্রাহক ডিলিট করুন"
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

            {filteredClients.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-500">
                কোনো গ্রাহক পাওয়া যায়নি। নতুন গ্রাহক বাটনে ক্লিক করে যোগ করুন অথবা ফিল্টার পরিবর্তন করুন।
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: MONTHLY EXPENSES & LEDGER WORKSPACE */}
      {activeSection === 'expenses' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm sm:text-base">
              <TrendingDown className="w-4 h-4 text-rose-600" />
              <span>
                {isDish ? 'Dish' : 'WiFi'} মাসিক খরচ ও আয়-ব্যয় হিসাব ({selectedMonth})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold tabular-nums">
              <span className="text-emerald-700">
                মোট আয়: ৳{totalCollectedSoFar.toLocaleString('en-IN')}
              </span>
              <span className="text-slate-300">|</span>
              <span className="text-rose-700">
                মোট খরচ: ৳{totalExpenseAmount.toLocaleString('en-IN')}
              </span>
              <span className="text-slate-300">|</span>
              <span className={netCashBalance >= 0 ? 'text-[#0f2347]' : 'text-rose-700'}>
                নিট জমা: ৳{netCashBalance.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="p-4 space-y-4">
            {/* Add / Edit Expense Form */}
            <form
              onSubmit={handleSaveExpenseSubmit}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs"
            >
              <div className="sm:col-span-3">
                <label className="block font-semibold text-slate-700 mb-1">খরচের বিবরণ *</label>
                <input
                  type="text"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="যেমন: ব্যান্ডউইথ বিল / ফাইবার তার"
                  className="w-full min-h-[40px] bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-900 focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block font-semibold text-slate-700 mb-1">ক্যাটাগরি</label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full min-h-[40px] bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-medium text-slate-900"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">টাকা (৳) *</label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="৳0"
                  className="w-full min-h-[40px] bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-bold text-slate-900 tabular-nums focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">তারিখ</label>
                <input
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full min-h-[40px] bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900"
                />
              </div>

              <div className="sm:col-span-2 flex items-end gap-1.5">
                <button
                  type="submit"
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer transition-colors whitespace-nowrap"
                >
                  {editingExpense ? 'আপডেট' : '+ খরচ যোগ'}
                </button>
                {editingExpense && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExpense(null);
                      setExpTitle('');
                      setExpAmount('');
                      setExpNotes('');
                    }}
                    className="min-h-[40px] px-2.5 py-2 rounded-lg bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                  >
                    বাতিল
                  </button>
                )}
              </div>
            </form>

            {/* Category Breakdown Summary (when expenses exist) */}
            {expenseByCategory.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                {expenseByCategory.map(([cat, amt]) => (
                  <div key={cat} className="px-3 py-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500 truncate">{cat}</div>
                    <div className="text-sm font-bold text-rose-700 mt-0.5">
                      ৳{amt.toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Expenses List */}
            {viewExpenses.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                {selectedMonth} মাসে ({isDish ? 'Dish' : 'WiFi'}) কোনো খরচ এন্ট্রি করা হয়নি।
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {viewExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs bg-white hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{exp.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {exp.category} · {exp.date}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="font-bold text-rose-700 text-sm">
                        −৳{exp.amount.toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingExpense(exp);
                          setExpTitle(exp.title);
                          setExpCategory(exp.category);
                          setExpAmount(String(exp.amount));
                          setExpDate(exp.date);
                          setExpNotes(exp.notes || '');
                        }}
                        className="px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                      >
                        এডিট
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(exp.id)}
                        className="px-2.5 py-1.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer"
                      >
                        ডিলিট
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: COLLECTION LOG WORKSPACE */}
      {activeSection === 'collections' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm sm:text-base tabular-nums">
                <Edit3 className="w-4 h-4 text-blue-700" />
                <span>
                  {selectedMonth} মাসের কালেকশন লগ ({filteredMonthlyCollections.length} টি · ৳{filteredCollectorTotal.toLocaleString('en-IN')})
                </span>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={collectionSearch}
                    onChange={(e) => setCollectionSearch(e.target.value)}
                    placeholder="রশিদ, নাম বা কালেক্টর খুঁজুন..."
                    className="w-full min-h-[38px] bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
                {filteredMonthlyCollections.length > 0 && onResetCollectionsBatch && (
                  <button
                    type="button"
                    onClick={() => setBatchResetConfirmOpen(true)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-600 text-amber-900 hover:text-white border border-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>সব এন্ট্রি রিসেট ({filteredMonthlyCollections.length})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Collector Filter Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setCollectionCollectorFilter('all')}
                className={`min-h-[34px] px-3 py-1 rounded-lg border cursor-pointer transition-colors tabular-nums ${
                  collectionCollectorFilter === 'all'
                    ? 'bg-[#0f2347] text-white border-[#0f2347]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                সকল কালেক্টর (৳{totalCollectedSoFar.toLocaleString('en-IN')})
              </button>
              {collectorTotals.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setCollectionCollectorFilter(entry.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg border cursor-pointer transition-colors tabular-nums ${
                    collectionCollectorFilter === entry.id
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {entry.name}: ৳{entry.total.toLocaleString('en-IN')} ({entry.count})
                </button>
              ))}
            </div>
          </div>

          {filteredMonthlyCollections.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              {selectedMonth} মাসে কোনো পেমেন্ট এন্ট্রি পাওয়া যায়নি।
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {filteredMonthlyCollections.map((rec) => (
                  <div key={rec.id} className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{rec.clientName}</div>
                        <div className="text-[11px] font-mono text-blue-700 truncate">
                          {rec.id} · {rec.pppoeUsername}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          আদায়: {rec.collectorName} · {rec.method} ·{' '}
                          {new Date(rec.date).toLocaleDateString('en-GB')}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="font-bold text-emerald-700 text-sm">৳{rec.amount}</div>
                        <div className="text-[11px] text-slate-500">বাকি: ৳{rec.newDueRemaining}</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onViewReceipt(rec)}
                        className="flex-1 min-w-[90px] min-h-[40px] rounded-lg bg-slate-100 text-slate-800 border border-slate-200 font-semibold cursor-pointer"
                      >
                        রশিদ দেখুন
                      </button>
                      {onResetCollectionEntry && (
                        <button
                          type="button"
                          onClick={() => setSingleResetConfirmReceipt(rec)}
                          className="min-h-[40px] px-3 flex items-center justify-center gap-1 rounded-lg bg-amber-50 hover:bg-amber-600 text-amber-900 hover:text-white border border-amber-300 font-bold cursor-pointer transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>রিসেট</span>
                        </button>
                      )}
                      {onEditOrDeleteCollection && (
                        <button
                          type="button"
                          onClick={() => onEditOrDeleteCollection(rec)}
                          className="flex-1 min-w-[110px] min-h-[40px] flex items-center justify-center gap-1 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>এডিট / ডিলিট</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto max-h-[480px] overflow-y-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">রশিদ নং</th>
                      <th className="py-2.5 px-4">গ্রাহক</th>
                      <th className="py-2.5 px-4">কালেক্টর</th>
                      <th className="py-2.5 px-4">তারিখ / মাধ্যম</th>
                      <th className="py-2.5 px-4 text-right">জমা</th>
                      <th className="py-2.5 px-4 text-right">বাকি</th>
                      <th className="py-2.5 px-4 text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-800">
                    {filteredMonthlyCollections.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-4 font-mono font-semibold text-blue-700">
                          {rec.id}
                          {rec.status === 'edited' && (
                            <span className="ml-1.5 text-[10px] text-amber-700 font-semibold">
                              (সংশোধিত)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-slate-900">{rec.clientName}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {rec.pppoeUsername} · {rec.clientId}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-700">{rec.collectorName}</td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {new Date(rec.date).toLocaleDateString('en-GB')} · {rec.method}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-emerald-700">
                          ৳{rec.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold text-rose-600">
                          ৳{rec.newDueRemaining.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewReceipt(rec)}
                              className="px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-blue-600 text-slate-700 hover:text-white font-semibold cursor-pointer transition-colors"
                            >
                              স্লিপ
                            </button>
                            {onResetCollectionEntry && (
                              <button
                                type="button"
                                onClick={() => setSingleResetConfirmReceipt(rec)}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-amber-50 hover:bg-amber-600 text-amber-900 hover:text-white border border-amber-300 font-bold cursor-pointer transition-colors"
                                title="এই কালেকশন এন্ট্রি রিসেট করুন"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>রিসেট</span>
                              </button>
                            )}
                            {onEditOrDeleteCollection && (
                              <button
                                type="button"
                                onClick={() => onEditOrDeleteCollection(rec)}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white font-semibold cursor-pointer transition-colors"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>এডিট / ডিলিট</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Client Monthly Bill Collection Reset Confirmation Modal */}
      {resetConfirmClient && onResetClientBill && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
          onClick={() => setResetConfirmClient(null)}
        >
          <div
            className="bg-white w-full max-w-md rounded-2xl border border-amber-300 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-amber-600 text-white px-5 py-3.5 flex items-center gap-2.5">
              <RotateCcw className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-black">বিল কালেকশন রিসেট নিশ্চিত করুন</h3>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700">
              <p className="leading-relaxed">
                আপনি কি <strong className="text-slate-900">{resetConfirmClient.clientName}</strong>{' '}
                (<span className="font-mono">{resetConfirmClient.id}</span>)-এর{' '}
                <strong>{selectedMonth}</strong> মাসের বিল কালেকশন{' '}
                <strong className="text-emerald-700">(৳{resetConfirmClient.paidThisMonth})</strong>{' '}
                রিসেট করতে চান?
              </p>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-semibold leading-relaxed">
                রিসেট করলে এই মাসের ভুল/আদায়কৃত রশিদ মুছে যাবে এবং গ্রাহক আবার আগের মতো বকেয়া অবস্থায় দেখাবে (পুনরায় বিল নেওয়া যাবে)।
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetConfirmClient(null)}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = resetConfirmClient;
                    setResetConfirmClient(null);
                    onResetClientBill(target);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>হ্যাঁ, রিসেট করুন</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Single Collection Entry Reset Confirmation Modal */}
      {singleResetConfirmReceipt && onResetCollectionEntry && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
          onClick={() => setSingleResetConfirmReceipt(null)}
        >
          <div
            className="bg-white w-full max-w-md rounded-2xl border border-amber-300 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-amber-600 text-white px-5 py-3.5 flex items-center gap-2.5">
              <RotateCcw className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-black">কালেকশন এন্ট্রি রিসেট নিশ্চিত করুন</h3>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700">
              <p className="leading-relaxed">
                আপনি কি <strong className="text-slate-900">{singleResetConfirmReceipt.clientName}</strong>{' '}
                (<span className="font-mono">{singleResetConfirmReceipt.clientId}</span>)-এর রশিদ{' '}
                <span className="font-mono font-bold">#{singleResetConfirmReceipt.id}</span>{' '}
                (<strong className="text-emerald-700">৳{singleResetConfirmReceipt.amount}</strong> ·{' '}
                {singleResetConfirmReceipt.collectorName}) রিসেট করতে চান?
              </p>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-semibold leading-relaxed">
                রিসেট করলে এই রশিদটি মুছে যাবে, কালেক্টরের আদায়ের হিসাব থেকে বাদ পড়বে এবং গ্রাহকের বকেয়া ও পেইড-স্ট্যাটাস আগের অবস্থায় ফিরে যাবে।
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSingleResetConfirmReceipt(null)}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = singleResetConfirmReceipt;
                    setSingleResetConfirmReceipt(null);
                    onResetCollectionEntry(target);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>হ্যাঁ, রিসেট করুন</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Batch Collection Entries Reset Confirmation Modal */}
      {batchResetConfirmOpen && onResetCollectionsBatch && filteredMonthlyCollections.length > 0 && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
          onClick={() => setBatchResetConfirmOpen(false)}
        >
          <div
            className="bg-white w-full max-w-md rounded-2xl border border-rose-300 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-rose-600 text-white px-5 py-3.5 flex items-center gap-2.5">
              <RotateCcw className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-black">সব ফিল্টার করা কালেকশন এন্ট্রি রিসেট করুন</h3>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700">
              <p className="leading-relaxed">
                আপনি কি <strong>{selectedMonth}</strong> মাসের তালিকাভুক্ত{' '}
                <strong className="text-rose-700">{filteredMonthlyCollections.length}টি</strong> কালেকশন এন্ট্রি{' '}
                (<strong className="text-emerald-700">মোট ৳{filteredCollectorTotal.toLocaleString('en-IN')}</strong>)
                একসাথে রিসেট করতে চান?
              </p>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 font-semibold leading-relaxed">
                সতর্কতা: তালিকাভুক্ত সব রশিদ মুছে যাবে, সংশ্লিষ্ট কালেক্টরদের আদায়ের হিসাব থেকে বাদ পড়বে এবং গ্রাহকদের বকেয়া আগের অবস্থায় ফিরে যাবে।
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBatchResetConfirmOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targets = filteredMonthlyCollections.slice();
                    setBatchResetConfirmOpen(false);
                    onResetCollectionsBatch(targets);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>হ্যাঁ, সবগুলো রিসেট করুন</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
