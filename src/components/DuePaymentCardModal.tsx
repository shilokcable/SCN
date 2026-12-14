import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Client, WhatsAppConfig } from '../types/isp';
import {
  getClientDiscountAmount,
  getEffectiveMonthlyBill,
  getClientTotalDue,
} from '../utils/storage';
import {
  generateDueCardJpg,
  downloadReceiptBlob,
  shareOrOpenWhatsAppWithDueCard,
  sendWhatsAppDueCardViaServer,
  canShareReceiptFiles,
  resolveClientWhatsAppNumber,
  GeneratedReceiptImage,
} from '../utils/receiptImage';
import { formatClientAddress } from '../utils/institutionalBill';
import { SCNLogo } from './SCNLogo';
import {
  Printer,
  X,
  Phone,
  MapPin,
  Calendar,
  Wifi,
  Tv,
  Globe,
  FileText,
  Calculator,
  BadgeDollarSign,
  AlertCircle,
  Download,
  MessageCircle,
  Send,
  Headphones,
  CheckCircle2,
  Copy,
  Check,
} from 'lucide-react';

interface DuePaymentCardModalProps {
  client: Client;
  currentMonth: string;
  whatsAppConfig?: WhatsAppConfig;
  serverWaConfigured?: boolean;
  onClose: () => void;
}

