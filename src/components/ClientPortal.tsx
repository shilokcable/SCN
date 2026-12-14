import React, { useEffect, useRef, useState } from 'react';
import {
  BusinessLine,
  Client,
  ClientServiceRequest,
  CollectionRecord,
  Complaint,
  OnlinePaymentRequest,
} from '../types/isp';
import {
  WIFI_PACKAGES,
  getClientAdvanceBalance,
  getClientDiscountAmount,
  getClientTotalDue,
  getEffectiveMonthlyBill,
  getRouterManagementUrl,
} from '../utils/storage';
import { formatClientAddress } from '../utils/institutionalBill';
import { formatConnectionDateTimeBn } from '../utils/receiptImage';
import { SCNLogo } from './SCNLogo';
import { ClientAvatar } from './ClientAvatar';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Globe,
  Headphones,
  LayoutDashboard,
  LogIn,
  MapPin,
  Maximize2,
  MessageCircle,
  MessageSquareWarning,
  Minimize2,
  PackagePlus,
  Phone,
  Receipt,
  RefreshCw,
  Router,
  Save,
  Send,
  Shield,
  Sparkles,
  Tv,
  UserCheck,
  Wifi,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';

const FTP_MOVIE_URL = 'https://ctgmovies.com/movies';
const FTP_TV_PORTAL_URL = 'https://ftp.ctgfun.com/';
const FTP_TV_APK_URL = 'https://ftp.ctgfun.com/Others/LIVE.apk';

type ClientSectionTab = 'overview' | 'media' | 'router' | 'billing' | 'support';
type ActiveMediaChannel = 'movie' | 'tv_portal';

interface ClientPortalProps {
  clients: Client[];
  collections: CollectionRecord[];
  currentMonth: string;
  businessLine: BusinessLine;
  isClientApp?: boolean;
  businessNumber?: string;
  initialClient?: Client | null;
  complaints: Complaint[];
  onlinePaymentRequests?: OnlinePaymentRequest[];
  serviceRequests?: ClientServiceRequest[];
  onUpdateClient: (updated: Client) => void;
  onViewReceipt: (receipt: CollectionRecord) => void;
  onViewDueCard?: (client: Client) => void;
  onCreateComplaint: (data: {
    businessLine: BusinessLine;
    client: Client;
    title: string;
    description: string;
    priority: 'normal' | 'urgent';
  }) => void;
  onSubmitNotSolvedComment: (complaintId: string, clientName: string, commentText: string) => void;
  onSubmitOnlinePayment?: (data: {
    client: Client;
    month: string;
    amount: number;
    method: 'bKash' | 'Nagad' | 'Rocket' | 'Bank';
    transactionId: string;
    senderNumber: string;
    notes?: string;
  }) => { success: boolean; message: string };
  onSubmitServiceRequest?: (data: {
    client: Client;
    requestType: 'package_change' | 'router_order';
    requestedPackage?: string;
    requestedFee?: number;
    itemName?: string;
    notes?: string;
  }) => { success: boolean; message: string };
}

