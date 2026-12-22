import React, { useEffect, useMemo, useState } from 'react';
import {
  BusinessLine,
  Client,
  PortalNotice,
  WebsitePackageItem,
  WebsitePosterItem,
  WebsiteSettings,
} from '../types/isp';
import {
  DEFAULT_FACEBOOK_URL,
  DEFAULT_WEBSITE_PACKAGES,
  DEFAULT_WEBSITE_SETTINGS,
  getClientTotalDue,
  getClientDiscountAmount,
  sanitizeWebsiteUrl,
} from '../utils/storage';
import { formatBdWhatsAppNumber } from '../utils/receiptImage';
import { NoticeBanner } from './NoticeBanner';
import { PWAInstallButton } from './PWAInstallButton';
import heroFiberImg from '../assets/images/scn_hero_fiber_1797856350389.jpg';
import offerRouterImg from '../assets/images/scn_offer_router_1797856352180.jpg';
import ftpEntertainmentImg from '../assets/images/scn_ftp_entertainment_1797856352924.jpg';
import fiberNetworkImg from '../assets/images/scn_fiber_network_1797856350405.jpg';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Facebook,
  Film,
  LogIn,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Tv,
  Wifi,
  X,
  AlertCircle,
} from 'lucide-react';
import { renderFacebookPromoCard } from '../utils/facebookPromoCards';

type PackageItem = WebsitePackageItem;

interface IspWebsiteHomeProps {
  wifiClients: Client[];
  dishClients: Client[];
  wifiAreas: string[];
  dishAreas: string[];
  currentMonthWifi: string;
  currentMonthDish: string;
  businessNumber: string;
  websiteSettings?: WebsiteSettings;
  notices?: PortalNotice[];
  onOpenPortalLogin: (initialPortal?: 'admin' | 'collector' | 'technician' | 'client') => void;
  onSubmitOnlinePayment?: (payload: {
    businessLine: BusinessLine;
    client: Client;
    month: string;
    amount: number;
    method: 'bKash' | 'Nagad' | 'Rocket' | 'Bank';
    transactionId: string;
    senderNumber: string;
    notes?: string;
  }) => { success: boolean; message: string };
}