export const DuePaymentCardModal: React.FC<DuePaymentCardModalProps> = ({
  client,
  currentMonth,
  whatsAppConfig,
  serverWaConfigured = false,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [preGeneratedJpg, setPreGeneratedJpg] = useState<GeneratedReceiptImage | null>(null);
  const [isExportingJpg, setIsExportingJpg] = useState(false);
  const [isSendingWa, setIsSendingWa] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [customWaPhone, setCustomWaPhone] = useState<string>(
    client.mobile && client.mobile !== '-'
      ? client.mobile
      : client.kyc?.emergencyContact || ''
  );
  const [editingWaPhone, setEditingWaPhone] = useState(false);

  useEffect(() => {
    setCustomWaPhone(
      client.mobile && client.mobile !== '-'
        ? client.mobile
        : client.kyc?.emergencyContact || ''
    );
    setEditingWaPhone(false);
  }, [client.id, client.mobile, client.kyc?.emergencyContact]);

  const businessNumber = whatsAppConfig?.businessNumber || '01815528967';
  const isDish = client.businessLine === 'dish';
  const packageFee = client.status === 'active' ? client.monthlyFee || 0 : 0;
  const discountApplied = client.status === 'active' ? getClientDiscountAmount(client) : 0;
  const netMonthlyBill = getEffectiveMonthlyBill(client);
  const previousDue = client.previousDue || 0;
  const creditsApplied = (client.paidThisMonth || 0) + Math.max(0, client.advanceBalance || 0);
  const totalDue = getClientTotalDue(client, currentMonth);
  const noticeRef = `DUE-${client.id}`;
  const formattedDate = new Date().toLocaleDateString('en-GB');
  const resolvedWaPhone = resolveClientWhatsAppNumber(client, customWaPhone);
  const supportsFileShare = canShareReceiptFiles();

  useEffect(() => {
    let active = true;
    const payload = JSON.stringify({
      org: 'SCN - Shilok Cable Network',
      type: 'BILL_DUE_NOTICE',
      noticeRef,
      client: client.clientName,
      clientId: client.id,
      pppoe: client.pppoeUsername,
      month: currentMonth,
      payableDue: `${totalDue} BDT`,
      payToBkashNagad: businessNumber,
    });

    QRCode.toDataURL(payload, {
      width: 180,
      margin: 1,
      color: { dark: '#092b6b', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(console.error);

    generateDueCardJpg(client, currentMonth, businessNumber)
      .then((img) => {
        if (!active) return;
        setPreGeneratedJpg(img);
      })
      .catch(console.error);

    return () => {
      active = false;
    };
  }, [client, currentMonth, businessNumber, noticeRef, totalDue]);

  const handleCopyRef = () => {
    navigator.clipboard.writeText(noticeRef);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const handleDownloadJpg = async () => {
    setIsExportingJpg(true);
    try {
      const generated =
        preGeneratedJpg || (await generateDueCardJpg(client, currentMonth, businessNumber));
      downloadReceiptBlob(generated.blob, generated.fileName);
      setFeedback('বকেয়া পেমেন্ট কার্ড JPG সফলভাবে ডাউনলোড হয়েছে।');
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
        const srvRes = await sendWhatsAppDueCardViaServer(
          client,
          currentMonth,
          businessNumber,
          customWaPhone
        );
        if (srvRes.ok) {
          setFeedback(`✅ ${srvRes.message}`);
          setIsSendingWa(false);
          return;
        }
      }

      const res = await shareOrOpenWhatsAppWithDueCard(
        client,
        currentMonth,
        businessNumber,
        preGeneratedJpg,
        customWaPhone,
        { preferShareSheet }
      );
      setFeedback(res.message);
    } catch {
      setFeedback('WhatsApp শেয়ার শুরু করা যায়নি।');
    } finally {
      setIsSendingWa(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto print:static print:inset-auto print:block print:p-0 print:bg-white print:overflow-visible">
      <div className="relative w-full max-w-[780px] bg-white text-slate-900 rounded-3xl shadow-2xl border-2 border-amber-300 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200 print:max-w-full print:w-full print:rounded-none print:border-0 print:shadow-none print:my-0">
        <style>{`
          @media print {
            @page { size: A4 portrait; margin: 6mm; }
            #printable-receipt {
              break-inside: avoid;
              page-break-inside: avoid;
              zoom: 0.92;
            }
          }
        `}</style>
        {/* Top Control Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-[#092b6b] text-white">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-bold text-xs sm:text-sm text-amber-100 truncate">
              SCN বকেয়া বিল পেমেন্ট কার্ড (WhatsApp Notice)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSendWhatsApp(false)}
              disabled={isSendingWa}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-[#052e16] text-xs font-black shadow transition cursor-pointer"
              title={resolvedWaPhone ? `সরাসরি +${resolvedWaPhone} চ্যাটে পাঠান` : 'WhatsApp-এ পাঠান'}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>
                {isSendingWa
                  ? 'প্রস্তুত হচ্ছে...'
                  : resolvedWaPhone
                  ? `সরাসরি চ্যাট (+${resolvedWaPhone.slice(-11)})`
                  : 'WhatsApp JPG'}
              </span>
            </button>
            {!serverWaConfigured && supportsFileShare && (
              <button
                type="button"
                onClick={() => handleSendWhatsApp(true)}
                disabled={isSendingWa}
                className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow transition cursor-pointer"
                title="Share থেকে সরাসরি JPG ছবি পাঠান (গ্রাহকের নম্বর কপি থাকবে)"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSendingWa ? '...' : 'JPG Share'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadJpg}
              disabled={isExportingJpg}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold shadow transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExportingJpg ? '...' : 'JPG ডাউনলোড'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#092b6b] text-xs font-black shadow transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>প্রিন্ট / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center text-sky-200 hover:text-white rounded-xl hover:bg-white/10 transition cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 1-Tap Quick WhatsApp Send Bar */}
        <div className="no-print px-4 sm:px-5 py-3.5 bg-gradient-to-r from-amber-50 via-[#fef3c7] to-emerald-50 border-b-2 border-amber-200 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#25D366] text-[#052e16] flex items-center justify-center shrink-0 shadow-xs">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black text-[#092b6b]">
                  বকেয়া বিল ৳{totalDue} — WhatsApp-এ পেমেন্ট কার্ড পাঠান
                </div>
                <div className="text-[11px] font-semibold text-slate-700 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {serverWaConfigured && resolvedWaPhone ? (
                    <span>
                      WhatsApp Cloud API সক্রিয় • ক্লিক করলেই সরাসরি +{resolvedWaPhone} নম্বরে বকেয়া কার্ড JPG ও টেক্সট চলে যাবে।
                    </span>
                  ) : resolvedWaPhone ? (
                    <span>
                      {supportsFileShare
                        ? `"সরাসরি চ্যাট" চাপলে সরাসরি ক্লায়েন্টের (${client.clientName} · +${resolvedWaPhone}) চ্যাট খুলবে ও JPG ফোনে সেভ হবে (চ্যাটে 📎/Gallery থেকে দিন)। আর "JPG Share" দিলে ছবি অটো অ্যাটাচ হবে ও নম্বর কপি থাকবে।`
                        : `ক্লিক করলে +${resolvedWaPhone} চ্যাট খুলবে — মেসেজ বক্সে Ctrl+V (Paste) চাপলেই বকেয়া কার্ড JPG যুক্ত হবে!`}
                    </span>
                  ) : (
                    <span>গ্রাহকের সঠিক WhatsApp নম্বর না থাকায় নিচে নম্বর লিখুন:</span>
                  )}
                  {resolvedWaPhone && (
                    <button
                      type="button"
                      onClick={() => setEditingWaPhone((v) => !v)}
                      className="underline font-bold text-emerald-800 hover:text-emerald-950 cursor-pointer"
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
                onClick={() => handleSendWhatsApp(false)}
                disabled={isSendingWa}
                className="min-h-[44px] flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs sm:text-sm font-black shadow-md transition cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>
                  {isSendingWa
                    ? 'পাঠানো হচ্ছে...'
                    : resolvedWaPhone
                    ? `সরাসরি চ্যাট (+${resolvedWaPhone.slice(-11)})`
                    : 'WhatsApp-এ বকেয়া কার্ড পাঠান'}
                </span>
              </button>
              {!serverWaConfigured && supportsFileShare && (
                <button
                  type="button"
                  onClick={() => handleSendWhatsApp(true)}
                  disabled={isSendingWa}
                  className="min-h-[44px] flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-400 text-xs sm:text-sm font-black transition cursor-pointer"
                  title="Share থেকে সরাসরি JPG ছবি অ্যাটাচ করুন (ক্লায়েন্ট নম্বর কপি থাকবে)"
                >
                  <Send className="w-4 h-4" />
                  <span>JPG অটো-অ্যাটাচ (Share)</span>
                </button>
              )}
            </div>
          </div>

          {(!resolvedWaPhone || editingWaPhone) && (
            <input
              type="text"
              value={customWaPhone}
              onChange={(e) => setCustomWaPhone(e.target.value)}
              placeholder="গ্রাহকের WhatsApp নম্বর লিখুন (যেমন: 018XXXXXXXX)"
              className="w-full min-h-[38px] bg-white border border-amber-300 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-emerald-600"
            />
          )}

          {feedback && (
            <div className="p-2.5 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-950 text-xs font-bold">
              {feedback}
            </div>
          )}
        </div>

        {/* Printable Due Payment Card Body */}
        <div
          id="printable-receipt"
          className="relative bg-gradient-to-b from-[#fff7ed] via-white to-[#eff6ff] overflow-hidden"
        >
          {/* Top Banner Header */}
          <div className="relative px-5 sm:px-7 pt-5 pb-4 bg-gradient-to-r from-white via-[#e6f3ff] to-[#60a5fa]/40 overflow-hidden">
            <div className="relative z-10 flex items-center justify-between gap-2">
              <SCNLogo variant="receipt" size="md" />
              <div className="hidden sm:flex items-center gap-2 opacity-90">
                <div className="relative w-16 h-16 rounded-full bg-gradient-to-tr from-rose-600 to-amber-500 p-1 shadow-lg flex items-center justify-center border-2 border-white">
                  <BadgeDollarSign className="w-9 h-9 text-white" />
                </div>
              </div>
            </div>

            <div className="mt-3 -mx-7 h-3 relative">
              <svg viewBox="0 0 1200 40" preserveAspectRatio="none" className="w-full h-full">
                <path d="M0,15 Q300,40 600,18 T1200,12 L1200,40 L0,40 Z" fill="#0d47a1" />
                <path d="M0,25 Q350,0 700,22 T1200,18 L1200,32 Q700,35 350,15 T0,32 Z" fill="#ef4444" />
              </svg>
            </div>
          </div>

          <div className="px-5 sm:px-7 py-4 space-y-4">
            {/* Meta Bar */}
            <div className="flex flex-wrap items-center justify-between bg-[#092b6b] text-white rounded-xl overflow-hidden shadow-md border border-blue-900">
              <div className="flex flex-wrap items-center gap-4 sm:gap-6 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-amber-300 shrink-0" />
                  <div>
                    <div className="text-[10px] text-sky-200 leading-none">Notice Ref :</div>
                    <div className="font-mono font-extrabold text-amber-300 text-sm flex items-center gap-1 mt-0.5">
                      <span>{noticeRef}</span>
                      <button
                        type="button"
                        onClick={handleCopyRef}
                        className="no-print text-sky-300 hover:text-white cursor-pointer"
                        title="Copy Notice Ref"
                      >
                        {copiedId ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="hidden sm:block h-7 w-[1px] bg-white/20"></div>

                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-sky-300 shrink-0" />
                  <div>
                    <div className="text-[10px] text-sky-200 leading-none">Billing Month :</div>
                    <div className="font-bold text-white text-sm mt-0.5">
                      {currentMonth} • {formattedDate}
                    </div>
                  </div>
                </div>
              </div>

              <div className="w-full sm:w-auto bg-gradient-to-r from-rose-600 to-red-500 px-5 py-2.5 border-t-2 sm:border-t-0 sm:border-l-4 border-amber-300 flex items-center justify-center">
                <span className="font-black italic tracking-wider text-sm sm:text-base text-white drop-shadow">
                  BILL DUE NOTICE
                </span>
              </div>
            </div>

            {/* Client Details & Package Split */}
            <div className="bg-white/90 border border-blue-200 rounded-2xl p-4 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-8 space-y-1.5 text-xs sm:text-[13px] md:border-r md:border-blue-200 md:pr-4">
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-[#092b6b]">Client ID</span>
                  <span className="col-span-8 font-bold text-slate-900 font-mono">: {client.id}</span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-[#092b6b]">Client Name</span>
                  <span className="col-span-8 font-bold text-slate-900">: {client.clientName}</span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-[#092b6b]">Father's Name</span>
                  <span className="col-span-8 font-medium text-slate-800">
                    : {client.fatherName && client.fatherName !== '-' ? client.fatherName : '—'}
                  </span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-[#092b6b]">Address / Area</span>
                  <span className="col-span-8 font-medium text-slate-800">
                    : {formatClientAddress(client)}
                  </span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-[#092b6b]">Mobile</span>
                  <span className="col-span-8 font-bold font-mono text-slate-900">
                    : {client.mobile || '—'}
                  </span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4 font-bold text-[#092b6b]">
                    {isDish ? 'STB / Line' : 'IP / PPPoE'}
                  </span>
                  <span className="col-span-8 font-bold font-mono text-[#0d47a1]">
                    : {client.pppoeUsername}{' '}
                    {client.ipAddress && client.ipAddress !== client.pppoeUsername
                      ? `(${client.ipAddress})`
                      : ''}
                  </span>
                </div>
              </div>

              <div className="md:col-span-4 flex flex-col items-center justify-center space-y-2.5 text-center">
                <div className="flex items-center gap-2 text-[#092b6b] font-extrabold text-sm">
                  {isDish ? (
                    <Tv className="w-6 h-6 text-purple-600" />
                  ) : (
                    <Wifi className="w-6 h-6 text-[#0284c7]" />
                  )}
                  <span>{client.packageSpeed}</span>
                </div>

                <div className="w-full py-2 px-4 rounded-xl bg-gradient-to-r from-[#0d47a1] to-[#0284c7] text-white shadow-md">
                  <span className="text-xl font-black">৳ {netMonthlyBill || client.monthlyFee}</span>
                  <span className="text-xs font-semibold opacity-90"> / Month</span>
                  {discountApplied > 0 && (
                    <div className="text-[10px] font-bold text-amber-200 mt-0.5">
                      প্যাকেজ ৳{packageFee} − ছাড় ৳{discountApplied}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs font-bold text-[#092b6b]">
                  <span>Bill Status :</span>
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-600 text-white font-black text-xs shadow">
                    <span>DUE (বকেয়া)</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Middle Split: Due Ledger Table + Due Seal & QR */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-8 bg-white border border-blue-200 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#092b6b] text-white font-bold">
                      <th className="py-2.5 px-4 text-left border-r border-blue-800">
                        Due Breakdown
                      </th>
                      <th className="py-2.5 px-4 text-right w-36">Amount (৳)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-semibold text-slate-800 tabular-nums">
                    <tr>
                      <td className="py-2.5 px-4 flex items-center gap-2 border-r border-slate-200">
                        <Calendar className="w-4 h-4 text-amber-600" />
                        <span>Previous Due (পূর্ব বকেয়া)</span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono">৳ {previousDue}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-4 flex items-center gap-2 border-r border-slate-200">
                        <Calendar className="w-4 h-4 text-blue-600" />
                        <span>{currentMonth} Package Fee</span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono">৳ {packageFee}</td>
                    </tr>
                    {discountApplied > 0 && (
                      <tr className="bg-emerald-50/70 text-emerald-800 font-bold">
                        <td className="py-2 px-4 flex items-center gap-2 border-r border-emerald-200">
                          <BadgeDollarSign className="w-4 h-4 text-emerald-700" />
                          <span>Admin Discount (মাসিক ছাড়)</span>
                        </td>
                        <td className="py-2 px-4 text-right font-mono">- ৳ {discountApplied}</td>
                      </tr>
                    )}
                    {creditsApplied > 0 && (
                      <tr className="bg-blue-50 text-blue-900 font-bold">
                        <td className="py-2 px-4 flex items-center gap-2 border-r border-blue-200">
                          <CheckCircle2 className="w-4 h-4 text-blue-700" />
                          <span>Paid / Advance Adjusted (সমন্বয়)</span>
                        </td>
                        <td className="py-2 px-4 text-right font-mono">- ৳ {creditsApplied}</td>
                      </tr>
                    )}
                    <tr className="bg-rose-50 text-rose-800 font-black">
                      <td className="py-3 px-4 flex items-center gap-2 border-r border-rose-200">
                        <Calculator className="w-4 h-4 text-rose-700" />
                        <span>Total Payable Due (মোট বকেয়া)</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-base text-rose-700">
                        ৳ {totalDue}
                      </td>
                    </tr>
                    <tr className="bg-amber-50 text-amber-950 font-bold">
                      <td className="py-2.5 px-4 border-r border-amber-200">
                        bKash / Nagad Payment Number
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-black">
                        {businessNumber}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Right 4 cols: Due Seal + QR */}
              <div className="md:col-span-4 flex flex-col items-center justify-center space-y-3 py-1">
                <div className="relative flex flex-col items-center">
                  <div className="w-28 h-28 rounded-full bg-gradient-to-br from-rose-600 to-red-700 border-4 border-dashed border-rose-200 shadow-lg flex flex-col items-center justify-center text-white text-center p-2">
                    <span className="text-[10px] font-bold leading-tight uppercase">Total Due</span>
                    <span className="text-xl font-black leading-tight tabular-nums">৳{totalDue}</span>
                    <span className="text-[11px] font-bold mt-0.5">বকেয়া বিল</span>
                  </div>
                  <div className="-mt-3 px-5 py-1 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-400 text-[#092b6b] font-black text-xs shadow border border-amber-500">
                    PLEASE PAY
                  </div>
                </div>

                {qrDataUrl && (
                  <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-amber-200 shadow-sm">
                    <img src={qrDataUrl} alt="Due Bill QR" className="w-16 h-16" />
                    <div className="bg-[#092b6b] text-white text-[10px] font-bold px-2.5 py-2 rounded-lg text-center leading-tight">
                      Scan for
                      <br />
                      Due Details
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Payment Notice & Authorized Strip */}
            <div className="bg-[#e6f0fa] border border-blue-200 rounded-2xl p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center text-xs">
              <div className="sm:col-span-5 space-y-0.5 sm:border-r sm:border-blue-300 sm:pr-3">
                <div className="text-[11px] font-black text-rose-700">বিল পরিশোধের অনুরোধ:</div>
                <div className="font-extrabold text-[#092b6b]">
                  bKash / Nagad: <span className="font-mono">{businessNumber}</span>
                </div>
                <div className="text-[10px] text-slate-700">
                  রেফারেন্সে আপনার Client ID ({client.id}) দিন এবং পেমেন্ট শেষে রশিদ বুঝে নিন।
                </div>
              </div>

              <div className="sm:col-span-4 space-y-0.5">
                <div className="text-[10px] text-[#0d47a1] font-semibold">Authorized By :</div>
                <div className="font-black text-[#092b6b] text-sm">MD. JABED Hossain</div>
                <div className="flex items-center gap-1.5 text-slate-800 font-bold font-mono text-[11px]">
                  <Phone className="w-3 h-3 text-[#092b6b]" />
                  <span>{businessNumber}</span>
                </div>
                <div className="flex items-start gap-1 text-[10px] text-slate-700 leading-tight">
                  <MapPin className="w-3 h-3 text-[#092b6b] shrink-0 mt-0.5" />
                  <span>Jabed Telecom, School Market, Shilok Bazer, Ranguniya.</span>
                </div>
              </div>

              <div className="sm:col-span-3 text-center flex flex-col items-center justify-end">
                <div className="font-signature text-2xl text-[#092b6b] leading-none">
                  Jabed Hossain
                </div>
                <div className="w-32 border-t border-[#092b6b] mt-1 pt-0.5">
                  <div className="font-bold text-[#092b6b] text-[10px]">Proprietor</div>
                  <div className="text-[9px] font-semibold text-slate-700">SCN – Shilok Cable Network</div>
                </div>
              </div>
            </div>
          </div>

          {/* Navy Footer */}
          <div className="bg-[#06245c] text-white px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold">
              <Headphones className="w-4 h-4 text-sky-300" />
              <span>24/7 Support</span>
            </div>
            <div className="text-center text-[11px] font-bold text-amber-300">
              অনুগ্রহ করে নির্ধারিত সময়ের মধ্যে বিল পরিশোধ করুন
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
