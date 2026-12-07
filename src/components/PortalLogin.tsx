import React, { useState } from 'react';
import { BusinessLine, Client, Collector, PortalNotice, PortalPasswords, UserRole } from '../types/isp';
import { SCNLogo } from './SCNLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { NoticeBanner } from './NoticeBanner';
import {
  ShieldCheck,
  Wallet,
  Wrench,
  UserCheck,
  Lock,
  Wifi,
  Tv,
  LogIn,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  LogOut,
} from 'lucide-react';

interface PortalLoginProps {
  collectors: Collector[];
  passwords: PortalPasswords;
  wifiClients: Client[];
  dishClients: Client[];
  notices?: PortalNotice[];
  clientOnlyMode?: boolean;
  pendingRoleForBusinessChoice: 'admin' | 'collector_1' | 'collector_2' | 'collector' | null;
  pendingCollectorId?: string;
  onLoginSuccess: (
    role: UserRole,
    options?: { client?: Client; businessLine?: BusinessLine; collectorId?: string }
  ) => void;
  onSelectBusinessAfterLogin: (businessLine: BusinessLine) => void;
  onCancelBusinessSelection: () => void;
}

export const PortalLogin: React.FC<PortalLoginProps> = ({
  collectors,
  passwords,
  wifiClients,
  dishClients,
  notices = [],
  clientOnlyMode = false,
  pendingRoleForBusinessChoice,
  pendingCollectorId,
  onLoginSuccess,
  onSelectBusinessAfterLogin,
  onCancelBusinessSelection,
}) => {
  const [selectedPortal, setSelectedPortal] = useState<'admin' | 'collector' | 'technician' | 'client'>(
    clientOnlyMode ? 'client' : 'admin'
  );
  const [collectorChoice, setCollectorChoice] = useState<string>(collectors[0]?.id || 'C1');
  const [clientBusinessChoice, setClientBusinessChoice] = useState<'auto' | BusinessLine>('auto');
  const [clientIdentifier, setClientIdentifier] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const activeCollectorChoice =
    collectors.find((c) => c.id === collectorChoice) || collectors[0];

  // Step 2: Admin / Collection Man chooses WiFi or Dish
  if (!clientOnlyMode && pendingRoleForBusinessChoice) {
    const chosenCol =
      collectors.find((c) => c.id === pendingCollectorId) ||
      (pendingRoleForBusinessChoice === 'collector_2' ? collectors[1] : collectors[0]);
    const roleLabel =
      pendingRoleForBusinessChoice === 'admin'
        ? 'Admin (প্রধান অ্যাডমিন)'
        : chosenCol
        ? `${chosenCol.name} (${chosenCol.id})`
        : 'Bill Collector';

    return (
      <div className="min-h-screen bg-gradient-to-br from-[#061d4a] via-[#0b3b8c] to-[#0284c7] flex items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-blue-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          <div className="bg-gradient-to-r from-[#082d6f] to-[#1354b8] px-5 sm:px-6 py-4 sm:py-5 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img src="/pwa-192x192.png" alt="SCN" className="w-10 h-10 rounded-xl border border-white/20 shrink-0" />
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-black truncate">কোন হিসাব-এ কাজ করতে চান?</h1>
                <p className="text-xs text-sky-200 truncate">ইউজার: {roleLabel}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancelBusinessSelection}
              className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>লগআউট</span>
            </button>
          </div>

          <div className="p-4 sm:p-8 space-y-5">
            <p className="text-center text-xs sm:text-sm font-semibold text-slate-600">
              WiFi (ইন্টারনেট) ও Dish (কেবল টিভি)-এর হিসাব সম্পূর্ণ আলাদা। নিচের যেকোনো একটি নির্বাচন করুন:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* WiFi Option */}
              <button
                type="button"
                onClick={() => onSelectBusinessAfterLogin('wifi')}
                className="group text-left p-5 sm:p-6 rounded-2xl bg-[#f8fbff] border border-blue-200 hover:border-blue-600 hover:shadow-lg transition cursor-pointer flex flex-col justify-between gap-4 min-h-[160px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-[#0b3b8c] text-white flex items-center justify-center shadow-sm">
                    <Wifi className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-black text-[#0b3b8c] tabular-nums">
                    {wifiClients.length} জন গ্রাহক
                  </span>
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-[#092b6b] group-hover:text-blue-700">
                    WiFi / ইন্টারনেট ব্যবসা
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    ব্রডব্যান্ড ও ফাইবার ইন্টারনেট গ্রাহক, PPPoE, রাউটার অ্যাক্সেস ও মাসিক বিল।
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-blue-100 text-xs font-extrabold text-[#1d4ed8]">
                  <span>WiFi হিসাবে প্রবেশ করুন</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                </div>
              </button>

              {/* Dish Option */}
              <button
                type="button"
                onClick={() => onSelectBusinessAfterLogin('dish')}
                className="group text-left p-5 sm:p-6 rounded-2xl bg-purple-50/50 border border-purple-200 hover:border-purple-600 hover:shadow-lg transition cursor-pointer flex flex-col justify-between gap-4 min-h-[160px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-purple-700 text-white flex items-center justify-center shadow-sm">
                    <Tv className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-black text-purple-900 tabular-nums">
                    {dishClients.length} জন গ্রাহক
                  </span>
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-purple-950 group-hover:text-purple-700">
                    Dish / কেবল টিভি লাইন
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    ডিশ কেবল টিভি গ্রাহক, সেট-টপ বক্স / লাইন নং ও মাসিক ডিশ বিল হিসাব।
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-purple-100 text-xs font-extrabold text-purple-700">
                  <span>Dish হিসাবে প্রবেশ করুন</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const activePortal = clientOnlyMode ? 'client' : selectedPortal;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const pw = passwordInput.trim();

    if (!clientOnlyMode && activePortal === 'admin') {
      if (pw !== passwords.admin) {
        setErrorMsg('ভুল অ্যাডমিন পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিন।');
        return;
      }
      onLoginSuccess('admin');
      return;
    }

    if (!clientOnlyMode && activePortal === 'collector') {
      const col = activeCollectorChoice;
      if (!col) {
        setErrorMsg('কোনো কালেক্টর পাওয়া যায়নি!');
        return;
      }
      const allowedPins = [col.pin];
      if (col.id === 'C1' && passwords.collector_1) allowedPins.push(passwords.collector_1);
      if (col.id === 'C2' && passwords.collector_2) allowedPins.push(passwords.collector_2);
      if (!allowedPins.includes(pw)) {
        setErrorMsg(`ভুল পিন/পাসওয়ার্ড (${col.name})!`);
        return;
      }
      const colRole: UserRole =
        col.id === 'C1' ? 'collector_1' : col.id === 'C2' ? 'collector_2' : 'collector';
      onLoginSuccess(colRole, { collectorId: col.id });
      return;
    }

    if (!clientOnlyMode && activePortal === 'technician') {
      if (pw !== passwords.technician) {
        setErrorMsg('ভুল টেকনিশিয়ান পাসওয়ার্ড!');
        return;
      }
      onLoginSuccess('technician');
      return;
    }

    if (activePortal === 'client') {
      const q = clientIdentifier.trim().toLowerCase();
      if (!q) {
        setErrorMsg('আপনার ক্লায়েন্ট আইডি, PPPoE / বক্স নং বা মোবাইল নম্বর লিখুন।');
        return;
      }

      const pool: { client: Client; line: BusinessLine }[] =
        clientBusinessChoice === 'wifi'
          ? wifiClients.map((c) => ({ client: c, line: 'wifi' }))
          : clientBusinessChoice === 'dish'
          ? dishClients.map((c) => ({ client: c, line: 'dish' }))
          : [
              ...wifiClients.map((c) => ({ client: c, line: 'wifi' as BusinessLine })),
              ...dishClients.map((c) => ({ client: c, line: 'dish' as BusinessLine })),
            ];

      const cleanQ = q.replace(/[^0-9]/g, '');
      const matched = pool.find(({ client }) => {
        const cleanMobile = (client.mobile || '').replace(/[^0-9]/g, '');
        return (
          client.id.toLowerCase() === q ||
          client.pppoeUsername.toLowerCase() === q ||
          client.ipAddress.toLowerCase() === q ||
          (cleanQ.length >= 6 && cleanMobile.length >= 6 && cleanMobile.includes(cleanQ))
        );
      });

      if (!matched) {
        setErrorMsg('এই আইডি বা মোবাইল নম্বরে কোনো গ্রাহক খুঁজে পাওয়া যায়নি!');
        return;
      }

      const clientAllowedPasswords = [
        matched.client.portalPassword,
        passwords.clientDefault,
        matched.client.mobile.replace(/[^0-9]/g, ''),
      ].filter(Boolean);

      if (!clientAllowedPasswords.includes(pw)) {
        setErrorMsg('ভুল ক্লায়েন্ট পাসওয়ার্ড! সঠিক পাসওয়ার্ড অথবা আপনার নিবন্ধিত মোবাইল নম্বর দিন।');
        return;
      }

      onLoginSuccess('client', { client: matched.client, businessLine: matched.line });
    }
  };

  const portalCards: {
    id: 'admin' | 'collector' | 'technician' | 'client';
    title: string;
    sub: string;
    icon: React.ReactNode;
    activeClass: string;
  }[] = [
    {
      id: 'admin',
      title: 'Admin',
      sub: 'অ্যাডমিন প্যানেল',
      icon: <ShieldCheck className="w-5 h-5" />,
      activeClass: 'bg-[#0b3b8c] text-white border-[#0b3b8c]',
    },
    {
      id: 'collector',
      title: 'Collector',
      sub: 'বিল কালেক্টর',
      icon: <Wallet className="w-5 h-5" />,
      activeClass: 'bg-emerald-600 text-white border-emerald-600',
    },
    {
      id: 'technician',
      title: 'Technician',
      sub: 'অভিযোগ ও সার্ভিস',
      icon: <Wrench className="w-5 h-5" />,
      activeClass: 'bg-amber-600 text-white border-amber-600',
    },
    {
      id: 'client',
      title: 'Client',
      sub: 'গ্রাহক পোর্টাল',
      icon: <UserCheck className="w-5 h-5" />,
      activeClass: 'bg-purple-700 text-white border-purple-700',
    },
  ];

  // ============== DEDICATED STANDALONE CLIENT ANDROID APP LOGIN ==============
  if (clientOnlyMode) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#2e1065] via-[#4c1d95] to-[#6d28d9] flex flex-col items-center justify-center p-3 sm:p-5">
        <div className="w-full max-w-md space-y-3">
          <div className="bg-white rounded-3xl shadow-2xl border border-purple-200 overflow-hidden">
            <div className="bg-gradient-to-r from-[#3b0764] via-[#5b21b6] to-[#6d28d9] px-5 py-5 text-white flex flex-col items-center text-center">
              <img
                src="/client-pwa-192x192.png"
                alt="SCN Client"
                className="w-16 h-16 rounded-2xl border-2 border-white/25 shadow-lg mb-2.5"
              />
              <h1 className="text-lg sm:text-xl font-black tracking-tight">SCN Client App</h1>
              <p className="text-xs text-purple-100 mt-0.5 font-medium">
                Shilok Cable Network • গ্রাহক সেলফ-সার্ভিস অ্যাপ
              </p>
              <p className="text-[11px] text-amber-300 mt-1 font-bold">
                মাসিক বিল, ডিজিটাল রশিদ, রাউটার ও টেকনিশিয়ান সাপোর্ট
              </p>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              <NoticeBanner notices={notices} viewer="client" compact />

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5 bg-[#faf5ff] p-4 rounded-2xl border border-purple-200">
                <div>
                  <label className="block text-xs font-bold text-[#3b0764] mb-1.5">সংযোগের ধরন</label>
                  <div className="grid grid-cols-3 gap-2 text-xs font-bold">
                    {(['auto', 'wifi', 'dish'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setClientBusinessChoice(opt)}
                        className={`min-h-[44px] py-2 px-2 rounded-xl border cursor-pointer transition ${
                          clientBusinessChoice === opt
                            ? opt === 'wifi'
                              ? 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                              : 'bg-purple-700 text-white border-purple-700'
                            : 'bg-white text-slate-600 border-purple-200'
                        }`}
                      >
                        {opt === 'auto' ? 'Auto (সব)' : opt === 'wifi' ? 'WiFi' : 'Dish'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#3b0764] mb-1.5">
                    গ্রাহক আইডি / IP / PPPoE / মোবাইল
                  </label>
                  <input
                    type="text"
                    value={clientIdentifier}
                    onChange={(e) => setClientIdentifier(e.target.value)}
                    placeholder="আপনার IP, PPPoE অথবা Client ID লিখুন"
                    className="w-full min-h-[46px] bg-white border border-purple-200 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:outline-none focus:border-purple-600"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#3b0764] mb-1.5">
                    গ্রাহক পাসওয়ার্ড (অথবা মোবাইল নম্বর)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="পাসওয়ার্ড লিখুন..."
                      className="w-full min-h-[46px] bg-white border border-purple-200 rounded-xl pl-10 pr-12 py-2.5 text-base sm:text-sm text-slate-900 focus:outline-none focus:border-purple-600"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[48px] flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-[#4c1d95] to-[#7c3aed] hover:brightness-110 active:scale-[0.99] text-white font-black text-sm shadow-lg transition cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>আমার অ্যাকাউন্টে প্রবেশ করুন</span>
                </button>
              </form>

              <p className="text-center text-[11px] font-medium text-slate-500">
                আপনার নির্ধারিত পাসওয়ার্ড অথবা নিবন্ধিত মোবাইল নম্বর দিয়ে লগইন করুন।
              </p>
            </div>
          </div>

          <PWAInstallButton variant="banner" appMode="client" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#04183f] via-[#0b3b8c] to-[#0284c7] flex flex-col items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-xl space-y-3">
        <div className="bg-white rounded-3xl shadow-2xl border border-blue-200 overflow-hidden">
          {/* Top Brand Banner */}
          <div className="bg-gradient-to-r from-[#082d6f] via-[#1353bc] to-[#06245c] px-5 py-4 sm:py-5 text-white flex flex-col items-center text-center">
            <div className="sm:hidden flex items-center gap-3">
              <img src="/pwa-192x192.png" alt="SCN" className="w-11 h-11 rounded-2xl border border-white/25 shadow" />
              <div className="text-left">
                <div className="font-black text-base leading-tight">Shilok Cable Network</div>
                <div className="text-[11px] text-amber-300 font-semibold">সবার জন্য ইন্টারনেট</div>
              </div>
            </div>
            <div className="hidden sm:block">
              <SCNLogo variant="banner" size="md" showTagline={true} />
            </div>
            <p className="text-[11px] sm:text-xs text-sky-200 mt-2 font-medium">
              WiFi ও Dish বিলিং • কালেক্টর • টেকনিশিয়ান ও অ্যাডমিন প্যানেল
            </p>
          </div>

          <div className="p-4 sm:p-6 space-y-4">
            {/* Main Portal Notice Board */}
            <NoticeBanner notices={notices} viewer="login" compact />

            {/* 4 Portal Login Option Tabs */}
            <div>
              <span className="block text-xs font-extrabold text-[#092b6b] mb-2 text-center">
                আপনার পোর্টাল নির্বাচন করুন
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {portalCards.map((p) => {
                  const active = selectedPortal === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedPortal(p.id);
                        setErrorMsg('');
                        setPasswordInput('');
                      }}
                      className={`min-h-[68px] p-2.5 rounded-2xl border text-center transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
                        active
                          ? `${p.activeClass} shadow-md`
                          : 'bg-[#f8fbff] text-slate-700 border-slate-200 hover:border-blue-300'
                      }`}
                    >
                      <div className={active ? 'text-white' : 'text-[#0b3b8c]'}>{p.icon}</div>
                      <div className="text-xs font-black leading-tight">{p.title}</div>
                      <div className={`text-[10px] leading-tight ${active ? 'text-white/90' : 'text-slate-500'}`}>
                        {p.sub}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedPortal === 'client' && (
              <div className="p-3 rounded-2xl bg-purple-50 border border-purple-200 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-extrabold text-purple-950">গ্রাহকদের আলাদা Android App রয়েছে</div>
                  <div className="text-[11px] text-purple-700 truncate">শুধুমাত্র গ্রাহকদের জন্য পৃথক পোর্টাল ও অ্যাপ</div>
                </div>
                <a
                  href="/client/"
                  className="shrink-0 px-3 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-[11px]"
                >
                  Client App খুলুন
                </a>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5 bg-[#f8fbff] p-4 sm:p-5 rounded-2xl border border-slate-200">
              {selectedPortal === 'collector' && (
                <div>
                  <label className="block text-xs font-bold text-[#092b6b] mb-1.5">কালেক্টর নির্বাচন করুন</label>
                  <div className="grid grid-cols-2 gap-2">
                    {collectors.map((col) => {
                      const isChosen = activeCollectorChoice?.id === col.id;
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => setCollectorChoice(col.id)}
                          className={`min-h-[48px] p-2.5 rounded-xl border text-left transition cursor-pointer ${
                            isChosen
                              ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-sm'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
                          }`}
                        >
                          <div className="text-xs font-extrabold truncate">{col.name}</div>
                          <div className={`text-[10px] font-mono truncate ${isChosen ? 'text-emerald-100' : 'text-slate-500'}`}>
                            {col.id} · {col.phone}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedPortal === 'client' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-[#092b6b] mb-1.5">সংযোগের ধরন</label>
                    <div className="grid grid-cols-3 gap-2 text-xs font-bold">
                      {(['auto', 'wifi', 'dish'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setClientBusinessChoice(opt)}
                          className={`min-h-[44px] py-2 px-2 rounded-xl border cursor-pointer transition ${
                            clientBusinessChoice === opt
                              ? opt === 'dish'
                                ? 'bg-purple-600 text-white border-purple-600'
                                : 'bg-[#0b3b8c] text-white border-[#0b3b8c]'
                              : 'bg-white text-slate-600 border-slate-200'
                          }`}
                        >
                          {opt === 'auto' ? 'Auto (সব)' : opt === 'wifi' ? 'WiFi' : 'Dish'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#092b6b] mb-1.5">
                      ক্লায়েন্ট আইডি / IP / PPPoE / মোবাইল
                    </label>
                    <input
                      type="text"
                      value={clientIdentifier}
                      onChange={(e) => setClientIdentifier(e.target.value)}
                      placeholder="আপনার IP, PPPoE অথবা Client ID লিখুন"
                      className="w-full min-h-[46px] bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                      required
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-[#092b6b] mb-1.5">
                  {selectedPortal === 'admin' && 'Admin পাসওয়ার্ড'}
                  {selectedPortal === 'collector' && `${activeCollectorChoice?.name || 'Collector'} পাসওয়ার্ড / PIN`}
                  {selectedPortal === 'technician' && 'Technician পাসওয়ার্ড'}
                  {selectedPortal === 'client' && 'Client পাসওয়ার্ড'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="পাসওয়ার্ড লিখুন..."
                    className="w-full min-h-[46px] bg-white border border-slate-300 rounded-xl pl-10 pr-12 py-2.5 text-base sm:text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-[#0b3b8c] to-[#1d6ef2] hover:brightness-110 active:scale-[0.99] text-white font-black text-sm shadow-lg transition cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>পোর্টালে প্রবেশ করুন</span>
              </button>
            </form>
          </div>
        </div>

        {/* Android PWA Install Banner */}
        <PWAInstallButton variant="banner" appMode="manager" />
      </div>
    </div>
  );
};