export const IspWebsiteHome: React.FC<IspWebsiteHomeProps> = ({
  wifiClients,
  dishClients,
  wifiAreas,
  dishAreas,
  currentMonthWifi,
  currentMonthDish,
  businessNumber,
  websiteSettings,
  notices = [],
  onOpenPortalLogin,
  onSubmitOnlinePayment,
}) => {
  const settings: WebsiteSettings = useMemo(() => {
    const src = websiteSettings && typeof websiteSettings === 'object' ? websiteSettings : DEFAULT_WEBSITE_SETTINGS;
    return {
      ...DEFAULT_WEBSITE_SETTINGS,
      ...src,
      facebookUrl: sanitizeWebsiteUrl(src.facebookUrl, DEFAULT_FACEBOOK_URL),
      ftpMovieUrl: sanitizeWebsiteUrl(src.ftpMovieUrl, DEFAULT_WEBSITE_SETTINGS.ftpMovieUrl),
      ftpTvPortalUrl: sanitizeWebsiteUrl(src.ftpTvPortalUrl, DEFAULT_WEBSITE_SETTINGS.ftpTvPortalUrl),
      ftpTvApkUrl: sanitizeWebsiteUrl(src.ftpTvApkUrl, DEFAULT_WEBSITE_SETTINGS.ftpTvApkUrl),
      packages: Array.isArray(src.packages) && src.packages.length > 0 ? src.packages : DEFAULT_WEBSITE_PACKAGES,
    };
  }, [websiteSettings]);

  const allPackages = settings.packages;
  const maxConfiguredFee = useMemo(
    () => Math.max(1200, ...allPackages.map((p) => Number(p.fee) || 0)),
    [allPackages]
  );

  const cleanHotline = (settings.hotlineNumber || businessNumber || '01815528967').trim();
  const cleanPaymentNumber = (settings.paymentNumber || cleanHotline).trim();
  const waDigits = formatBdWhatsAppNumber(cleanHotline);

  // Mobile nav menu toggle
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Image fallback trackers (Zero-Broken-Image Policy)
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const markImageBroken = (key: string) =>
    setBrokenImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

  // Package filter state
  const [pkgCategory, setPkgCategory] = useState<'all' | 'home' | 'heavy' | 'dish'>('all');
  const [maxPrice, setMaxPrice] = useState<number>(1200);

  // Coverage checker state
  const [coverageQuery, setCoverageQuery] = useState('');

  // Quick Bill Payment lookup & submit state
  const [payLine, setPayLine] = useState<BusinessLine>('wifi');
  const [payIdentifier, setPayIdentifier] = useState('');
  const [lookedUpClient, setLookedUpClient] = useState<Client | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [payMethod, setPayMethod] = useState<'bKash' | 'Nagad' | 'Rocket' | 'Bank'>('bKash');
  const [payAmount, setPayAmount] = useState('');
  const [paySender, setPaySender] = useState('');
  const [payTrxId, setPayTrxId] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payFeedback, setPayFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // New Connection application form state
  const [connName, setConnName] = useState('');
  const [connMobile, setConnMobile] = useState('');
  const [connArea, setConnArea] = useState('');
  const [connPackage, setConnPackage] = useState('50 Mbps (৳700/মাস)');
  const [connAddress, setConnAddress] = useState('');
  const [connError, setConnError] = useState('');
  const [connSubmitted, setConnSubmitted] = useState<{
    summary: string;
    waHref: string;
  } | null>(null);

  // Live Poster Gallery state (uploaded posters + built-in fallback cards)
  const uploadedActivePosters = useMemo(
    () => (settings.galleryPosters || []).filter((p) => p.isActive !== false && p.imageUrl),
    [settings.galleryPosters]
  );
  const [builtInPosters, setBuiltInPosters] = useState<WebsitePosterItem[]>([]);
  const [lightboxPoster, setLightboxPoster] = useState<WebsitePosterItem | null>(null);

  useEffect(() => {
    if (uploadedActivePosters.length > 0) return;
    let cancelled = false;
    const areaNames = mergedAreas.map((a) => a.name);
    Promise.all([
      renderFacebookPromoCard({
        cardId: 'packages',
        ratio: 'square',
        settings,
        hotlineNumber: cleanHotline,
        paymentNumber: cleanPaymentNumber,
        areas: areaNames,
        activeClientCount: totalActiveCount,
      }).then((res) => ({
        id: 'builtin-packages',
        title: 'WiFi ও Dish প্যাকেজসমূহ',
        caption: 'আমাদের সকল স্পিড ও মাসিক ফির তালিকা',
        imageUrl: res.dataUrl,
        isActive: true,
        createdAt: '',
      })),
      renderFacebookPromoCard({
        cardId: 'offer',
        ratio: 'square',
        settings,
        hotlineNumber: cleanHotline,
        paymentNumber: cleanPaymentNumber,
        areas: areaNames,
        activeClientCount: totalActiveCount,
      }).then((res) => ({
        id: 'builtin-offer',
        title: settings.offerTitle || 'বিশেষ অফার',
        caption: settings.offerMeta1 || 'সীমিত সময়ের অফার',
        imageUrl: res.dataUrl,
        isActive: true,
        createdAt: '',
      })),
      renderFacebookPromoCard({
        cardId: 'payment',
        ratio: 'square',
        settings,
        hotlineNumber: cleanHotline,
        paymentNumber: cleanPaymentNumber,
        areas: areaNames,
        activeClientCount: totalActiveCount,
      }).then((res) => ({
        id: 'builtin-payment',
        title: 'ঘরে বসেই অনলাইন বিল পেমেন্ট',
        caption: `bKash / Nagad / Rocket: ${cleanPaymentNumber}`,
        imageUrl: res.dataUrl,
        isActive: true,
        createdAt: '',
      })),
    ])
      .then((cards) => {
        if (!cancelled) setBuiltInPosters(cards);
      })
      .catch(() => {
        // leave empty silently on canvas error
      });
    return () => {
      cancelled = true;
    };
  }, [
    uploadedActivePosters.length,
    settings,
    cleanHotline,
    cleanPaymentNumber,
  ]);

  useEffect(() => {
    if (!lightboxPoster) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPoster(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxPoster]);

  const displayedPosters =
    uploadedActivePosters.length > 0 ? uploadedActivePosters : builtInPosters;

  const handleDownloadPoster = (poster: WebsitePosterItem) => {
    const a = document.createElement('a');
    a.href = poster.imageUrl;
    a.download = `SCN_${poster.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'poster'}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSharePoster = async (poster: WebsitePosterItem) => {
    const shareText = `${poster.title}${poster.caption ? ` — ${poster.caption}` : ''}\n${settings.companyName} | Hotline: ${cleanHotline}\n${window.location.origin}`;
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    try {
      if (nav.share) {
        const res = await fetch(poster.imageUrl);
        const blob = await res.blob();
        const file = new File([blob], 'scn-poster.jpg', { type: blob.type || 'image/jpeg' });
        if (!nav.canShare || nav.canShare({ files: [file] })) {
          await nav.share({ files: [file], title: poster.title, text: shareText });
          return;
        }
        await nav.share({ title: poster.title, text: shareText, url: window.location.origin });
        return;
      }
    } catch {
      return;
    }
    handleCopy(shareText, `poster-${poster.id}`);
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  // Real area directory merged from live WiFi & Dish client databases
  const mergedAreas = useMemo(() => {
    const normalize = (s: string) => s.trim().replace(/\s+/g, ' ');
    const areaMap = new Map<string, { name: string; hasWifi: boolean; hasDish: boolean }>();

    const register = (raw: string, line: BusinessLine) => {
      const clean = normalize(raw);
      if (!clean || clean.length < 2) return;
      const key = clean.toLowerCase();
      const prev = areaMap.get(key) || { name: clean, hasWifi: false, hasDish: false };
      if (line === 'wifi') prev.hasWifi = true;
      else prev.hasDish = true;
      areaMap.set(key, prev);
    };

    wifiAreas.forEach((a) => register(a, 'wifi'));
    wifiClients.forEach((c) => register(c.area || '', 'wifi'));
    dishAreas.forEach((a) => register(a, 'dish'));
    dishClients.forEach((c) => register(c.area || '', 'dish'));

    if (areaMap.size === 0) {
      ['শিলক বাজার', 'মিনাগাজীর টিলা', 'কোদালা চা বাগান', '১নং পাহাড়', 'বড়ুয়া পাড়া', 'পাকিয়ার টিলা', 'নটুয়ার টিলা', 'হিন্দু পাড়া', 'নাথ পাড়া'].forEach(
        (fallback) => register(fallback, 'wifi')
      );
    }

    return Array.from(areaMap.values()).sort((a, b) => {
      const aScore = (a.hasWifi ? 2 : 0) + (a.hasDish ? 1 : 0);
      const bScore = (b.hasWifi ? 2 : 0) + (b.hasDish ? 1 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return a.name.localeCompare(b.name, 'bn');
    });
  }, [wifiAreas, dishAreas, wifiClients, dishClients]);

  const filteredAreas = useMemo(() => {
    const q = coverageQuery.trim().toLowerCase();
    if (!q) return mergedAreas;
    return mergedAreas.filter((a) => a.name.toLowerCase().includes(q));
  }, [mergedAreas, coverageQuery]);

  const filteredPackages = useMemo(() => {
    return allPackages.filter((pkg) => {
      if (pkgCategory !== 'all' && pkg.category !== pkgCategory) return false;
      if (maxPrice < maxConfiguredFee && pkg.fee > maxPrice) return false;
      return true;
    });
  }, [allPackages, pkgCategory, maxPrice, maxConfiguredFee]);

  const activeWifiCount = useMemo(
    () => wifiClients.filter((c) => c.status === 'active').length,
    [wifiClients]
  );
  const activeDishCount = useMemo(
    () => dishClients.filter((c) => c.status === 'active').length,
    [dishClients]
  );
  const totalActiveCount = activeWifiCount + activeDishCount;

  const activeMonthForPay = payLine === 'wifi' ? currentMonthWifi : currentMonthDish;
  const lookedUpDue = lookedUpClient
    ? getClientTotalDue(lookedUpClient, activeMonthForPay)
    : 0;
  const lookedUpMonthlyNet = lookedUpClient
    ? Math.max(0, (lookedUpClient.monthlyFee || 0) - getClientDiscountAmount(lookedUpClient))
    : 0;

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleChoosePackage = (pkg: PackageItem) => {
    const label = pkg.line === 'dish' ? `${pkg.name}` : `${pkg.speedLabel} (৳${pkg.fee}/মাস)`;
    setConnPackage(label);
    setConnSubmitted(null);
    scrollToSection('connect');
  };

  const handleSelectCoverageArea = (areaName: string) => {
    setConnArea(areaName);
    setConnSubmitted(null);
    scrollToSection('connect');
  };

  const handleLookupBill = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setPayFeedback(null);
    setLookedUpClient(null);

    const q = payIdentifier.trim().toLowerCase();
    if (!q) {
      setLookupError('আপনার Client ID, PPPoE ইউজার বা মোবাইল নম্বর লিখুন।');
      return;
    }

    const pool = payLine === 'wifi' ? wifiClients : dishClients;
    const digits = q.replace(/[^0-9]/g, '');
    const match = pool.find((c) => {
      const mobileDigits = (c.mobile || '').replace(/[^0-9]/g, '');
      return (
        c.id.toLowerCase() === q ||
        c.pppoeUsername.toLowerCase() === q ||
        c.ipAddress.toLowerCase() === q ||
        (digits.length >= 6 && mobileDigits.length >= 6 && mobileDigits.includes(digits))
      );
    });

    if (!match) {
      setLookupError(
        `এই তথ্যে কোনো ${payLine === 'wifi' ? 'WiFi' : 'Dish'} গ্রাহক পাওয়া যায়নি। আইডি বা মোবাইল নম্বর পুনরায় যাচাই করুন।`
      );
      return;
    }

    setLookedUpClient(match);
    const dueNow = getClientTotalDue(match, activeMonthForPay);
    const netFee = Math.max(0, (match.monthlyFee || 0) - getClientDiscountAmount(match));
    setPayAmount(String(dueNow > 0 ? dueNow : netFee));
    setPaySender(
      match.mobile && match.mobile !== '-' ? match.mobile.replace(/[^0-9]/g, '').slice(0, 11) : ''
    );
  };

  const handlePublicPaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookedUpClient || !onSubmitOnlinePayment) return;
    setPayFeedback(null);

    const amt = Math.round(Number(payAmount) || 0);
    if (amt <= 0) {
      setPayFeedback({ ok: false, text: 'সঠিক টাকার পরিমাণ লিখুন।' });
      return;
    }
    const cleanSender = paySender.replace(/[^0-9]/g, '');
    if (cleanSender.length < 10) {
      setPayFeedback({ ok: false, text: 'সঠিক সেন্ডার মোবাইল নম্বর দিন (১১ ডিজিট)।' });
      return;
    }
    if (!payTrxId.trim()) {
      setPayFeedback({ ok: false, text: 'পেমেন্টের Transaction ID (TrxID) লিখুন।' });
      return;
    }

    const res = onSubmitOnlinePayment({
      businessLine: payLine,
      client: lookedUpClient,
      month: activeMonthForPay,
      amount: amt,
      method: payMethod,
      transactionId: payTrxId.trim(),
      senderNumber: cleanSender,
      notes: payNotes.trim() || 'ওয়েবসাইট কুইক পেমেন্ট',
    });

    setPayFeedback({ ok: res.success, text: res.message });
    if (res.success) {
      setPayTrxId('');
      setPayNotes('');
    }
  };

  const handleNewConnectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setConnError('');
    setConnSubmitted(null);

    const cleanName = connName.trim();
    const cleanPhone = connMobile.replace(/[^0-9]/g, '');
    const cleanArea = connArea.trim();
    const cleanAddress = connAddress.trim();

    if (cleanName.length < 2) {
      setConnError('অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।');
      return;
    }
    if (cleanPhone.length < 10 || cleanPhone.length > 13) {
      setConnError('সঠিক মোবাইল নম্বর দিন (যেমন: 01815528967)।');
      return;
    }
    if (!cleanArea) {
      setConnError('আপনার এলাকা নির্বাচন করুন বা লিখুন।');
      return;
    }

    const lines = [
      `নতুন সংযোগের আবেদন — Shilok Cable Network`,
      `নাম: ${cleanName}`,
      `মোবাইল: ${cleanPhone}`,
      `পছন্দের প্যাকেজ: ${connPackage}`,
      `এলাকা: ${cleanArea}`,
      ...(cleanAddress ? [`ঠিকানা/পাড়া: ${cleanAddress}`] : []),
    ];
    const summary = lines.join('\n');
    const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(summary)}`;
    setConnSubmitted({ summary, waHref });
  };

  const navItems: { id: string; label: string }[] = [
    { id: 'packages', label: 'প্যাকেজ' },
    { id: 'offers', label: 'অফার' },
    { id: 'pay-bill', label: 'বিল পেমেন্ট' },
    { id: 'coverage', label: 'কভারেজ' },
    { id: 'connect', label: 'যোগাযোগ' },
  ];

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 font-sans">
      {/* Top Navigation Bar — strict 3-zone single-line contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Animated SCN Logo + Single-line brand wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
          >
            <span className="relative flex items-center justify-center w-11 h-9 rounded-xl bg-white shadow-sm px-1 border border-blue-200 scn-logo-sheen scn-logo-float shrink-0">
              <svg viewBox="0 0 120 75" className="w-full h-full" fill="none" aria-hidden="true">
                <path d="M12 42 C25 14, 70 10, 90 16 C65 6, 18 12, 8 44 Z" fill="#ef4444" />
                <path d="M10 58 C35 72, 85 70, 108 52 C80 65, 35 66, 12 52 Z" fill="#0d47a1" />
                <text
                  x="16"
                  y="50"
                  fill="#092b6b"
                  fontWeight="900"
                  fontStyle="italic"
                  fontSize="32"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  letterSpacing="-1"
                >
                  SCN
                </text>
                <path
                  className="scn-arc-1"
                  d="M95 22 A14 14 0 0 1 109 36"
                  stroke="#ef4444"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <path
                  className="scn-arc-2"
                  d="M99 13 A24 24 0 0 1 118 33"
                  stroke="#ef4444"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="text-base sm:text-lg font-extrabold tracking-tight text-[#092b6b] group-hover:text-[#0b3b8c] transition-colors">
              {settings.companyName}
            </span>
          </a>

          {/* Zone 2: 5 concise single-line text navigation links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600"
          >
            {navItems.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(item.id);
                }}
                className="hover:text-[#0b3b8c] transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#0b3b8c]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenPortalLogin('client')}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>পোর্টাল লগইন</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="মেনু"
              className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-800 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {navItems.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(item.id);
                }}
                className="block py-2.5 px-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 rounded-lg"
              >
                {item.label}
              </a>
            ))}
            <a
              href={settings.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 py-2.5 px-2 text-sm font-semibold text-[#1877F2] hover:bg-blue-50 rounded-lg"
            >
              <Facebook className="w-4 h-4 shrink-0" />
              <span>Facebook পেজ</span>
              <ExternalLink className="w-3.5 h-3.5 ml-auto" />
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenPortalLogin('client');
              }}
              className="w-full mt-2 min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0b3b8c] text-white text-sm font-bold cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>পোর্টাল লগইন</span>
            </button>
          </div>
        )}
      </header>

      <main id="top">
        {/* Live Admin Notice (only displayed when an active notice exists) */}
        {notices.some((n) => n.isActive) && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
            <NoticeBanner notices={notices} viewer="login" compact />
          </div>
        )}

        {/* HERO SECTION — 2-column stretch split + full-width 4-column proof strip */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 lg:pt-14 pb-10 sm:pb-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              {/* Left Proposition */}
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                <p className="text-xs sm:text-sm font-semibold text-[#0b3b8c] tracking-wide">
                  {settings.heroEyebrow}
                </p>

                <h1
                  className="font-extrabold text-[#061d4a] tracking-tight leading-[1.16]"
                  style={{
                    fontSize: 'clamp(2.15rem, 4vw, 3.35rem)',
                    textWrap: 'balance',
                  }}
                >
                  {settings.heroTitle}
                </h1>

                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                  {settings.heroSubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => scrollToSection('connect')}
                    className="min-h-[48px] inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>নতুন সংযোগ নিন</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('pay-bill')}
                    className="min-h-[48px] inline-flex items-center gap-2 px-2 py-3 text-sm font-bold text-[#0b3b8c] hover:text-[#061d4a] transition-colors cursor-pointer whitespace-nowrap border-b border-transparent hover:border-[#0b3b8c]"
                  >
                    <span>অনলাইনে বিল পরিশোধ করুন</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                  <span>হটলাইন: <strong className="font-mono text-slate-800">{cleanHotline}</strong></span>
                  <span aria-hidden="true">·</span>
                  <span>{settings.officeAddress}</span>
                  <span aria-hidden="true">·</span>
                  <a
                    href={settings.facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#1877F2] hover:underline"
                  >
                    <Facebook className="w-3.5 h-3.5" />
                    <span>Facebook পেজ</span>
                  </a>
                  <span aria-hidden="true">·</span>
                  <a
                    href="/client/"
                    className="font-semibold text-[#0b3b8c] hover:underline"
                  >
                    Client Android App
                  </a>
                </div>
              </div>

              {/* Right Full-Height Visual Anchor */}
              <div className="lg:col-span-6 relative min-h-[260px] sm:min-h-[340px] lg:min-h-[420px] rounded-2xl overflow-hidden bg-slate-900">
                {!brokenImages.hero ? (
                  <img
                    src={heroFiberImg}
                    alt={`${settings.companyName} high-speed fiber internet workspace`}
                    referrerPolicy="no-referrer"
                    onError={() => markImageBroken('hero')}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#061d4a] to-[#0b3b8c] text-white p-8 text-center">
                    <Wifi className="w-14 h-14 text-amber-300 mb-3" />
                    <div className="text-xl font-bold">{settings.companyName}</div>
                    <div className="text-sm text-sky-100 mt-1">অপটিক্যাল ফাইবার ব্রডব্যান্ড</div>
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#061d4a]/80 via-[#061d4a]/30 to-transparent"
                />
                <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-2 text-white">
                  <div>
                    <div className="text-xs text-sky-100">{settings.heroBannerTag}</div>
                    <div className="text-base sm:text-lg font-bold">
                      {settings.heroBannerTitle}
                    </div>
                  </div>
                  <div className="text-xs font-mono font-bold text-amber-300 tabular-nums">
                    {settings.heroBannerPrice}
                  </div>
                </div>
              </div>
            </div>

            {/* Full-width 4-column quantitative proof strip */}
            <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#061d4a] tabular-nums">
                  {totalActiveCount > 0 ? `${totalActiveCount}+` : '900+'}
                </div>
                <div className="text-xs sm:text-sm text-slate-600 mt-1">
                  সক্রিয় WiFi ও Dish গ্রাহক
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#061d4a] tabular-nums">
                  {mergedAreas.length}+
                </div>
                <div className="text-xs sm:text-sm text-slate-600 mt-1">
                  শিলকের কভারেজ এলাকা ও পাড়া
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#061d4a] tabular-nums">
                  100 Mbps
                </div>
                <div className="text-xs sm:text-sm text-slate-600 mt-1">
                  সর্বোচ্চ ফাইবার স্পিড ও ফ্রি BDIX
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#061d4a] font-mono tabular-nums">
                  {cleanHotline}
                </div>
                <div className="text-xs sm:text-sm text-slate-600 mt-1">
                  সরাসরি সাপোর্ট ও নতুন সংযোগ হটলাইন
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 1: INTERACTIVE PACKAGE FINDER & PLANS */}
        <section id="packages" className="py-14 sm:py-20 bg-[#f8fafc] border-b border-slate-200 scroll-mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-semibold text-[#0b3b8c]">ইন্টারনেট ও ডিশ প্যাকেজ</p>
                <h2
                  className="text-2xl sm:text-4xl font-extrabold text-[#061d4a] tracking-tight"
                  style={{ textWrap: 'balance' }}
                >
                  আপনার প্রয়োজন অনুযায়ী সঠিক প্যাকেজ বেছে নিন
                </h2>
                <p className="text-sm sm:text-base text-slate-600">
                  সব ফাইবার প্যাকেজেই রয়েছে আনলিমিটেড ডেটা, BDIX ও FTP মুভি সার্ভার এবং স্থানীয় সাপোর্ট।
                </p>
              </div>

              {/* Interactive Filter Controls (functional buttons, clean segmented bar) */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'সব প্যাকেজ' },
                      { id: 'home', label: 'হোম WiFi' },
                      { id: 'heavy', label: 'হেভি ও গেমিং' },
                      { id: 'dish', label: 'ডিশ টিভি' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPkgCategory(tab.id)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        pkgCategory === tab.id
                          ? 'bg-white text-[#061d4a] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="সর্বোচ্চ বাজেট"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(Number(e.target.value))}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 cursor-pointer focus:outline-none focus:border-[#0b3b8c]"
                >
                  <option value={maxConfiguredFee}>সব বাজেট</option>
                  <option value={500}>৳৫০০ পর্যন্ত</option>
                  <option value={700}>৳৭০০ পর্যন্ত</option>
                  <option value={800}>৳৮০০ পর্যন্ত</option>
                  <option value={1000}>৳১০০০ পর্যন্ত</option>
                </select>
              </div>
            </div>

            {filteredPackages.length === 0 ? (
              <div className="p-8 rounded-xl bg-white border border-slate-200 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  এই ফিল্টারে কোনো প্যাকেজ পাওয়া যায়নি। বাজেট বাড়িয়ে বা অন্য ক্যাটাগরি বেছে দেখুন।
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPkgCategory('all');
                    setMaxPrice(1200);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0b3b8c] text-white text-xs font-bold cursor-pointer"
                >
                  সব প্যাকেজ দেখুন
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredPackages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className={`rounded-2xl p-6 flex flex-col justify-between transition-colors ${
                      pkg.featured
                        ? 'bg-[#061d4a] text-white border border-[#061d4a]'
                        : 'bg-white text-slate-900 border border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            pkg.featured ? 'text-amber-300' : 'text-[#0b3b8c]'
                          }`}
                        >
                          {pkg.line === 'dish' ? 'ডিজিটাল কেবল টিভি' : 'অপটিক্যাল ফাইবার ব্রডব্যান্ড'}
                          {pkg.offerNote ? ` · ${pkg.offerNote}` : ''}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-2xl font-extrabold tracking-tight tabular-nums">
                          {pkg.speedLabel}
                        </h3>
                        <p
                          className={`text-sm mt-1.5 leading-relaxed ${
                            pkg.featured ? 'text-sky-100' : 'text-slate-600'
                          }`}
                        >
                          {pkg.summary}
                        </p>
                      </div>

                      <div className="pt-2 pb-4 border-b border-current/15 flex items-baseline gap-1.5 tabular-nums">
                        <span className="text-3xl font-extrabold">৳{pkg.fee}</span>
                        <span
                          className={`text-xs font-medium ${
                            pkg.featured ? 'text-sky-200' : 'text-slate-500'
                          }`}
                        >
                          / মাস (ফিক্সড বিল)
                        </span>
                      </div>

                      <ul className="space-y-2.5 text-sm">
                        {pkg.highlights.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <Check
                              className={`w-4 h-4 shrink-0 mt-0.5 ${
                                pkg.featured ? 'text-amber-300' : 'text-emerald-600'
                              }`}
                            />
                            <span className={pkg.featured ? 'text-slate-100' : 'text-slate-700'}>
                              {feat}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleChoosePackage(pkg)}
                      className={`mt-6 w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                        pkg.featured
                          ? 'bg-amber-400 hover:bg-amber-300 text-[#061d4a]'
                          : 'bg-[#0b3b8c] hover:bg-[#082d6f] text-white'
                      }`}
                    >
                      <span>এই প্যাকেজটি নিন</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* SECTION 2: OFFERS & NETWORK SERVICES BENTO GRID */}
        <section id="offers" className="py-14 sm:py-20 bg-white border-b border-slate-200 scroll-mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#0b3b8c]">চলমান অফার ও সেবাসমূহ</p>
              <h2
                className="text-2xl sm:text-4xl font-extrabold text-[#061d4a] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                শুধু ইন্টারনেট নয়, সম্পূর্ণ বিনোদন ও সেবার নিশ্চয়তা
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Asymmetric Marquee Card: Offers & Router Support */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-[#f8fafc] overflow-hidden flex flex-col">
                <div className="h-60 sm:h-72 bg-slate-200 overflow-hidden">
                  {!brokenImages.router ? (
                    <img
                      src={offerRouterImg}
                      alt="Dual-band gigabit WiFi router offer"
                      referrerPolicy="no-referrer"
                      onError={() => markImageBroken('router')}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400">
                      <Wifi className="w-12 h-12" />
                    </div>
                  )}
                </div>
                <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-[#0b3b8c]">
                      {settings.offerEyebrow}
                    </p>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-[#061d4a]">
                      {settings.offerTitle}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                      {settings.offerDescription}
                    </p>
                  </div>
                  <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-700 border-t border-slate-200">
                    {settings.offerMeta1 && <span>{settings.offerMeta1}</span>}
                    {settings.offerMeta1 && settings.offerMeta2 && <span aria-hidden="true">·</span>}
                    {settings.offerMeta2 && <span>{settings.offerMeta2}</span>}
                    {(settings.offerMeta1 || settings.offerMeta2) && <span aria-hidden="true">·</span>}
                    <button
                      type="button"
                      onClick={() => scrollToSection('connect')}
                      className="text-[#0b3b8c] hover:underline cursor-pointer"
                    >
                      অফারের জন্য আবেদন করুন →
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column Card: FTP Movie & Live TV Server */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
                <div className="h-60 sm:h-72 bg-slate-900 overflow-hidden">
                  {!brokenImages.ftp ? (
                    <img
                      src={ftpEntertainmentImg}
                      alt="High-speed FTP movie and live TV streaming at home"
                      referrerPolicy="no-referrer"
                      onError={() => markImageBroken('ftp')}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#061d4a] text-sky-200">
                      <Film className="w-12 h-12" />
                    </div>
                  )}
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-[#0b3b8c]">
                      ০২. বিনোদন ও মিডিয়া সার্ভার
                    </p>
                    <h3 className="text-xl font-extrabold text-[#061d4a]">
                      বিনামূল্যে FTP মুভি ও লাইভ টিভি
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      আমাদের WiFi গ্রাহকরা কোনো অতিরিক্ত খরচ ছাড়াই হাই-স্পিড FTP মুভি সার্ভার ও Android Live TV অ্যাপ ব্যবহার করতে পারবেন।
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <a
                      href={settings.ftpMovieUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-xs font-bold"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>FTP মুভি সার্ভার</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href={settings.ftpTvPortalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold"
                    >
                      <Tv className="w-3.5 h-3.5" />
                      <span>CTGFun টিভি</span>
                    </a>
                    <a
                      href={settings.ftpTvApkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>LIVE.apk</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Lower Wide Strip: Fiber Infrastructure & Support */}
              <div className="lg:col-span-12 rounded-2xl border border-slate-200 bg-[#061d4a] text-white overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-5 min-h-[220px] bg-slate-900">
                  {!brokenImages.fiber ? (
                    <img
                      src={fiberNetworkImg}
                      alt="Optical fiber distribution network infrastructure"
                      referrerPolicy="no-referrer"
                      onError={() => markImageBroken('fiber')}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#082d6f]">
                      <ShieldCheck className="w-12 h-12 text-amber-300" />
                    </div>
                  )}
                </div>
                <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-center space-y-5">
                  <p className="text-xs font-semibold text-amber-300">
                    ০৩. ফাইবার অবকাঠামো ও সেলফ-কেয়ার
                  </p>
                  <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    নিজস্ব অপটিক্যাল ফাইবার নেটওয়ার্ক ও গ্রাহক সেলফ-কেয়ার অ্যাপ
                  </h3>
                  <p className="text-sm sm:text-base text-sky-100 leading-relaxed max-w-2xl">
                    প্রতিটি লাইন সরাসরি OLT ও অপটিক্যাল ফাইবারের মাধ্যমে সংযুক্ত। গ্রাহকরা নিজেই পোর্টালে লগইন করে বকেয়া বিল, পেমেন্ট রশিদ, অভিযোগ ট্র্যাকিং এবং রাউটার পাসওয়ার্ড পরিবর্তনের সুবিধা পাবেন।
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenPortalLogin('client')}
                      className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#061d4a] text-sm font-bold cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>গ্রাহক পোর্টালে লগইন</span>
                    </button>
                    <a
                      href="/client/"
                      className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-white/30 hover:bg-white/10 text-white text-sm font-bold"
                    >
                      <span>Android Client App খুলুন</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2B: LIVE OFFER POSTERS & PHOTO CARD GALLERY */}
        {displayedPosters.length > 0 && (
          <section id="gallery" className="py-14 sm:py-20 bg-white border-b border-slate-200 scroll-mt-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-2 max-w-2xl">
                  <p className="text-xs font-semibold text-[#0b3b8c]">অফার পোস্টার ও ফটো গ্যালারি</p>
                  <h2
                    className="text-2xl sm:text-4xl font-extrabold text-[#061d4a] tracking-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    আমাদের সাম্প্রতিক ফটো কার্ড ও অফারসমূহ
                  </h2>
                </div>
                <a
                  href={settings.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#1464cc] text-white text-xs sm:text-sm font-bold shrink-0 self-start sm:self-auto"
                >
                  <Facebook className="w-4 h-4" />
                  <span>Facebook পেজে ফলো করুন</span>
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {displayedPosters.map((poster) => (
                  <article
                    key={poster.id}
                    className="rounded-2xl border border-slate-200 bg-[#f8fafc] overflow-hidden flex flex-col group hover:border-blue-300 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxPoster(poster)}
                      className="block w-full aspect-square bg-slate-900 overflow-hidden cursor-pointer text-left"
                    >
                      <img
                        src={poster.imageUrl}
                        alt={poster.title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    </button>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <h3 className="text-sm sm:text-base font-extrabold text-[#061d4a] line-clamp-1">
                          {poster.title}
                        </h3>
                        {poster.caption && (
                          <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                            {poster.caption}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                        <button
                          type="button"
                          onClick={() => handleSharePoster(poster)}
                          className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-xs font-bold cursor-pointer"
                        >
                          {copiedKey === `poster-${poster.id}` ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                              <span>কপি হয়েছে</span>
                            </>
                          ) : (
                            <>
                              <Share2 className="w-3.5 h-3.5" />
                              <span>শেয়ার</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPoster(poster)}
                          className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>ডাউনলোড</span>
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* SECTION 3: REAL ONLINE BILL PAYMENT SYSTEM */}
        <section id="pay-bill" className="py-14 sm:py-20 bg-[#f8fafc] border-b border-slate-200 scroll-mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
              {/* Left: Payment Instructions */}
              <div className="lg:col-span-5 space-y-6">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#0b3b8c]">অনলাইন বিল পেমেন্ট সিস্টেম</p>
                  <h2
                    className="text-2xl sm:text-4xl font-extrabold text-[#061d4a] tracking-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    ঘরে বসেই আপনার মাসিক বিল পরিশোধ করুন
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    bKash, Nagad বা Rocket-এ নিচের অফিস নম্বরে বিল পাঠিয়ে আপনার আইডি যাচাই করে Transaction ID (TrxID) সাবমিট করুন। অ্যাডমিন যাচাই করে রশিদ ইস্যু করবেন।
                  </p>
                </div>

                {/* Official payment number box */}
                <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
                  <div className="text-xs font-semibold text-slate-500">
                    অফিসিয়াল bKash / Nagad / Rocket নম্বর
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-2xl sm:text-3xl font-extrabold font-mono text-[#061d4a] tabular-nums">
                      {cleanPaymentNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(cleanPaymentNumber, 'hotline')}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer shrink-0"
                    >
                      {copiedKey === 'hotline' ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>কপি হয়েছে</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>কপি করুন</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="text-xs text-slate-500">
                    {settings.officeAddress}
                  </div>
                </div>

                {/* Step guide */}
                <ol className="space-y-3 text-sm text-slate-700">
                  <li className="flex gap-3">
                    <span className="font-mono font-bold text-[#0b3b8c] shrink-0">০১.</span>
                    <span>আপনার Client ID, PPPoE অথবা মোবাইল নম্বর দিয়ে ডানপাশে বিল যাচাই করুন।</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono font-bold text-[#0b3b8c] shrink-0">০২.</span>
                    <span>bKash / Nagad / Rocket-এ উপরের নম্বরে বকেয়া টাকা পাঠিয়ে TrxID সংরক্ষণ করুন।</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono font-bold text-[#0b3b8c] shrink-0">০৩.</span>
                    <span>ফর্মে TrxID ও আপনার নম্বর দিয়ে সাবমিট করুন — অ্যাডমিন যাচাই করে ডিজিটাল রশিদ নিশ্চিত করবেন।</span>
                  </li>
                </ol>
              </div>

              {/* Right: Interactive Bill Lookup & Payment Form */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                  <h3 className="text-lg font-extrabold text-[#061d4a]">বিল যাচাই ও পেমেন্ট সাবমিট</h3>
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setPayLine('wifi');
                        setLookedUpClient(null);
                        setLookupError('');
                        setPayFeedback(null);
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                        payLine === 'wifi'
                          ? 'bg-white text-[#061d4a] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      WiFi বিল
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPayLine('dish');
                        setLookedUpClient(null);
                        setLookupError('');
                        setPayFeedback(null);
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                        payLine === 'dish'
                          ? 'bg-white text-[#061d4a] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Dish বিল
                    </button>
                  </div>
                </div>

                <form onSubmit={handleLookupBill} className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={payIdentifier}
                      onChange={(e) => setPayIdentifier(e.target.value)}
                      placeholder={
                        payLine === 'wifi'
                          ? 'Client ID (SCN-0001), PPPoE বা মোবাইল নম্বর'
                          : 'Dish ID (DISH-0001), কার্ড নং বা মোবাইল নম্বর'
                      }
                      className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0b3b8c] text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[46px] px-5 py-2.5 rounded-lg bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-sm font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    বিল যাচাই করুন
                  </button>
                </form>

                {lookupError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{lookupError}</span>
                  </div>
                )}

                {lookedUpClient && (
                  <div className="space-y-4 pt-2 border-t border-slate-200">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <div className="text-slate-500">গ্রাহক</div>
                        <div className="font-bold text-slate-900 mt-0.5 truncate">
                          {lookedUpClient.clientName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">{lookedUpClient.id}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">সংযোগ অবস্থা</div>
                        <div
                          className={`font-bold mt-0.5 ${
                            lookedUpClient.status === 'active' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {lookedUpClient.status === 'active' ? 'চালু (ON)' : 'বন্ধ (OFF)'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">মাসিক বিল</div>
                        <div className="font-bold text-slate-900 mt-0.5 tabular-nums">
                          ৳{lookedUpMonthlyNet}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">বর্তমান বকেয়া</div>
                        <div
                          className={`font-extrabold text-sm mt-0.5 tabular-nums ${
                            lookedUpDue > 0 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {lookedUpDue > 0 ? `৳${lookedUpDue}` : 'পরিশোধিত (৳0)'}
                        </div>
                      </div>
                    </div>

                    {lookedUpClient.status !== 'active' ? (
                      <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold space-y-2">
                        <p>
                          এই সংযোগটি বর্তমানে বন্ধ (OFF) রয়েছে। সংযোগ পুনরায় চালু করার আগে অনলাইন পেমেন্ট গ্রহণ করা হচ্ছে না।
                        </p>
                        <a
                          href={`tel:${cleanHotline}`}
                          className="inline-flex items-center gap-1.5 font-bold text-rose-800 hover:underline"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>সাপোর্টে কল করুন: {cleanHotline}</span>
                        </a>
                      </div>
                    ) : (
                      <form onSubmit={handlePublicPaymentSubmit} className="space-y-3.5 pt-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              পেমেন্ট মাধ্যম
                            </label>
                            <select
                              value={payMethod}
                              onChange={(e) =>
                                setPayMethod(
                                  e.target.value as 'bKash' | 'Nagad' | 'Rocket' | 'Bank'
                                )
                              }
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#0b3b8c]"
                            >
                              <option value="bKash">bKash</option>
                              <option value="Nagad">Nagad</option>
                              <option value="Rocket">Rocket</option>
                              <option value="Bank">Bank</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              টাকার পরিমাণ (৳)
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={payAmount}
                              onChange={(e) => setPayAmount(e.target.value)}
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:border-[#0b3b8c]"
                              required
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              যে নম্বর থেকে পাঠিয়েছেন
                            </label>
                            <input
                              type="text"
                              value={paySender}
                              onChange={(e) => setPaySender(e.target.value)}
                              placeholder="01XXXXXXXXX"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:border-[#0b3b8c]"
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Transaction ID (TrxID)
                            </label>
                            <input
                              type="text"
                              value={payTrxId}
                              onChange={(e) => setPayTrxId(e.target.value)}
                              placeholder="যেমন: BKL9A23X7P"
                              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono uppercase text-slate-900 focus:outline-none focus:border-[#0b3b8c]"
                              required
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            মন্তব্য (ঐচ্ছিক)
                          </label>
                          <input
                            type="text"
                            value={payNotes}
                            onChange={(e) => setPayNotes(e.target.value)}
                            placeholder={`যেমন: ${activeMonthForPay} মাসের বিল`}
                            className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0b3b8c]"
                          />
                        </div>

                        {payFeedback && (
                          <div
                            className={`p-3 rounded-lg border text-xs font-semibold flex items-start gap-2 ${
                              payFeedback.ok
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-rose-50 border-rose-200 text-rose-800'
                            }`}
                          >
                            {payFeedback.ok ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            )}
                            <span>{payFeedback.text}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold cursor-pointer transition-colors"
                        >
                          <Send className="w-4 h-4" />
                          <span>পেমেন্ট সাবমিট করুন ({activeMonthForPay})</span>
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {!lookedUpClient && (
                  <p className="text-xs text-slate-500 pt-1">
                    আপনার সম্পূর্ণ বিল হিস্ট্রি ও রশিদ ডাউনলোড করতে{' '}
                    <button
                      type="button"
                      onClick={() => onOpenPortalLogin('client')}
                      className="font-bold text-[#0b3b8c] hover:underline cursor-pointer"
                    >
                      গ্রাহক পোর্টালে লগইন করুন
                    </button>
                    ।
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: COVERAGE CHECKER */}
        <section id="coverage" className="py-14 sm:py-20 bg-white border-b border-slate-200 scroll-mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-xl">
                <p className="text-xs font-semibold text-[#0b3b8c]">নেটওয়ার্ক কভারেজ</p>
                <h2
                  className="text-2xl sm:text-4xl font-extrabold text-[#061d4a] tracking-tight"
                  style={{ textWrap: 'balance' }}
                >
                  আপনার এলাকায় আমাদের সংযোগ আছে কিনা দেখুন
                </h2>
                <p className="text-sm text-slate-600">
                  শিলক ইউনিয়ন ও আশপাশের এলাকাগুলোতে আমাদের অপটিক্যাল ফাইবার ও কেবল টিভি নেটওয়ার্ক চালু রয়েছে।
                </p>
              </div>
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={coverageQuery}
                  onChange={(e) => setCoverageQuery(e.target.value)}
                  placeholder="এলাকার নাম লিখে খুঁজুন..."
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0b3b8c] text-sm text-slate-900 focus:outline-none"
                />
              </div>
            </div>

            {filteredAreas.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600 flex flex-wrap items-center justify-between gap-3">
                <span>“{coverageQuery}” এলাকাটি তালিকায় পাওয়া যায়নি। নতুন সংযোগের জন্য যোগাযোগ করুন।</span>
                <button
                  type="button"
                  onClick={() => handleSelectCoverageArea(coverageQuery)}
                  className="px-4 py-2 rounded-lg bg-[#0b3b8c] text-white text-xs font-bold cursor-pointer"
                >
                  আবেদন করুন
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-slate-200">
                {filteredAreas.slice(0, 16).map((area) => (
                  <button
                    key={area.name}
                    type="button"
                    onClick={() => handleSelectCoverageArea(area.name)}
                    className="group text-left p-4 border-r border-b border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 group-hover:text-[#0b3b8c] truncate">
                        {area.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {area.hasWifi && area.hasDish
                          ? 'WiFi · Dish TV'
                          : area.hasWifi
                          ? 'WiFi ফাইবার'
                          : 'Dish কেবল টিভি'}
                      </div>
                    </div>
                    <MapPin className="w-4 h-4 text-slate-400 group-hover:text-[#0b3b8c] shrink-0 mt-0.5" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* SECTION 5: NEW CONNECTION REQUEST & CONTACT */}
        <section id="connect" className="py-14 sm:py-20 bg-[#f8fafc] scroll-mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              {/* Left Contact Info */}
              <div className="lg:col-span-5 space-y-6">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#0b3b8c]">নতুন সংযোগ ও যোগাযোগ</p>
                  <h2
                    className="text-2xl sm:text-4xl font-extrabold text-[#061d4a] tracking-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    আজই নতুন ফাইবার বা ডিশ সংযোগের আবেদন করুন
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    ফর্মটি পূরণ করলে আমাদের WhatsApp-এ সরাসরি আপনার সংযোগের তথ্য তৈরি হবে এবং আমাদের লোকাল টেকনিশিয়ান দ্রুত যোগাযোগ করবেন।
                  </p>
                </div>

                <div className="space-y-4 text-sm border-t border-slate-200 pt-6">
                  <div>
                    <div className="text-xs font-semibold text-slate-500">অফিস ঠিকানা</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {settings.officeAddress}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-500">হটলাইন, WhatsApp ও Facebook</div>
                    <div className="flex flex-wrap items-center gap-4 mt-1">
                      <a
                        href={`tel:${cleanHotline}`}
                        className="inline-flex items-center gap-1.5 font-mono font-bold text-[#0b3b8c] hover:underline"
                      >
                        <Phone className="w-4 h-4" />
                        <span>{cleanHotline}</span>
                      </a>
                      <a
                        href={`https://wa.me/${waDigits}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:underline"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>WhatsApp মেসেজ</span>
                      </a>
                      <a
                        href={settings.facebookUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-bold text-[#1877F2] hover:underline"
                      >
                        <Facebook className="w-4 h-4" />
                        <span>Facebook পেজ</span>
                      </a>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-500">সাপোর্ট সময়</div>
                    <div className="font-semibold text-slate-800 mt-0.5">
                      {settings.supportHours}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Application Form */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 space-y-5">
                <h3 className="text-lg font-extrabold text-[#061d4a]">নতুন সংযোগের আবেদন ফর্ম</h3>

                <form onSubmit={handleNewConnectionSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        আপনার নাম *
                      </label>
                      <input
                        type="text"
                        value={connName}
                        onChange={(e) => setConnName(e.target.value)}
                        placeholder="পূর্ণ নাম লিখুন"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0b3b8c] text-sm text-slate-900 focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        মোবাইল নম্বর *
                      </label>
                      <input
                        type="tel"
                        value={connMobile}
                        onChange={(e) => setConnMobile(e.target.value)}
                        placeholder="018XXXXXXXX"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0b3b8c] text-sm font-mono text-slate-900 focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        এলাকা *
                      </label>
                      <input
                        type="text"
                        list="scn-area-list"
                        value={connArea}
                        onChange={(e) => setConnArea(e.target.value)}
                        placeholder="যেমন: শিলক বাজার"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0b3b8c] text-sm text-slate-900 focus:outline-none"
                        required
                      />
                      <datalist id="scn-area-list">
                        {mergedAreas.map((a) => (
                          <option key={a.name} value={a.name} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        পছন্দের প্যাকেজ
                      </label>
                      <select
                        value={connPackage}
                        onChange={(e) => setConnPackage(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0b3b8c] text-sm font-semibold text-slate-900 focus:outline-none"
                      >
                        {allPackages.map((pkg) => {
                          const label =
                            pkg.line === 'dish'
                              ? pkg.name
                              : `${pkg.speedLabel} (৳${pkg.fee}/মাস)`;
                          return (
                            <option key={pkg.id} value={label}>
                              {label}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      বাড়ি / পাড়া / দোকান (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={connAddress}
                      onChange={(e) => setConnAddress(e.target.value)}
                      placeholder="যেমন: পূর্ব পাড়া, মসজিদের পাশে"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0b3b8c] text-sm text-slate-900 focus:outline-none"
                    />
                  </div>

                  {connError && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{connError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-lg bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-sm font-bold transition-colors cursor-pointer"
                  >
                    <span>আবেদন প্রস্তুত করুন</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                {connSubmitted && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                    <div className="flex items-center gap-2 text-emerald-900 text-sm font-bold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>আপনার আবেদন প্রস্তুত হয়েছে — নিচে ক্লিক করে WhatsApp-এ পাঠিয়ে দিন</span>
                    </div>
                    <pre className="text-xs text-slate-700 bg-white border border-emerald-100 rounded-lg p-3 whitespace-pre-wrap font-sans">
                      {connSubmitted.summary}
                    </pre>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={connSubmitted.waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>WhatsApp-এ পাঠান</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopy(connSubmitted.summary, 'conn')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-bold cursor-pointer"
                      >
                        {copiedKey === 'conn' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>কপি হয়েছে</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>তথ্য কপি করুন</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-10 max-w-xl">
              <PWAInstallButton variant="banner" appMode="manager" />
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Corporate Footer */}
      <footer className="bg-[#061d4a] text-slate-200 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-white/10">
            <div className="md:col-span-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="relative flex items-center justify-center w-12 h-9 rounded-xl bg-white px-1.5 border border-sky-200 scn-logo-sheen scn-logo-float shrink-0">
                  <svg viewBox="0 0 120 75" className="w-full h-full" fill="none" aria-hidden="true">
                    <path d="M12 42 C25 14, 70 10, 90 16 C65 6, 18 12, 8 44 Z" fill="#ef4444" />
                    <path d="M10 58 C35 72, 85 70, 108 52 C80 65, 35 66, 12 52 Z" fill="#0d47a1" />
                    <text
                      x="16"
                      y="50"
                      fill="#092b6b"
                      fontWeight="900"
                      fontStyle="italic"
                      fontSize="32"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                      letterSpacing="-1"
                    >
                      SCN
                    </text>
                    <path
                      className="scn-arc-1"
                      d="M95 22 A14 14 0 0 1 109 36"
                      stroke="#ef4444"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                    <path
                      className="scn-arc-2"
                      d="M99 13 A24 24 0 0 1 118 33"
                      stroke="#ef4444"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <div>
                  <div className="text-lg font-extrabold text-white tracking-tight leading-tight">
                    {settings.companyName}
                  </div>
                  {settings.taglineBn && (
                    <div className="text-[11px] font-semibold text-amber-300">{settings.taglineBn}</div>
                  )}
                </div>
              </div>
              <p className="text-xs sm:text-sm text-sky-100/80 max-w-sm leading-relaxed">
                {settings.officeAddress}
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-sky-200">
                <span className="font-mono">Hotline: {cleanHotline}</span>
                <a
                  href={settings.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-white hover:text-amber-300 font-semibold transition-colors"
                >
                  <Facebook className="w-4 h-4 text-sky-300" />
                  <span>Facebook পেজ</span>
                </a>
              </div>
            </div>

            <div className="md:col-span-4 space-y-2 text-sm">
              <div className="text-xs font-semibold text-sky-200">ওয়েবসাইট লিংক</div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs sm:text-sm">
                {navItems.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection(item.id);
                    }}
                    className="text-slate-200 hover:text-white transition-colors"
                  >
                    {item.label}
                  </a>
                ))}
                <a
                  href={settings.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-200 hover:text-white transition-colors"
                >
                  Facebook
                </a>
                <a href="/client/" className="text-slate-200 hover:text-white transition-colors">
                  Client App
                </a>
              </div>
            </div>

            <div className="md:col-span-3 space-y-2">
              <div className="text-xs font-semibold text-sky-200">পোর্টাল অ্যাক্সেস</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenPortalLogin('client')}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                >
                  গ্রাহক লগইন
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPortalLogin('admin')}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                >
                  অ্যাডমিন / কালেক্টর
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPortalLogin('technician')}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                >
                  টেকনিশিয়ান
                </button>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-300">
            <span>© {new Date().getFullYear()} {settings.companyName} (SCN)</span>
            <span>{settings.taglineBn} · {settings.officeAddress}</span>
          </div>
        </div>
      </footer>

      {/* Poster Lightbox Viewer */}
      {lightboxPoster && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm p-3 sm:p-6 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPoster.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxPoster(null);
          }}
        >
          <div className="w-full max-w-2xl bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-4 py-3 bg-[#061d4a] text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-extrabold truncate">{lightboxPoster.title}</div>
                {lightboxPoster.caption && (
                  <div className="text-[11px] text-sky-200 truncate">{lightboxPoster.caption}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxPoster(null)}
                aria-label="বন্ধ করুন"
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center">
              <img
                src={lightboxPoster.imageUrl}
                alt={lightboxPoster.title}
                className="w-full max-h-[68vh] object-contain"
              />
            </div>
            <div className="p-4 bg-white flex flex-wrap items-center justify-between gap-2">
              <a
                href={settings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-[#1464cc] text-white text-xs font-bold"
              >
                <Facebook className="w-4 h-4" />
                <span>Facebook পেজ</span>
              </a>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSharePoster(lightboxPoster)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-xs font-bold cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>শেয়ার করুন</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPoster(lightboxPoster)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>ডাউনলোড</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
