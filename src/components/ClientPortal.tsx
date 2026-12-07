import React, { useState, useEffect } from 'react';
import { BusinessLine, Client, CollectionRecord, Complaint } from '../types/isp';
import {
  getClientDiscountAmount,
  getEffectiveMonthlyBill,
  getClientTotalDue,
  getClientAdvanceBalance,
  getRouterManagementUrl,
} from '../utils/storage';
import { SCNLogo } from './SCNLogo';
import { ClientAvatar } from './ClientAvatar';
import {
  Wifi,
  Tv,
  LogIn,
  ExternalLink,
  Eye,
  EyeOff,
  Copy,
  Check,
  MapPin,
  Shield,
  Receipt,
  Edit3,
  X,
  AlertCircle,
  Router,
  Sparkles,
  Wrench,
  Send,
  CheckCircle2,
  Clock,
  AlertTriangle,
  MessageSquareWarning,
  Save,
  Globe,
  MessageCircle,
} from 'lucide-react';

interface ClientPortalProps {
  clients: Client[];
  collections: CollectionRecord[];
  currentMonth: string;
  businessLine: BusinessLine;
  initialClient?: Client | null;
  complaints: Complaint[];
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
}

export const ClientPortal: React.FC<ClientPortalProps> = ({
  clients,
  collections,
  currentMonth,
  businessLine,
  initialClient,
  complaints,
  onUpdateClient,
  onViewReceipt,
  onViewDueCard,
  onCreateComplaint,
  onSubmitNotSolvedComment,
}) => {
  const [loginInput, setLoginInput] = useState('');
  const [loggedInClient, setLoggedInClient] = useState<Client | null>(() => initialClient || clients[0] || null);
  const [loginError, setLoginError] = useState('');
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
      businessLine: loggedInClient.businessLine || businessLine,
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
        <div className="bg-white border border-blue-200 rounded-3xl p-6 sm:p-8 shadow-xl">
          <div className="flex flex-col items-center text-center mb-6">
            <SCNLogo variant="receipt" size="md" />
            <h2 className="text-xl font-black text-[#092b6b] mt-4">গ্রাহক সেলফ-সার্ভিস পোর্টাল</h2>
            <p className="text-xs text-slate-600 mt-1">
              আপনার বিল, সংযোগ স্ট্যাটাস, রাউটার অ্যাক্সেস ও টেকনিশিয়ান সাপোর্ট দেখুন।
            </p>
          </div>

          {loginError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#092b6b] mb-1.5">
                PPPoE ইউজার / আইডি / মোবাইল নম্বর
              </label>
              <input
                type="text"
                value={loginInput}
                onChange={(e) => setLoginInput(e.target.value)}
                placeholder="যেমন: sb-jamalNT বা SCN-0001"
                className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600"
                autoFocus
              />
            </div>

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#0b3b8c] to-[#1d6ef2] text-white font-bold text-sm shadow-lg transition cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>প্রবেশ করুন</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const clientLine = loggedInClient.businessLine || businessLine;
  const isDish = clientLine === 'dish';
  const clientReceipts = collections.filter((c) => c.clientId === loggedInClient.id);
  const myComplaints = complaints.filter((c) => c.clientId === loggedInClient.id);
  const clientDiscount = getClientDiscountAmount(loggedInClient);
  const netMonthlyBill = getEffectiveMonthlyBill(loggedInClient);
  const totalDue = getClientTotalDue(loggedInClient, currentMonth);
  const advanceCredit = getClientAdvanceBalance(loggedInClient, currentMonth);

  const routerUrl = getRouterManagementUrl(loggedInClient.router, loggedInClient.ipAddress);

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
    setRouterSavedBanner('আপনার রাউটার ও WiFi তথ্য সফলভাবে পোর্টালে সেভ হয়েছে!');
    setTimeout(() => setRouterSavedBanner(''), 4000);
  };

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-5 space-y-4 sm:space-y-5">
      {/* Client Top Profile Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <ClientAvatar
              name={loggedInClient.clientName}
              src={loggedInClient.kyc.photoUrl}
              sizeClass="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl"
              textClass="text-xl"
              accent={isDish ? 'purple' : 'blue'}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black text-[#092b6b]">{loggedInClient.clientName}</h1>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-black text-white ${
                    isDish ? 'bg-purple-600' : 'bg-blue-600'
                  }`}
                >
                  {isDish ? <Tv className="w-3 h-3" /> : <Wifi className="w-3 h-3" />}
                  <span>{isDish ? 'DISH' : 'WIFI'}</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-black text-white ${
                    loggedInClient.status === 'active' ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
                >
                  {loggedInClient.status === 'active' ? 'ON' : 'OFF'}
                </span>
                {isDish && loggedInClient.status !== 'active' && loggedInClient.inactiveReason && (
                  <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                    কারণ: {loggedInClient.inactiveReason}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-600 font-mono mt-1 truncate">
                <strong className="text-[#0d47a1]">{loggedInClient.id}</strong> ·{' '}
                {isDish ? (
                  <>
                    <strong className="text-slate-900">কার্ড নং: {loggedInClient.pppoeUsername}</strong>
                    {loggedInClient.fatherName && (
                      <>
                        {' '}
                        · <span className="font-sans">পিতা: {loggedInClient.fatherName}</span>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <strong className="text-slate-900">{loggedInClient.pppoeUsername}</strong> ·{' '}
                    <span>{loggedInClient.ipAddress}</span>
                  </>
                )}
              </div>
              <div className="text-xs text-slate-600 flex items-center gap-1 mt-1">
                <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="truncate">
                  {isDish
                    ? `${loggedInClient.address || loggedInClient.area}${
                        loggedInClient.subArea?.trim() ? ` (${loggedInClient.subArea.trim()})` : ''
                      }`
                    : `${loggedInClient.address || loggedInClient.area}${
                        loggedInClient.subArea?.trim() || loggedInClient.boxNo?.trim()
                          ? ` (${loggedInClient.subArea?.trim() || loggedInClient.boxNo?.trim()})`
                          : ''
                      }`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartEditKyc}
            className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#092b6b] text-xs font-bold border border-blue-200 cursor-pointer shrink-0"
          >
            <Edit3 className="w-3.5 h-3.5 text-blue-600" />
            <span>প্রোফাইল / KYC আপডেট</span>
          </button>
        </div>

        {/* Client KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 mt-5">
          <div className="p-3.5 rounded-xl bg-[#eff6ff] border border-blue-200">
            <span className="text-xs text-[#0d47a1] font-semibold block">
              {isDish ? 'ডিশ প্যাকেজ' : 'ইন্টারনেট প্যাকেজ'}
            </span>
            <div className="text-base font-black text-[#092b6b] mt-1 flex items-center gap-1.5">
              {isDish ? <Tv className="w-4 h-4 text-purple-600" /> : <Wifi className="w-4 h-4 text-blue-600" />}
              <span>{loggedInClient.packageSpeed}</span>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#eff6ff] border border-blue-200">
            <span className="text-xs text-[#0d47a1] font-semibold block">মাসিক বিল</span>
            <div className="text-lg font-black text-slate-900 mt-1">
              ৳ {loggedInClient.status === 'active' ? netMonthlyBill : Math.max(0, loggedInClient.monthlyFee - clientDiscount)}
              {clientDiscount > 0 && (
                <span className="ml-1.5 text-xs line-through text-slate-400">
                  ৳{loggedInClient.monthlyFee}
                </span>
              )}
            </div>
            {clientDiscount > 0 ? (
              <span className="text-[10px] font-bold text-emerald-700 block">
                অ্যাডমিন ডিসকাউন্ট: -৳{clientDiscount} ({currentMonth})
              </span>
            ) : (
              <span className="text-[10px] text-slate-500">{currentMonth}</span>
            )}
          </div>
          <div className="p-3.5 rounded-xl bg-[#eff6ff] border border-blue-200">
            <span className="text-xs text-[#0d47a1] font-semibold block">বর্তমান বকেয়া</span>
            <div className={`text-lg font-black mt-1 ${totalDue > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              ৳ {totalDue}
            </div>
            {advanceCredit > 0 && (
              <span className="text-[10px] font-bold text-emerald-700 block mt-0.5">
                অগ্রিম জমা: ৳{advanceCredit} (পরের মাসে এডজাস্ট)
              </span>
            )}
            {loggedInClient.paidUntilMonth && (
              <span className="text-[10px] font-bold text-emerald-700 block mt-0.5">
                পেইড: {loggedInClient.paidUntilMonth} পর্যন্ত
              </span>
            )}
            {totalDue > 0 && onViewDueCard && (
              <button
                type="button"
                onClick={() => onViewDueCard(loggedInClient)}
                className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-black cursor-pointer transition"
              >
                <MessageCircle className="w-3 h-3" />
                <span>বকেয়া কার্ড</span>
              </button>
            )}
          </div>
          <div className="p-3.5 rounded-xl bg-[#eff6ff] border border-blue-200">
            <span className="text-xs text-[#0d47a1] font-semibold block">সংযোগের তারিখ</span>
            <div className="text-sm font-bold text-slate-900 mt-1 font-mono">{loggedInClient.connectionDate}</div>
          </div>
        </div>
      </div>

      {/* CLIENT COMPLAINTS & "NOT SOLVED" DETAILED COMMENT BOX */}
      <div className="bg-white border-2 border-amber-300 rounded-2xl shadow-lg overflow-hidden">
        <div className="bg-gradient-to-r from-[#0b3b8c] to-[#1354b8] text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Wrench className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-sm sm:text-base font-extrabold">
                অভিযোগ ও টেকনিশিয়ান সাপোর্ট (Complaints & Feedback)
              </h2>
              <p className="text-[11px] text-sky-100">
                কোনো সমস্যা হলে টেকনিশিয়ানকে জানান। সমাধান না হলে বিস্তারিত কমেন্ট বক্সে লিখে পুনরায় পাঠাতে পারবেন।
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Submit New Complaint */}
          <form onSubmit={handleSubmitComplaint} className="lg:col-span-5 bg-[#f8fbff] p-4 rounded-2xl border border-blue-200 space-y-3 text-xs h-fit">
            <h3 className="font-black text-[#092b6b] text-sm">নতুন অভিযোগ দিন</h3>
            <div>
              <label className="block font-bold text-slate-700 mb-1">সমস্যার শিরোনাম *</label>
              <input
                type="text"
                value={cmpTitle}
                onChange={(e) => setCmpTitle(e.target.value)}
                placeholder={isDish ? 'যেমন: ডিশ সিগন্যাল আসছে না' : 'যেমন: ইন্টারনেট বন্ধ / স্পিড কম'}
                className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">জরুরি মাত্রা</label>
              <select
                value={cmpPriority}
                onChange={(e) => setCmpPriority(e.target.value as 'normal' | 'urgent')}
                className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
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
                className="w-full bg-white border border-blue-200 rounded-xl p-3 text-slate-900"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[46px] flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#0b3b8c] hover:bg-blue-700 text-white font-bold shadow cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>টেকনিশিয়ানের কাছে পাঠান</span>
            </button>
          </form>

          {/* Client's Complaint List + Detailed Comment Box if Not Solved */}
          <div className="lg:col-span-7 space-y-3">
            <h3 className="font-black text-[#092b6b] text-sm">আপনার অভিযোগসমূহ ({myComplaints.length})</h3>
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
                    className={`p-4 rounded-2xl border space-y-3 text-xs ${
                      isSolved
                        ? 'bg-emerald-50/60 border-emerald-300'
                        : isNotSolved
                        ? 'bg-rose-50 border-rose-300'
                        : 'bg-[#f8fbff] border-blue-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#0d47a1]">{cmp.id}</span>
                      {isSolved ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-black shadow-xs">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>সমাধান সম্পন্ন (Solve Success)</span>
                        </span>
                      ) : isNotSolved ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-600 text-white text-[11px] font-black">
                          <MessageSquareWarning className="w-3.5 h-3.5" />
                          <span>সমাধান হয়নি — পুনরায় পাঠানো হয়েছে</span>
                        </span>
                      ) : cmp.status === 'in_progress' ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-sky-600 text-white text-[11px] font-black">
                          <Clock className="w-3.5 h-3.5" />
                          <span>টেকনিশিয়ান কাজ করছেন</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-500 text-white text-[11px] font-black">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>অপেক্ষমাণ (Pending)</span>
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="font-black text-slate-900 text-sm">{cmp.title}</div>
                      <p className="text-slate-700 mt-1">{cmp.description}</p>
                    </div>

                    {cmp.resolutionNote && (
                      <div className="p-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-950">
                        <strong>টেকনিশিয়ানের সমাধান নোট:</strong> {cmp.resolutionNote}
                      </div>
                    )}

                    {/* Previous comment thread */}
                    {cmp.comments && cmp.comments.filter((m) => m.type === 'not_solved_feedback').length > 0 && (
                      <div className="space-y-1.5">
                        {cmp.comments
                          .filter((m) => m.type === 'not_solved_feedback')
                          .map((m) => (
                            <div
                              key={m.id}
                              className="p-2.5 rounded-xl bg-rose-100 border border-rose-300 text-rose-950"
                            >
                              <div className="text-[10px] font-bold">
                                আপনার মন্তব্য ({new Date(m.createdAt).toLocaleString('en-GB')}):
                              </div>
                              <div>{m.text}</div>
                            </div>
                          ))}
                      </div>
                    )}

                    {/* Detailed Comment Box when NOT solved */}
                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <label className="block font-extrabold text-rose-800">
                        সমস্যা সমাধান না হলে নিচের কমেন্ট বক্সে বিস্তারিত লিখুন:
                      </label>
                      <textarea
                        rows={2}
                        value={draftComment}
                        onChange={(e) =>
                          setNotSolvedCommentMap((prev) => ({ ...prev, [cmp.id]: e.target.value }))
                        }
                        placeholder="কী সমস্যা এখনো রয়ে গেছে বিস্তারিত লিখুন (যেমন: এখনো সিগন্যাল ড্রপ করছে / স্পিড আসছে না)..."
                        className="w-full bg-white border border-rose-300 rounded-xl p-2.5 text-xs text-slate-900 focus:outline-none focus:border-rose-600"
                      />
                      <button
                        type="button"
                        disabled={!draftComment.trim()}
                        onClick={() => handleSendNotSolvedFeedback(cmp.id)}
                        className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs shadow cursor-pointer transition"
                      >
                        <MessageSquareWarning className="w-3.5 h-3.5" />
                        <span>সমাধান হয়নি — মন্তব্যসহ টেকনিশিয়ানকে পাঠান</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Router Remote Management Card (only for WiFi) */}
      {!isDish && (
        <div className="bg-white border-2 border-blue-300 rounded-2xl shadow-lg overflow-hidden">
          <div className="bg-gradient-to-r from-[#0b3b8c] to-[#0284c7] text-white px-5 py-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Router className="w-6 h-6 text-amber-300" />
              <div>
                <h2 className="text-sm sm:text-base font-extrabold">রাউটার রিমোট ম্যানেজমেন্ট (Router Access)</h2>
                <p className="text-[11px] text-sky-100">
                  আপনার ওয়াইফাই রাউটার সেটিংস ও পাসওয়ার্ড দেখুন অথবা পোর্টালে সেভ করুন
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleOpenRouterEdit}
                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold text-xs cursor-pointer transition"
              >
                <Edit3 className="w-3.5 h-3.5 text-amber-300" />
                <span>রাউটার তথ্য সেভ / এডিট</span>
              </button>
              <a
                href={routerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#092b6b] font-black text-xs shadow transition"
              >
                <span>Router Manage করুন</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {routerSavedBanner && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{routerSavedBanner}</span>
              </div>
            )}

            {/* Live Network Observation */}
            {(publicIp || connType) && (
              <div className="p-3 rounded-xl bg-[#f8fbff] border border-blue-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 font-bold text-[#092b6b]">
                  <Globe className="w-3.5 h-3.5 text-blue-600" />
                  <span>বর্তমান নেটওয়ার্ক পাবলিক IP:</span>
                  <span className="font-mono text-[#0d47a1]">{publicIp || 'N/A'}</span>
                  {connType && <span className="text-slate-500 font-normal">({connType})</span>}
                </span>
                <span className="text-slate-600">
                  ব্রাউজার নিরাপত্তার কারণে WiFi SSID অটো পড়া যায় না — নিচ থেকে সেভ করে রাখুন।
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="p-3.5 rounded-xl bg-[#f8fbff] border border-blue-200">
                <span className="text-[11px] text-slate-500 font-semibold block">রাউটার মডেল ও আইপি</span>
                <div className="text-xs font-bold text-slate-900 mt-1">{loggedInClient.router.model}</div>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200">
                  <span className="text-xs font-mono font-bold text-[#0d47a1]">
                    {loggedInClient.router.ip}
                    {loggedInClient.router.webPort ? `:${loggedInClient.router.webPort}` : ''}
                  </span>
                  <button
                    onClick={() => copyToClipboard(loggedInClient.router.ip, 'ip')}
                    className="text-slate-500 hover:text-blue-600 cursor-pointer"
                  >
                    {copiedKey === 'ip' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#f8fbff] border border-blue-200">
                <span className="text-[11px] text-slate-500 font-semibold block">লগইন ইউজারনেম</span>
                <div className="text-xs font-bold text-slate-900 mt-1">Router User (PPPoE)</div>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200">
                  <span className="text-xs font-mono font-bold text-slate-900">
                    {loggedInClient.router.username || loggedInClient.pppoeUsername}
                  </span>
                  <button
                    onClick={() =>
                      copyToClipboard(
                        loggedInClient.router.username || loggedInClient.pppoeUsername,
                        'user'
                      )
                    }
                    className="text-slate-500 hover:text-blue-600 cursor-pointer"
                  >
                    {copiedKey === 'user' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#f8fbff] border border-blue-200">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-semibold">রাউটার পাসওয়ার্ড</span>
                  <button
                    onClick={() => setShowRouterPass(!showRouterPass)}
                    className="text-[#0d47a1] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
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
                    onClick={() =>
                      copyToClipboard(
                        loggedInClient.router.password || loggedInClient.pppoeUsername,
                        'pass'
                      )
                    }
                    className="text-slate-500 hover:text-blue-600 cursor-pointer"
                  >
                    {copiedKey === 'pass' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#f8fbff] border border-blue-200">
                <span className="text-[11px] text-slate-500 font-semibold block">ওয়াইফাই SSID ও পাসওয়ার্ড</span>
                <div className="text-xs font-bold text-slate-900 mt-1 truncate">
                  {loggedInClient.router.wifiSsid || 'সেভ করা হয়নি'}
                </div>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200">
                  <span className="text-xs font-mono font-bold text-emerald-700">
                    {loggedInClient.router.wifiPassword || 'সেভ করা হয়নি'}
                  </span>
                  {loggedInClient.router.wifiPassword && (
                    <button
                      onClick={() => copyToClipboard(loggedInClient.router.wifiPassword || '', 'wifi')}
                      className="text-slate-500 hover:text-blue-600 cursor-pointer"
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
                className="p-4 rounded-2xl bg-blue-50/80 border-2 border-blue-300 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-[#092b6b] text-sm">
                    আপনার WiFi ও রাউটার তথ্য পোর্টালে সেভ করুন
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsEditingRouter(false)}
                    className="text-slate-500 hover:text-slate-800 cursor-pointer"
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
                          : 'bg-white text-slate-700 border-blue-200'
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
                      className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">রাউটার মডেল</label>
                    <input
                      type="text"
                      value={routerForm.model}
                      onChange={(e) => setRouterForm((f) => ({ ...f, model: e.target.value }))}
                      placeholder="যেমন: TP-Link / Tenda / Mercusys"
                      className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">WiFi নাম (SSID) *</label>
                    <input
                      type="text"
                      value={routerForm.wifiSsid}
                      onChange={(e) => setRouterForm((f) => ({ ...f, wifiSsid: e.target.value }))}
                      placeholder="আপনার বর্তমান WiFi নাম..."
                      className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-bold"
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
                      className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">রাউটার লগইন ইউজার</label>
                    <input
                      type="text"
                      value={routerForm.username}
                      onChange={(e) => setRouterForm((f) => ({ ...f, username: e.target.value }))}
                      className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">রাউটার লগইন পাসওয়ার্ড</label>
                    <input
                      type="text"
                      value={routerForm.password}
                      onChange={(e) => setRouterForm((f) => ({ ...f, password: e.target.value }))}
                      className="w-full min-h-[38px] bg-white border border-blue-200 rounded-xl px-3 py-1.5 font-mono"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditingRouter(false)}
                    className="min-h-[38px] px-4 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className="min-h-[38px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>পোর্টালে সেভ করুন</span>
                  </button>
                </div>
              </form>
            )}

            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#092b6b] flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <p>
                <strong>পরামর্শ:</strong> "Router Manage করুন" বাটনে ক্লিক করে উপরের ইউজারনেম ও পাসওয়ার্ড দিয়ে ওয়াইফাই পাসওয়ার্ড পরিবর্তন করতে পারবেন। অনুগ্রহ করে PPPoE / WAN সেটিংস পরিবর্তন করবেন না।
              </p>
            </div>
          </div>
        </div>
      )}

      {/* KYC & Payment History Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-blue-200 rounded-2xl shadow-lg overflow-hidden">
          <div className="bg-[#0b3b8c] text-white px-5 py-3 flex items-center justify-between">
            <span className="font-bold text-xs flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-amber-300" />
              গ্রাহক পরিচিতি (KYC)
            </span>
            <button onClick={handleStartEditKyc} className="text-xs text-amber-300 font-bold cursor-pointer">
              এডিট
            </button>
          </div>
          <div className="p-5 space-y-2.5 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">পিতা/স্বামীর নাম:</span>
              <span className="font-bold text-slate-900">{loggedInClient.fatherName}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">মোবাইল:</span>
              <span className="font-mono font-bold text-slate-900">{loggedInClient.mobile}</span>
            </div>
            {!isDish && (
              <>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">জরুরি যোগাযোগ:</span>
                  <span className="font-mono text-slate-700">{loggedInClient.kyc.emergencyContact || 'নেই'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">NID নম্বর:</span>
                  <span className="font-mono font-bold text-[#0d47a1]">{loggedInClient.kyc.nidNumber || 'নেই'}</span>
                </div>
              </>
            )}
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">ঠিকানা:</span>
              <span className="text-right text-slate-800">{loggedInClient.address}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-blue-200 rounded-2xl shadow-lg overflow-hidden">
          <div className="bg-[#0b3b8c] text-white px-5 py-3 flex items-center justify-between">
            <span className="font-bold text-xs flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-emerald-300" />
              পেমেন্ট ইতিহাস ও রশিদ ({clientReceipts.length})
            </span>
          </div>
          <div className="p-5 space-y-3">
            {clientReceipts.length > 0 ? (
              clientReceipts.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3.5 rounded-xl bg-[#f8fbff] border border-blue-200 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#0d47a1] text-xs">{rec.id}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        {rec.month}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      তারিখ: {new Date(rec.date).toLocaleDateString('en-GB')} • {rec.collectorName}
                    </div>
                  </div>
                  <div className="text-right flex items-center gap-3">
                    <span className="text-base font-black text-emerald-700">৳{rec.amount}</span>
                    <button
                      onClick={() => onViewReceipt(rec)}
                      className="px-3 py-1.5 rounded-lg bg-[#0b3b8c] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                    >
                      স্লিপ / প্রিন্ট
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-slate-500 text-xs">কোন পেমেন্ট স্লিপ পাওয়া যায়নি।</div>
            )}
          </div>
        </div>
      </div>

      {/* KYC Edit Modal */}
      {isEditingKyc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white border border-blue-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="bg-[#0b3b8c] text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-bold text-sm">গ্রাহক তথ্য ও KYC হালনাগাদ</h3>
              <button onClick={() => setIsEditingKyc(false)} className="text-sky-200 hover:text-white cursor-pointer">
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
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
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
                    className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-bold">মোবাইল</label>
                  <input
                    type="text"
                    value={editFormData.mobile}
                    onChange={(e) => setEditFormData({ ...editFormData, mobile: e.target.value })}
                    className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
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
                  className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>
              {!isDish && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-700 mb-1 font-bold">NID নম্বর</label>
                      <input
                        type="text"
                        value={editFormData.nidNumber}
                        onChange={(e) => setEditFormData({ ...editFormData, nidNumber: e.target.value })}
                        className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 mb-1 font-bold">জরুরি মোবাইল</label>
                      <input
                        type="text"
                        value={editFormData.emergencyContact}
                        onChange={(e) => setEditFormData({ ...editFormData, emergencyContact: e.target.value })}
                        className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1 font-bold">ছবির URL</label>
                    <input
                      type="text"
                      value={editFormData.photoUrl}
                      onChange={(e) => setEditFormData({ ...editFormData, photoUrl: e.target.value })}
                      className="w-full bg-[#f8fbff] border border-blue-200 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                </>
              )}
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsEditingKyc(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0b3b8c] text-white font-bold cursor-pointer"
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
