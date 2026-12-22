import React, { useState, useMemo, useEffect } from 'react';
import {
  BusinessLine,
  Client,
  Collector,
  CollectorSettlement,
  CollectionRecord,
  Complaint,
  PortalNotice,
} from '../types/isp';
import {
  recordCollection,
  getClientMonthlyCollection,
  isClientCoveredByAdvance,
  isClientCoveredByPaidUntil,
  getClientDiscountAmount,
  getEffectiveMonthlyBill,
  getEffectiveMonthlyBillForMonth,
  getClientTotalDue,
  getClientAdvanceBalance,
  getClientDueMonthsCount,
  isClientTwoOrMoreMonthsDue,
  getSubAreasMap,
} from '../utils/storage';
import {
  getMonthOptionsAround,
  getNextMonthName,
  compareMonths,
  getDishCollectionMonthBn,
  getDhakaDateStr,
} from '../utils/months';
import { formatClientAddress } from '../utils/institutionalBill';
import { NoticeBanner } from './NoticeBanner';
import {
  Search,
  CheckCircle,
  Receipt,
  History,
  Wifi,
  Tv,
  Wrench,
  MapPin,
  Phone,
  Send,
  Edit3,
  CheckCircle2,
  Clock,
  AlertTriangle,
  X,
  Banknote,
  Smartphone,
  FileImage,
  Wallet,
} from 'lucide-react';

interface CollectorPortalProps {
  currentCollector: Collector;
  collectors?: Collector[];
  isAdminViewing?: boolean;
  businessLine: BusinessLine;
  clients: Client[];
  areas?: string[];
  collections: CollectionRecord[];
  settlements?: CollectorSettlement[];
  complaints?: Complaint[];
  notices?: PortalNotice[];
  currentMonth: string;
  onCollectionSuccess: (receipt: CollectionRecord) => void;
  onEditOrDeleteCollection?: (record: CollectionRecord) => void;
  onSwitchCollector?: (id: string) => void;
  onOpenDueCard?: (client: Client) => void;
  onSubmitCashHandover?: (data: {
    month: string;
    collectorId: string;
    collectorName: string;
    amount: number;
    notes?: string;
  }) => void;
  onCreateComplaint?: (data: {
    businessLine: BusinessLine;
    client: Client;
    title: string;
    description: string;
    priority: 'normal' | 'urgent';
  }) => void;
}