export const ClientPortal: React.FC<ClientPortalProps> = ({
  clients,
  collections,
  currentMonth,
  businessLine,
  isClientApp = false,
  businessNumber = '01815528967',
  initialClient,
  complaints,
  onlinePaymentRequests = [],
  serviceRequests = [],
  onUpdateClient,
  onViewReceipt,
  onViewDueCard,
  onCreateComplaint,
  onSubmitNotSolvedComment,
  onSubmitOnlinePayment,
  onSubmitServiceRequest,
}) => {
  const [loginInput, setLoginInput] = useState('');
  const [loggedInClient, setLoggedInClient] = useState<Client | null>(
    () => initialClient || clients[0] || null
  );
  const [loginError, setLoginError] = useState('');
  const [activeTab, setActiveTab] = useState<ClientSectionTab>('overview');
  const [showRouterPass, setShowRouterPass] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isEditingKyc, setIsEditingKyc] = useState(false);
  const [editFormData, setEditFormData] = useState({
    clientName: '',
    fatherName: '',
    mobile: '',
    address: '',
    nidNumber: '',
    emergencyContact: '',
    photoUrl: '',
  });

  // FTP Movie & Live TV Server in-app viewer state
  const [activeMediaChannel, setActiveMediaChannel] = useState<ActiveMediaChannel>('movie');
  const [mediaViewerOpen, setMediaViewerOpen] = useState(true);
  const [mediaReloadNonce, setMediaReloadNonce] = useState(0);
  const [isTheaterFullscreen, setIsTheaterFullscreen] = useState(false);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);

  // Complaint state
  const [cmpTitle, setCmpTitle] = useState('');
  const [cmpDesc, setCmpDesc] = useState('');
  const [cmpPriority, setCmpPriority] = useState<'normal' | 'urgent'>('normal');
  const [notSolvedCommentMap, setNotSolvedCommentMap] = useState<Record<string, string>>({});

  // Router self-save state
  const [publicIp, setPublicIp] = useState<string>('');
  const [connType, setConnType] = useState<string>('');
  const [isEditingRouter, setIsEditingRouter] = useState(false);
  const [routerSavedBanner, setRouterSavedBanner] = useState('');
  const [routerForm, setRouterForm] = useState({
    ip: '',
    webPort: '',
    model: '',
    username: '',
    password: '',
    wifiSsid: '',
    wifiPassword: '',
  });

  // Online payment verification state
  const [payMethod, setPayMethod] = useState<'bKash' | 'Nagad' | 'Rocket' | 'Bank'>('bKash');
  const [payAmount, setPayAmount] = useState<string>('');
  const [payTrxId, setPayTrxId] = useState<string>('');
  const [paySender, setPaySender] = useState<string>('');
  const [payNotes, setPayNotes] = useState<string>('');
  const [payFeedback, setPayFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Package upgrade / router order state
  const [srvType, setSrvType] = useState<'package_change' | 'router_order'>('package_change');
  const [srvPkgLabel, setSrvPkgLabel] = useState<string>(WIFI_PACKAGES[1]?.name || '50 Mbps');
  const [srvItemName, setSrvItemName] = useState<string>('TP-Link Dual Band Router');
  const [srvNotes, setSrvNotes] = useState<string>('');
  const [srvFeedback, setSrvFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (initialClient) {
      const fresh = clients.find((c) => c.id === initialClient.id) || initialClient;
      setLoggedInClient(fresh);
    }
  }, [initialClient, clients]);

  useEffect(() => {
    fetch('/api/network/info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { publicIp?: string } | null) => {
        if (data?.publicIp) setPublicIp(data.publicIp);
      })
      .catch(() => {});

    const nav = navigator as Navigator & {
      connection?: { type?: string; effectiveType?: string };
    };
    if (nav.connection) {
      const label = [nav.connection.type, nav.connection.effectiveType]
        .filter(Boolean)
        .join(' · ');
      if (label) setConnType(label);
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsTheaterFullscreen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTheaterFullscreen && !document.fullscreenElement) {
        setIsTheaterFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isTheaterFullscreen]);

  const handleToggleFullscreen = async () => {
    if (!isTheaterFullscreen) {
      setIsTheaterFullscreen(true);
      try {
        if (mediaContainerRef.current?.requestFullscreen) {
          await mediaContainerRef.current.requestFullscreen();
        }
      } catch {
        // Theater fixed-inset mode already covers the entire viewport cleanly
      }
    } else {
      setIsTheaterFullscreen(false);
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore fullscreen exit errors
      }
    }
  };

  const handleOpenMediaChannel = (channel: ActiveMediaChannel) => {
    setActiveMediaChannel(channel);
    setMediaViewerOpen(true);
    setActiveTab('media');
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');

    const query = loginInput.trim().toLowerCase();
    if (!query) {
      setLoginError('অনুগ্রহ করে আপনার PPPoE ইউজারনেম, ক্লায়েন্ট আইডি বা মোবাইল নম্বর লিখুন');
      return;
    }

    const cleanQueryDigits = query.replace(/[^0-9]/g, '');
    const matched = clients.find((c) => {
      const cleanMobile = (c.mobile || '').replace(/[^0-9]/g, '');
      return (
        c.pppoeUsername.toLowerCase() === query ||
        c.id.toLowerCase() === query ||
        c.ipAddress.toLowerCase() === query ||
        (cleanQueryDigits.length >= 6 && cleanMobile.length >= 6 && cleanMobile.includes(cleanQueryDigits))
      );
    });

    if (matched) {
      setLoggedInClient(matched);
      setLoginInput('');
    } else {
      setLoginError('কোনো তথ্য মেলেনি! আপনার IP, PPPoE অথবা আইডি দিয়ে চেষ্টা করুন।');
    }
  };

  const handleStartEditKyc = () => {
    if (!loggedInClient) return;
    setEditFormData({
      clientName: loggedInClient.clientName,
      fatherName: loggedInClient.fatherName,
      mobile: loggedInClient.mobile,
      address: loggedInClient.address,
      nidNumber: loggedInClient.kyc.nidNumber || '',
      emergencyContact: loggedInClient.kyc.emergencyContact || '',
      photoUrl: loggedInClient.kyc.photoUrl || '',
    });
    setIsEditingKyc(true);
  };

  const handleSaveKyc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggedInClient) return;

    const updated: Client = {
      ...loggedInClient,
      clientName: editFormData.clientName,
      fatherName: editFormData.fatherName,
      mobile: editFormData.mobile,
      address: editFormData.address,
      kyc: {
        ...loggedInClient.kyc,
        nidNumber: editFormData.nidNumber,
        emergencyContact: editFormData.emergencyContact,
        photoUrl: editFormData.photoUrl,
      },
    };

    onUpdateClient(updated);
    setLoggedInClient(updated);
    setIsEditingKyc(false);
  };

  const handleSubmitComplaint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggedInClient) return;
    onCreateComplaint({
      businessLine: isClientApp ? 'wifi' : loggedInClient.businessLine || businessLine,
      client: loggedInClient,
      title: cmpTitle,
      description: cmpDesc,
      priority: cmpPriority,
    });
    setCmpTitle('');
    setCmpDesc('');
    setCmpPriority('normal');
  };

  const handleSendNotSolvedFeedback = (complaintId: string) => {
    if (!loggedInClient) return;
    const text = (notSolvedCommentMap[complaintId] || '').trim();
    if (!text) return;
    onSubmitNotSolvedComment(complaintId, loggedInClient.clientName, text);
    setNotSolvedCommentMap((prev) => ({ ...prev, [complaintId]: '' }));
  };

  const copyToClipboard = (text: string, keyName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(keyName);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  if (!loggedInClient) {
    return (
      <div className="max-w-md mx-auto my-10 px-4">
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col items-center text-center mb-6">
            <SCNLogo variant="receipt" size="md" />
            <h2 className="text-xl font-black text-[#092b6b] mt-4">SCN WiFi গ্রাহক পোর্টাল</h2>
            <p className="text-xs text-slate-600 mt-1">
              মাসিক বিল, রাউটার অ্যাক্সেস, FTP মুভি ও লাইভ টিভি এবং সাপোর্ট সেবা।
            </p>
          </div>

          {loginError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#092b6b] mb-1.5">
                PPPoE ইউজার / ক্লায়েন্ট আইডি / মোবাইল নম্বর
              </label>
              <input
                type="text"
                value={loginInput}
                onChange={(e) => setLoginInput(e.target.value)}
                placeholder="যেমন: sb-jamalNT বা SCN-0001"
                className="w-full min-h-[44px] bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0b3b8c]"
                autoFocus
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] text-white font-bold text-sm shadow-sm transition cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>প্রবেশ করুন</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Strictly WiFi inside Client App; clean fallback only if admin previews a Dish client from Manager
  const isDish = !isClientApp && (loggedInClient.businessLine || businessLine) === 'dish';
  const clientReceipts = collections.filter((c) => c.clientId === loggedInClient.id);
  const myComplaints = complaints.filter((c) => c.clientId === loggedInClient.id);
  const myOnlinePayments = onlinePaymentRequests
    .filter((r) => r.clientId === loggedInClient.id)
    .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
  const myServiceRequests = serviceRequests
    .filter((r) => r.clientId === loggedInClient.id)
    .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
  const openComplaintsCount = myComplaints.filter((c) => c.status !== 'solved').length;
  const clientDiscount = getClientDiscountAmount(loggedInClient);
  const netMonthlyBill = getEffectiveMonthlyBill(loggedInClient);
  const totalDue = getClientTotalDue(loggedInClient, currentMonth);
  const advanceCredit = getClientAdvanceBalance(loggedInClient, currentMonth);
  const fullAddress = formatClientAddress(loggedInClient);
  const connectionDateTime = formatConnectionDateTimeBn(loggedInClient);
  const routerUrl = getRouterManagementUrl(loggedInClient.router, loggedInClient.ipAddress);

  const activeMediaUrl =
    activeMediaChannel === 'movie' ? FTP_MOVIE_URL : FTP_TV_PORTAL_URL;
  const activeMediaTitle =
    activeMediaChannel === 'movie'
      ? 'CTGMovies · মুভি ও সিরিজ সার্ভার'
      : 'CTGFun · FTP টিভি ও মিডিয়া সার্ভার';

  const handleOpenRouterEdit = () => {
    const pppoe = (loggedInClient.pppoeUsername || '').trim();
    setRouterForm({
      ip: loggedInClient.router?.ip || '192.168.0.1',
      webPort: loggedInClient.router?.webPort || '',
      model: loggedInClient.router?.model || 'TP-Link Router',
      username: loggedInClient.router?.username || pppoe,
      password: loggedInClient.router?.password || pppoe,
      wifiSsid: loggedInClient.router?.wifiSsid || '',
      wifiPassword: loggedInClient.router?.wifiPassword || '',
    });
    setRouterSavedBanner('');
    setIsEditingRouter(true);
  };

  const handleSaveClientRouter = (e: React.FormEvent) => {
    e.preventDefault();
    const pppoe = (loggedInClient.pppoeUsername || '').trim();
    const updated: Client = {
      ...loggedInClient,
      router: {
        ...loggedInClient.router,
        ip: routerForm.ip.trim() || '192.168.0.1',
        webPort: routerForm.webPort.trim() || undefined,
        model: routerForm.model.trim() || 'General Router',
        username: routerForm.username.trim() || pppoe,
        password: routerForm.password.trim() || pppoe,
        wifiSsid: routerForm.wifiSsid.trim(),
        wifiPassword: routerForm.wifiPassword.trim(),
        updatedBy: 'client',
        lastClientSyncedAt: new Date().toISOString(),
      },
    };
    onUpdateClient(updated);
    setLoggedInClient(updated);
    setIsEditingRouter(false);
    setRouterSavedBanner('আপনার রাউটার ও WiFi তথ্য সফলভাবে সেভ হয়েছে।');
    setTimeout(() => setRouterSavedBanner(''), 4000);
  };

  const navTabs: {
    id: ClientSectionTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'overview',
      label: 'ওভারভিউ',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'media',
      label: 'FTP মুভি ও লাইভ টিভি',
      icon: <Tv className="w-4 h-4 shrink-0" />,
    },
    ...(!isDish
      ? [
          {
            id: 'router' as const,
            label: 'রাউটার ও WiFi',
            icon: <Router className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
    {
      id: 'billing',
      label: 'বিল ও রশিদ',
      icon: <Receipt className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'support',
      label: 'সাপোর্ট ও KYC',
      icon: <Wrench className="w-4 h-4 shrink-0" />,
      badge: openComplaintsCount,
    },
  ];

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-5 space-y-4 sm:space-y-5">
      {/* Subscriber Identity & Connection Hero Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
            <ClientAvatar
              name={loggedInClient.clientName}
              src={loggedInClient.kyc.photoUrl}
              sizeClass="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl shrink-0"
              textClass="text-xl"
              accent="blue"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="text-lg sm:text-xl font-black text-[#092b6b] tracking-tight">
                  {loggedInClient.clientName}
                </h1>
                <span
                  className={`text-xs font-extrabold ${
                    loggedInClient.status === 'active' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {loggedInClient.status === 'active' ? 'সংযোগ চালু (Active)' : 'সংযোগ বন্ধ (Inactive)'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 tabular-nums">
                <span className="font-mono font-bold text-[#0b3b8c]">{loggedInClient.id}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-slate-800">
                  {loggedInClient.pppoeUsername}
                </span>
                {loggedInClient.ipAddress &&
                  loggedInClient.ipAddress !== loggedInClient.pppoeUsername && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600">{loggedInClient.ipAddress}</span>
                    </>
                  )}
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-600">{loggedInClient.packageSpeed}</span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span className="truncate">{fullAddress || loggedInClient.area}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-slate-700 tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>সংযোগ: {connectionDateTime.combinedBn}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenMediaChannel('movie')}
              className="min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Tv className="w-4 h-4 text-amber-300" />
              <span>FTP মুভি ও লাইভ টিভি</span>
            </button>
            <button
              type="button"
              onClick={handleStartEditKyc}
              className="min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-200 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#0b3b8c]" />
              <span>প্রোফাইল / KYC</span>
            </button>
          </div>
        </div>

        {/* Clean 4-Metric Financial & Plan Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-4 tabular-nums">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500 block">ইন্টারনেট প্যাকেজ</span>
            <div className="text-base sm:text-lg font-black text-[#092b6b] mt-1 flex items-center gap-1.5">
              <Wifi className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="truncate">{loggedInClient.packageSpeed}</span>
            </div>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              হাই-স্পিড ফাইবার ব্রডব্যান্ড
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500 block">মাসিক বিল</span>
            <div className="text-lg sm:text-xl font-black text-slate-900 mt-1">
              ৳ {loggedInClient.status === 'active'
                ? netMonthlyBill
                : Math.max(0, loggedInClient.monthlyFee - clientDiscount)}
              {clientDiscount > 0 && (
                <span className="ml-1.5 text-xs font-semibold line-through text-slate-400">
                  ৳{loggedInClient.monthlyFee}
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-600 block mt-0.5">
              {clientDiscount > 0
                ? `ডিসকাউন্ট -৳${clientDiscount} · ${currentMonth}`
                : currentMonth}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500 block">
              {advanceCredit > 0 ? 'অগ্রিম জমা' : 'বর্তমান বকেয়া'}
            </span>
            <div
              className={`text-lg sm:text-xl font-black mt-1 ${
                totalDue > 0 ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              {advanceCredit > 0 ? `৳ ${advanceCredit}` : `৳ ${totalDue}`}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <span className="text-[11px] font-medium text-slate-600">
                {totalDue > 0
                  ? 'পরিশোধযোগ্য বকেয়া'
                  : loggedInClient.paidUntilMonth
                  ? `${loggedInClient.paidUntilMonth} পর্যন্ত পেইড`
                  : 'বকেয়া নেই'}
              </span>
              {loggedInClient.status === 'active' && totalDue > 0 && onViewDueCard && (
                <button
                  type="button"
                  onClick={() => onViewDueCard(loggedInClient)}
                  className="text-[11px] font-extrabold text-[#0b3b8c] hover:underline cursor-pointer"
                >
                  বকেয়া কার্ড দেখুন &rarr;
                </button>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500 block">
              {loggedInClient.status === 'active' ? 'বিল পরিশোধ ও হটলাইন' : 'হটলাইন ও সাপোর্ট'}
            </span>
            <div className="text-base sm:text-lg font-mono font-black text-[#092b6b] mt-1">
              {businessNumber}
            </div>
            <span className="text-[11px] text-slate-600 block mt-0.5">
              {loggedInClient.status === 'active'
                ? 'bKash / Nagad · ২৪/৭ সাপোর্ট'
                : 'সংযোগ OFF · ২৪/৭ সাপোর্ট'}
            </span>
          </div>
        </div>
      </section>

      {/* Segmented Navigation Bar */}
      <div
        role="tablist"
        aria-label="Client Portal Sections"
        className="bg-white border border-slate-200 rounded-2xl p-1.5 flex items-center gap-1 overflow-x-auto shadow-xs"
      >
        {navTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] flex-1 flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#0b3b8c] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-black tabular-nums ${
                    isActive ? 'bg-amber-400 text-[#092b6b]' : 'bg-rose-600 text-white'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4 sm:space-y-5">
          {/* Quick Service Hub Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={() => handleOpenMediaChannel('movie')}
              className="text-left p-4 rounded-2xl bg-white border border-slate-200 hover:border-[#0b3b8c] hover:shadow-sm transition cursor-pointer flex flex-col justify-between gap-3 min-h-[132px]"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0b3b8c] flex items-center justify-center">
                  <Film className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold text-blue-700">পেজের ভেতরে দেখুন &rarr;</span>
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900">FTP মুভি সার্ভার</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  হাজারো নতুন মুভি ও সিরিজ সরাসরি ফুল-স্ক্রিনে দেখুন
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleOpenMediaChannel('tv_portal')}
              className="text-left p-4 rounded-2xl bg-white border border-slate-200 hover:border-emerald-600 hover:shadow-sm transition cursor-pointer flex flex-col justify-between gap-3 min-h-[132px]"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Tv className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold text-emerald-700">টিভি ও অ্যাপ &rarr;</span>
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900">লাইভ টিভি চ্যানেল</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  FTP টিভি পোর্টাল ও Android LIVE.apk ডাউনলোড
                </p>
              </div>
            </button>

            {!isDish && (
              <button
                type="button"
                onClick={() => setActiveTab('router')}
                className="text-left p-4 rounded-2xl bg-white border border-slate-200 hover:border-[#0b3b8c] hover:shadow-sm transition cursor-pointer flex flex-col justify-between gap-3 min-h-[132px]"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                    <Router className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold text-sky-700">সেটিংস খুলুন &rarr;</span>
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900">রাউটার ও WiFi কন্ট্রোল</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {loggedInClient.router?.wifiSsid
                      ? `WiFi: ${loggedInClient.router.wifiSsid}`
                      : 'রাউটার গেটওয়ে ও WiFi পাসওয়ার্ড সেভ করুন'}
                  </p>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('support')}
              className="text-left p-4 rounded-2xl bg-white border border-slate-200 hover:border-amber-500 hover:shadow-sm transition cursor-pointer flex flex-col justify-between gap-3 min-h-[132px]"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <Headphones className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold text-amber-700 tabular-nums">
                  {openComplaintsCount > 0 ? `${openComplaintsCount}টি চলমান` : 'সাপোর্ট নিন →'}
                </span>
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900">টেকনিশিয়ান সাপোর্ট</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  লাইনে সমস্যা হলে সাথে সাথে টেকনিশিয়ানকে জানান
                </p>
              </div>
            </button>
          </div>

          {/* Two-column Summary: Recent Receipts & Account Info */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#0b3b8c]" />
                  <h2 className="text-sm font-extrabold text-[#092b6b]">সর্বশেষ পেমেন্ট রশিদ</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('billing')}
                  className="text-xs font-bold text-[#0b3b8c] hover:underline cursor-pointer"
                >
                  সব দেখুন ({clientReceipts.length})
                </button>
              </div>
              <div className="p-4 sm:p-5 space-y-2.5">
                {clientReceipts.length > 0 ? (
                  clientReceipts.slice(0, 4).map((rec) => (
                    <div
                      key={rec.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#0b3b8c]">{rec.id}</span>
                          <span aria-hidden="true" className="text-slate-400">·</span>
                          <span className="font-bold text-emerald-700">{rec.month}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {new Date(rec.date).toLocaleDateString('en-GB')} · {rec.method} · {rec.collectorName}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 tabular-nums">
                        <span className="text-sm font-black text-emerald-700">৳{rec.amount}</span>
                        <button
                          type="button"
                          onClick={() => onViewReceipt(rec)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          স্লিপ দেখুন
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-xs text-slate-500">
                    এখনো কোনো পেমেন্ট রশিদ পাওয়া যায়নি।
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#0b3b8c]" />
                  <h2 className="text-sm font-extrabold text-[#092b6b]">সংযোগ ও পরিচিতি</h2>
                </div>
                <button
                  type="button"
                  onClick={handleStartEditKyc}
                  className="text-xs font-bold text-[#0b3b8c] hover:underline cursor-pointer"
                >
                  আপডেট
                </button>
              </div>
              <div className="p-4 sm:p-5 divide-y divide-slate-100 text-xs tabular-nums">
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-slate-500">গ্রাহক আইডি</span>
                  <span className="font-mono font-bold text-slate-900">{loggedInClient.id}</span>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-slate-500">PPPoE ইউজার</span>
                  <span className="font-mono font-bold text-[#0b3b8c]">{loggedInClient.pppoeUsername}</span>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-slate-500">মোবাইল</span>
                  <span className="font-mono font-bold text-slate-900">{loggedInClient.mobile}</span>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-slate-500">এলাকা ও ঠিকানা</span>
                  <span className="font-semibold text-slate-800 text-right">
                    {fullAddress || loggedInClient.area}
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-slate-500">সংযোগ সময়</span>
                  <span className="font-semibold text-slate-800 text-right">
                    {connectionDateTime.combinedBn}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FTP MOVIE & LIVE TV SERVER (IN-PAGE EMBEDDED VIEWER + FULL SCREEN) */}
      {activeTab === 'media' && (
        <div className="space-y-4">
          {/* Server Selection Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              className={`p-4 sm:p-5 rounded-2xl bg-white border transition shadow-xs flex flex-col justify-between gap-4 ${
                mediaViewerOpen && activeMediaChannel === 'movie'
                  ? 'border-[#0b3b8c] ring-1 ring-[#0b3b8c]/20'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#0b3b8c] text-white flex items-center justify-center shrink-0">
                  <Film className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-blue-700">বিনামূল্যে হাই-স্পিড FTP সার্ভার</div>
                  <h2 className="text-base font-black text-slate-900 mt-0.5">
                    মুভি ও সিরিজ সার্ভার (CTGMovies)
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    বাংলা, হিন্দি, ইংরেজি মুভি ও ওয়েব সিরিজ বাফারিং ছাড়াই সরাসরি অ্যাপ পেজের ভেতরে দেখুন।
                  </p>
                  <div className="text-[11px] font-mono text-slate-500 mt-1.5 truncate">
                    {FTP_MOVIE_URL}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setActiveMediaChannel('movie');
                    setMediaViewerOpen(true);
                  }}
                  className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <Film className="w-4 h-4" />
                  <span>অ্যাপের ভেতরে চালু করুন</span>
                </button>
                <a
                  href={FTP_MOVIE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-200 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>নতুন ট্যাব</span>
                </a>
              </div>
            </div>

            <div
              className={`p-4 sm:p-5 rounded-2xl bg-white border transition shadow-xs flex flex-col justify-between gap-4 ${
                mediaViewerOpen && activeMediaChannel === 'tv_portal'
                  ? 'border-emerald-600 ring-1 ring-emerald-600/20'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Tv className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-emerald-700">লাইভ টিভি চ্যানেল ও Android App</div>
                  <h2 className="text-base font-black text-slate-900 mt-0.5">
                    লাইভ টিভি ও FTP সার্ভার (CTGFun)
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    পেজের ভেতরে FTP টিভি সার্ভার খুলুন অথবা সরাসরি Android মোবাইলের জন্য Live TV App (LIVE.apk) ডাউনলোড করুন।
                  </p>
                  <div className="text-[11px] font-mono text-slate-500 mt-1.5 truncate">
                    {FTP_TV_APK_URL}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setActiveMediaChannel('tv_portal');
                    setMediaViewerOpen(true);
                  }}
                  className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <Tv className="w-4 h-4" />
                  <span>পেজের ভেতরে খুলুন</span>
                </button>
                <a
                  href={FTP_TV_APK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#092b6b] text-xs font-black whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Live TV App (LIVE.apk)</span>
                </a>
              </div>
            </div>
          </div>

          {/* Embedded In-Page Viewer with Full Screen Support */}
          {mediaViewerOpen && (
            <div
              ref={mediaContainerRef}
              className={
                isTheaterFullscreen
                  ? 'fixed inset-0 z-50 bg-slate-950 flex flex-col'
                  : 'bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm flex flex-col'
              }
            >
              {/* Viewer Control Bar */}
              <div className="bg-[#081f47] text-white px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveMediaChannel('movie')}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                      activeMediaChannel === 'movie'
                        ? 'bg-white text-[#081f47]'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>মুভি সার্ভার</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMediaChannel('tv_portal')}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                      activeMediaChannel === 'tv_portal'
                        ? 'bg-emerald-500 text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    <Tv className="w-3.5 h-3.5" />
                    <span>FTP টিভি সার্ভার</span>
                  </button>
                  <span className="hidden md:inline text-xs text-sky-200 font-medium ml-1 truncate">
                    {activeMediaTitle}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <a
                    href={FTP_TV_APK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#092b6b] text-xs font-black whitespace-nowrap"
                    title="Live TV Android App (LIVE.apk) ডাউনলোড করুন"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">LIVE.apk</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setMediaReloadNonce((n) => n + 1)}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    title="পেজ রিলোড করুন"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">রিলোড</span>
                  </button>

                  <a
                    href={activeMediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold whitespace-nowrap"
                    title="সরাসরি ব্রাউজারে খুলুন"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>বাইরে খুলুন</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleToggleFullscreen}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-black cursor-pointer whitespace-nowrap"
                  >
                    {isTheaterFullscreen ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>স্বাভাবিক স্ক্রিন</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>ফুল স্ক্রিন</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Embedded Viewport */}
              <div
                className={
                  isTheaterFullscreen
                    ? 'flex-1 min-h-0 bg-black'
                    : 'w-full h-[64vh] min-h-[420px] max-h-[760px] bg-slate-950'
                }
              >
                <iframe
                  key={`${activeMediaChannel}-${mediaReloadNonce}`}
                  src={activeMediaUrl}
                  title={activeMediaTitle}
                  className="w-full h-full border-0 bg-white"
                  allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                  allowFullScreen
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>

              {/* Helpful Footer Hint */}
              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>
                  কোনো সার্ভার ব্রাউজার সিকিউরিটির কারণে পেজের ভেতরে ব্লক দেখালে ডানপাশের{' '}
                  <strong className="text-slate-900">&ldquo;বাইরে খুলুন&rdquo;</strong> বাটনে চাপ দিন।
                </span>
                <a
                  href={FTP_TV_APK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#0b3b8c] hover:underline"
                >
                  অ্যান্ড্রয়েড টিভি অ্যাপ: LIVE.apk ডাউনলোড &rarr;
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ROUTER & WIFI MANAGEMENT */}
      {activeTab === 'router' && !isDish && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0b3b8c] flex items-center justify-center shrink-0">
                <Router className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#092b6b]">
                  রাউটার ও ওয়াইফাই ম্যানেজমেন্ট
                </h2>
                <p className="text-xs text-slate-500">
                  আপনার ওয়াইফাই রাউটার গেটওয়ে, লগইন তথ্য ও পাসওয়ার্ড দেখুন বা আপডেট করুন
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenRouterEdit}
                className="min-h-[42px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-bold text-xs cursor-pointer transition whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#0b3b8c]" />
                <span>WiFi তথ্য সেভ / এডিট</span>
              </button>
              <a
                href={routerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] text-white font-bold text-xs shadow-xs transition whitespace-nowrap"
              >
                <span>Router Manage খুলুন</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {routerSavedBanner && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{routerSavedBanner}</span>
              </div>
            )}

            {(publicIp || connType) && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Globe className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>পাবলিক IP:</span>
                  <span className="font-mono text-[#0b3b8c]">{publicIp || 'N/A'}</span>
                  {connType && <span className="text-slate-500 font-normal">({connType})</span>}
                </span>
                <span className="text-[11px] text-slate-500">
                  নিজস্ব WiFi SSID ও পাসওয়ার্ড সেভ করে রাখলে পরবর্তীতে সহজে দেখতে পারবেন।
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] text-slate-500 font-semibold block">রাউটার মডেল ও IP</span>
                <div className="text-xs font-bold text-slate-900 mt-1">{loggedInClient.router.model}</div>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200">
                  <span className="text-xs font-mono font-bold text-[#0b3b8c]">
                    {loggedInClient.router.ip}
                    {loggedInClient.router.webPort ? `:${loggedInClient.router.webPort}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(loggedInClient.router.ip, 'ip')}
                    className="text-slate-500 hover:text-[#0b3b8c] cursor-pointer p-1"
                    aria-label="Copy Router IP"
                  >
                    {copiedKey === 'ip' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] text-slate-500 font-semibold block">লগইন ইউজারনেম</span>
                <div className="text-xs font-bold text-slate-900 mt-1">Router User (PPPoE)</div>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200">
                  <span className="text-xs font-mono font-bold text-slate-900 truncate">
                    {loggedInClient.router.username || loggedInClient.pppoeUsername}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(
                        loggedInClient.router.username || loggedInClient.pppoeUsername,
                        'user'
                      )
                    }
                    className="text-slate-500 hover:text-[#0b3b8c] cursor-pointer p-1"
                    aria-label="Copy Router Username"
                  >
                    {copiedKey === 'user' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-semibold">রাউটার পাসওয়ার্ড</span>
                  <button
                    type="button"
                    onClick={() => setShowRouterPass(!showRouterPass)}
                    className="text-[#0b3b8c] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {showRouterPass ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showRouterPass ? 'লুকান' : 'দেখুন'}</span>
                  </button>
                </div>
                <div className="text-sm font-bold mt-1 font-mono text-[#092b6b]">
                  {showRouterPass
                    ? loggedInClient.router.password || loggedInClient.pppoeUsername
                    : '••••••••••'}
                </div>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200">
                  <span className="text-[10px] text-slate-500">কপি করুন</span>
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(
                        loggedInClient.router.password || loggedInClient.pppoeUsername,
                        'pass'
                      )
                    }
                    className="text-slate-500 hover:text-[#0b3b8c] cursor-pointer p-1"
                    aria-label="Copy Router Password"
                  >
                    {copiedKey === 'pass' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] text-slate-500 font-semibold block">ওয়াইফাই SSID ও পাসওয়ার্ড</span>
                <div className="text-xs font-bold text-slate-900 mt-1 truncate">
                  {loggedInClient.router.wifiSsid || 'সেভ করা হয়নি'}
                </div>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200">
                  <span className="text-xs font-mono font-bold text-emerald-700 truncate">
                    {loggedInClient.router.wifiPassword || 'সেভ করা হয়নি'}
                  </span>
                  {loggedInClient.router.wifiPassword && (
                    <button
                      type="button"
                      onClick={() => copyToClipboard(loggedInClient.router.wifiPassword || '', 'wifi')}
                      className="text-slate-500 hover:text-[#0b3b8c] cursor-pointer p-1"
                      aria-label="Copy WiFi Password"
                    >
                      {copiedKey === 'wifi' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {isEditingRouter && (
              <form
                onSubmit={handleSaveClientRouter}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-300 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-[#092b6b] text-sm">
                    আপনার WiFi ও রাউটার তথ্য সেভ করুন
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsEditingRouter(false)}
                    className="text-slate-500 hover:text-slate-800 cursor-pointer p-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-600 font-bold">সাধারণ রাউটার IP:</span>
                  {['192.168.0.1', '192.168.1.1', '192.168.31.1', '192.168.10.1'].map((ipOpt) => (
                    <button
                      key={ipOpt}
                      type="button"
                      onClick={() => setRouterForm((f) => ({ ...f, ip: ipOpt }))}
                      className={`px-2.5 py-1 rounded-lg font-mono font-bold border cursor-pointer ${
                        routerForm.ip === ipOpt
                          ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {ipOpt}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">রাউটার IP</label>
                    <input
                      type="text"
                      value={routerForm.ip}
                      onChange={(e) => setRouterForm((f) => ({ ...f, ip: e.target.value }))}
                      className="w-full min-h-[40px] bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">রাউটার মডেল</label>
                    <input
                      type="text"
                      value={routerForm.model}
                      onChange={(e) => setRouterForm((f) => ({ ...f, model: e.target.value }))}
                      placeholder="যেমন: TP-Link / Tenda / Mercusys"
                      className="w-full min-h-[40px] bg-white border border-slate-300 rounded-xl px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">WiFi নাম (SSID) *</label>
                    <input
                      type="text"
                      value={routerForm.wifiSsid}
                      onChange={(e) => setRouterForm((f) => ({ ...f, wifiSsid: e.target.value }))}
                      placeholder="আপনার বর্তমান WiFi নাম..."
                      className="w-full min-h-[40px] bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">WiFi পাসওয়ার্ড</label>
                    <input
                      type="text"
                      value={routerForm.wifiPassword}
                      onChange={(e) =>
                        setRouterForm((f) => ({ ...f, wifiPassword: e.target.value }))
                      }
                      placeholder="আপনার WiFi পাসওয়ার্ড..."
                      className="w-full min-h-[40px] bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">রাউটার লগইন ইউজার</label>
                    <input
                      type="text"
                      value={routerForm.username}
                      onChange={(e) => setRouterForm((f) => ({ ...f, username: e.target.value }))}
                      className="w-full min-h-[40px] bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">রাউটার লগইন পাসওয়ার্ড</label>
                    <input
                      type="text"
                      value={routerForm.password}
                      onChange={(e) => setRouterForm((f) => ({ ...f, password: e.target.value }))}
                      className="w-full min-h-[40px] bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-mono"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditingRouter(false)}
                    className="min-h-[40px] px-4 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>সেভ করুন</span>
                  </button>
                </div>
              </form>
            )}

            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-[#092b6b] flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <p>
                <strong>পরামর্শ:</strong> &ldquo;Router Manage খুলুন&rdquo; বাটনে ক্লিক করে রাউটারের WiFi নাম ও পাসওয়ার্ড পরিবর্তন করতে পারবেন। অনুগ্রহ করে PPPoE / WAN সেটিংস পরিবর্তন করবেন না।
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: BILLING & RECEIPTS */}
      {activeTab === 'billing' && (
        <div className="space-y-4 sm:space-y-5">
          {/* Payment Instruction + TrxID Verification Form (hidden when line is OFF) */}
          {loggedInClient.status === 'active' ? (
            <>
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                <div className="space-y-1">
                  <div className="text-xs font-extrabold text-[#092b6b]">
                    bKash / Nagad / Rocket বিল পেমেন্ট নির্দেশনা
                  </div>
                  <div className="text-sm font-mono font-black text-slate-900 flex items-center gap-2 tabular-nums">
                    <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{businessNumber}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    পেমেন্ট করার সময় রেফারেন্সে আপনার গ্রাহক আইডি (<strong className="font-mono">{loggedInClient.id}</strong>) উল্লেখ করুন এবং নিচে TrxID জমা দিন।
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {totalDue > 0 && onViewDueCard && (
                    <button
                      type="button"
                      onClick={() => onViewDueCard(loggedInClient)}
                      className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#092b6b] text-xs font-black cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>বকেয়া পেমেন্ট কার্ড (৳{totalDue})</span>
                    </button>
                  )}
                </div>
              </div>

              {onSubmitOnlinePayment && (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[#0b3b8c]" />
                      <h2 className="text-sm font-extrabold text-[#092b6b]">
                        অনলাইন পেমেন্ট ভেরিফিকেশন (TrxID জমা দিন)
                      </h2>
                    </div>
                  </div>
                  <div className="p-4 sm:p-5 space-y-4">
                    {payFeedback && (
                      <div
                        className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                          payFeedback.ok
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-rose-50 border-rose-200 text-rose-900'
                        }`}
                      >
                        {payFeedback.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                        <span>{payFeedback.msg}</span>
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!loggedInClient || !onSubmitOnlinePayment) return;
                        const amt = Number(payAmount) || (totalDue > 0 ? totalDue : netMonthlyBill);
                        const res = onSubmitOnlinePayment({
                          client: loggedInClient,
                          month: currentMonth,
                          amount: amt,
                          method: payMethod,
                          transactionId: payTrxId.trim(),
                          senderNumber: paySender.trim() || loggedInClient.mobile,
                          notes: payNotes.trim() || undefined,
                        });
                        setPayFeedback({ ok: res.success, msg: res.message });
                        if (res.success) {
                          setPayTrxId('');
                          setPayNotes('');
                          setPayAmount('');
                        }
                      }}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs"
                    >
                      <div className="sm:col-span-3">
                        <label className="block font-bold text-slate-700 mb-1">মাধ্যম *</label>
                        <select
                          value={payMethod}
                          onChange={(e) =>
                            setPayMethod(e.target.value as 'bKash' | 'Nagad' | 'Rocket' | 'Bank')
                          }
                          className="w-full min-h-[42px] bg-slate-50 border border-slate-300 rounded-xl px-3 font-bold text-slate-900"
                        >
                          <option value="bKash">bKash</option>
                          <option value="Nagad">Nagad</option>
                          <option value="Rocket">Rocket</option>
                          <option value="Bank">Bank Transfer</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block font-bold text-slate-700 mb-1">টাকা (৳) *</label>
                        <input
                          type="number"
                          min="1"
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          placeholder={String(totalDue > 0 ? totalDue : netMonthlyBill)}
                          className="w-full min-h-[42px] bg-slate-50 border border-slate-300 rounded-xl px-3 font-bold text-slate-900 tabular-nums"
                          required
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block font-bold text-slate-700 mb-1">TrxID *</label>
                        <input
                          type="text"
                          value={payTrxId}
                          onChange={(e) => setPayTrxId(e.target.value.toUpperCase())}
                          placeholder="যেমন: BGH7X9K2P1"
                          className="w-full min-h-[42px] bg-slate-50 border border-slate-300 rounded-xl px-3 font-mono font-bold text-slate-900"
                          required
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block font-bold text-slate-700 mb-1">যেই নম্বর থেকে</label>
                        <input
                          type="text"
                          value={paySender}
                          onChange={(e) => setPaySender(e.target.value)}
                          placeholder={loggedInClient.mobile || '01XXXXXXXXX'}
                          className="w-full min-h-[42px] bg-slate-50 border border-slate-300 rounded-xl px-3 font-mono text-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-9">
                        <input
                          type="text"
                          value={payNotes}
                          onChange={(e) => setPayNotes(e.target.value)}
                          placeholder="মন্তব্য (ঐচ্ছিক, যেমন: মার্চ ও এপ্রিল মাসের বিল)"
                          className="w-full min-h-[42px] bg-slate-50 border border-slate-300 rounded-xl px-3 text-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="submit"
                          className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>জমা দিন</span>
                        </button>
                      </div>
                    </form>

                    {myOnlinePayments.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        <div className="text-[11px] font-bold text-slate-600">
                          জমাকৃত অনলাইন পেমেন্ট স্ট্যাটাস ({myOnlinePayments.length})
                        </div>
                        <div className="space-y-2">
                          {myOnlinePayments.slice(0, 5).map((req) => (
                            <div
                              key={req.id}
                              className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="font-bold text-slate-900 flex items-center gap-2">
                                  <span>{req.method}</span>
                                  <span className="font-mono text-[#0b3b8c]">Trx: {req.transactionId}</span>
                                  <span className="text-slate-500">· {req.month}</span>
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {new Date(req.submittedAt).toLocaleString('bn-BD')}
                                  {req.rejectionReason ? ` · কারণ: ${req.rejectionReason}` : ''}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 tabular-nums">
                                <span className="font-black text-slate-900">৳{req.amount}</span>
                                {req.status === 'approved' ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> অনুমোদিত
                                  </span>
                                ) : req.status === 'rejected' ? (
                                  <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                                    <XCircle className="w-3.5 h-3.5" /> বাতিল
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                                    <Clock className="w-3.5 h-3.5" /> যাচাই চলছে
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-rose-900 space-y-0.5">
                <div className="font-extrabold">সংযোগ বর্তমানে OFF (বন্ধ) রয়েছে</div>
                <p className="text-rose-800">
                  সংযোগ বন্ধ থাকায় এই মুহূর্তে পেমেন্ট অপশন বন্ধ আছে। সংযোগ পুনরায় চালু করতে হটলাইনে ({businessNumber}) যোগাযোগ করুন।
                </p>
              </div>
              <a
                href={`tel:${businessNumber}`}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0"
              >
                <Phone className="w-4 h-4" />
                <span>অফিসে কল করুন</span>
              </a>
            </div>
          )}

          {/* Full Receipt History */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-extrabold text-[#092b6b]">
                  পেমেন্ট ইতিহাস ও ডিজিটাল রশিদ ({clientReceipts.length})
                </h2>
              </div>
            </div>
            <div className="p-4 sm:p-5 space-y-2.5">
              {clientReceipts.length > 0 ? (
                clientReceipts.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-[#0b3b8c]">{rec.id}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="font-bold text-emerald-700">{rec.month}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-700">{rec.method}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                        তারিখ: {new Date(rec.date).toLocaleDateString('en-GB')} · আদায়কারী: {rec.collectorName}
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-3 tabular-nums">
                      <span className="text-base font-black text-emerald-700">৳{rec.amount}</span>
                      <button
                        type="button"
                        onClick={() => onViewReceipt(rec)}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        স্লিপ / প্রিন্ট
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-10 text-slate-500 text-xs">
                  কোনো পেমেন্ট রশিদ পাওয়া যায়নি।
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SUPPORT & KYC */}
      {activeTab === 'support' && (
        <div className="space-y-4 sm:space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Wrench className="w-5 h-5 text-[#0b3b8c]" />
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#092b6b]">
                    অভিযোগ ও টেকনিশিয়ান সাপোর্ট
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    কোনো সমস্যা হলে টেকনিশিয়ানকে জানান — সমাধান না হলে বিস্তারিত লিখে পুনরায় পাঠাতে পারবেন।
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={handleSubmitComplaint}
                className="lg:col-span-5 bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3 text-xs h-fit"
              >
                <h3 className="font-black text-[#092b6b] text-sm">নতুন অভিযোগ দিন</h3>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">সমস্যার শিরোনাম *</label>
                  <input
                    type="text"
                    value={cmpTitle}
                    onChange={(e) => setCmpTitle(e.target.value)}
                    placeholder="যেমন: ইন্টারনেট বন্ধ / স্পিড কম"
                    className="w-full min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">জরুরি মাত্রা</label>
                  <select
                    value={cmpPriority}
                    onChange={(e) => setCmpPriority(e.target.value as 'normal' | 'urgent')}
                    className="w-full min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  >
                    <option value="normal">সাধারণ (Normal)</option>
                    <option value="urgent">জরুরি (Urgent)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">সমস্যার বিস্তারিত *</label>
                  <textarea
                    rows={3}
                    value={cmpDesc}
                    onChange={(e) => setCmpDesc(e.target.value)}
                    placeholder="আপনার সমস্যাটি বিস্তারিত লিখুন..."
                    className="w-full bg-white border border-slate-300 rounded-xl p-3 text-slate-900"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[46px] flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] text-white font-bold shadow-xs cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>টেকনিশিয়ানের কাছে পাঠান</span>
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                <h3 className="font-black text-[#092b6b] text-sm">
                  আপনার অভিযোগসমূহ ({myComplaints.length})
                </h3>
                {myComplaints.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                    আপনার কোনো অভিযোগ নেই।
                  </div>
                ) : (
                  myComplaints.map((cmp) => {
                    const isSolved = cmp.status === 'solved';
                    const isNotSolved = cmp.status === 'not_solved';
                    const draftComment = notSolvedCommentMap[cmp.id] || '';

                    return (
                      <div
                        key={cmp.id}
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#0b3b8c]">{cmp.id}</span>
                          {isSolved ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-black">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>সমাধান সম্পন্ন</span>
                            </span>
                          ) : isNotSolved ? (
                            <span className="inline-flex items-center gap-1 text-rose-700 font-black">
                              <MessageSquareWarning className="w-4 h-4" />
                              <span>সমাধান হয়নি — পুনরায় পাঠানো হয়েছে</span>
                            </span>
                          ) : cmp.status === 'in_progress' ? (
                            <span className="inline-flex items-center gap-1 text-sky-700 font-black">
                              <Clock className="w-4 h-4" />
                              <span>টেকনিশিয়ান কাজ করছেন</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-black">
                              <AlertTriangle className="w-4 h-4" />
                              <span>অপেক্ষমাণ (Pending)</span>
                            </span>
                          )}
                        </div>

                        <div>
                          <div className="font-black text-slate-900 text-sm">{cmp.title}</div>
                          <p className="text-slate-700 mt-1">{cmp.description}</p>
                        </div>

                        {cmp.resolutionNote && (
                          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
                            <strong>টেকনিশিয়ানের সমাধান নোট:</strong> {cmp.resolutionNote}
                          </div>
                        )}

                        {cmp.comments &&
                          cmp.comments.filter((m) => m.type === 'not_solved_feedback').length > 0 && (
                            <div className="space-y-1.5">
                              {cmp.comments
                                .filter((m) => m.type === 'not_solved_feedback')
                                .map((m) => (
                                  <div
                                    key={m.id}
                                    className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-950"
                                  >
                                    <div className="text-[10px] font-bold">
                                      আপনার মন্তব্য ({new Date(m.createdAt).toLocaleString('en-GB')}):
                                    </div>
                                    <div>{m.text}</div>
                                  </div>
                                ))}
                            </div>
                          )}

                        <div className="pt-2 border-t border-slate-200 space-y-2">
                          <label className="block font-bold text-rose-800">
                            সমস্যা সমাধান না হলে বিস্তারিত লিখুন:
                          </label>
                          <textarea
                            rows={2}
                            value={draftComment}
                            onChange={(e) =>
                              setNotSolvedCommentMap((prev) => ({
                                ...prev,
                                [cmp.id]: e.target.value,
                              }))
                            }
                            placeholder="কী সমস্যা এখনো রয়ে গেছে বিস্তারিত লিখুন..."
                            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 focus:outline-none focus:border-rose-500"
                          />
                          <button
                            type="button"
                            disabled={!draftComment.trim()}
                            onClick={() => handleSendNotSolvedFeedback(cmp.id)}
                            className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer transition"
                          >
                            <MessageSquareWarning className="w-3.5 h-3.5" />
                            <span>সমাধান হয়নি — টেকনিশিয়ানকে জানান</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Package Upgrade / Router Order Request Card */}
          {onSubmitServiceRequest && (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PackagePlus className="w-5 h-5 text-[#0b3b8c]" />
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-[#092b6b]">
                      প্যাকেজ আপগ্রেড ও রাউটার অর্ডার
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      নতুন স্পিড প্যাকেজ আপগ্রেড অথবা রাউটার/সরঞ্জাম নিতে অনুরোধ পাঠান
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!loggedInClient || !onSubmitServiceRequest) return;
                    const chosenPkg = WIFI_PACKAGES.find((p) => p.name === srvPkgLabel);
                    const res = onSubmitServiceRequest({
                      client: loggedInClient,
                      requestType: srvType,
                      requestedPackage: srvType === 'package_change' ? srvPkgLabel : undefined,
                      requestedFee:
                        srvType === 'package_change' ? chosenPkg?.fee : undefined,
                      itemName: srvType === 'router_order' ? srvItemName : undefined,
                      notes: srvNotes.trim() || undefined,
                    });
                    setSrvFeedback({ ok: res.success, msg: res.message });
                    if (res.success) {
                      setSrvNotes('');
                    }
                  }}
                  className="lg:col-span-5 bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3 h-fit"
                >
                  {srvFeedback && (
                    <div
                      className={`p-2.5 rounded-xl border font-bold ${
                        srvFeedback.ok
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      {srvFeedback.msg}
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">রিকোয়েস্টের ধরন</label>
                    <select
                      value={srvType}
                      onChange={(e) =>
                        setSrvType(e.target.value as 'package_change' | 'router_order')
                      }
                      className="w-full min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 font-bold text-slate-900"
                    >
                      <option value="package_change">প্যাকেজ পরিবর্তন / স্পিড আপগ্রেড</option>
                      <option value="router_order">নতুন রাউটার / ONU অর্ডার</option>
                    </select>
                  </div>

                  {srvType === 'package_change' ? (
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        পছন্দের নতুন প্যাকেজ (বর্তমান: {loggedInClient.packageSpeed})
                      </label>
                      <select
                        value={srvPkgLabel}
                        onChange={(e) => setSrvPkgLabel(e.target.value)}
                        className="w-full min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 font-bold text-slate-900"
                      >
                        {WIFI_PACKAGES.map((pkg) => (
                          <option key={pkg.name} value={pkg.name}>
                            {pkg.name} — ৳{pkg.fee}/মাস
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        প্রয়োজনীয় ডিভাইস / রাউটার
                      </label>
                      <input
                        type="text"
                        value={srvItemName}
                        onChange={(e) => setSrvItemName(e.target.value)}
                        placeholder="যেমন: TP-Link Dual Band / Tenda N301 / Fiber Patch Cord"
                        className="w-full min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 text-slate-900 font-semibold"
                        required
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">মন্তব্য (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      value={srvNotes}
                      onChange={(e) => setSrvNotes(e.target.value)}
                      placeholder="বিস্তারিত লিখুন..."
                      className="w-full min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 text-slate-900"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[44px] rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>অ্যাডমিনের কাছে আবেদন পাঠান</span>
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-2.5">
                  <div className="font-black text-[#092b6b] text-sm">
                    আপনার সার্ভিস ও প্যাকেজ রিকোয়েস্ট ({myServiceRequests.length})
                  </div>
                  {myServiceRequests.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-slate-500">
                      এখনো কোনো প্যাকেজ বা রাউটার অর্ডার আবেদন নেই।
                    </div>
                  ) : (
                    myServiceRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-slate-900">
                            {req.requestType === 'package_change'
                              ? `প্যাকেজ পরিবর্তন: ${req.currentPackage} → ${req.requestedPackage}`
                              : `ডিভাইস অর্ডার: ${req.itemName}`}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {new Date(req.submittedAt).toLocaleString('bn-BD')}
                            {req.adminNote ? ` · অ্যাডমিন নোট: ${req.adminNote}` : ''}
                          </div>
                        </div>
                        <div>
                          {req.status === 'approved' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> অনুমোদিত
                            </span>
                          ) : req.status === 'rejected' ? (
                            <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                              <XCircle className="w-3.5 h-3.5" /> বাতিল
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                              <Clock className="w-3.5 h-3.5" /> অপেক্ষমাণ
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* KYC Summary Card */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <span className="font-extrabold text-sm text-[#092b6b] flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-600" />
                গ্রাহক পরিচিতি (KYC)
              </span>
              <button
                type="button"
                onClick={handleStartEditKyc}
                className="text-xs text-[#0b3b8c] font-bold hover:underline cursor-pointer"
              >
                তথ্য এডিট করুন
              </button>
            </div>
            <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs tabular-nums">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">পিতা/স্বামীর নাম</span>
                <span className="font-bold text-slate-900 mt-0.5 block">
                  {loggedInClient.fatherName || '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">মোবাইল নম্বর</span>
                <span className="font-mono font-bold text-slate-900 mt-0.5 block">
                  {loggedInClient.mobile || '—'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">জরুরি যোগাযোগ</span>
                <span className="font-mono font-bold text-slate-900 mt-0.5 block">
                  {loggedInClient.kyc.emergencyContact || 'নেই'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">NID নম্বর</span>
                <span className="font-mono font-bold text-[#0b3b8c] mt-0.5 block">
                  {loggedInClient.kyc.nidNumber || 'নেই'}
                </span>
              </div>
              <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">ঠিকানা</span>
                <span className="font-semibold text-slate-800 mt-0.5 block">
                  {fullAddress || loggedInClient.address || '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KYC Edit Modal */}
      {isEditingKyc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="bg-[#0b3b8c] text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-bold text-sm">গ্রাহক তথ্য ও KYC হালনাগাদ</h3>
              <button
                type="button"
                onClick={() => setIsEditingKyc(false)}
                className="text-sky-200 hover:text-white cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveKyc} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-bold">গ্রাহকের নাম</label>
                <input
                  type="text"
                  value={editFormData.clientName}
                  onChange={(e) => setEditFormData({ ...editFormData, clientName: e.target.value })}
                  className="w-full min-h-[40px] bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-bold">পিতার নাম</label>
                  <input
                    type="text"
                    value={editFormData.fatherName}
                    onChange={(e) => setEditFormData({ ...editFormData, fatherName: e.target.value })}
                    className="w-full min-h-[40px] bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-bold">মোবাইল</label>
                  <input
                    type="text"
                    value={editFormData.mobile}
                    onChange={(e) => setEditFormData({ ...editFormData, mobile: e.target.value })}
                    className="w-full min-h-[40px] bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-700 mb-1 font-bold">ঠিকানা</label>
                <input
                  type="text"
                  value={editFormData.address}
                  onChange={(e) => setEditFormData({ ...editFormData, address: e.target.value })}
                  className="w-full min-h-[40px] bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-bold">NID নম্বর</label>
                  <input
                    type="text"
                    value={editFormData.nidNumber}
                    onChange={(e) => setEditFormData({ ...editFormData, nidNumber: e.target.value })}
                    className="w-full min-h-[40px] bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-bold">জরুরি মোবাইল</label>
                  <input
                    type="text"
                    value={editFormData.emergencyContact}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, emergencyContact: e.target.value })
                    }
                    className="w-full min-h-[40px] bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-700 mb-1 font-bold">ছবির URL</label>
                <input
                  type="text"
                  value={editFormData.photoUrl}
                  onChange={(e) => setEditFormData({ ...editFormData, photoUrl: e.target.value })}
                  className="w-full min-h-[40px] bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsEditingKyc(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0b3b8c] text-white font-bold cursor-pointer"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
