import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Client, WhatsAppConfig } from '../types/isp';
import {
  getClientDiscountAmount,
  getEffectiveMonthlyBill,
} from '../utils/storage';
import { formatClientAddress } from '../utils/institutionalBill';
import {
  buildWelcomeWhatsAppCaption,
  canShareReceiptFiles,
  downloadReceiptBlob,
  formatConnectionDateTimeBn,
  generateWelcomeCardJpg,
  GeneratedReceiptImage,
  getClientAppDownloadUrl,
  getDefaultWelcomeGreeting,
  resolveClientWhatsAppNumber,
  sendWhatsAppWelcomeCardViaServer,
  shareOrOpenWhatsAppWithWelcomeCard,
} from '../utils/receiptImage';
import { SCNLogo } from './SCNLogo';
import {
  Check,
  Clock,
  Copy,
  Download,
  Edit3,
  Globe,
  Headphones,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  Tv,
  Wifi,
  X,
} from 'lucide-react';

interface WelcomeClientModalProps {
  client: Client;
  whatsAppConfig?: WhatsAppConfig;
  serverWaConfigured?: boolean;
  isNewClient?: boolean;
  onClose: () => void;
}

export const WelcomeClientModal: React.FC<WelcomeClientModalProps> = ({
  client,
  whatsAppConfig,
  serverWaConfigured = false,
  isNewClient = false,
  onClose,
}) => {
  const businessNumber = whatsAppConfig?.businessNumber || '01815528967';
  const clientAppUrl = getClientAppDownloadUrl();

  const [customGreeting, setCustomGreeting] = useState<string>(() =>
    getDefaultWelcomeGreeting(client)
  );
  const [showGreetingEditor, setShowGreetingEditor] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [preGeneratedJpg, setPreGeneratedJpg] = useState<GeneratedReceiptImage | null>(null);
  const [isExportingJpg, setIsExportingJpg] = useState(false);
  const [isSendingWa, setIsSendingWa] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'link' | 'msg' | null>(null);
  const [customWaPhone, setCustomWaPhone] = useState<string>(
    client.mobile && client.mobile !== '-'
      ? client.mobile
      : client.kyc?.emergencyContact || ''
  );
  const [editingWaPhone, setEditingWaPhone] = useState(false);

  useEffect(() => {
    setCustomGreeting(getDefaultWelcomeGreeting(client));
    setCustomWaPhone(
      client.mobile && client.mobile !== '-'
        ? client.mobile
        : client.kyc?.emergencyContact || ''
    );
    setEditingWaPhone(false);
  }, [client]);

  const isDish = client.businessLine === 'dish';
  const netMonthlyBill = getEffectiveMonthlyBill(client);
  const discountApplied = client.status === 'active' ? getClientDiscountAmount(client) : 0;
  const dateTime = formatConnectionDateTimeBn(client);
  const fullAddress = formatClientAddress(client);
  const resolvedWaPhone = resolveClientWhatsAppNumber(client, customWaPhone);
  const supportsFileShare = canShareReceiptFiles();

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(clientAppUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#3b0764', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(console.error);

    generateWelcomeCardJpg(client, businessNumber, clientAppUrl, customGreeting)
      .then((img) => {
        if (active) setPreGeneratedJpg(img);
      })
      .catch(console.error);

    return () => {
      active = false;
    };
  }, [client, businessNumber, clientAppUrl, customGreeting]);

  useEffect(() => {
    let active = true;
    if (
      isNewClient &&
      serverWaConfigured &&
      whatsAppConfig?.autoSendOnPayment &&
      resolvedWaPhone
    ) {
      setIsSendingWa(true);
      sendWhatsAppWelcomeCardViaServer(
        client,
        businessNumber,
        clientAppUrl,
        customWaPhone,
        customGreeting
      )
        .then((res) => {
          if (!active) return;
          if (res.ok) {
            setFeedback(`স্বয়ংক্রিয়ভাবে +${resolvedWaPhone} নম্বরে স্বাগতম কার্ড ও App QR পাঠানো হয়েছে।`);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setIsSendingWa(false);
        });
    }
    return () => {
      active = false;
    };
    // Only auto-send once when a newly added client modal mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client.id, isNewClient]);

  const handleCopyText = (val: string, key: 'link' | 'msg') => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleDownloadQrPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `SCN-Client-App-QR-${client.id}.png`;
    link.click();
  };

  const handleDownloadJpg = async () => {
    setIsExportingJpg(true);
    try {
      const generated =
        preGeneratedJpg ||
        (await generateWelcomeCardJpg(client, businessNumber, clientAppUrl, customGreeting));
      downloadReceiptBlob(generated.blob, generated.fileName);
      setFeedback('স্বাগতম কার্ড ও Client App QR JPG সফলভাবে ডাউনলোড হয়েছে।');
    } catch {
      setFeedback('JPG তৈরি করতে সমস্যা হয়েছে।');
    } finally {
      setIsExportingJpg(false);
    }
  };

  const handleSendWhatsApp = async (preferShareSheet = false) => {
    setIsSendingWa(true);
    try {
      if (serverWaConfigured && resolvedWaPhone && !preferShareSheet) {
        const srvRes = await sendWhatsAppWelcomeCardViaServer(
          client,
          businessNumber,
          clientAppUrl,
          customWaPhone,
          customGreeting
        );
        if (srvRes.ok) {
          setFeedback(srvRes.message);
          setIsSendingWa(false);
          return;
        }
      }

      const res = await shareOrOpenWhatsAppWithWelcomeCard(
        client,
        businessNumber,
        clientAppUrl,
        preGeneratedJpg,
        customWaPhone,
        { customGreeting, preferShareSheet }
      );
      setFeedback(res.message);
    } catch {
      setFeedback('WhatsApp শেয়ার শুরু করা যায়নি।');
    } finally {
      setIsSendingWa(false);
    }
  };

  const fullCaption = buildWelcomeWhatsAppCaption(
    client,
    businessNumber,
    clientAppUrl,
    customGreeting
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto print:static print:inset-auto print:block print:p-0 print:bg-white print:overflow-visible">
      <div className="relative w-full max-w-[820px] bg-white text-slate-900 rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150 print:max-w-full print:w-full print:rounded-none print:border-0 print:shadow-none print:my-0">
        <style>{`
          @media print {
            @page { size: A4 portrait; margin: 6mm; }
            #printable-receipt {
              break-inside: avoid;
              page-break-inside: avoid;
              zoom: 0.90;
            }
          }
        `}</style>

        {/* Top Control Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-[#092b6b] text-white">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="font-bold text-xs sm:text-sm text-white truncate">
              নতুন গ্রাহক স্বাগতম কার্ড · সংযোগ সময় ও Client App QR
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSendWhatsApp(false)}
              disabled={isSendingWa}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-[#052e16] text-xs font-black shadow transition cursor-pointer whitespace-nowrap shrink-0"
              title={
                resolvedWaPhone
                  ? `সরাসরি +${resolvedWaPhone} চ্যাটে শুভেচ্ছা ও App লিংক পাঠান`
                  : 'WhatsApp-এ পাঠান'
              }
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>
                {isSendingWa
                  ? 'প্রস্তুত হচ্ছে...'
                  : resolvedWaPhone
                  ? `সরাসরি চ্যাট (+${resolvedWaPhone.slice(-11)})`
                  : 'WhatsApp পাঠান'}
              </span>
            </button>

            {!serverWaConfigured && supportsFileShare && (
              <button
                type="button"
                onClick={() => handleSendWhatsApp(true)}
                disabled={isSendingWa}
                className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow transition cursor-pointer whitespace-nowrap shrink-0"
                title="Share থেকে সরাসরি Welcome Card JPG ছবি ও লিংক পাঠান"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSendingWa ? '...' : 'JPG Share'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadJpg}
              disabled={isExportingJpg}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold shadow transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExportingJpg ? '...' : 'JPG ডাউনলোড'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#092b6b] text-xs font-black shadow transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>প্রিন্ট / PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center text-sky-200 hover:text-white rounded-xl hover:bg-white/10 transition cursor-pointer shrink-0"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 1-Tap Quick WhatsApp & Customization Bar */}
        <div className="no-print px-4 sm:px-5 py-3.5 bg-slate-50 border-b border-slate-200 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#25D366] text-[#052e16] flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold text-[#092b6b]">
                  {isNewClient
                    ? `${client.clientName} যুক্ত হয়েছে — এখনই স্বাগতম শুভেচ্ছা ও Client App QR পাঠান`
                    : `${client.clientName} — স্বাগতম মেসেজ ও Client App ডাউনলোড কার্ড`}
                </div>
                <div className="text-[11px] font-medium text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {serverWaConfigured && resolvedWaPhone ? (
                    <span>
                      WhatsApp Cloud API সক্রিয় · ক্লিক করলেই +{resolvedWaPhone} নম্বরে Welcome Card JPG ও লিংক চলে যাবে।
                    </span>
                  ) : resolvedWaPhone ? (
                    <span>
                      সরাসরি +{resolvedWaPhone} নম্বরে সংযোগ সময়, বিস্তারিত তথ্য ও Client App লিংকসহ WhatsApp চ্যাট খুলবে।
                    </span>
                  ) : (
                    <span>গ্রাহকের সঠিক WhatsApp নম্বর না থাকায় নিচে নম্বর লিখুন:</span>
                  )}
                  {resolvedWaPhone && (
                    <button
                      type="button"
                      onClick={() => setEditingWaPhone((v) => !v)}
                      className="underline font-bold text-blue-700 hover:text-blue-900 cursor-pointer"
                    >
                      {editingWaPhone ? 'বন্ধ করুন' : 'নম্বর বদলান'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowGreetingEditor((v) => !v)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:border-blue-400 text-slate-800 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                <span>{showGreetingEditor ? 'বার্তা প্রিভিউ' : 'শুভেচ্ছা বার্তা এডিট'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleCopyText(fullCaption, 'msg')}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:border-emerald-500 text-slate-800 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedKey === 'msg' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-600" />
                )}
                <span>{copiedKey === 'msg' ? 'মেসেজ কপি হয়েছে' : 'মেসেজ কপি'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendWhatsApp(false)}
                disabled={isSendingWa}
                className="min-h-[40px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs sm:text-sm font-black shadow-sm transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                <span>
                  {isSendingWa
                    ? 'পাঠানো হচ্ছে...'
                    : resolvedWaPhone
                    ? `WhatsApp-এ স্বাগতম পাঠান`
                    : 'WhatsApp খুলুন'}
                </span>
              </button>
            </div>
          </div>

          {(!resolvedWaPhone || editingWaPhone) && (
            <input
              type="text"
              value={customWaPhone}
              onChange={(e) => setCustomWaPhone(e.target.value)}
              placeholder="গ্রাহকের WhatsApp নম্বর লিখুন (যেমন: 018XXXXXXXX)"
              className="w-full min-h-[38px] bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-600"
            />
          )}

          {showGreetingEditor && (
            <div className="p-3 rounded-2xl bg-white border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">
                  প্রতিষ্ঠানের শুভেচ্ছা বার্তা (কার্ড ও WhatsApp মেসেজে দেখাবে):
                </label>
                <button
                  type="button"
                  onClick={() => setCustomGreeting(getDefaultWelcomeGreeting(client))}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>ডিফল্ট বার্তা</span>
                </button>
              </div>
              <textarea
                rows={3}
                value={customGreeting}
                onChange={(e) => setCustomGreeting(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          )}

          {feedback && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
              {feedback}
            </div>
          )}
        </div>

        {/* Printable Welcome Card Body */}
        <div id="printable-receipt" className="bg-white overflow-hidden">
          {/* Header */}
          <div className="px-5 sm:px-7 pt-5 pb-4 bg-gradient-to-r from-[#092b6b] via-[#0d47a1] to-[#0284c7] text-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <SCNLogo variant="receipt" size="md" />
              </div>
              <div className="sm:text-right">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Welcome To SCN Family
                </div>
                <div className="text-base sm:text-lg font-extrabold text-white">
                  নতুন সংযোগে আন্তরিক অভিনন্দন ও শুভেচ্ছা
                </div>
                <div className="text-[11px] text-sky-100">
                  {isDish ? 'Dish Cable TV Service' : 'High-Speed WiFi Broadband'} · Shilok Bazar, Rangunia
                </div>
              </div>
            </div>
          </div>

          <div className="px-5 sm:px-7 py-5 space-y-4">
            {/* Connection Date & Time Highlight Strip */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-emerald-800">
                    সংযোগ চালুর তারিখ ও সময় (Connection Date & Time)
                  </div>
                  <div className="text-sm sm:text-base font-black text-emerald-950 tabular-nums">
                    {dateTime.combinedBn}
                  </div>
                </div>
              </div>
              <div className="text-xs font-bold text-emerald-900 tabular-nums">
                Client ID: <span className="font-mono font-black text-[#092b6b]">{client.id}</span>
                {' · '}
                <span>{client.status === 'active' ? 'সংযোগ চালু (Active)' : 'নিবন্ধিত'}</span>
              </div>
            </div>

            {/* Greeting Message */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="text-xs font-extrabold text-[#092b6b]">
                প্রতিষ্ঠানের পক্ষ থেকে শুভেচ্ছা বার্তা:
              </div>
              <p className="text-xs sm:text-sm text-slate-800 leading-relaxed font-medium">
                {customGreeting.trim() || getDefaultWelcomeGreeting(client)}
              </p>
            </div>

            {/* Connection & Package Details Grid */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-8 space-y-1.5 text-xs sm:text-[13px] md:border-r md:border-slate-200 md:pr-4">
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-slate-600">গ্রাহকের নাম</span>
                  <span className="col-span-8 font-black text-[#092b6b]">: {client.clientName}</span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-slate-600">পিতা / স্বামীর নাম</span>
                  <span className="col-span-8 font-semibold text-slate-800">
                    : {client.fatherName && client.fatherName !== '-' ? client.fatherName : '—'}
                  </span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-slate-600">গ্রাহক আইডি</span>
                  <span className="col-span-8 font-mono font-bold text-slate-900">: {client.id}</span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-slate-600">
                    {isDish ? 'কার্ড / লাইন নং' : 'IP / PPPoE'}
                  </span>
                  <span className="col-span-8 font-mono font-bold text-[#0d47a1]">
                    : {client.pppoeUsername || '—'}{' '}
                    {client.ipAddress && client.ipAddress !== client.pppoeUsername
                      ? `(${client.ipAddress})`
                      : ''}
                  </span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-slate-600">মোবাইল নং</span>
                  <span className="col-span-8 font-mono font-bold text-slate-900 tabular-nums">
                    : {client.mobile && client.mobile !== '-' ? client.mobile : '—'}
                  </span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-slate-600">এলাকা ও ঠিকানা</span>
                  <span className="col-span-8 font-medium text-slate-800">
                    : {fullAddress || client.area || '—'}
                  </span>
                </div>
                {!isDish && client.router?.wifiSsid && (
                  <div className="grid grid-cols-12">
                    <span className="col-span-4 font-bold text-slate-600">WiFi নাম (SSID)</span>
                    <span className="col-span-8 font-bold text-slate-900">
                      : {client.router.wifiSsid}
                    </span>
                  </div>
                )}
              </div>

              <div className="md:col-span-4 flex flex-col items-center justify-center text-center space-y-2">
                <div className="flex items-center gap-2 text-[#092b6b] font-extrabold text-sm">
                  {isDish ? (
                    <Tv className="w-5 h-5 text-purple-700" />
                  ) : (
                    <Wifi className="w-5 h-5 text-blue-600" />
                  )}
                  <span>{client.packageSpeed}</span>
                </div>
                <div className="w-full py-2.5 px-4 rounded-xl bg-[#092b6b] text-white tabular-nums">
                  <span className="text-xl font-black">৳ {netMonthlyBill}</span>
                  <span className="text-xs opacity-90"> / মাস</span>
                  {discountApplied > 0 && (
                    <div className="text-[10px] text-amber-300 font-bold mt-0.5">
                      প্যাকেজ ৳{client.monthlyFee} − ছাড় ৳{discountApplied}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* SCN Client App Download Link & Scannable QR Section */}
            <div className="p-4 sm:p-5 rounded-2xl bg-[#faf5ff] border border-purple-200 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-8 space-y-2.5">
                <div className="flex items-center gap-2 text-purple-950 font-black text-sm sm:text-base">
                  <Smartphone className="w-5 h-5 text-purple-700 shrink-0" />
                  <span>আমাদের SCN Client App ডাউনলোড ও ব্যবহার করুন</span>
                </div>

                <ol className="text-xs text-purple-950 space-y-1 list-decimal list-inside font-medium">
                  <li>ডানপাশের QR কোডটি স্ক্যান করুন অথবা নিচের অ্যাপ লিংকটি Chrome ব্রাউজারে খুলুন।</li>
                  <li>
                    ব্রাউজার থেকে <strong>&ldquo;Install App / Add to Home Screen&rdquo;</strong> চাপলেই ফোনে অ্যাপ ইনস্টল হবে।
                  </li>
                  <li>
                    আপনার <strong>গ্রাহক আইডি ({client.id})</strong> বা <strong>মোবাইল নম্বর</strong> দিয়ে লগইন করে মাসিক বিল, রশিদ ও ২৪/৭ সাপোর্ট টিকেট দেখুন।
                  </li>
                </ol>

                <div className="bg-white border border-purple-200 rounded-xl p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-purple-700 uppercase">
                      Client App Download Link
                    </div>
                    <div className="font-mono text-xs font-bold text-slate-900 truncate">
                      {clientAppUrl}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText(clientAppUrl, 'link')}
                    className="no-print min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedKey === 'link' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'link' ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
                  </button>
                </div>
              </div>

              <div className="md:col-span-4 flex flex-col items-center justify-center gap-2">
                {qrDataUrl && (
                  <div className="bg-white p-2.5 rounded-2xl border border-purple-300 shadow-xs text-center">
                    <img
                      src={qrDataUrl}
                      alt="SCN Client App Download QR"
                      className="w-36 h-36 mx-auto"
                    />
                    <div className="text-[11px] font-extrabold text-purple-900 mt-1">
                      স্ক্যান করে অ্যাপ ডাউনলোড করুন
                    </div>
                  </div>
                )}
                {qrDataUrl && (
                  <button
                    type="button"
                    onClick={handleDownloadQrPng}
                    className="no-print inline-flex items-center gap-1 text-[11px] font-bold text-purple-800 hover:underline cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>শুধু QR ডাউনলোড (PNG)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Support & Signature Strip */}
            <div className="bg-[#e6f0fa] border border-blue-200 rounded-2xl p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center text-xs">
              <div className="sm:col-span-7 space-y-1">
                <div className="text-[11px] font-extrabold text-[#092b6b]">
                  বিল পেমেন্ট ও ২৪/৭ কাস্টমার সাপোর্ট:
                </div>
                <div className="font-mono font-black text-sm text-[#092b6b] flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-700" />
                  <span>bKash / Nagad / Helpline: {businessNumber}</span>
                </div>
                <div className="flex items-start gap-1 text-[11px] text-slate-700">
                  <MapPin className="w-3.5 h-3.5 text-[#092b6b] shrink-0 mt-0.5" />
                  <span>Jabed Telecom, School Market, Shilok Bazar, Rangunia.</span>
                </div>
              </div>

              <div className="sm:col-span-5 text-center flex flex-col items-center justify-end">
                <div className="font-signature text-2xl text-[#092b6b] leading-none">
                  Jabed Hossain
                </div>
                <div className="w-36 border-t border-[#092b6b] mt-1 pt-0.5">
                  <div className="font-bold text-[#092b6b] text-[10px]">Proprietor</div>
                  <div className="text-[9px] font-semibold text-slate-700">
                    SCN – Shilok Cable Network
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Bar */}
          <div className="bg-[#06245c] text-white px-6 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold">
              <Headphones className="w-4 h-4 text-sky-300" />
              <span>24/7 Support · {businessNumber}</span>
            </div>
            <div className="text-[11px] font-bold text-amber-300">
              আমাদের সাথে যুক্ত হওয়ার জন্য আন্তরিক ধন্যবাদ
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-200">
              <Globe className="w-3.5 h-3.5 text-sky-300" />
              <span>সবার জন্য ইন্টারনেট</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