export const CollectorPortal: React.FC<CollectorPortalProps> = ({
  currentCollector,
  collectors,
  isAdminViewing = false,
  businessLine,
  clients,
  areas = [],
  collections,
  settlements = [],
  complaints = [],
  notices = [],
  currentMonth,
  onCollectionSuccess,
  onEditOrDeleteCollection,
  onSwitchCollector,
  onOpenDueCard,
  onSubmitCashHandover,
  onCreateComplaint,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [selectedSubArea, setSelectedSubArea] = useState<string>('all');
  // Default to 'due' so non-tech-savvy collectors only see unpaid clients right away
  const [billFilter, setBillFilter] = useState<'due' | 'due_2plus' | 'paid' | 'all'>('due');
  const [activeTab, setActiveTab] = useState<'collect' | 'complain' | 'history'>('collect');

  // Bottom-sheet Payment Confirmation State
  const [collectingClient, setCollectingClient] = useState<Client | null>(null);
  const [sheetAmount, setSheetAmount] = useState<string>('');
  const [sheetMethod, setSheetMethod] = useState<'Cash' | 'bKash' | 'Nagad'>('Cash');
  const [sheetAdvanceMode, setSheetAdvanceMode] = useState<'balance' | 'period'>('balance');
  const [sheetPaidUntil, setSheetPaidUntil] = useState<string>('');

  const [feedbackMsg, setFeedbackMsg] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  // Complaint state
  const [cmpClientId, setCmpClientId] = useState<string>('');
  const [cmpClientSearch, setCmpClientSearch] = useState<string>('');
  const [cmpTitle, setCmpTitle] = useState<string>('');
  const [cmpDesc, setCmpDesc] = useState<string>('');
  const [cmpPriority, setCmpPriority] = useState<'normal' | 'urgent'>('normal');

  // History & Handover state
  const [historyScope, setHistoryScope] = useState<'today' | 'month'>('today');
  const [historySearch, setHistorySearch] = useState<string>('');
  const [handoverAmount, setHandoverAmount] = useState<string>('');
  const [handoverNote, setHandoverNote] = useState<string>('');

  useEffect(() => {
    setSelectedArea('all');
    setSelectedSubArea('all');
    setCollectingClient(null);
  }, [businessLine]);

  const isDish = businessLine === 'dish';
  const monthOptions = getMonthOptionsAround(currentMonth, 2, 24);
  const todayStr = getDhakaDateStr(new Date());

  // Helper to check collection state cleanly from reactive props
  const getClientCollectionStatus = (client: Client) => {
    const monthReceipt =
      collections.find(
        (c) => c.clientId === client.id && c.month === currentMonth && c.status !== 'edit_requested'
      ) || getClientMonthlyCollection(client.id, currentMonth, businessLine);
    const isPaidUntilCovered = isClientCoveredByPaidUntil(client, currentMonth);
    const isAdvanceCovered = isClientCoveredByAdvance(client, currentMonth);
    const isCollected = Boolean(monthReceipt) || isAdvanceCovered;
    return { monthReceipt, isPaidUntilCovered, isAdvanceCovered, isCollected };
  };

  // Precompute stats & lists
  const availableAreas = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (val?: string) => {
      const trimmed = (val || '').trim();
      if (!trimmed || seen.has(trimmed.toLowerCase())) return;
      seen.add(trimmed.toLowerCase());
      list.push(trimmed);
    };
    areas.forEach(add);
    clients.forEach((c) => add(c.area));
    return list;
  }, [areas, clients]);

  const availableSubAreas = useMemo(() => {
    const map = getSubAreasMap(businessLine);
    const seen = new Set<string>();
    const list: string[] = [];
    const addSub = (raw?: string) => {
      const val = (raw || '').trim();
      if (!val || seen.has(val.toLowerCase())) return;
      seen.add(val.toLowerCase());
      list.push(val);
    };

    if (selectedArea !== 'all') {
      const targetKey = selectedArea.trim().toLowerCase();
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
  }, [businessLine, clients, selectedArea]);

  const matchesCurrentCollector = (rec: { collectorId?: string; collectorName?: string }) => {
    const cid = (rec.collectorId || '').trim().toUpperCase();
    const targetId = currentCollector.id.trim().toUpperCase();
    if (cid && cid === targetId) return true;
    if (targetId === 'C1' && (cid === 'COLLECTOR_1' || cid === 'COLLECTOR-1')) return true;
    if (targetId === 'C2' && (cid === 'COLLECTOR_2' || cid === 'COLLECTOR-2')) return true;
    const rName = (rec.collectorName || '').trim().toLowerCase();
    const tName = currentCollector.name.trim().toLowerCase();
    if (rName && tName && rName === tName) return true;
    return false;
  };

  const myMonthlyCollections = useMemo(
    () =>
      collections.filter(
        (c) => matchesCurrentCollector(c) && c.month === currentMonth
      ),
    [collections, currentCollector.id, currentCollector.name, currentMonth]
  );

  const myTodayCollections = useMemo(
    () => myMonthlyCollections.filter((c) => getDhakaDateStr(c.date) === todayStr),
    [myMonthlyCollections, todayStr]
  );

  const totalTodayAmount = useMemo(
    () => myTodayCollections.reduce((sum, c) => sum + c.amount, 0),
    [myTodayCollections]
  );
  const totalMonthAmount = useMemo(
    () => myMonthlyCollections.reduce((sum, c) => sum + c.amount, 0),
    [myMonthlyCollections]
  );

  // Cash in hand & Today's split
  const cashMetrics = useMemo(() => {
    const cashCollected = myMonthlyCollections
      .filter((c) => c.method === 'Cash')
      .reduce((s, c) => s + c.amount, 0);
    const myMonthSettlements = settlements.filter(
      (s) => s.month === currentMonth && matchesCurrentCollector(s)
    );
    const verifiedHandover = myMonthSettlements
      .filter((s) => s.status === 'verified')
      .reduce((s, item) => s + item.amount, 0);
    const pendingHandover = myMonthSettlements
      .filter((s) => s.status === 'pending')
      .reduce((s, item) => s + item.amount, 0);
    const cashInHand = Math.max(0, cashCollected - verifiedHandover);
    const todayCash = myTodayCollections
      .filter((c) => c.method === 'Cash')
      .reduce((s, c) => s + c.amount, 0);
    const todayDigital = myTodayCollections
      .filter((c) => c.method !== 'Cash')
      .reduce((s, c) => s + c.amount, 0);

    return {
      cashCollected,
      verifiedHandover,
      pendingHandover,
      cashInHand,
      todayCash,
      todayDigital,
    };
  }, [myMonthlyCollections, myTodayCollections, settlements, currentMonth, currentCollector.id]);

  // Clients in the currently selected Area & Sub-Area (for progress bar and counts)
  const areaScopedClients = useMemo(() => {
    return clients.filter((c) => {
      if (
        selectedArea !== 'all' &&
        (c.area || '').trim().toLowerCase() !== selectedArea.trim().toLowerCase()
      ) {
        return false;
      }
      if (
        selectedSubArea !== 'all' &&
        (c.subArea || '').trim().toLowerCase() !== selectedSubArea.trim().toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [clients, selectedArea, selectedSubArea]);

  const scopeCounts = useMemo(() => {
    let dueCount = 0;
    let twoPlusCount = 0;
    let paidCount = 0;
    let remainingDueAmount = 0;

    areaScopedClients.forEach((c) => {
      const { isCollected } = getClientCollectionStatus(c);
      if (isCollected) {
        paidCount += 1;
      } else {
        dueCount += 1;
        remainingDueAmount += getClientTotalDue(c, currentMonth);
        if (isClientTwoOrMoreMonthsDue(c, currentMonth)) {
          twoPlusCount += 1;
        }
      }
    });

    const totalCount = areaScopedClients.length;
    const pct = totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;

    return {
      totalCount,
      dueCount,
      twoPlusCount,
      paidCount,
      remainingDueAmount,
      pct,
    };
  }, [areaScopedClients, currentMonth, businessLine, collections]);

  // Filtered client list:
  // When user types a search query, search across ALL statuses in scope so paid clients can also be found immediately!
  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return areaScopedClients.filter((c) => {
      if (q) {
        return (
          c.clientName.toLowerCase().includes(q) ||
          (c.fatherName || '').toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q) ||
          c.pppoeUsername.toLowerCase().includes(q) ||
          c.mobile.includes(q) ||
          c.area.toLowerCase().includes(q) ||
          (c.subArea || '').toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q)
        );
      }

      const { isCollected } = getClientCollectionStatus(c);
      if (billFilter === 'paid' && !isCollected) return false;
      if (billFilter === 'due' && isCollected) return false;
      if (billFilter === 'due_2plus' && (isCollected || !isClientTwoOrMoreMonthsDue(c, currentMonth))) {
        return false;
      }
      return true;
    });
  }, [areaScopedClients, searchQuery, billFilter, currentMonth, businessLine, collections]);

  // Unpaid counts per Area and per Sub-Area for large touch selector chips
  const unpaidCountByArea = useMemo(() => {
    const counts: Record<string, number> = {};
    clients.forEach((c) => {
      const key = (c.area || '').trim().toLowerCase();
      if (!key) return;
      const { isCollected } = getClientCollectionStatus(c);
      if (!isCollected) {
        counts[key] = (counts[key] || 0) + 1;
      }
    });
    return counts;
  }, [clients, currentMonth, businessLine, collections]);

  const unpaidCountBySubArea = useMemo(() => {
    const counts: Record<string, number> = {};
    clients.forEach((c) => {
      if (
        selectedArea !== 'all' &&
        (c.area || '').trim().toLowerCase() !== selectedArea.trim().toLowerCase()
      ) {
        return;
      }
      const saKey = (c.subArea || '').trim().toLowerCase();
      if (!saKey) return;
      const { isCollected } = getClientCollectionStatus(c);
      if (!isCollected) {
        counts[saKey] = (counts[saKey] || 0) + 1;
      }
    });
    return counts;
  }, [clients, selectedArea, currentMonth, businessLine, collections]);

  const openCollectSheet = (client: Client) => {
    if (client.status !== 'active') {
      setFeedbackMsg({
        type: 'error',
        text: `${client.clientName}-এর সংযোগ বর্তমানে OFF রয়েছে — পেমেন্ট অপশন বন্ধ রাখা হয়েছে।`,
      });
      return;
    }
    setFeedbackMsg(null);
    const totalDue = getClientTotalDue(client, currentMonth);
    const netMonthly = getEffectiveMonthlyBill(client);
    const defaultAmt = totalDue > 0 ? totalDue : netMonthly > 0 ? netMonthly : 0;

    setCollectingClient(client);
    setSheetAmount(defaultAmt > 0 ? String(defaultAmt) : '');
    setSheetMethod('Cash');
    setSheetAdvanceMode(isDish ? 'period' : 'balance');
    setSheetPaidUntil(getNextMonthName(currentMonth, 1));
  };

  const handleConfirmSheetCollect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectingClient) return;

    const amount = Number(sheetAmount);
    if (!sheetAmount.trim() || isNaN(amount) || amount <= 0) {
      setFeedbackMsg({
        type: 'error',
        text: `${collectingClient.clientName}-এর সঠিক টাকার পরিমাণ লিখুন।`,
      });
      return;
    }

    const totalDue = getClientTotalDue(collectingClient, currentMonth);
    const priorAdv = Math.max(0, collectingClient.advanceBalance || 0);
    const prevDue = collectingClient.previousDue || 0;
    const isDishAuto3MonthBundle = isDish && amount + priorAdv - prevDue >= 500;
    const isOverpayment = !isDishAuto3MonthBundle && amount > totalDue;
    const usePeriod =
      isOverpayment &&
      sheetAdvanceMode === 'period' &&
      (compareMonths(sheetPaidUntil, currentMonth) ?? 0) > 0;

    const res = recordCollection(
      {
        clientId: collectingClient.id,
        collectorId: currentCollector.id,
        collectorName: currentCollector.name,
        amount,
        month: currentMonth,
        method: sheetMethod,
        paidUntilMonth: isDishAuto3MonthBundle ? undefined : usePeriod ? sheetPaidUntil : undefined,
        settleRemainingDue: isDishAuto3MonthBundle ? false : usePeriod,
      },
      businessLine
    );

    if (res.success && res.receipt) {
      const isSidulCollector =
        currentCollector.id.trim().toUpperCase() === 'C1' ||
        currentCollector.name.trim().toLowerCase().includes('sidul');
      setFeedbackMsg({
        type: 'success',
        text: `✅ ${collectingClient.clientName}-এর ৳${amount} (${sheetMethod}) জমা সম্পন্ন হয়েছে!`,
      });
      setCollectingClient(null);
      setActiveTab('collect');
      if (isSidulCollector && searchQuery.trim()) {
        setSearchQuery('');
      }
      onCollectionSuccess(res.receipt);
    } else {
      setFeedbackMsg({ type: 'error', text: res.message });
    }
  };

  // Complaints helpers
  const lineComplaints = complaints.filter((c) => c.businessLine === businessLine);
  const cmpClientPool = clients.filter((c) => {
    const q = cmpClientSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.clientName.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q) ||
      c.mobile.includes(q) ||
      c.area.toLowerCase().includes(q)
    );
  });

  const handleComplaintSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateComplaint) return;
    const targetClient =
      clients.find((c) => c.id === cmpClientId) || cmpClientPool[0] || clients[0];
    if (!targetClient) {
      setFeedbackMsg({ type: 'error', text: 'অভিযোগের জন্য একজন গ্রাহক নির্বাচন করুন।' });
      return;
    }
    if (!cmpTitle.trim() || !cmpDesc.trim()) {
      setFeedbackMsg({ type: 'error', text: 'অভিযোগের বিষয় ও বিবরণ লিখুন।' });
      return;
    }

    onCreateComplaint({
      businessLine,
      client: targetClient,
      title: cmpTitle.trim(),
      description: cmpDesc.trim(),
      priority: cmpPriority,
    });
    setCmpTitle('');
    setCmpDesc('');
    setCmpPriority('normal');
    setFeedbackMsg({
      type: 'success',
      text: `${targetClient.clientName}-এর অভিযোগ পাঠানো হয়েছে!`,
    });
  };

  const quickComplaintTitles = isDish
    ? ['ডিশ লাইনে ছবি আসছে না', 'চ্যানেল ঝিরঝির / সিগন্যাল কম', 'তার ছিঁড়ে গেছে', 'অন্যান্য সমস্যা']
    : ['রাউটারে লাল বাতি (LOS)', 'ইন্টারনেট চলছে না', 'নেট স্পিড খুব কম', 'অন্যান্য সমস্যা'];

  const displayedHistory = useMemo(() => {
    const base = historyScope === 'today' ? myTodayCollections : myMonthlyCollections;
    const q = historySearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        r.clientName.toLowerCase().includes(q) ||
        r.clientId.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
    );
  }, [historyScope, myTodayCollections, myMonthlyCollections, historySearch]);

  // Render helper values for Bottom Sheet
  const sheetMeta = collectingClient
    ? (() => {
        const pkgFee = collectingClient.status === 'active' ? collectingClient.monthlyFee || 0 : 0;
        const disc = getClientDiscountAmount(collectingClient);
        const netMonthly = getEffectiveMonthlyBill(collectingClient);
        const prevDue = collectingClient.previousDue || 0;
        const priorAdv = Math.max(0, collectingClient.advanceBalance || 0);
        const totalDue = getClientTotalDue(collectingClient, currentMonth);
        const typedNum = Number(sheetAmount) || 0;
        const dishAvailAfterPrevDue = isDish ? typedNum + priorAdv - prevDue : 0;
        const isDish3MBundle = isDish && dishAvailAfterPrevDue >= 500;
        const dishBundleCount = isDish3MBundle ? Math.floor(dishAvailAfterPrevDue / 500) : 0;
        const dishBundleEndMonth = isDish3MBundle
          ? getNextMonthName(currentMonth, dishBundleCount * 3 - 1)
          : '';
        const dishBundleRemainder = isDish3MBundle
          ? Math.max(0, dishAvailAfterPrevDue - dishBundleCount * 500)
          : 0;
        const isOverpay = !isDish3MBundle && typedNum > totalDue;

        return {
          pkgFee,
          disc,
          netMonthly,
          prevDue,
          priorAdv,
          totalDue,
          typedNum,
          isDish3MBundle,
          dishBundleCount,
          dishBundleEndMonth,
          dishBundleRemainder,
          isOverpay,
        };
      })()
    : null;

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-5 lg:p-6 space-y-4 pb-10">
      {/* TOP COLLECTOR HERO SUMMARY CARD */}
      <div
        className={`rounded-3xl p-4 sm:p-5 text-white shadow-md ${
          isDish
            ? 'bg-gradient-to-br from-[#2d0f5e] via-[#4c1d95] to-[#6d28d9]'
            : 'bg-gradient-to-br from-[#07204f] via-[#0b3b8c] to-[#0284c7]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/15">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-sky-100/90 font-semibold">
              {isDish ? <Tv className="w-4 h-4 shrink-0" /> : <Wifi className="w-4 h-4 shrink-0" />}
              <span>{isDish ? 'Dish TV কালেকশন' : 'WiFi ইন্টারনেট কালেকশন'}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">
                {isDish
                  ? `বিল: ${currentMonth} (আদায়: ${getDishCollectionMonthBn(currentMonth)})`
                  : currentMonth}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-black tracking-tight truncate mt-0.5">
              {currentCollector.name}
            </h1>
          </div>

          {isAdminViewing && onSwitchCollector && collectors && collectors.length > 1 && (
            <select
              value={currentCollector.id}
              onChange={(e) => onSwitchCollector(e.target.value)}
              aria-label="কালেক্টর পরিবর্তন"
              className="min-h-[42px] px-3 py-1.5 rounded-xl bg-white/15 border border-white/25 text-white text-xs font-bold cursor-pointer focus:outline-none"
            >
              {collectors.map((col) => (
                <option key={col.id} value={col.id} className="text-slate-900">
                  {col.name} ({col.id})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* 3 Clear Tabular Figures */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-3.5 tabular-nums">
          <div className="bg-white/15 rounded-2xl p-2.5 sm:p-4">
            <div className="text-[11px] sm:text-xs font-bold text-amber-200 flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
              <span>হাতে নগদ</span>
            </div>
            <div className="text-xl sm:text-3xl font-black text-amber-300 mt-1 leading-none">
              ৳{cashMetrics.cashInHand.toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] sm:text-[11px] font-semibold text-white/80 mt-1">
              অফিসে জমার বাকি
            </div>
          </div>

          <div className="bg-black/20 rounded-2xl p-2.5 sm:p-4">
            <div className="text-[11px] sm:text-xs font-bold text-sky-100">আজকের আদায়</div>
            <div className="text-xl sm:text-3xl font-black text-white mt-1 leading-none">
              ৳{totalTodayAmount.toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] sm:text-[11px] font-semibold text-emerald-300 mt-1">
              {myTodayCollections.length} জন আজ
            </div>
          </div>

          <div className="bg-black/20 rounded-2xl p-2.5 sm:p-4">
            <div className="text-[11px] sm:text-xs font-bold text-sky-100">মোট ({currentMonth.split(' ')[0]})</div>
            <div className="text-xl sm:text-3xl font-black text-white mt-1 leading-none">
              ৳{totalMonthAmount.toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] sm:text-[11px] font-semibold text-sky-200 mt-1">
              {myMonthlyCollections.length} জন মোট
            </div>
          </div>
        </div>
      </div>

      {/* Active Notice Banner */}
      <NoticeBanner notices={notices} viewer="collector" businessLine={businessLine} compact />

      {/* Feedback Banner */}
      {feedbackMsg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-2 ${
            feedbackMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-rose-50 border-rose-300 text-rose-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {feedbackMsg.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Large 3-Tab Switcher */}
      <div className="grid grid-cols-3 gap-2 bg-slate-200/70 p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => setActiveTab('collect')}
          className={`min-h-[48px] px-2 sm:px-4 py-2 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
            activeTab === 'collect'
              ? 'bg-[#0b3b8c] text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <Receipt className="w-4 h-4 shrink-0" />
          <span>বাকি ও বিল</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('complain')}
          className={`min-h-[48px] px-2 sm:px-4 py-2 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
            activeTab === 'complain'
              ? 'bg-amber-400 text-[#092b6b] shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <Wrench className="w-4 h-4 shrink-0" />
          <span>অভিযোগ</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`min-h-[48px] px-2 sm:px-4 py-2 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
            activeTab === 'history'
              ? 'bg-[#0b3b8c] text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span className="tabular-nums">আদায় খাতা ({myMonthlyCollections.length})</span>
        </button>
      </div>

      {/* ============== TAB 1: SIMPLE 2-TAP BILL COLLECTION ============== */}
      {activeTab === 'collect' && (
        <div className="space-y-3.5">
          {/* Search + Interactive Area/Sub-Area Touch Selector + Status Segmented Filter */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-3">
            {/* Large Search Bar with Clear (X) */}
            <div className="relative">
              <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="গ্রাহকের নাম, মোবাইল নম্বর বা ID লিখুন..."
                className="w-full min-h-[48px] bg-[#f8fbff] border border-slate-300 rounded-xl pl-11 pr-12 py-2.5 text-sm sm:text-base font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 cursor-pointer"
                  aria-label="খোঁজা মুছুন"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Area Selector Touch Buttons */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-blue-600" />
                <span>১. এলাকা বাছাই করুন</span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedArea('all');
                    setSelectedSubArea('all');
                  }}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedArea === 'all'
                      ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-blue-400'
                  }`}
                >
                  সব এলাকা
                </button>
                {availableAreas.map((a) => {
                  const key = a.trim().toLowerCase();
                  const isActive = selectedArea.trim().toLowerCase() === key;
                  const rem = unpaidCountByArea[key] || 0;
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => {
                        setSelectedArea(a);
                        setSelectedSubArea('all');
                      }}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                        isActive
                          ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-blue-400'
                      }`}
                    >
                      {a} {rem > 0 ? `(${rem} বাকি)` : '✓'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sub-Area / Para Touch Buttons (Always shown cleanly when Area selected or sub-areas exist) */}
            {availableSubAreas.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-slate-100">
                <div className="text-xs font-bold text-slate-600">
                  ২. পাড়া / সাব-এলাকা বাছাই করুন
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSelectedSubArea('all')}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedSubArea === 'all'
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-400'
                    }`}
                  >
                    সব পাড়া
                  </button>
                  {availableSubAreas.map((sa) => {
                    const key = sa.trim().toLowerCase();
                    const isActive = selectedSubArea.trim().toLowerCase() === key;
                    const rem = unpaidCountBySubArea[key] || 0;
                    return (
                      <button
                        key={sa}
                        type="button"
                        onClick={() => setSelectedSubArea(sa)}
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                          isActive
                            ? 'bg-emerald-600 text-white border-emerald-700'
                            : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-emerald-400'
                        }`}
                      >
                        {sa} {rem > 0 ? `(${rem} বাকি)` : '✓'}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Area/Sub-Area Live Collection Progress Bar */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
                <span className="text-slate-800">
                  {selectedArea === 'all' ? 'সকল এলাকা' : selectedArea}
                  {selectedSubArea !== 'all' ? ` · ${selectedSubArea}` : ''}: আদায় হয়েছে{' '}
                  <strong className="text-emerald-700">
                    {scopeCounts.paidCount}/{scopeCounts.totalCount} জন
                  </strong>{' '}
                  ({scopeCounts.pct}%)
                </span>
                <span className="text-rose-700 font-black">
                  বাকি: {scopeCounts.dueCount} জন · ৳
                  {scopeCounts.remainingDueAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${scopeCounts.pct}%` }}
                />
              </div>
            </div>

            {/* Clean Segmented Status Filter */}
            {!searchQuery.trim() && (
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-bold overflow-x-auto">
                  {(isDish
                    ? (['due', 'due_2plus', 'paid', 'all'] as const)
                    : (['due', 'paid', 'all'] as const)
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setBillFilter(st)}
                      className={`min-h-[38px] px-3 rounded-lg cursor-pointer transition whitespace-nowrap tabular-nums ${
                        billFilter === st
                          ? 'bg-white text-[#092b6b] shadow-xs font-black'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st === 'due'
                        ? `বাকি আছে (${scopeCounts.dueCount})`
                        : st === 'due_2plus'
                        ? `২+ মাস (${scopeCounts.twoPlusCount})`
                        : st === 'paid'
                        ? `নেওয়া শেষ (${scopeCounts.paidCount})`
                        : `সব (${scopeCounts.totalCount})`}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-bold text-slate-600 tabular-nums">
                  দেখাচ্ছে: {filteredClients.length} জন
                </span>
              </div>
            )}
          </div>

          {/* Simplified, Clean Client Cards Grid (1 Dominant Primary CTA per card) */}
          {filteredClients.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl py-12 px-4 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <div className="text-sm font-black text-slate-800">
                {billFilter === 'due' && !searchQuery.trim() && scopeCounts.totalCount > 0
                  ? 'এই এলাকা/পাড়ার সবার বিল নেওয়া হয়ে গেছে!'
                  : 'কোনো গ্রাহক পাওয়া যায়নি।'}
              </div>
              {billFilter === 'due' && scopeCounts.paidCount > 0 && !searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setBillFilter('paid')}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 cursor-pointer"
                >
                  নেওয়া শেষ ({scopeCounts.paidCount} জন) দেখুন
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {filteredClients.map((client) => {
                const { monthReceipt, isPaidUntilCovered, isCollected } =
                  getClientCollectionStatus(client);
                const disc = getClientDiscountAmount(client);
                const netMonthly = getEffectiveMonthlyBill(client);
                const effForMonth = getEffectiveMonthlyBillForMonth(client, currentMonth);
                const totalDue = getClientTotalDue(client, currentMonth);
                const advBal = getClientAdvanceBalance(client, currentMonth);
                const isExemptCleared =
                  !monthReceipt &&
                  !isPaidUntilCovered &&
                  client.billingExemptMonth === currentMonth &&
                  effForMonth === 0 &&
                  advBal === 0 &&
                  (client.previousDue || 0) === 0;
                const dueMonthsCount = getClientDueMonthsCount(client, currentMonth);
                const isTwoPlusDue = isDish && !isCollected && dueMonthsCount >= 2;
                const primaryDueAmt = totalDue > 0 ? totalDue : netMonthly;
                const hasMobile = Boolean(client.mobile && client.mobile !== '-');

                return (
                  <div
                    key={client.id}
                    className={`rounded-2xl border p-4 space-y-3 transition ${
                      isCollected
                        ? 'bg-emerald-50/45 border-emerald-200'
                        : isTwoPlusDue
                        ? 'bg-amber-50/40 border-amber-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    {/* Header: Name + Father + Quiet Metadata vs Bold Amount */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <h3 className="text-base sm:text-lg font-black text-slate-900 leading-snug break-words">
                          {client.clientName}
                        </h3>
                        {client.fatherName && client.fatherName !== '-' && (
                          <div className="text-xs font-semibold text-slate-700">
                            পিতা/স্বামী: {client.fatherName}
                          </div>
                        )}
                        <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span className="font-mono font-bold text-[#0b3b8c]">
                            {isDish && client.pppoeUsername && client.pppoeUsername !== client.id
                              ? `${client.id} · কার্ড ${client.pppoeUsername}`
                              : client.id}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatClientAddress(client)}</span>
                        </div>
                        {(isTwoPlusDue || client.status !== 'active' || disc > 0) && (
                          <div className="text-xs font-bold flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5">
                            {isTwoPlusDue && (
                              <span className="text-rose-700">
                                ⚠️ {dueMonthsCount}+ মাস বকেয়া
                              </span>
                            )}
                            {client.status !== 'active' && (
                              <span className="text-rose-700">
                                সংযোগ বন্ধ
                                {isDish && client.inactiveReason ? ` (${client.inactiveReason})` : ''}
                              </span>
                            )}
                            {disc > 0 && (
                              <span className="text-emerald-700 tabular-nums">
                                মাসিক ছাড় -৳{disc}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Right Side Big Tabular Amount */}
                      <div className="text-right shrink-0 tabular-nums">
                        {isCollected ? (
                          <div className="text-emerald-700">
                            <div className="text-lg font-black leading-none">
                              {monthReceipt ? `৳${monthReceipt.amount}` : `৳${advBal}`}
                            </div>
                            <div className="text-[11px] font-bold mt-1 flex items-center justify-end gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {monthReceipt
                                  ? 'নেওয়া শেষ'
                                  : isPaidUntilCovered
                                  ? `${client.paidUntilMonth} পর্যন্ত`
                                  : isExemptCleared
                                  ? 'মওকুফ'
                                  : 'অগ্রিম'}
                              </span>
                            </div>
                          </div>
                        ) : client.status !== 'active' ? (
                          <div>
                            <div className="text-lg sm:text-xl font-black text-slate-500 leading-none">
                              {totalDue > 0 ? `৳${totalDue}` : 'OFF'}
                            </div>
                            <div className="text-[11px] font-bold text-rose-600 mt-1">
                              সংযোগ OFF
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="text-xl sm:text-2xl font-black text-rose-700 leading-none">
                              ৳{primaryDueAmt}
                            </div>
                            <div className="text-[11px] font-bold text-slate-500 mt-1">
                              {totalDue > netMonthly && netMonthly > 0
                                ? `প্যাকেজ ৳${netMonthly} + পূর্ব বাকি`
                                : 'মোট প্রদেয়'}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Footer: 1 Primary CTA + Call / Due Card */}
                    {isCollected ? (
                      <div className="pt-2.5 border-t border-emerald-200/70 flex flex-wrap items-center justify-between gap-2">
                        {hasMobile ? (
                          <a
                            href={`tel:${client.mobile}`}
                            className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono font-bold text-[#0b3b8c] inline-flex items-center gap-1.5"
                          >
                            <Phone className="w-3.5 h-3.5 shrink-0" />
                            <span>{client.mobile}</span>
                          </a>
                        ) : (
                          <span className="text-xs text-slate-500 font-medium">মোবাইল নম্বর নেই</span>
                        )}

                        <div className="flex items-center gap-2">
                          {monthReceipt && (
                            <button
                              type="button"
                              onClick={() => onCollectionSuccess(monthReceipt)}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0b3b8c] hover:bg-blue-800 text-white text-xs font-black cursor-pointer"
                            >
                              রশিদ / WhatsApp
                            </button>
                          )}
                          {monthReceipt &&
                            matchesCurrentCollector(monthReceipt) &&
                            onEditOrDeleteCollection && (
                              <button
                                type="button"
                                onClick={() => onEditOrDeleteCollection(monthReceipt)}
                                className="min-h-[42px] px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>এডিট</span>
                              </button>
                            )}
                        </div>
                      </div>
                    ) : client.status !== 'active' ? (
                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-rose-700">
                          সংযোগ OFF থাকায় পেমেন্ট অপশন বন্ধ
                        </span>

                        {hasMobile && (
                          <a
                            href={`tel:${client.mobile}`}
                            title={`কল করুন: ${client.mobile}`}
                            aria-label={`কল করুন: ${client.mobile}`}
                            className="min-h-[42px] px-3 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[#0b3b8c] font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0"
                          >
                            <Phone className="w-4 h-4 shrink-0" />
                            <span>কল</span>
                          </a>
                        )}
                      </div>
                    ) : (
                      <div className="pt-2.5 border-t border-slate-100 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openCollectSheet(client)}
                          className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-sm shadow-xs transition cursor-pointer flex items-center justify-center gap-2 tabular-nums"
                        >
                          <Banknote className="w-5 h-5 shrink-0" />
                          <span>৳{primaryDueAmt} টাকা নিন</span>
                        </button>

                        {hasMobile && (
                          <a
                            href={`tel:${client.mobile}`}
                            title={`কল করুন: ${client.mobile}`}
                            aria-label={`কল করুন: ${client.mobile}`}
                            className="min-w-[48px] min-h-[48px] px-3 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[#0b3b8c] font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0"
                          >
                            <Phone className="w-4 h-4 shrink-0" />
                            <span className="hidden sm:inline">কল</span>
                          </a>
                        )}

                        {onOpenDueCard && totalDue > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenDueCard(client)}
                            title="WhatsApp বকেয়া কার্ড পাঠান"
                            aria-label="WhatsApp বকেয়া কার্ড পাঠান"
                            className="min-w-[48px] min-h-[48px] px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <FileImage className="w-4 h-4 shrink-0" />
                            <span className="hidden sm:inline">তাগাদা</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============== TAB 2: CLIENT COMPLAINT ============== */}
      {activeTab === 'complain' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="bg-[#0b3b8c] text-white px-4 py-3.5 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-amber-300" />
              <h2 className="text-sm font-black">
                গ্রাহকের অভিযোগ লিখুন ({isDish ? 'Dish' : 'WiFi'})
              </h2>
            </div>

            <form onSubmit={handleComplaintSubmit} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#092b6b] mb-1">
                  ১. গ্রাহক খুঁজুন ও বাছাই করুন *
                </label>
                <input
                  type="text"
                  value={cmpClientSearch}
                  onChange={(e) => setCmpClientSearch(e.target.value)}
                  placeholder="নাম, ID বা মোবাইল লিখুন..."
                  className="w-full min-h-[44px] bg-[#f8fbff] border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 mb-2 focus:outline-none focus:border-blue-600"
                />
                <select
                  value={cmpClientId || cmpClientPool[0]?.id || ''}
                  onChange={(e) => setCmpClientId(e.target.value)}
                  className="w-full min-h-[46px] bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                  required
                >
                  {cmpClientPool.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} · {c.clientName} ({c.mobile} · {c.area})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#092b6b] mb-1.5">
                  ২. কী সমস্যা? (চাপ দিয়ে বাছাই করুন)
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {quickComplaintTitles.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCmpTitle(preset)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                        cmpTitle === preset
                          ? 'bg-amber-400 text-[#092b6b] border-amber-500'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={cmpTitle}
                  onChange={(e) => setCmpTitle(e.target.value)}
                  placeholder="সমস্যার শিরোনাম লিখুন..."
                  className="w-full min-h-[44px] bg-[#f8fbff] border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-[#092b6b] mb-1">৩. বিস্তারিত *</label>
                <textarea
                  rows={3}
                  value={cmpDesc}
                  onChange={(e) => setCmpDesc(e.target.value)}
                  placeholder="গ্রাহক কী সমস্যার কথা বলেছেন তা লিখুন..."
                  className="w-full bg-[#f8fbff] border border-slate-200 rounded-xl p-3 text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-[#092b6b] mb-1">গুরুত্ব</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCmpPriority('normal')}
                    className={`min-h-[44px] rounded-xl border font-bold text-xs cursor-pointer ${
                      cmpPriority === 'normal'
                        ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    সাধারণ
                  </button>
                  <button
                    type="button"
                    onClick={() => setCmpPriority('urgent')}
                    className={`min-h-[44px] rounded-xl border font-bold text-xs cursor-pointer ${
                      cmpPriority === 'urgent'
                        ? 'bg-rose-600 text-white border-rose-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    খুব জরুরি
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#0b3b8c] hover:bg-blue-800 text-white font-black text-sm shadow cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>অভিযোগ পাঠান</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100 font-black text-sm text-[#092b6b]">
              সাম্প্রতিক অভিযোগ সমূহ ({lineComplaints.length})
            </div>
            <div className="divide-y divide-slate-100">
              {lineComplaints.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">কোনো অভিযোগ নেই।</div>
              ) : (
                lineComplaints.slice(0, 20).map((cmp) => (
                  <div key={cmp.id} className="p-4 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-sm text-slate-900">
                        {cmp.clientName} ({cmp.clientId})
                      </span>
                      {cmp.status === 'solved' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>সমাধান হয়েছে</span>
                        </span>
                      ) : cmp.status === 'in_progress' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-black text-sky-700">
                          <Clock className="w-3.5 h-3.5" />
                          <span>কাজ চলছে</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-black text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>অপেক্ষমাণ</span>
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-[#0b3b8c]">{cmp.title}</div>
                    <p className="text-slate-600">{cmp.description}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============== TAB 3: HISTORY & EASY CASH HANDOVER ============== */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {/* Today Cash vs bKash Breakdown + 1-Tap Cash Handover */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="text-sm font-black text-[#092b6b]">আজকের হিসাব</div>
              <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-xs font-bold text-emerald-800">আজকে নগদ (Cash)</div>
                  <div className="text-xl font-black text-emerald-950 mt-0.5">
                    ৳{cashMetrics.todayCash.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-xs font-bold text-blue-800">আজকে bKash / Nagad</div>
                  <div className="text-xl font-black text-blue-950 mt-0.5">
                    ৳{cashMetrics.todayDigital.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
              <div className="text-xs text-slate-600 tabular-nums space-y-0.5 pt-1 border-t border-slate-100">
                <div>
                  মাসের মোট নগদ আদায়: <strong>৳{cashMetrics.cashCollected.toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  অফিসে জমা হয়েছে: <strong className="text-emerald-700">৳{cashMetrics.verifiedHandover.toLocaleString('en-IN')}</strong>
                  {cashMetrics.pendingHandover > 0 && (
                    <span> · অনুমোদনের অপেক্ষায়: ৳{cashMetrics.pendingHandover.toLocaleString('en-IN')}</span>
                  )}
                </div>
              </div>
            </div>

            {onSubmitCashHandover && (
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-[#092b6b]">
                      অফিসে ক্যাশ জমা দিন ({currentMonth})
                    </h3>
                    <p className="text-xs text-slate-600 tabular-nums">
                      আপনার হাতে নগদ আছে:{' '}
                      <strong className="text-amber-700 text-sm">
                        ৳{cashMetrics.cashInHand.toLocaleString('en-IN')}
                      </strong>
                    </p>
                  </div>
                  {cashMetrics.cashInHand > 0 && (
                    <button
                      type="button"
                      onClick={() => setHandoverAmount(String(cashMetrics.cashInHand))}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-xs font-black cursor-pointer tabular-nums"
                    >
                      সব বসান (৳{cashMetrics.cashInHand.toLocaleString('en-IN')})
                    </button>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const num = Math.round(Number(handoverAmount) || 0);
                    if (num <= 0) return;
                    onSubmitCashHandover({
                      month: currentMonth,
                      collectorId: currentCollector.id,
                      collectorName: currentCollector.name,
                      amount: num,
                      notes: handoverNote.trim() || undefined,
                    });
                    setHandoverAmount('');
                    setHandoverNote('');
                  }}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs"
                >
                  <input
                    type="number"
                    inputMode="numeric"
                    value={handoverAmount}
                    onChange={(e) => setHandoverAmount(e.target.value)}
                    placeholder={`জমার টাকা (হাতে ৳${cashMetrics.cashInHand})`}
                    className="sm:col-span-4 min-h-[44px] bg-slate-50 border border-slate-300 rounded-xl px-3 font-black text-sm tabular-nums text-slate-900"
                    required
                  />
                  <input
                    type="text"
                    value={handoverNote}
                    onChange={(e) => setHandoverNote(e.target.value)}
                    placeholder="নোট (যেমন: অফিসে নগদ জমা)"
                    className="sm:col-span-5 min-h-[44px] bg-slate-50 border border-slate-300 rounded-xl px-3 text-sm text-slate-900"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-3 min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm cursor-pointer"
                  >
                    জমা পাঠান
                  </button>
                </form>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="bg-[#0b3b8c] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black tabular-nums">
                {currentCollector.name}-এর আদায় খাতা ({displayedHistory.length})
              </h2>

              <div className="flex items-center bg-white/15 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setHistoryScope('today')}
                  className={`min-h-[34px] px-3 rounded-lg cursor-pointer transition ${
                    historyScope === 'today' ? 'bg-white text-[#092b6b]' : 'text-white/90'
                  }`}
                >
                  আজকের ({myTodayCollections.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryScope('month')}
                  className={`min-h-[34px] px-3 rounded-lg cursor-pointer transition ${
                    historyScope === 'month' ? 'bg-white text-[#092b6b]' : 'text-white/90'
                  }`}
                >
                  পুরো মাস ({myMonthlyCollections.length})
                </button>
              </div>
            </div>

            <div className="p-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="গ্রাহকের নাম, ID বা রশিদ নম্বর খুঁজুন..."
                  className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-10 text-xs sm:text-sm text-slate-900"
                />
                {historySearch && (
                  <button
                    type="button"
                    onClick={() => setHistorySearch('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {displayedHistory.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  {historyScope === 'today'
                    ? 'আজ এখনো কোনো বিল আদায় হয়নি।'
                    : 'চলতি মাসে এখনো কোনো বিল আদায় হয়নি।'}
                </div>
              ) : (
                displayedHistory.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-black text-sm text-slate-900 truncate">
                        {rec.clientName}{' '}
                        <span className="font-mono text-[#0d47a1]">({rec.clientId})</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {rec.id} · {new Date(rec.date).toLocaleDateString('en-GB')} · {rec.method}
                        {rec.paidUntilMonth ? ` · ${rec.paidUntilMonth} পর্যন্ত` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-base sm:text-lg font-black text-emerald-700 mr-1">
                        ৳{rec.amount}
                      </span>
                      <button
                        type="button"
                        onClick={() => onCollectionSuccess(rec)}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                      >
                        রশিদ
                      </button>
                      {onEditOrDeleteCollection && (
                        <button
                          type="button"
                          onClick={() => onEditOrDeleteCollection(rec)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>এডিট</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============== BOTTOM-SHEET / CONFIRM MODAL FOR ERROR-FREE COLLECTION ============== */}
      {collectingClient && sheetMeta && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/65 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setCollectingClient(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile drag handle */}
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 bg-slate-300 rounded-full" />
            </div>

            {/* Header */}
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-500">
                  টাকা জমা নিন · {collectingClient.id}
                </div>
                <h2 className="text-lg font-black text-slate-900 truncate">
                  {collectingClient.clientName}
                </h2>
                <div className="text-xs text-slate-600 truncate">
                  {collectingClient.area}
                  {collectingClient.subArea ? ` (${collectingClient.subArea})` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCollectingClient(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmSheetCollect}
              className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1"
            >
              {/* Clear Bill Breakdown */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs tabular-nums">
                {sheetMeta.prevDue > 0 && (
                  <div className="flex justify-between text-slate-700">
                    <span>আগের বকেয়া</span>
                    <span className="font-bold">৳{sheetMeta.prevDue}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-700">
                  <span>{currentMonth} প্যাকেজ ফি</span>
                  <span className="font-bold">৳{sheetMeta.pkgFee}</span>
                </div>
                {sheetMeta.disc > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>মাসিক ছাড়</span>
                    <span>- ৳{sheetMeta.disc}</span>
                  </div>
                )}
                {sheetMeta.priorAdv > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>পূর্বের অগ্রিম বাদ</span>
                    <span>- ৳{sheetMeta.priorAdv}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm font-black text-[#092b6b]">
                  <span>মোট দিতে হবে</span>
                  <span className="text-rose-700">৳{sheetMeta.totalDue}</span>
                </div>
              </div>

              {/* Big Quick Amount Chips */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-700">টাকার পরিমাণ বাছাই করুন বা লিখুন</div>
                <div className="flex flex-wrap gap-2 tabular-nums">
                  {sheetMeta.totalDue > 0 && (
                    <button
                      type="button"
                      onClick={() => setSheetAmount(String(sheetMeta.totalDue))}
                      className={`min-h-[42px] px-3.5 py-1.5 rounded-xl border text-xs font-black cursor-pointer transition ${
                        sheetAmount === String(sheetMeta.totalDue)
                          ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                          : 'bg-blue-50 text-[#092b6b] border-blue-200 hover:bg-blue-100'
                      }`}
                    >
                      মোট বাকি: ৳{sheetMeta.totalDue}
                    </button>
                  )}
                  {sheetMeta.netMonthly > 0 && sheetMeta.netMonthly !== sheetMeta.totalDue && (
                    <button
                      type="button"
                      onClick={() => setSheetAmount(String(sheetMeta.netMonthly))}
                      className={`min-h-[42px] px-3.5 py-1.5 rounded-xl border text-xs font-black cursor-pointer transition ${
                        sheetAmount === String(sheetMeta.netMonthly)
                          ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      ১ মাস: ৳{sheetMeta.netMonthly}
                    </button>
                  )}
                  {isDish && (
                    <button
                      type="button"
                      onClick={() => setSheetAmount(String(500 + sheetMeta.prevDue))}
                      className={`min-h-[42px] px-3.5 py-1.5 rounded-xl border text-xs font-black cursor-pointer transition ${
                        sheetAmount === String(500 + sheetMeta.prevDue)
                          ? 'bg-purple-700 text-white border-purple-800'
                          : 'bg-purple-50 text-purple-900 border-purple-200 hover:bg-purple-100'
                      }`}
                    >
                      ৳{500 + sheetMeta.prevDue} (৩ মাস Paid)
                    </button>
                  )}
                </div>

                {/* Large Number Input */}
                <div className="relative pt-1">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 font-black text-2xl">
                    ৳
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={sheetAmount}
                    onChange={(e) => setSheetAmount(e.target.value)}
                    placeholder="টাকা লিখুন"
                    className="w-full min-h-[56px] bg-[#f8fbff] border-2 border-blue-300 rounded-2xl pl-10 pr-4 text-center text-2xl font-black text-slate-900 focus:outline-none focus:border-blue-600 tabular-nums"
                    required
                  />
                </div>
              </div>

              {/* 3 Big Touch Tiles for Cash / bKash / Nagad */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-700">কীভাবে টাকা নিচ্ছেন?</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'Cash', label: 'নগদ (Cash)', icon: Banknote },
                      { id: 'bKash', label: 'bKash', icon: Smartphone },
                      { id: 'Nagad', label: 'Nagad', icon: Smartphone },
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    const active = sheetMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSheetMethod(m.id)}
                        className={`min-h-[52px] px-2 py-2 rounded-xl border-2 text-xs font-black flex flex-col items-center justify-center gap-1 cursor-pointer transition ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Dish 500 Bundle / Partial / Overpayment Info */}
              {sheetMeta.isDish3MBundle && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-bold text-emerald-900 tabular-nums">
                  ✅ ডিশ ৳৫০০ অফার: {sheetMeta.prevDue > 0 ? `আগের বাকি ৳${sheetMeta.prevDue} + ` : ''}
                  {currentMonth} থেকে {sheetMeta.dishBundleEndMonth} ({sheetMeta.dishBundleCount * 3} মাস) Paid
                  {sheetMeta.dishBundleRemainder > 0 ? ` · অগ্রিম ৳${sheetMeta.dishBundleRemainder}` : ''}
                </div>
              )}

              {!sheetMeta.isDish3MBundle &&
                sheetMeta.typedNum > 0 &&
                sheetMeta.typedNum < sheetMeta.totalDue && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800 tabular-nums">
                    আংশিক জমা: বাকি ৳{sheetMeta.totalDue - sheetMeta.typedNum} পরের মাসের বিলে যোগ হবে।
                  </div>
                )}

              {sheetMeta.isOverpay && (
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 text-xs space-y-2 tabular-nums">
                  <div className="font-bold text-purple-950">
                    অতিরিক্ত ৳{sheetMeta.typedNum - sheetMeta.totalDue} কীভাবে জমা থাকবে?
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSheetAdvanceMode('balance')}
                      className={`min-h-[40px] px-2.5 rounded-xl font-bold cursor-pointer border ${
                        sheetAdvanceMode === 'balance'
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-purple-200'
                      }`}
                    >
                      ব্যালেন্স হিসেবে
                    </button>
                    <button
                      type="button"
                      onClick={() => setSheetAdvanceMode('period')}
                      className={`min-h-[40px] px-2.5 rounded-xl font-bold cursor-pointer border ${
                        sheetAdvanceMode === 'period'
                          ? 'bg-purple-700 text-white border-purple-800'
                          : 'bg-white text-slate-700 border-purple-200'
                      }`}
                    >
                      মাস পর্যন্ত পেইড
                    </button>
                  </div>
                  {sheetAdvanceMode === 'period' && (
                    <select
                      value={sheetPaidUntil}
                      onChange={(e) => setSheetPaidUntil(e.target.value)}
                      className="w-full min-h-[42px] bg-white border border-purple-300 rounded-xl px-3 py-1.5 text-xs font-bold text-purple-950"
                    >
                      {monthOptions
                        .filter((opt) => opt.offset >= 0)
                        .map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              )}

              {/* Giant Bottom Confirm Button */}
              <button
                type="submit"
                className="w-full min-h-[54px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-black text-base shadow-md transition cursor-pointer flex items-center justify-center gap-2 tabular-nums"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>
                  {sheetMeta.typedNum > 0
                    ? `৳${sheetMeta.typedNum} (${sheetMethod}) জমা নিশ্চিত করুন`
                    : 'টাকা জমা নিশ্চিত করুন'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
