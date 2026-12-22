import React, { useEffect, useState } from 'react';
import { BusinessLine, Client, ClientStatus, CollectionRecord, Collector } from '../types/isp';
import {
  WIFI_PACKAGES,
  DISH_PACKAGES,
  AdminClientLedgerInput,
  getClientTotalDue,
  getClientAdvanceBalance,
  getEffectiveMonthlyBillForMonth,
  getCurrentMonth,
  getRouterManagementUrl,
  generateNextClientId,
  getSubAreasForArea,
  addSubAreaForArea,
} from '../utils/storage';
import { compareMonths, getMonthOptionsAround } from '../utils/months';
import { formatClientAddress } from '../utils/institutionalBill';
import { ClientAvatar } from './ClientAvatar';
import { ClientMonthLedgerPanel } from './ClientMonthLedgerPanel';
import {
  X,
  Save,
  UserPlus,
  Router,
  MapPin,
  Plus,
  Trash2,
  Zap,
  Phone,
  ExternalLink,
  Eye,
  Ban,
  ArrowUpDown,
  Lock,
  Layers,
  Calendar,
} from 'lucide-react';
import { DISH_OFF_REASON_PRESETS } from './DishOffReasonModal';

interface ClientFormModalProps {
  businessLine?: BusinessLine;
  currentMonth?: string;
  client?: Client | null;
  allClients?: Client[];
  collections?: CollectionRecord[];
  totalClientsCount: number;
  areas?: string[];
  collectors?: Collector[];
  isAdmin?: boolean;
  focusSection?: 'profile' | 'billing';
  onAddArea?: (areaName: string) => void;
  onOpenAreaManager?: () => void;
  onViewKyc?: () => void;
  onApplyBillingLedger?: (
    input: Omit<AdminClientLedgerInput, 'clientId' | 'businessLine' | 'activeMonth'>
  ) => void;
  onResetCollection?: () => void;
  onSave: (client: Client, options?: { insertAfterClientId?: string }) => void;
  onDelete?: (client: Client) => void;
  onClose: () => void;
}

