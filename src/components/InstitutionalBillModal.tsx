import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Client, WhatsAppConfig } from '../types/isp';
import {
  InstitutionalBillLineItem,
  INSTITUTIONAL_MESSAGE_PRESETS,
  amountToWordsEn,
  computeInstitutionalBillBreakdown,
  formatClientAddress,
} from '../utils/institutionalBill';
import { getClientTotalDue } from '../utils/storage';
import { toBanglaDigits } from '../utils/months';
import {
  GeneratedReceiptImage,
  InstitutionalBillExportPayload,
  canShareReceiptFiles,
  downloadReceiptBlob,
  generateInstitutionalBillJpg,
  resolveClientWhatsAppNumber,
  sendWhatsAppInstitutionalBillViaServer,
  shareOrOpenWhatsAppWithInstitutionalBill,
} from '../utils/receiptImage';
import { SCNLogo } from './SCNLogo';
import {
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  Globe,
  Headphones,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';

interface InstitutionalBillModalProps {
  initialClient: Client | null;
  clients: Client[];
  currentMonth: string;
  whatsAppConfig?: WhatsAppConfig;
  serverWaConfigured?: boolean;
  onClose: () => void;
}

function formatInputDateToDisplay(isoDate: string): string {
  if (!isoDate) return new Date().toLocaleDateString('en-GB');
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
}

function addDaysIso(baseDate: Date, days: number): string {
  const d = new Date(baseDate.getTime());
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const SCNOfficialSealSvg: React.FC<{ dateText: string }> = ({ dateText }) => (
  <svg
    viewBox="0 0 180 180"
    className="w-28 h-28 sm:w-32 sm:h-32 -rotate-8 select-none drop-shadow-xs"
    role="img"
    aria-label="SCN Official Seal"
  >
    <defs>
      <path id="scn-seal-top-arc" d="M 24,90 A 66,66 0 1,1 156,90" />
      <path id="scn-seal-bottom-arc" d="M 156,92 A 66,66 0 1,1 24,92" />
    </defs>

    {/* Paper ink wash */}
    <circle cx="90" cy="90" r="82" fill="rgba(239, 246, 255, 0.72)" />

    {/* Outer rings */}
    <circle cx="90" cy="90" r="81" fill="none" stroke="#1e3a8a" strokeWidth="3.5" />
    <circle cx="90" cy="90" r="74" fill="none" stroke="#1d4ed8" strokeWidth="1.2" />
    <circle
      cx="90"
      cy="90"
      r="49"
      fill="none"
      stroke="#1d4ed8"
      strokeWidth="1.4"
      strokeDasharray="4 3"
    />

    {/* Curved Ring Text */}
    <text
      fill="#1e3a8a"
      fontSize="10.2"
      fontWeight="800"
      letterSpacing="1.6"
      fontFamily="Plus Jakarta Sans, Arial, sans-serif"
    >
      <textPath href="#scn-seal-top-arc" startOffset="50%" textAnchor="middle">
        SHILOK CABLE NETWORK
      </textPath>
    </text>

    <text
      fill="#1e3a8a"
      fontSize="9.2"
      fontWeight="700"
      letterSpacing="1.4"
      fontFamily="Plus Jakarta Sans, Arial, sans-serif"
    >
      <textPath href="#scn-seal-bottom-arc" startOffset="50%" textAnchor="middle">
        SHILOK BAZAR • RANGUNIA
      </textPath>
    </text>

    {/* Star ornaments */}
    <text x="27" y="94" fill="#b91c1c" fontSize="11" fontWeight="bold" textAnchor="middle">
      ★
    </text>
    <text x="153" y="94" fill="#b91c1c" fontSize="11" fontWeight="bold" textAnchor="middle">
      ★
    </text>

    {/* Center Seal Banner */}
    <rect x="26" y="75" width="128" height="27" rx="4" fill="#1e3a8a" />
    <text
      x="90"
      y="93"
      fill="#ffffff"
      fontSize="13.5"
      fontWeight="900"
      letterSpacing="1.3"
      textAnchor="middle"
      fontFamily="Plus Jakarta Sans, Arial, sans-serif"
    >
      SCN OFFICIAL
    </text>

    {/* Date & Approval */}
    <text
      x="90"
      y="67"
      fill="#1e3a8a"
      fontSize="9.5"
      fontWeight="800"
      textAnchor="middle"
      fontFamily="JetBrains Mono, monospace"
    >
      {dateText}
    </text>
    <text
      x="90"
      y="116"
      fill="#b91c1c"
      fontSize="9.5"
      fontWeight="900"
      letterSpacing="0.8"
      textAnchor="middle"
      fontFamily="Plus Jakarta Sans, Arial, sans-serif"
    >
      VERIFIED BILL
    </text>
  </svg>
);

export const InstitutionalBillModal: React.FC<InstitutionalBillModalProps> = ({
  initialClient,
  clients,
  currentMonth,
  whatsAppConfig,
  serverWaConfigured = false,
  onClose,
}) => {
  const defaultClient = initialClient || clients[0] || null;
  const [selectedClientId, setSelectedClientId] = useState<string>(defaultClient?.id || '');
  const [clientSearch, setClientSearch] = useState('');
  const [onlyDueFilter, setOnlyDueFilter] = useState(false);
  const [showSetupDrawer, setShowSetupDrawer] = useState(true);

  useEffect(() => {
    if (initialClient?.id) {
      setSelectedClientId(initialClient.id);
    }
  }, [initialClient?.id]);

  const dueClientsCount = useMemo(
    () => clients.filter((c) => getClientTotalDue(c, currentMonth) > 0).length,
    [clients, currentMonth]
  );

  const filteredClientOptions = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    const baseList = onlyDueFilter
      ? clients.filter((c) => getClientTotalDue(c, currentMonth) > 0)
      : clients;
    if (!q) return baseList;

    const matched = baseList.filter(
      (c) =>
        c.clientName.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.pppoeUsername.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        c.area.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        (c.subArea || '').toLowerCase().includes(q) ||
        (c.boxNo || '').toLowerCase().includes(q)
    );

    // Put exact ID / PPPoE matches first so typing an ID selects that exact client immediately
    return matched.sort((a, b) => {
      const aExact =
        a.id.toLowerCase() === q || a.pppoeUsername.toLowerCase() === q ? 0 : 1;
      const bExact =
        b.id.toLowerCase() === q || b.pppoeUsername.toLowerCase() === q ? 0 : 1;
      return aExact - bExact;
    });
  }, [clients, clientSearch, onlyDueFilter, currentMonth]);

  // Keep selectedClientId synchronized whenever search or filter changes so <select> never desyncs from state
  useEffect(() => {
    if (filteredClientOptions.length === 0) return;
    const q = clientSearch.trim().toLowerCase();
    if (q) {
      const exactMatch = filteredClientOptions.find(
        (c) => c.id.toLowerCase() === q || c.pppoeUsername.toLowerCase() === q
      );
      if (exactMatch && exactMatch.id !== selectedClientId) {
        setSelectedClientId(exactMatch.id);
        return;
      }
    }
    const stillVisible = filteredClientOptions.some((c) => c.id === selectedClientId);
    if (!stillVisible) {
      setSelectedClientId(filteredClientOptions[0].id);
    }
  }, [filteredClientOptions, selectedClientId, clientSearch]);

  const client = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || defaultClient,
    [clients, selectedClientId, defaultClient]
  );

  const businessNumber = whatsAppConfig?.businessNumber || '01815528967';

  // Editable invoice fields
  const [billToName, setBillToName] = useState('');
  const [billAddress, setBillAddress] = useState('');
  const [attentionLine, setAttentionLine] = useState('অধ্যক্ষ / ম্যানেজার / হিসাবরক্ষণ কর্মকর্তা');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [issueDateIso, setIssueDateIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDateIso, setDueDateIso] = useState(() => addDaysIso(new Date(), 10));
  const [subjectLine, setSubjectLine] = useState('');
  const [dueMonthsSummary, setDueMonthsSummary] = useState('');
  const [lineItems, setLineItems] = useState<InstitutionalBillLineItem[]>([]);
  const [activePresetId, setActivePresetId] = useState<'standard' | 'overdue' | 'regular'>('standard');
  const [officialMessage, setOfficialMessage] = useState('');
  const [showSeal, setShowSeal] = useState(true);
  const [customWaPhone, setCustomWaPhone] = useState('');
  const [editingWaPhone, setEditingWaPhone] = useState(false);

  // Export & QR states
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [isExportingJpg, setIsExportingJpg] = useState(false);
  const [isSendingWa, setIsSendingWa] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Populate defaults whenever client or currentMonth changes
  useEffect(() => {
    if (!client) return;
    const breakdown = computeInstitutionalBillBreakdown(client, currentMonth);
    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const cleanId = client.id.replace(/[^A-Z0-9-]/gi, '').slice(-6);
    const inv = `SCN-BILL-${ym}-${cleanId}`;
    const dueSummary = breakdown.dueMonthNames.join(', ');
    const dueDateStr = formatInputDateToDisplay(dueDateIso);
    const hasPreviousArrears = breakdown.previousDue > 0;
    const hasAnyDue = breakdown.totalPayable > 0;
    const defaultPresetId =
      hasPreviousArrears && breakdown.totalPayable > breakdown.netMonthlyBill
        ? 'overdue'
        : hasAnyDue
        ? 'standard'
        : 'regular';
    const presetObj =
      INSTITUTIONAL_MESSAGE_PRESETS.find((p) => p.id === defaultPresetId) ||
      INSTITUTIONAL_MESSAGE_PRESETS[0];

    setBillToName(client.clientName);
    setBillAddress(formatClientAddress(client));
    setInvoiceNo(inv);
    setLineItems(breakdown.items);
    setDueMonthsSummary(dueSummary);
    setSubjectLine(
      hasPreviousArrears
        ? `${currentMonth} মাসের বিল ও পূর্ববর্তী বকেয়া (${dueSummary}) পরিশোধ সংক্রান্ত।`
        : hasAnyDue
        ? `${currentMonth} মাসের ${
            client.businessLine === 'dish' ? 'ডিশ কেবল সেবা' : 'ব্রডব্যান্ড ইন্টারনেট সেবা'
          } বিল পরিশোধ সংক্রান্ত।`
        : `${currentMonth} মাসের মাসিক ${
            client.businessLine === 'dish' ? 'ডিশ কেবল সেবা' : 'ব্রডব্যান্ড ইন্টারনেট সেবা'
          } বিল।`
    );
    setActivePresetId(defaultPresetId);
    setOfficialMessage(
      presetObj.build({
        clientName: client.clientName,
        currentMonth,
        dueMonthsSummary: dueSummary || currentMonth,
        hasPreviousDue: hasPreviousArrears,
        totalPayable: breakdown.totalPayable,
        businessNumber,
        dueDateFormatted: dueDateStr,
      })
    );
    setCustomWaPhone(
      client.mobile && client.mobile !== '-'
        ? client.mobile
        : client.kyc?.emergencyContact || ''
    );
    setEditingWaPhone(false);
    setFeedback(null);
  }, [client, currentMonth, businessNumber]);

  const totalPayable = useMemo(
    () =>
      Math.max(
        0,
        lineItems.reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0)
      ),
    [lineItems]
  );

  const issueDateDisplay = formatInputDateToDisplay(issueDateIso);
  const dueDateDisplay = formatInputDateToDisplay(dueDateIso);

  const applyMessagePreset = (presetId: 'standard' | 'overdue' | 'regular') => {
    if (!client) return;
    const preset =
      INSTITUTIONAL_MESSAGE_PRESETS.find((p) => p.id === presetId) ||
      INSTITUTIONAL_MESSAGE_PRESETS[0];
    setActivePresetId(presetId);
    setOfficialMessage(
      preset.build({
        clientName: billToName || client.clientName,
        currentMonth,
        dueMonthsSummary,
        hasPreviousDue: lineItems.some((i) => i.kind === 'arrears' && i.amount > 0),
        totalPayable,
        businessNumber,
        dueDateFormatted: dueDateDisplay,
      })
    );
  };

  const buildPayload = (): InstitutionalBillExportPayload | null => {
    if (!client) return null;
    return {
      client,
      currentMonth,
      invoiceNo,
      issueDate: issueDateDisplay,
      dueDate: dueDateDisplay,
      billToName: billToName.trim() || client.clientName,
      billAddress: billAddress.trim() || formatClientAddress(client),
      attentionLine: attentionLine.trim() || 'কর্তৃপক্ষ',
      subjectLine: subjectLine.trim(),
      dueMonthsSummary: dueMonthsSummary.trim(),
      officialMessage: officialMessage.trim(),
      items: lineItems,
      totalPayable,
      businessNumber,
      showSeal,
    };
  };

  useEffect(() => {
    if (!client) return;
    let active = true;
    const qrPayload = JSON.stringify({
      org: 'SCN - Shilok Cable Network',
      type: 'INSTITUTIONAL_BILL',
      invoiceNo,
      clientId: client.id,
      billTo: billToName || client.clientName,
      month: currentMonth,
      dueMonths: dueMonthsSummary,
      totalPayable: `${totalPayable} BDT`,
      payTo: businessNumber,
    });

    QRCode.toDataURL(qrPayload, {
      width: 170,
      margin: 1,
      color: { dark: '#0f2347', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(console.error);

    return () => {
      active = false;
    };
  }, [client, invoiceNo, billToName, currentMonth, dueMonthsSummary, totalPayable, businessNumber]);

  if (!client) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75">
        <div className="bg-white rounded-2xl p-6 max-w-md w-full text-center space-y-4">
          <p className="text-sm font-bold text-slate-800">কোনো গ্রাহক পাওয়া যায়নি।</p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
          >
            বন্ধ করুন
          </button>
        </div>
      </div>
    );
  }

  const isDish = client.businessLine === 'dish';
  const resolvedWaPhone = resolveClientWhatsAppNumber(client, customWaPhone);
  const supportsFileShare = canShareReceiptFiles();

  const handleCopyInvoiceNo = () => {
    navigator.clipboard.writeText(invoiceNo);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const handleDownloadJpg = async () => {
    const payload = buildPayload();
    if (!payload) return;
    setIsExportingJpg(true);
    try {
      const generated: GeneratedReceiptImage = await generateInstitutionalBillJpg(payload);
      downloadReceiptBlob(generated.blob, generated.fileName);
      setFeedback('প্রাতিষ্ঠানিক অফিশিয়াল বিল JPG ডাউনলোড হয়েছে।');
    } catch {
      setFeedback('JPG তৈরি করতে সমস্যা হয়েছে।');
    } finally {
      setIsExportingJpg(false);
    }
  };

  const handleSendWhatsApp = async (preferShareSheet = false) => {
    const payload = buildPayload();
    if (!payload) return;
    setIsSendingWa(true);
    try {
      if (serverWaConfigured && resolvedWaPhone && !preferShareSheet) {
        const srvRes = await sendWhatsAppInstitutionalBillViaServer(payload, customWaPhone);
        if (srvRes.ok) {
          setFeedback(`✅ ${srvRes.message}`);
          setIsSendingWa(false);
          return;
        }
      }

      const res = await shareOrOpenWhatsAppWithInstitutionalBill(
        payload,
        null,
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

  const handleUpdateLine = (id: string, patch: Partial<InstitutionalBillLineItem>) => {
    setLineItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleAddLine = () => {
    setLineItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        monthLabel: currentMonth,
        description: 'অতিরিক্ত সেবা / চার্জ',
        amount: 0,
        kind: 'custom',
      },
    ]);
  };

  const handleRemoveLine = (id: string) => {
    setLineItems((prev) => prev.filter((item) => item.id !== id));
  };

  const fullAddress = billAddress.trim() || formatClientAddress(client);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto print:static print:inset-auto print:block print:p-0 print:bg-white print:overflow-visible">
      <div className="relative w-full max-w-[860px] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-4 print:max-w-full print:w-full print:rounded-none print:border-0 print:shadow-none print:my-0">
        <style>{`
          @media print {
            @page { size: A4 portrait; margin: 7mm; }
            #printable-receipt {
              break-inside: avoid;
              page-break-inside: avoid;
            }
          }
        `}</style>

        {/* Top Sticky Control Bar (no-print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-[#0f2347] text-white">
          <div className="flex items-center gap-2 min-w-0">
            <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-bold text-xs sm:text-sm text-white truncate">
              প্রাতিষ্ঠানিক অফিশিয়াল বিল / Invoice জেনারেটর
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSetupDrawer((v) => !v)}
              className="min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold cursor-pointer transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
              <span>কাস্টমাইজ</span>
              {showSetupDrawer ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSendWhatsApp(false)}
              disabled={isSendingWa}
              className="min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-[#052e16] text-xs font-bold cursor-pointer transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>
                {isSendingWa
                  ? 'প্রস্তুত...'
                  : resolvedWaPhone
                  ? `WhatsApp (+${resolvedWaPhone.slice(-11)})`
                  : 'WhatsApp'}
              </span>
            </button>

            {!serverWaConfigured && supportsFileShare && (
              <button
                type="button"
                onClick={() => handleSendWhatsApp(true)}
                disabled={isSendingWa}
                className="min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>JPG Share</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadJpg}
              disabled={isExportingJpg}
              className="min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExportingJpg ? '...' : 'JPG'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[36px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0f2347] text-xs font-black cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>প্রিন্ট / A4 PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-300 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Collapsible Setup & Customization Drawer (no-print) */}
        {showSetupDrawer && (
          <div className="no-print bg-slate-50 border-b border-slate-200 p-4 space-y-4">
            {/* Client Picker Row */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-5">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-[11px] font-bold text-slate-600">
                      প্রতিষ্ঠান / গ্রাহক খুঁজুন (ID / নাম / ঠিকানা)
                    </label>
                    <button
                      type="button"
                      onClick={() => setOnlyDueFilter((v) => !v)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                        onlyDueFilter
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {onlyDueFilter
                        ? `শুধু বকেয়া (${dueClientsCount}) ✓`
                        : `বকেয়া ফিল্টার (${dueClientsCount})`}
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      placeholder="ID (যেমন SCN-0012), নাম বা ঠিকানা লিখুন..."
                      className="w-full min-h-[38px] pl-8 pr-8 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                    {clientSearch && (
                      <button
                        type="button"
                        onClick={() => setClientSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        title="Clear Search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="md:col-span-7">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    বিলের জন্য গ্রাহক নির্বাচন করুন ({filteredClientOptions.length} জন)
                  </label>
                  <select
                    value={client.id}
                    onChange={(e) => setSelectedClientId(e.target.value)}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    {filteredClientOptions.length === 0 ? (
                      <option value={client.id}>কোনো ম্যাচিং গ্রাহক পাওয়া যায়নি</option>
                    ) : (
                      filteredClientOptions.map((c) => {
                        const cTotalDue = getClientTotalDue(c, currentMonth);
                        return (
                          <option key={c.id} value={c.id}>
                            {c.id} — {c.clientName} ({formatClientAddress(c)}
                            {cTotalDue > 0 ? ` · মোট বকেয়া ৳${cTotalDue}` : ' · ৳0'})
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>
              </div>

              {/* Quick clickable match list when searching so user can pick exact client with 1 click */}
              {clientSearch.trim() && filteredClientOptions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {filteredClientOptions.slice(0, 6).map((c) => {
                    const cTotalDue = getClientTotalDue(c, currentMonth);
                    const isSelected = c.id === client.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedClientId(c.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#0f2347] text-white border-[#0f2347]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
                        }`}
                      >
                        <span className="font-mono font-bold">{c.id}</span> · {c.clientName}
                        {cTotalDue > 0 ? ` (বকেয়া ৳${cTotalDue})` : ''}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Live selected-client verification strip */}
              <div className="px-3 py-2 rounded-lg bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700">
                <div>
                  <span className="font-bold text-[#0f2347]">নির্বাচিত ID: {client.id}</span>
                  <span className="mx-1.5 text-slate-300">·</span>
                  <span>ঠিকানা: <strong>{formatClientAddress(client)}</strong></span>
                </div>
                <div className="font-mono font-bold tabular-nums">
                  পূর্ব বকেয়া: <span className="text-amber-700">৳{client.previousDue || 0}</span>
                  <span className="mx-1.5 text-slate-300">|</span>
                  মোট বকেয়া: <span className={totalPayable > 0 ? 'text-rose-700' : 'text-emerald-700'}>৳{totalPayable}</span>
                </div>
              </div>
            </div>

            {/* Institutional Header Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  প্রতিষ্ঠানের নাম / প্রাপক (Bill To)
                </label>
                <input
                  type="text"
                  value={billToName}
                  onChange={(e) => setBillToName(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  ঠিকানা / এলাকা (Address)
                </label>
                <input
                  type="text"
                  value={billAddress}
                  onChange={(e) => setBillAddress(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  মনোযোগ / পদবি (Attention)
                </label>
                <input
                  type="text"
                  value={attentionLine}
                  onChange={(e) => setAttentionLine(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  বিল ইস্যু তারিখ
                </label>
                <input
                  type="date"
                  value={issueDateIso}
                  onChange={(e) => setIssueDateIso(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  পরিশোধের শেষ তারিখ
                </label>
                <input
                  type="date"
                  value={dueDateIso}
                  onChange={(e) => setDueDateIso(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  বিলের বিষয় (Subject)
                </label>
                <input
                  type="text"
                  value={subjectLine}
                  onChange={(e) => setSubjectLine(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  বকেয়া ও বিলিং মাসের নাম (উল্লেখযোগ্য)
                </label>
                <input
                  type="text"
                  value={dueMonthsSummary}
                  onChange={(e) => setDueMonthsSummary(e.target.value)}
                  placeholder="যেমন: নভেম্বর ২০২৬, ডিসেম্বর ২০২৬"
                  className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-rose-800 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="md:col-span-2 flex items-end">
                <label className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 flex items-center justify-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSeal}
                    onChange={(e) => setShowSeal(e.target.checked)}
                    className="accent-blue-700"
                  />
                  <span>SCN সীলমোহর</span>
                </label>
              </div>
            </div>

            {/* Editable Line Items */}
            <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  মাস অনুযায়ী বিলের হিসাব (এডিট বা নতুন লাইন যোগ করতে পারবেন)
                </span>
                <button
                  type="button"
                  onClick={handleAddLine}
                  className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>লাইন যোগ</span>
                </button>
              </div>

              <div className="space-y-1.5">
                {lineItems.map((item) => (
                  <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={item.monthLabel}
                      onChange={(e) => handleUpdateLine(item.id, { monthLabel: e.target.value })}
                      placeholder="মাসের নাম"
                      className="col-span-4 sm:col-span-3 min-h-[32px] px-2 py-1 rounded border border-slate-200 text-xs font-semibold text-slate-900"
                    />
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => handleUpdateLine(item.id, { description: e.target.value })}
                      placeholder="বিবরণ"
                      className="col-span-5 sm:col-span-6 min-h-[32px] px-2 py-1 rounded border border-slate-200 text-xs text-slate-700"
                    />
                    <input
                      type="number"
                      value={item.amount}
                      onChange={(e) =>
                        handleUpdateLine(item.id, { amount: Number(e.target.value) || 0 })
                      }
                      className="col-span-2 min-h-[32px] px-2 py-1 rounded border border-slate-200 text-xs font-mono font-bold text-right text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(item.id)}
                      className="col-span-1 min-h-[32px] flex items-center justify-center text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                      title="মুছুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Message Presets & Textarea */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-slate-600">
                  অফিশিয়াল বার্তা / অনুরোধ (প্রতিষ্ঠানের জন্য)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {INSTITUTIONAL_MESSAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyMessagePreset(preset.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                        activePresetId === preset.id
                          ? 'bg-[#0f2347] text-white border-[#0f2347]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                value={officialMessage}
                onChange={(e) => setOfficialMessage(e.target.value)}
                className="w-full p-2.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 leading-relaxed focus:outline-none focus:border-blue-600"
              />
            </div>

            {/* Optional WhatsApp override + Feedback */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-600 font-semibold">
                  WhatsApp নম্বর: <strong className="font-mono">{resolvedWaPhone || 'নেই'}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setEditingWaPhone((v) => !v)}
                  className="text-blue-700 font-bold underline cursor-pointer"
                >
                  {editingWaPhone ? 'বন্ধ করুন' : 'নম্বর পরিবর্তন'}
                </button>
              </div>
              {editingWaPhone && (
                <input
                  type="text"
                  value={customWaPhone}
                  onChange={(e) => setCustomWaPhone(e.target.value)}
                  placeholder="018XXXXXXXX"
                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-mono font-bold"
                />
              )}
            </div>

            {feedback && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
                {feedback}
              </div>
            )}
          </div>
        )}

        {/* ==================== PRINTABLE A4 FORMAL INVOICE ==================== */}
        <div id="printable-receipt" className="bg-white text-slate-900">
          {/* Formal Letterhead */}
          <div className="bg-[#0f2347] text-white px-6 sm:px-8 py-5 border-b-4 border-amber-500">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <SCNLogo variant="receipt" size="md" />
                <div className="text-xs text-slate-200 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>Jabed Telecom, School Market, Shilok Bazar, Rangunia, Chattogram</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-bold text-amber-300">Hotline: {businessNumber}</span>
                </div>
              </div>

              <div className="bg-white text-[#0f2347] px-5 py-3 rounded-lg text-center shrink-0 border border-slate-200">
                <div className="text-base font-black tracking-wide leading-none">OFFICIAL BILL</div>
                <div className="text-[11px] font-bold text-amber-700 mt-1">
                  প্রাতিষ্ঠানিক মাসিক ইনভয়েস
                </div>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {/* Invoice Metadata Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Invoice Reference
                </div>
                <div className="font-mono font-bold text-[#0f2347] text-sm mt-0.5 flex items-center gap-1.5">
                  <span>{invoiceNo}</span>
                  <button
                    type="button"
                    onClick={handleCopyInvoiceNo}
                    className="no-print text-slate-400 hover:text-slate-700 cursor-pointer"
                    title="Copy Invoice No"
                  >
                    {copiedId ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  চলতি বিল মাস (Billing Month)
                </div>
                <div className="font-bold text-[#0f2347] text-sm mt-0.5">{currentMonth}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  ইস্যু তারিখ (Issue Date)
                </div>
                <div className="font-mono font-bold text-slate-900 text-sm mt-0.5">
                  {issueDateDisplay}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  শেষ তারিখ (Due Date)
                </div>
                <div className="font-mono font-bold text-rose-700 text-sm mt-0.5">
                  {dueDateDisplay}
                </div>
              </div>
            </div>

            {/* Recipient & Connection Information */}
            <div className="grid grid-cols-1 md:grid-cols-12 border border-slate-200 rounded-lg overflow-hidden text-xs">
              <div className="md:col-span-7 p-4 space-y-1.5 md:border-r border-b md:border-b-0 border-slate-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#1e3a8a]">
                  বিল প্রাপক (Bill To)
                </div>
                <div className="text-base font-extrabold text-slate-900">{billToName}</div>
                {attentionLine && (
                  <div className="text-slate-700">
                    <span className="font-semibold text-slate-500">মনোযোগ:</span> {attentionLine}
                  </div>
                )}
                <div className="text-slate-700">
                  <span className="font-semibold text-slate-500">ঠিকানা ও এলাকা:</span>{' '}
                  {fullAddress || 'Shilok, Rangunia'}
                </div>
                <div className="text-slate-700 font-mono">
                  <span className="font-sans font-semibold text-slate-500">মোবাইল:</span>{' '}
                  {client.mobile && client.mobile !== '-' ? client.mobile : '—'}
                </div>
                {client.fatherName && client.fatherName !== '-' && (
                  <div className="text-slate-700">
                    <span className="font-semibold text-slate-500">পিতা / প্রতিনিধি:</span>{' '}
                    {client.fatherName}
                  </div>
                )}
              </div>

              <div className="md:col-span-5 p-4 bg-slate-50/70 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#1e3a8a]">
                  সংযোগের তথ্য (Connection Info)
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-5 text-slate-500 font-semibold">Client ID</span>
                  <span className="col-span-7 font-mono font-bold text-[#0f2347]">: {client.id}</span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-5 text-slate-500 font-semibold">
                    {isDish ? 'Card / Line' : 'IP / PPPoE'}
                  </span>
                  <span className="col-span-7 font-mono font-bold text-slate-900 break-all">
                    : {client.pppoeUsername}
                    {client.ipAddress && client.ipAddress !== client.pppoeUsername
                      ? ` (${client.ipAddress})`
                      : ''}
                  </span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-5 text-slate-500 font-semibold">প্যাকেজ</span>
                  <span className="col-span-7 font-semibold text-slate-900">
                    : {client.packageSpeed || (isDish ? 'Dish TV' : 'Broadband')} (৳{client.monthlyFee}/মাস)
                  </span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-5 text-slate-500 font-semibold">সংযোগ স্ট্যাটাস</span>
                  <span className="col-span-7 font-bold text-slate-900">
                    :{' '}
                    <span
                      className={
                        client.status === 'active' ? 'text-emerald-700' : 'text-rose-700'
                      }
                    >
                      {client.status === 'active' ? 'ACTIVE (চালু)' : 'INACTIVE (বন্ধ)'}
                    </span>
                  </span>
                </div>
                {client.paidUntilMonth && (
                  <div className="grid grid-cols-12">
                    <span className="col-span-5 text-slate-500 font-semibold">সর্বশেষ পেইড</span>
                    <span className="col-span-7 font-semibold text-emerald-700">
                      : {client.paidUntilMonth}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Subject & Explicit Due Months Breakdown */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs space-y-1">
              <div>
                <span className="font-bold text-[#0f2347]">বিষয়: </span>
                <span className="font-semibold text-slate-800">{subjectLine}</span>
              </div>
              {dueMonthsSummary && (
                <div className="text-rose-800">
                  <span className="font-bold">বকেয়া ও বিলিং মাসসমূহের বিবরণ: </span>
                  <span className="font-extrabold">{dueMonthsSummary}</span>
                </div>
              )}
            </div>

            {/* Itemized Month-by-Month Billing Table */}
            <div className="border border-slate-300 rounded-lg overflow-hidden">
              <table className="w-full text-xs sm:text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#0f2347] text-white">
                    <th className="py-2.5 px-3 text-center w-14 border-r border-slate-700">ক্রমিক</th>
                    <th className="py-2.5 px-3 text-left w-40 border-r border-slate-700">
                      মাসের নাম (Month)
                    </th>
                    <th className="py-2.5 px-3 text-left border-r border-slate-700">
                      সেবার বিবরণ (Description)
                    </th>
                    <th className="py-2.5 px-4 text-right w-32">টাকা (৳)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 tabular-nums">
                  {lineItems.map((item, idx) => {
                    const isNegative = item.amount < 0;
                    const isArrears = item.kind === 'arrears';
                    return (
                      <tr
                        key={item.id}
                        className={
                          isNegative
                            ? 'bg-emerald-50/70 text-emerald-900'
                            : isArrears
                            ? 'bg-amber-50/60 text-amber-950'
                            : idx % 2 === 0
                            ? 'bg-white'
                            : 'bg-slate-50/40'
                        }
                      >
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-500 border-r border-slate-200">
                          {toBanglaDigits(String(idx + 1).padStart(2, '0'))}
                        </td>
                        <td className="py-2.5 px-3 font-bold border-r border-slate-200">
                          {item.monthLabel}
                        </td>
                        <td className="py-2.5 px-3 font-medium border-r border-slate-200">
                          {item.description}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold">
                          {isNegative ? `- ৳ ${Math.abs(item.amount)}` : `৳ ${item.amount}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-blue-50/80 border-t-2 border-[#0f2347]">
                    <td colSpan={3} className="py-3 px-4">
                      <div className="font-extrabold text-[#0f2347] text-xs sm:text-sm">
                        সর্বমোট পরিশোধযোগ্য বিল (Total Payable Amount)
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                        In Words: {amountToWordsEn(totalPayable)}
                      </div>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono text-lg font-black tabular-nums ${
                        totalPayable > 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      ৳ {totalPayable}/-
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Formal Institutional Cover Message */}
            <div className="border border-slate-200 rounded-lg bg-slate-50/70 p-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0f2347] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-amber-600" />
                <span>অফিশিয়াল বার্তা ও অনুরোধ</span>
              </div>
              <p className="text-xs sm:text-[13px] text-slate-800 leading-relaxed whitespace-pre-line">
                {officialMessage}
              </p>
            </div>

            {/* Bottom Verification, SCN Seal Stamp & Authorized Signature */}
            <div className="border border-slate-200 rounded-lg p-4 bg-white grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              {/* Payment Instructions */}
              <div className="sm:col-span-4 space-y-1 text-xs sm:border-r border-slate-200 sm:pr-3">
                <div className="font-bold text-[#0f2347] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>বিল পরিশোধের মাধ্যম</span>
                </div>
                <div className="font-mono font-bold text-slate-900">
                  bKash / Nagad: {businessNumber}
                </div>
                <div className="text-[11px] text-slate-600 leading-snug">
                  পেমেন্ট রেফারেন্সে আপনার Client ID (<strong>{client.id}</strong>) উল্লেখ করুন। নগদ বা
                  চেক/বিকাশ পরিশোধের পর অনুগ্রহ করে অফিসিয়াল রশিদ সংগ্রহ করুন।
                </div>
                <div className="flex items-start gap-1 text-[10px] text-slate-500 pt-1">
                  <MapPin className="w-3 h-3 text-[#0f2347] shrink-0 mt-0.5" />
                  <span>Jabed Telecom, School Market, Shilok Bazar, Rangunia.</span>
                </div>
              </div>

              {/* QR Code Verification */}
              <div className="sm:col-span-2 flex flex-col items-center justify-center text-center">
                {qrDataUrl && (
                  <>
                    <img
                      src={qrDataUrl}
                      alt="Verify Official Bill QR"
                      className="w-20 h-20 border border-slate-200 rounded p-0.5 bg-white"
                    />
                    <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-1">
                      Scan Verify
                    </span>
                  </>
                )}
              </div>

              {/* SCN Official Seal Stamp */}
              <div className="sm:col-span-3 flex items-center justify-center min-h-[116px]">
                {showSeal ? (
                  <SCNOfficialSealSvg dateText={issueDateDisplay} />
                ) : (
                  <div className="text-[10px] text-slate-400 italic">Seal hidden</div>
                )}
              </div>

              {/* Authorized Signatory */}
              <div className="sm:col-span-3 flex flex-col items-center justify-end text-center pt-2">
                <div className="font-signature text-2xl sm:text-3xl text-[#0f2347] leading-none">
                  Jabed Hossain
                </div>
                <div className="w-36 border-t border-slate-800 mt-1.5 pt-1">
                  <div className="font-bold text-[#0f2347] text-xs">MD. JABED Hossain</div>
                  <div className="text-[10px] font-semibold text-slate-600">
                    Proprietor • SCN Network
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 flex items-center justify-center gap-1">
                    <Phone className="w-2.5 h-2.5" />
                    <span>{businessNumber}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Formal Footer Band */}
          <div className="bg-[#0f2347] text-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 font-semibold">
              <Headphones className="w-3.5 h-3.5 text-amber-300" />
              <span>24/7 Corporate Support: {businessNumber}</span>
            </div>
            <div className="font-semibold text-amber-300">
              নির্ধারিত সময়ের মধ্যে বিল পরিশোধের জন্য আন্তরিক ধন্যবাদ
            </div>
            <div className="flex items-center gap-1.5 font-semibold">
              <Globe className="w-3.5 h-3.5 text-sky-300" />
              <span>SCN • Shilok Cable Network</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