export const ClientFormModal: React.FC<ClientFormModalProps> = ({
  businessLine = 'wifi',
  currentMonth,
  client,
  allClients = [],
  collections = [],
  totalClientsCount,
  areas = [],
  collectors = [],
  isAdmin = true,
  focusSection = 'profile',
  onAddArea,
  onOpenAreaManager,
  onViewKyc,
  onApplyBillingLedger,
  onResetCollection,
  onSave,
  onDelete,
  onClose,
}) => {
  const isEdit = !!client;
  const isDish = (client?.businessLine || businessLine) === 'dish';
  const activeMonth = currentMonth || getCurrentMonth(isDish ? 'dish' : 'wifi');
  const baseMonthOptions = getMonthOptionsAround(activeMonth, 6, 24);
  const availableAreas = Array.from(
    new Set([
      ...(areas.length > 0 ? areas : ['শিলক বাজার', 'দক্ষিণ শিলক', 'কলেজ রোড', 'পাহাড়তলী']),
      ...(client?.area ? [client.area] : []),
    ].map((a) => a.trim()).filter(Boolean))
  );

  const initialArea = client ? client.area : availableAreas[0] || 'শিলক বাজার';
  const initialSubArea = client?.subArea || '';
  const targetLine: BusinessLine = isDish ? 'dish' : 'wifi';
  const getInitialInsertAfterForScope = (targetAreaName: string, targetSubAreaName = ''): string => {
    if (!client) return '__END__';
    const normArea = targetAreaName.trim().toLowerCase();
    const normSub = targetSubAreaName.trim().toLowerCase();
    const normClientArea = (client.area || '').trim().toLowerCase();
    const normClientSub = (client.subArea || '').trim().toLowerCase();
    if (!normArea || normArea !== normClientArea) return '__END__';
    if (normSub && normSub !== normClientSub) return '__END__';
    const scopedSorted = allClients
      .filter((c) => {
        if ((c.area || '').trim().toLowerCase() !== normArea) return false;
        if (normSub) return (c.subArea || '').trim().toLowerCase() === normSub;
        return true;
      })
      .slice()
      .sort((a, b) => (a.serial ?? 999999) - (b.serial ?? 999999));
    const idx = scopedSorted.findIndex((c) => c.id === client.id);
    if (idx === 0) return '__START__';
    if (idx > 0) return scopedSorted[idx - 1].id;
    return '__END__';
  };

  const [autoClientId] = useState<string>(() =>
    client ? client.id : generateNextClientId(allClients, targetLine)
  );
  const [status, setStatus] = useState<ClientStatus>(client ? client.status : 'active');
  const [inactiveReason, setInactiveReason] = useState<string>(
    client?.inactiveReason || DISH_OFF_REASON_PRESETS[0]
  );
  const getCurrentLocalTimeHHmm = (): string => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  const [connectionDate, setConnectionDate] = useState<string>(
    client ? client.connectionDate : new Date().toISOString().slice(0, 10)
  );
  const [connectionTime, setConnectionTime] = useState<string>(
    client?.connectionTime || getCurrentLocalTimeHHmm()
  );
  const [clientName, setClientName] = useState<string>(client ? client.clientName : '');
  const [fatherName, setFatherName] = useState<string>(client ? client.fatherName : '');
  const [mobile, setMobile] = useState<string>(client ? client.mobile : '');
  const [address, setAddress] = useState<string>(client ? client.address : '');
  const [area, setArea] = useState<string>(initialArea);
  const [subArea, setSubArea] = useState<string>(initialSubArea);
  const [newSubAreaInput, setNewSubAreaInput] = useState<string>('');
  const [subAreaVersion, setSubAreaVersion] = useState<number>(0);
  const [insertAfterClientId, setInsertAfterClientId] = useState<string>(() =>
    getInitialInsertAfterForScope(initialArea, initialSubArea)
  );
  const [newAreaInput, setNewAreaInput] = useState<string>('');
  const [boxNo, setBoxNo] = useState<string>(
    client ? client.subArea?.trim() || client.boxNo || '' : ''
  );
  const [onuMac, setOnuMac] = useState<string>(client?.onuMac || '');
  const [oltPort, setOltPort] = useState<string>(client?.oltPort || '');
  const [ipAddress, setIpAddress] = useState<string>(
    client ? client.ipAddress : isDish ? 'NODE-01' : ''
  );
  const [pppoeUsername, setPppoeUsername] = useState<string>(
    client ? client.pppoeUsername : ''
  );
  const packagePresets = isDish ? DISH_PACKAGES : WIFI_PACKAGES;
  const [packageSpeed, setPackageSpeed] = useState<string>(
    client ? client.packageSpeed : packagePresets[0].name
  );
  const [monthlyFee, setMonthlyFee] = useState<number>(
    client ? client.monthlyFee : packagePresets[0].fee
  );
  const [monthlyDiscount, setMonthlyDiscount] = useState<number>(
    client ? Math.max(0, client.monthlyDiscount || 0) : 0
  );
  const [discountNote, setDiscountNote] = useState<string>(client?.discountNote || '');
  const [previousDue, setPreviousDue] = useState<number>(client ? client.previousDue || 0 : 0);
  const [paidThisMonth, setPaidThisMonth] = useState<number>(client ? client.paidThisMonth || 0 : 0);
  const [advanceBalance, setAdvanceBalance] = useState<number>(
    client ? Math.max(0, client.advanceBalance || 0) : 0
  );
  const [paidUntilMonth, setPaidUntilMonth] = useState<string>(client?.paidUntilMonth || '');
  const [assignedCollectorId, setAssignedCollectorId] = useState<string>(
    client?.assignedCollectorId || collectors[0]?.id || 'C1'
  );

  const initialPppoe = client?.pppoeUsername || '';
  const [routerModel, setRouterModel] = useState<string>(client?.router?.model || 'TP-Link Archer C6');
  const [routerIp, setRouterIp] = useState<string>(client?.router?.ip || '192.168.0.1');
  const [routerWebPort, setRouterWebPort] = useState<string>(client?.router?.webPort || '');
  const [routerUser, setRouterUser] = useState<string>(
    client?.router?.username && client.router.username !== 'admin'
      ? client.router.username
      : initialPppoe
  );
  const [routerPassword, setRouterPassword] = useState<string>(
    client?.router?.password && client.router.password !== 'admin@scn2026'
      ? client.router.password
      : initialPppoe
  );
  const [routerCredsCustom, setRouterCredsCustom] = useState<boolean>(
    Boolean(
      client &&
        initialPppoe &&
        ((client.router?.username &&
          client.router.username !== 'admin' &&
          client.router.username !== initialPppoe) ||
          (client.router?.password &&
            client.router.password !== 'admin@scn2026' &&
            client.router.password !== initialPppoe))
    )
  );
  const [wifiSsid, setWifiSsid] = useState<string>(client?.router?.wifiSsid || '');
  const [wifiPassword, setWifiPassword] = useState<string>(client?.router?.wifiPassword || '');

  const [nidNumber, setNidNumber] = useState<string>(client?.kyc?.nidNumber || '');
  const [emergencyContact, setEmergencyContact] = useState<string>(client?.kyc?.emergencyContact || '');
  const [photoUrl, setPhotoUrl] = useState<string>(client?.kyc?.photoUrl || '');
  const [notes, setNotes] = useState<string>(client?.kyc?.notes || '');
  const [showMonthLedger, setShowMonthLedger] = useState<boolean>(
    Boolean(isDish || focusSection === 'billing')
  );

  useEffect(() => {
    if (!client) return;
    setStatus(client.status);
    setInactiveReason(client.inactiveReason || DISH_OFF_REASON_PRESETS[0]);
    setPreviousDue(client.previousDue || 0);
    setPaidThisMonth(client.paidThisMonth || 0);
    setAdvanceBalance(Math.max(0, client.advanceBalance || 0));
    setPaidUntilMonth(client.paidUntilMonth || '');
    setAssignedCollectorId(client.assignedCollectorId || collectors[0]?.id || 'C1');
  }, [
    client?.id,
    client?.updatedAt,
    client?.previousDue,
    client?.paidThisMonth,
    client?.advanceBalance,
    client?.paidUntilMonth,
    client?.assignedCollectorId,
    client?.status,
  ]);

  const normalizedAreaKey = area.trim().toLowerCase();
  const normalizedSubAreaKey = subArea.trim().toLowerCase();
  const areaSiblings = React.useMemo(() => {
    return allClients
      .filter(
        (c) =>
          (c.area || '').trim().toLowerCase() === normalizedAreaKey &&
          (!client || c.id !== client.id)
      )
      .slice()
      .sort((a, b) => (a.serial ?? 999999) - (b.serial ?? 999999));
  }, [allClients, normalizedAreaKey, client]);

  const placementSiblings = React.useMemo(() => {
    if (!normalizedSubAreaKey) return areaSiblings;
    return areaSiblings.filter(
      (c) => (c.subArea || '').trim().toLowerCase() === normalizedSubAreaKey
    );
  }, [areaSiblings, normalizedSubAreaKey]);

  const areaPositionRank = React.useMemo(() => {
    if (insertAfterClientId === '__START__') return 1;
    if (insertAfterClientId === '__END__' || !insertAfterClientId) return placementSiblings.length + 1;
    const idx = placementSiblings.findIndex((s) => s.id === insertAfterClientId);
    return idx >= 0 ? idx + 2 : placementSiblings.length + 1;
  }, [insertAfterClientId, placementSiblings]);

  const availableSubAreas = React.useMemo(() => {
    const saved = getSubAreasForArea(area, targetLine);
    const extras = client?.area?.trim().toLowerCase() === normalizedAreaKey && client?.subArea
      ? [client.subArea.trim()]
      : [];
    const currentSel = subArea.trim() ? [subArea.trim()] : [];
    return Array.from(new Set([...saved, ...extras, ...currentSel].filter(Boolean)));
  }, [area, targetLine, client, normalizedAreaKey, subArea, subAreaVersion]);

  const handleSelectSubArea = (nextSub: string) => {
    const cleanSub = nextSub.trim();
    setSubArea(cleanSub);
    setBoxNo(cleanSub);
    setInsertAfterClientId(getInitialInsertAfterForScope(area, cleanSub));
  };

  const handleSelectArea = (nextArea: string) => {
    setArea(nextArea);
    if (client && nextArea.trim().toLowerCase() === (client.area || '').trim().toLowerCase()) {
      const nextSub = (client.subArea || '').trim();
      setSubArea(nextSub);
      setBoxNo(nextSub);
      setInsertAfterClientId(getInitialInsertAfterForScope(nextArea, nextSub));
    } else {
      const nextSubList = getSubAreasForArea(nextArea, targetLine);
      const keepSub = nextSubList.some((s) => s.toLowerCase() === subArea.trim().toLowerCase())
        ? subArea.trim()
        : '';
      setSubArea(keepSub);
      setBoxNo(keepSub);
      setInsertAfterClientId(getInitialInsertAfterForScope(nextArea, keepSub));
    }
  };

  const handleQuickAddArea = () => {
    const trimmed = newAreaInput.trim();
    if (!trimmed) return;
    if (onAddArea) {
      onAddArea(trimmed);
    }
    handleSelectArea(trimmed);
    setNewAreaInput('');
  };

  const handleQuickAddSubArea = () => {
    const trimmed = newSubAreaInput.trim();
    if (!trimmed) return;
    const chosenArea = area.trim() || availableAreas[0] || 'শিলক বাজার';
    addSubAreaForArea(chosenArea, trimmed, targetLine);
    setSubArea(trimmed);
    setBoxNo(trimmed);
    setInsertAfterClientId(getInitialInsertAfterForScope(chosenArea, trimmed));
    setNewSubAreaInput('');
    setSubAreaVersion((v) => v + 1);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenArea = area.trim() || availableAreas[0] || 'শিলক বাজার';
    const chosenSubArea = subArea.trim();
    if (chosenSubArea) {
      addSubAreaForArea(chosenArea, chosenSubArea, targetLine);
    }
    const lockedId = isEdit && client ? client.id : autoClientId;
    const cleanPppoe =
      pppoeUsername.trim() || ipAddress.trim() || `${isDish ? 'STB' : 'user'}-${areaPositionRank}`;
    const resolvedIp =
      ipAddress.trim() ||
      (/^\d{1,3}(\.\d{1,3}){3}/.test(cleanPppoe) ? cleanPppoe : isDish ? 'NODE-01' : cleanPppoe);

    const appliedDiscount = isAdmin
      ? Math.max(0, Math.min(Number(monthlyDiscount) || 0, Number(monthlyFee) || 0))
      : Math.max(0, Math.min(client?.monthlyDiscount || 0, Number(monthlyFee) || 0));
    const trimmedPaidUntil = paidUntilMonth.trim();
    const isCoveredByPaidUntil = Boolean(
      trimmedPaidUntil && (compareMonths(activeMonth, trimmedPaidUntil) ?? 1) <= 0
    );
    const cleanPrevDue = Math.max(0, Number(previousDue) || 0);
    const cleanPaidThisMonth = Math.max(0, Number(paidThisMonth) || 0);
    const cleanAdvance = Math.max(0, Number(advanceBalance) || 0);
    const baseMonthlyBill =
      status === 'active' ? Math.max(0, Number(monthlyFee) - appliedDiscount) : 0;

    const newClient: Client = {
      id: lockedId,
      serial: client ? client.serial : totalClientsCount + 1,
      businessLine: isDish ? 'dish' : 'wifi',
      status,
      inactiveReason:
        isDish && status !== 'active'
          ? inactiveReason.trim() || 'সাময়িক বন্ধ'
          : undefined,
      connectionDate: connectionDate.trim() || client?.connectionDate || new Date().toISOString().slice(0, 10),
      connectionTime: connectionTime.trim() || client?.connectionTime || getCurrentLocalTimeHHmm(),
      connectedAt: client?.connectedAt || new Date().toISOString(),
      clientName: clientName.trim(),
      fatherName: fatherName.trim() || '-',
      mobile: mobile.trim() || '-',
      address: formatClientAddress({
        area: chosenArea,
        subArea: chosenSubArea,
        boxNo: chosenSubArea || boxNo.trim(),
        address: address.trim(),
      }),
      area: chosenArea,
      subArea: chosenSubArea || undefined,
      boxNo: chosenSubArea || boxNo.trim() || '',
      onuMac: !isDish && onuMac.trim() ? onuMac.trim().toUpperCase() : undefined,
      oltPort: !isDish && oltPort.trim() ? oltPort.trim() : undefined,
      ipAddress: isDish ? cleanPppoe : resolvedIp,
      pppoeUsername: cleanPppoe,
      packageSpeed: isDish ? DISH_PACKAGES[0].name : packageSpeed.trim(),
      monthlyFee: Number(monthlyFee),
      monthlyDiscount: appliedDiscount,
      discountNote: appliedDiscount > 0 ? (isAdmin ? discountNote.trim() : client?.discountNote) || undefined : undefined,
      previousDue: cleanPrevDue,
      advanceBalance: cleanAdvance,
      currentMonthBill:
        isCoveredByPaidUntil && cleanPaidThisMonth === 0 ? 0 : baseMonthlyBill,
      paidThisMonth: cleanPaidThisMonth,
      paidUntilMonth: trimmedPaidUntil || undefined,
      billingExemptMonth: isEdit ? client?.billingExemptMonth : undefined,
      billingExemptAmount: isEdit ? client?.billingExemptAmount : undefined,
      billingStartMonth: isEdit ? client?.billingStartMonth : undefined,
      billingOffMonths: isEdit ? client?.billingOffMonths : undefined,
      billingLedgerNote: isEdit ? client?.billingLedgerNote : undefined,
      assignedCollectorId: assignedCollectorId || (client ? client.assignedCollectorId : 'C1'),
      router: {
        model: routerModel.trim() || 'General Router',
        ip: routerIp.trim() || '192.168.0.1',
        webPort: routerWebPort.trim() || undefined,
        username: routerUser.trim() || cleanPppoe,
        password: routerPassword.trim() || cleanPppoe,
        wifiSsid: wifiSsid.trim(),
        wifiPassword: wifiPassword.trim(),
        updatedBy: client?.router?.updatedBy || 'admin',
        lastClientSyncedAt: client?.router?.lastClientSyncedAt,
      },
      kyc: {
        nidNumber: isDish ? '' : nidNumber.trim(),
        photoUrl: isDish ? '' : photoUrl.trim(),
        emergencyContact: isDish ? '' : emergencyContact.trim(),
        occupation: isDish ? undefined : client?.kyc?.occupation,
        notes: notes.trim(),
      },
    };

    let resolvedInsertAfterClientId = insertAfterClientId;
    if (chosenSubArea && placementSiblings.length > 0) {
      if (insertAfterClientId === '__START__') {
        const firstInAreaIdx = areaSiblings.findIndex((c) => c.id === placementSiblings[0].id);
        resolvedInsertAfterClientId =
          firstInAreaIdx > 0 ? areaSiblings[firstInAreaIdx - 1].id : '__START__';
      } else if (insertAfterClientId === '__END__') {
        resolvedInsertAfterClientId = placementSiblings[placementSiblings.length - 1].id;
      }
    }

    onSave(newClient, { insertAfterClientId: resolvedInsertAfterClientId });
  };

  const monthOptions =
    paidUntilMonth && !baseMonthOptions.some((o) => o.value === paidUntilMonth)
      ? [{ value: paidUntilMonth, label: paidUntilMonth, offset: 99 }, ...baseMonthOptions]
      : baseMonthOptions;

  const livePreviewClient: Client = {
    ...(client || {
      id: autoClientId,
      serial: areaPositionRank,
      businessLine: isDish ? 'dish' : 'wifi',
      status,
      connectionDate: '',
      clientName: clientName || 'Preview',
      fatherName: '-',
      mobile: '-',
      address: '',
      area: area || '',
      boxNo: boxNo || '',
      ipAddress: ipAddress || '',
      pppoeUsername: pppoeUsername || '',
      packageSpeed,
      monthlyFee: Number(monthlyFee) || 0,
      previousDue: 0,
      currentMonthBill: 0,
      paidThisMonth: 0,
      router: {
        model: routerModel,
        ip: routerIp,
        username: routerUser,
        password: routerPassword,
        wifiSsid,
        wifiPassword,
      },
      kyc: {
        nidNumber,
        photoUrl,
        emergencyContact,
        notes,
      },
    }),
    status,
    monthlyFee: Number(monthlyFee) || 0,
    monthlyDiscount: Number(monthlyDiscount) || 0,
    previousDue: Math.max(0, Number(previousDue) || 0),
    paidThisMonth: Math.max(0, Number(paidThisMonth) || 0),
    advanceBalance: Math.max(0, Number(advanceBalance) || 0),
    paidUntilMonth: paidUntilMonth.trim() || undefined,
  };

  const liveTotalDue = getClientTotalDue(livePreviewClient, activeMonth);
  const liveAdvanceCredit = getClientAdvanceBalance(livePreviewClient, activeMonth);

  const handleDirectTotalDueEdit = (newTotalDueVal: number) => {
    const targetDue = Math.max(0, Math.round(newTotalDueVal || 0));
    const effMonthly = getEffectiveMonthlyBillForMonth(livePreviewClient, activeMonth);
    const neededOwed = targetDue + Math.max(0, Number(paidThisMonth) || 0);
    if (neededOwed >= effMonthly) {
      setPreviousDue(neededOwed - effMonthly);
      setAdvanceBalance(0);
    } else {
      setPreviousDue(0);
      setAdvanceBalance(effMonthly - neededOwed);
    }
  };

  const liveRouterUrl = getRouterManagementUrl(
    {
      model: routerModel,
      ip: routerIp,
      webPort: routerWebPort,
      username: routerUser,
      password: routerPassword,
      wifiSsid,
      wifiPassword,
    },
    ipAddress
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white border border-blue-200 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0b3b8c] to-[#1354b8] text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 rounded-xl bg-white/15 text-amber-300 shrink-0">
              <UserPlus className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold truncate">
                {isEdit
                  ? 'গ্রাহকের তথ্য ও প্যাকেজ সম্পাদনা'
                  : isDish
                  ? 'নতুন ডিশ গ্রাহক নিবন্ধন (Add Dish Client)'
                  : 'নতুন ওয়াইফাই গ্রাহক নিবন্ধন (Add WiFi Client)'}
              </h2>
              <span className="text-[11px] sm:text-xs text-sky-100 block truncate">
                Shilok Cable Network • {isDish ? 'Dish Cable TV Account' : 'WiFi Broadband Account'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isEdit && onViewKyc && (
              <button
                type="button"
                onClick={onViewKyc}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer transition"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>KYC কার্ড</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-sky-200 hover:text-white hover:bg-white/15 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto text-xs">
          {/* Quick Profile & Billing Summary when Editing */}
          {isEdit && client && (
            <div className="p-3.5 sm:p-4 rounded-2xl bg-[#eff6ff] border border-blue-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ClientAvatar
                    name={clientName || client.clientName}
                    src={photoUrl || client.kyc.photoUrl}
                    sizeClass="w-12 h-12 rounded-2xl shrink-0"
                    textClass="text-sm"
                    accent={isDish ? 'purple' : 'blue'}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-sm text-[#092b6b] truncate">
                        {clientName || client.clientName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold text-white ${
                          status === 'active' ? 'bg-emerald-600' : 'bg-rose-600'
                        }`}
                      >
                        {status === 'active' ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono font-bold text-[#0d47a1] truncate">
                      {autoClientId} · {pppoeUsername || ipAddress}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {mobile && mobile !== '-' && (
                    <a
                      href={`tel:${mobile}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                    >
                      <Phone className="w-3 h-3" />
                      <span>কল করুন</span>
                    </a>
                  )}
                  {!isDish && (
                    <a
                      href={liveRouterUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0b3b8c] hover:bg-blue-800 text-white font-bold text-[11px]"
                    >
                      <Router className="w-3 h-3" />
                      <span>Router Manage</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-blue-200 tabular-nums">
                <div className="bg-white rounded-xl px-2.5 py-2 border border-blue-100">
                  <span className="text-[10px] text-slate-500 block">পূর্ব বকেয়া</span>
                  <span className="font-extrabold text-amber-700">৳{Math.max(0, Number(previousDue) || 0)}</span>
                </div>
                <div className="bg-white rounded-xl px-2.5 py-2 border border-blue-100">
                  <span className="text-[10px] text-slate-500 block">চলতি মাসে জমা</span>
                  <span className="font-extrabold text-emerald-700">৳{Math.max(0, Number(paidThisMonth) || 0)}</span>
                </div>
                <div className="bg-white rounded-xl px-2.5 py-2 border border-blue-100">
                  <span className="text-[10px] text-slate-500 block">মোট বকেয়া</span>
                  <span className={`font-black ${liveTotalDue > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {liveTotalDue > 0 ? `৳${liveTotalDue}` : 'Paid (৳0)'}
                  </span>
                </div>
                <div className="bg-white rounded-xl px-2.5 py-2 border border-blue-100">
                  <span className="text-[10px] text-slate-500 block">অগ্রিম জমা</span>
                  <span className="font-black text-emerald-700">
                    {liveAdvanceCredit > 0 ? `৳${liveAdvanceCredit}` : '৳0'}
                  </span>
                </div>
                <div className="col-span-2 sm:col-span-1 bg-white rounded-xl px-2.5 py-2 border border-blue-100">
                  <span className="text-[10px] text-slate-500 block">পেইড পর্যন্ত</span>
                  <span className="font-bold text-purple-800 truncate block">
                    {paidUntilMonth || 'নির্ধারিত নয়'}
                  </span>
                </div>
              </div>
              {client.billingLedgerNote && (
                <div className="px-2.5 py-1.5 rounded-lg bg-purple-100/80 border border-purple-200 text-[11px] font-bold text-purple-950">
                  হিসাব নোট: {client.billingLedgerNote}
                </div>
              )}
            </div>
          )}

          {/* Admin Collector, Hand-typed Payment, Paid-Until & Month-by-Month ON/OFF Ledger */}
          {isAdmin && isEdit && client && onApplyBillingLedger && (
            <div className="space-y-2">
              {!isDish && focusSection !== 'billing' && (
                <button
                  type="button"
                  onClick={() => setShowMonthLedger((v) => !v)}
                  className="w-full py-2.5 px-4 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-300 text-[#4c1d95] font-extrabold text-xs flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    <span>মাসভিত্তিক ON/OFF হিসাব ও অ্যাডমিন পেমেন্ট এন্ট্রি</span>
                  </span>
                  <span>{showMonthLedger ? 'বন্ধ করুন ▲' : 'খুলুন ▼'}</span>
                </button>
              )}
              {showMonthLedger && (
                <ClientMonthLedgerPanel
                  client={client}
                  businessLine={targetLine}
                  currentMonth={activeMonth}
                  collectors={collectors}
                  existingCollections={collections}
                  onApplyLedger={onApplyBillingLedger}
                  onResetCollection={onResetCollection}
                  highlighted={focusSection === 'billing'}
                />
              )}
            </div>
          )}

          {/* Section 1 */}
          <div className="space-y-3">
            <h3 className="font-extrabold text-[#092b6b] uppercase tracking-wider text-[11px]">
              ১. প্রাথমিক পরিচয় ও সংযোগের তথ্য
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-600 mb-1 font-bold flex items-center gap-1">
                  <Lock className="w-3 h-3 text-indigo-600" />
                  <span>সিরিয়াল নং (স্বয়ংক্রিয়)</span>
                </label>
                <input
                  type="number"
                  value={areaPositionRank}
                  readOnly
                  title="এলাকা ও অবস্থান অনুযায়ী সিরিয়াল স্বয়ংক্রিয়ভাবে নির্ধারিত হয়"
                  className="w-full border border-indigo-200 rounded-xl px-3 py-2 font-bold bg-indigo-50 text-indigo-900 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-bold flex items-center gap-1">
                  <Lock className="w-3 h-3 text-slate-500" />
                  <span>{isDish ? 'গ্রাহক ID (Auto · Fixed)' : 'গ্রাহক আইডি (Auto · Fixed)'}</span>
                </label>
                <input
                  type="text"
                  value={autoClientId}
                  readOnly
                  title="গ্রাহক আইডি স্বয়ংক্রিয়ভাবে তৈরি হয় এবং এডিট করা যায় না"
                  className="w-full bg-slate-100 border border-slate-300 rounded-xl px-3 py-2 text-slate-700 font-mono font-bold cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-bold">সংযোগ অবস্থা</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ClientStatus)}
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                >
                  <option value="active">Active (চালু / ON)</option>
                  <option value="inactive">Inactive (বন্ধ / OFF)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1 font-bold">সংযোগের তারিখ (Connection Date)</label>
                <input
                  type="date"
                  value={connectionDate}
                  onChange={(e) => setConnectionDate(e.target.value)}
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-bold">সংযোগের সময় (Connection Time)</label>
                <input
                  type="time"
                  value={connectionTime}
                  onChange={(e) => setConnectionTime(e.target.value)}
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono tabular-nums"
                />
              </div>
            </div>

            {isDish && status !== 'active' && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 space-y-2.5">
                <div className="flex items-center gap-1.5 font-extrabold text-rose-900">
                  <Ban className="w-4 h-4 text-rose-600" />
                  <span>লাইন বন্ধের কারণ (OFF Note) *</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DISH_OFF_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setInactiveReason(preset)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                        inactiveReason === preset
                          ? 'bg-rose-600 text-white border-rose-700'
                          : 'bg-white text-slate-700 border-rose-200 hover:border-rose-400'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={inactiveReason}
                  onChange={(e) => setInactiveReason(e.target.value)}
                  placeholder="যেমন: টিভি নষ্ট / সাময়িক বন্ধ / স্থায়ীভাবে লাইন ক্লোজ..."
                  className="w-full bg-white border border-rose-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  required
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1 font-bold">গ্রাহকের নাম *</label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="যেমন: মোঃ নাজিম"
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-bold">
                  {isDish ? 'কার্ড নং *' : 'IP / PPPoE ইউজার *'}
                </label>
                <input
                  type="text"
                  value={pppoeUsername}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setPppoeUsername(nextVal);
                    if (!isDish && !routerCredsCustom) {
                      setRouterUser(nextVal);
                      setRouterPassword(nextVal);
                    }
                  }}
                  placeholder={isDish ? 'যেমন: 001' : 'যেমন: sb-talebDM বা 192.168.10.25'}
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-[#0d47a1] font-mono font-bold"
                  required
                />
              </div>
            </div>

            <div className={`grid grid-cols-1 gap-3 ${isDish ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-5'}`}>
              <div>
                <label className="block text-slate-600 mb-1 font-bold">মোবাইল নং</label>
                <input
                  type="text"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="01811-223344"
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-bold">পিতা / স্বামীর নাম</label>
                <input
                  type="text"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="পিতা বা স্বামীর নাম..."
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>
              {!isDish && (
                <>
                  <div>
                    <label className="block text-slate-600 mb-1 font-bold">বক্স / পাড়া</label>
                    <input
                      type="text"
                      value={boxNo}
                      onChange={(e) => setBoxNo(e.target.value)}
                      placeholder="সাব-এলাকা সিলেক্ট করলে অটো বসবে"
                      className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-bold">ONU MAC ID (ISP Portal)</label>
                    <input
                      type="text"
                      value={onuMac}
                      onChange={(e) => setOnuMac(e.target.value)}
                      placeholder="AA:BB:CC:DD:EE:FF"
                      className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-[#0d47a1] font-mono font-bold uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-bold">OLT PON / ONU নং</label>
                    <input
                      type="text"
                      value={oltPort}
                      onChange={(e) => setOltPort(e.target.value)}
                      placeholder="PON-1 / ONU-12"
                      className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Area Radio Buttons + Quick Add Area */}
            <div className="p-3.5 rounded-2xl bg-[#f4f8ff] border border-blue-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-extrabold text-[#092b6b] flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-blue-600" />
                  <span>এলাকা নির্বাচন করুন (Area Radio Button) *</span>
                </label>
                {onOpenAreaManager && (
                  <button
                    type="button"
                    onClick={onOpenAreaManager}
                    className="text-[11px] font-bold text-[#0d47a1] hover:underline cursor-pointer"
                  >
                    সব এলাকা ম্যানেজ করুন &rarr;
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {Array.from(new Set([...availableAreas, area].filter(Boolean))).map((a) => {
                  const checked = area === a;
                  return (
                    <label
                      key={a}
                      className={`min-h-[42px] flex items-center gap-2 px-3 py-2 rounded-xl border font-bold cursor-pointer transition ${
                        checked
                          ? 'bg-[#0b3b8c] text-white border-[#0b3b8c] shadow-xs'
                          : 'bg-white text-slate-800 border-blue-200 hover:border-blue-500'
                      }`}
                    >
                      <input
                        type="radio"
                        name="clientArea"
                        value={a}
                        checked={checked}
                        onChange={() => handleSelectArea(a)}
                        className="accent-amber-400 w-4 h-4 shrink-0"
                      />
                      <span className="truncate">{a}</span>
                    </label>
                  );
                })}
              </div>

              {/* Inline quick add new area */}
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newAreaInput}
                  onChange={(e) => setNewAreaInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleQuickAddArea();
                    }
                  }}
                  placeholder="+ নতুন এলাকার নাম লিখুন (যেমন: মধ্যপাড়া)..."
                  className="flex-1 min-h-[40px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={handleQuickAddArea}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>এলাকা যোগ</span>
                </button>
              </div>

              {/* Sub-Area / Para Selector under Selected Area (WiFi & Dish both) */}
              <div className="mt-2 pt-3 border-t border-blue-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-extrabold text-[#092b6b] flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-emerald-600" />
                    <span>সাব-এলাকা / পাড়া ({area})</span>
                  </label>
                  {subArea && (
                    <button
                      type="button"
                      onClick={() => handleSelectSubArea('')}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      পাড়া ক্লিয়ার
                    </button>
                  )}
                </div>

                {availableSubAreas.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSelectSubArea('')}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                        !subArea
                          ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                          : 'bg-white text-slate-700 border-blue-200 hover:border-blue-400'
                      }`}
                    >
                      সাধারণ (সব)
                    </button>
                    {availableSubAreas.map((sa) => {
                      const activeSa = subArea.trim().toLowerCase() === sa.toLowerCase();
                      return (
                        <button
                          key={sa}
                          type="button"
                          onClick={() => handleSelectSubArea(sa)}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                            activeSa
                              ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                              : 'bg-white text-slate-800 border-blue-200 hover:border-emerald-400'
                          }`}
                        >
                          {sa}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    "{area}" এলাকার অধীনে এখনো কোনো সাব-এলাকা/পাড়া যোগ করা হয়নি — নিচে লিখে যোগ করুন।
                  </p>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSubAreaInput}
                    onChange={(e) => setNewSubAreaInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickAddSubArea();
                      }
                    }}
                    placeholder="+ নতুন সাব-এলাকা / পাড়া (যেমন: দক্ষিণ পাড়া, পূর্ব পাড়া, জালের বাড়ি)..."
                    className="flex-1 min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={handleQuickAddSubArea}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>পাড়া যোগ</span>
                  </button>
                </div>
              </div>

              {/* Serial Placement scoped to Sub-Area when selected, otherwise Area */}
              <div className="mt-2 pt-3 border-t border-blue-200 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-extrabold text-[#092b6b] flex items-center gap-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600" />
                    <span>
                      {subArea.trim()
                        ? `"${subArea}" পাড়ার সিরিয়াল অবস্থান — কার পরে বসবে?`
                        : 'এই এলাকার সিরিয়াল অবস্থান — কার পরে বসবে?'}
                    </span>
                  </label>
                  <span className="px-2.5 py-0.5 rounded-md bg-indigo-100 text-indigo-900 font-black text-[11px] tabular-nums">
                    অবস্থান: #{areaPositionRank} / {placementSiblings.length + 1} (
                    {subArea.trim() ? `${area} · ${subArea}` : area})
                  </span>
                </div>
                <select
                  value={insertAfterClientId}
                  onChange={(e) => setInsertAfterClientId(e.target.value)}
                  className="w-full min-h-[42px] bg-white border border-indigo-300 rounded-xl px-3 py-2 text-slate-900 font-bold focus:outline-none focus:border-indigo-600"
                >
                  <option value="__START__">
                    {subArea.trim()
                      ? `১ম অবস্থানে — "${subArea}" পাড়ার সবার শুরুতে`
                      : `১ম অবস্থানে — "${area}" এলাকার সবার শুরুতে`}
                  </option>
                  {placementSiblings.map((sib, idx) => (
                    <option key={sib.id} value={sib.id}>
                      {idx + 1}. {sib.clientName}
                      {!subArea.trim() && sib.subArea ? ` (${sib.subArea})` : ''}
                      {sib.pppoeUsername ? ` · ${isDish ? 'কার্ড' : 'ID'}: ${sib.pppoeUsername}` : ''} — এর ঠিক পরে
                    </option>
                  ))}
                  <option value="__END__">
                    {subArea.trim()
                      ? `"${subArea}" পাড়ার সবার শেষে (${placementSiblings.length + 1} নং হিসেবে${
                          placementSiblings.length === 0 ? ' — এই পাড়ায় প্রথম গ্রাহক' : ''
                        })`
                      : `সবার শেষে (${placementSiblings.length + 1} নং হিসেবে${
                          placementSiblings.length === 0 ? ' — এই এলাকায় প্রথম গ্রাহক' : ''
                        })`}
                  </option>
                </select>
                <p className="text-[11px] text-slate-600">
                  {subArea.trim() ? (
                    <>
                      সেভ করলে <strong>{area} ({subArea})</strong> পাড়ার গ্রাহকদের সিরিয়াল তালিকায় এই অবস্থানে যুক্ত হবে (তালিকায় শুধুমাত্র এই পাড়ার {placementSiblings.length} জন গ্রাহক দেখানো হয়েছে)।
                    </>
                  ) : (
                    <>
                      সেভ করলে <strong>{area}</strong> এলাকার সকল গ্রাহক একসাথে পাশাপাশি সিরিয়ালে থাকবে এবং প্রিন্ট শিটে এই ক্রমেই দেখাবে।
                    </>
                  )}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-slate-600 mb-1 font-bold">পূর্ণ ঠিকানা (অতিরিক্ত বাড়ি/দোকান থাকলে লিখুন)</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="ঐচ্ছিক: বাড়ি/দোকান/রোড (ফাঁকা রাখলে স্বয়ংক্রিয় ঠিকানা বসবে)..."
                className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
              />
              <p className="mt-1.5 text-[11px] font-semibold text-[#0b3b8c] bg-blue-50/70 border border-blue-200 rounded-lg px-2.5 py-1.5">
                চূড়ান্ত ঠিকানা প্রিভিউ:{' '}
                <span className="font-bold">
                  {formatClientAddress({
                    area: area.trim() || availableAreas[0] || 'শিলক বাজার',
                    subArea: subArea.trim(),
                    boxNo: subArea.trim() || boxNo.trim(),
                    address: address.trim(),
                  })}
                </span>
              </p>
            </div>
          </div>

          {/* Section 2 */}
          <div className="space-y-3 pt-3 border-t border-slate-200">
            <h3 className="font-extrabold text-[#092b6b] uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>২. প্যাকেজ নির্বাচন ও মাসিক বিল (Packages & Billing)</span>
            </h3>

            {/* Preset Package Selector Cards */}
            {isDish ? (
              <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-black text-[#4c1d95] text-xs">{DISH_PACKAGES[0].name}</div>
                  <div className="text-[11px] font-bold text-emerald-700 mt-0.5">
                    অফার: একসাথে ৳৫০০ জমা করলে পরপর ৩ মাস Paid হবে
                  </div>
                </div>
                <span className="px-3 py-1 rounded-lg bg-[#4c1d95] text-white font-black text-xs tabular-nums">
                  ৳২০০ / মাস
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {packagePresets.map((pkg) => {
                  const isSelected = packageSpeed === pkg.name && Number(monthlyFee) === pkg.fee;
                  return (
                    <button
                      key={pkg.name}
                      type="button"
                      onClick={() => {
                        setPackageSpeed(pkg.name);
                        setMonthlyFee(pkg.fee);
                      }}
                      className={`min-h-[54px] p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#0b3b8c] text-white border-[#0b3b8c] shadow-sm'
                          : 'bg-[#f8fbff] text-slate-800 border-blue-200 hover:border-blue-500'
                      }`}
                    >
                      <div className="font-black text-xs">{pkg.name}</div>
                      <div className={`text-xs font-extrabold tabular-nums ${isSelected ? 'text-amber-300' : 'text-emerald-700'}`}>
                        ৳{pkg.fee} / মাস
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className={`grid grid-cols-1 gap-3 ${isDish ? 'sm:grid-cols-2' : 'sm:grid-cols-4'}`}>
              {!isDish && (
                <>
                  <div>
                    <label className="block text-slate-600 mb-1 font-bold">IP Address (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      value={ipAddress}
                      onChange={(e) => setIpAddress(e.target.value)}
                      placeholder="যেমন: 192.168.10.25"
                      className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-bold">প্যাকেজ স্পিড</label>
                    <input
                      type="text"
                      value={packageSpeed}
                      onChange={(e) => setPackageSpeed(e.target.value)}
                      className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                      required
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-slate-600 mb-1 font-bold">মাসিক ফি (৳) *</label>
                <input
                  type="number"
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(Number(e.target.value))}
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-black"
                  required
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-bold">পূর্বের বকেয়া (Opening Due ৳)</label>
                <input
                  type="number"
                  min={0}
                  value={previousDue}
                  onChange={(e) => setPreviousDue(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-rose-600 font-bold"
                />
              </div>
            </div>

            {/* Direct Total Due + Paid This Month Edit Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-rose-50/70 border border-rose-200">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-rose-950 font-extrabold">
                    মোট বকেয়া এডিট করুন (Total Due ৳)
                  </label>
                  <button
                    type="button"
                    onClick={() => handleDirectTotalDueEdit(0)}
                    className="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    ৳0 করুন
                  </button>
                </div>
                <input
                  type="number"
                  min={0}
                  value={liveTotalDue}
                  onChange={(e) => handleDirectTotalDueEdit(Number(e.target.value))}
                  className="w-full bg-white border border-rose-300 rounded-xl px-3 py-2 text-rose-700 font-black tabular-nums"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-extrabold">
                  চলতি মাসে জমা (Paid This Month ৳)
                </label>
                <input
                  type="number"
                  min={0}
                  value={paidThisMonth}
                  onChange={(e) => setPaidThisMonth(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full bg-white border border-emerald-300 rounded-xl px-3 py-2 text-emerald-700 font-black tabular-nums"
                />
              </div>
            </div>

            {/* Opening Advance Credit & Future Paid-Until Month Reconciliation */}
            <div className="p-3.5 rounded-2xl bg-purple-50/70 border border-purple-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-purple-950 text-xs">
                  আগের হিসাব সমন্বয় ও অগ্রিম পেমেন্ট এন্ট্রি (Dec&apos;26 / Jan&apos;27 / Advance Credit)
                </span>
                {paidUntilMonth && (
                  <button
                    type="button"
                    onClick={() => setPaidUntilMonth('')}
                    className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                  >
                    অগ্রিম মাস ক্লিয়ার করুন
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">
                    অগ্রিম জমা ব্যালেন্স (Advance Credit ৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={advanceBalance}
                    onChange={(e) => setAdvanceBalance(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="0"
                    className="w-full bg-white border border-purple-200 rounded-xl px-3 py-2 text-emerald-700 font-black"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">
                    অগ্রিম পেইড মাস (Paid Until Month)
                  </label>
                  <select
                    value={paidUntilMonth}
                    onChange={(e) => setPaidUntilMonth(e.target.value)}
                    className="w-full bg-white border border-purple-200 rounded-xl px-3 py-2 text-purple-950 font-bold"
                  >
                    <option value="">নির্ধারিত নয় (স্বাভাবিক মাসিক বিল)</option>
                    {monthOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="bg-white border border-purple-200 rounded-xl px-3 py-2 text-right tabular-nums">
                  <div className="text-[10px] text-slate-500 font-bold">বর্তমান হিসাব ({activeMonth})</div>
                  {liveAdvanceCredit > 0 ? (
                    <div className="text-xs font-black text-emerald-700">
                      অগ্রিম জমা: ৳{liveAdvanceCredit}
                    </div>
                  ) : liveTotalDue > 0 ? (
                    <div className="text-xs font-black text-rose-600">মোট বকেয়া: ৳{liveTotalDue}</div>
                  ) : (
                    <div className="text-xs font-black text-emerald-700">
                      Paid {paidUntilMonth ? `(${paidUntilMonth} পর্যন্ত)` : '(৳0)'}
                    </div>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-purple-900/80">
                কারো আগের বকেয়া থাকলে <strong>পূর্বের বকেয়া</strong> ঘরে বসান। আর কারো অগ্রিম টাকা জমা থাকলে{' '}
                <strong>অগ্রিম জমা ব্যালেন্স</strong> অথবা <strong>ডিসেম্বর ২০২৬ / জানুয়ারি ২০২৭</strong> পর্যন্ত পেইড সিলেক্ট করে সেভ করুন।
              </p>
            </div>

            {/* Ongoing Admin Monthly Discount */}
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-emerald-950 text-xs">
                  অ্যাডমিন মাসিক ডিসকাউন্ট (চলমান মাসিক ছাড় — {!isAdmin ? 'শুধুমাত্র অ্যাডমিন' : 'ঐচ্ছিক'})
                </span>
                {isAdmin && monthlyDiscount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMonthlyDiscount(0);
                      setDiscountNote('');
                    }}
                    className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                  >
                    ডিসকাউন্ট ডিলিট করুন
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">মাসিক ডিসকাউন্ট (৳)</label>
                  <input
                    type="number"
                    min={0}
                    max={monthlyFee}
                    disabled={!isAdmin}
                    value={monthlyDiscount}
                    onChange={(e) =>
                      setMonthlyDiscount(
                        Math.max(0, Math.min(Number(e.target.value) || 0, Number(monthlyFee) || 0))
                      )
                    }
                    placeholder="0"
                    className="w-full bg-white border border-emerald-300 rounded-xl px-3 py-2 text-emerald-800 font-black disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">ডিসকাউন্ট নোট (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={discountNote}
                    onChange={(e) => setDiscountNote(e.target.value)}
                    placeholder="যেমন: বিশেষ মাসিক ছাড়"
                    className="w-full bg-white border border-emerald-200 rounded-xl px-3 py-2 text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
                <div className="bg-white border border-emerald-300 rounded-xl px-3 py-2 text-right tabular-nums">
                  <div className="text-[10px] text-slate-500 font-bold">নেট মাসিক বিল (প্রতি মাস)</div>
                  <div className="text-sm font-black text-emerald-700">
                    ৳{Math.max(0, (Number(monthlyFee) || 0) - (Number(monthlyDiscount) || 0))}
                    {monthlyDiscount > 0 && (
                      <span className="ml-1 text-[10px] font-bold text-rose-600">
                        (-৳{monthlyDiscount})
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {collectors.length > 0 && (
              <div>
                <label className="block text-slate-600 mb-1 font-bold">
                  নির্ধারিত কালেক্টর (Collector)
                </label>
                <select
                  value={assignedCollectorId}
                  onChange={(e) => setAssignedCollectorId(e.target.value)}
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                >
                  {collectors.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name} ({col.id})
                    </option>
                  ))}
                  {assignedCollectorId &&
                    !collectors.some((c) => c.id === assignedCollectorId) && (
                      <option value={assignedCollectorId}>{assignedCollectorId}</option>
                    )}
                </select>
              </div>
            )}
          </div>

          {/* Section 3: Router (Only for WiFi) */}
          {!isDish && (
            <div className="space-y-3 bg-[#eff6ff] p-4 rounded-2xl border border-blue-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Router className="w-4 h-4 text-[#0d47a1]" />
                  <h3 className="font-extrabold text-[#092b6b] uppercase tracking-wider text-[11px]">
                    ৩. রাউটার রিমোট অ্যাক্সেস ও পাসওয়ার্ড (ডিফল্ট = PPPoE ID)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRouterCredsCustom(false);
                    setRouterUser(pppoeUsername);
                    setRouterPassword(pppoeUsername);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white border border-blue-300 text-[#0d47a1] text-[11px] font-bold hover:bg-blue-50 cursor-pointer"
                >
                  PPPoE অনুযায়ী User/Pass বসান
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">রাউটার মডেল</label>
                  <input
                    type="text"
                    value={routerModel}
                    onChange={(e) => setRouterModel(e.target.value)}
                    className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">রাউটার আইপি</label>
                  <input
                    type="text"
                    value={routerIp}
                    onChange={(e) => setRouterIp(e.target.value)}
                    placeholder="192.168.0.1"
                    className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-[#0d47a1] font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">রিমোট পোর্ট (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    value={routerWebPort}
                    onChange={(e) => setRouterWebPort(e.target.value)}
                    placeholder="যেমন: 8080"
                    className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">লগইন ইউজার (PPPoE)</label>
                  <input
                    type="text"
                    value={routerUser}
                    onChange={(e) => {
                      setRouterCredsCustom(true);
                      setRouterUser(e.target.value);
                    }}
                    placeholder={pppoeUsername || 'sb-talebDM'}
                    className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">রাউটার লগইন পাসওয়ার্ড</label>
                  <input
                    type="text"
                    value={routerPassword}
                    onChange={(e) => {
                      setRouterCredsCustom(true);
                      setRouterPassword(e.target.value);
                    }}
                    placeholder={pppoeUsername || 'sb-talebDM'}
                    className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">ওয়াইফাই SSID (নাম)</label>
                  <input
                    type="text"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    placeholder="গ্রাহক বা অ্যাডমিন পূরণ করবেন"
                    className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">ওয়াইফাই পাসওয়ার্ড</label>
                  <input
                    type="text"
                    value={wifiPassword}
                    onChange={(e) => setWifiPassword(e.target.value)}
                    placeholder="WiFi পাসওয়ার্ড..."
                    className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Section 4: KYC (Hidden NID/Photo/Emergency for Dish) */}
          <div className="space-y-3 pt-3 border-t border-slate-200">
            <h3 className="font-extrabold text-[#092b6b] uppercase tracking-wider text-[11px]">
              {isDish ? '৩. অফিস নোট (ঐচ্ছিক)' : '৪. KYC পরিচিতি'}
            </h3>
            {!isDish && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1 font-bold">NID নম্বর</label>
                    <input
                      type="text"
                      value={nidNumber}
                      onChange={(e) => setNidNumber(e.target.value)}
                      className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-bold">জরুরি মোবাইল</label>
                    <input
                      type="text"
                      value={emergencyContact}
                      onChange={(e) => setEmergencyContact(e.target.value)}
                      className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">ছবির লিংক (Photo URL)</label>
                  <input
                    type="text"
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </>
            )}
            <div>
              <label className="block text-slate-600 mb-1 font-bold">অফিস নোট</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
            <div>
              {isAdmin && isEdit && client && onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(client)}
                  className="min-h-[44px] flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>গ্রাহক ডিলিট করুন</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-3 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="min-h-[44px] flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#0b3b8c] to-[#1d6ef2] text-white font-bold shadow-lg cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{isEdit ? 'আপডেট সম্পন্ন করুন' : 'গ্রাহক সংরক্ষণ করুন'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
