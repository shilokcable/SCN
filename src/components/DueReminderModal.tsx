import React, { useMemo, useState } from 'react';
import { BusinessLine, Client, WhatsAppConfig } from '../types/isp';
import {
  getClientTotalDue,
  getPublicWebsiteUrl,
  getRemindedTodayMap,
  markClientRemindedToday,
} from '../utils/storage';
import {
  canShareReceiptFiles,
  generateDueCardJpg,
  resolveClientWhatsAppNumber,
  sendWhatsAppDueCardViaServer,
  shareOrOpenWhatsAppWithDueCard,
} from '../utils/receiptImage';
import { formatClientAddress } from '../utils/institutionalBill';
import {
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  FileImage,
  MessageCircle,
  Search,
  X,
} from 'lucide-react';

interface DueReminderModalProps {
  businessLine: BusinessLine;
  currentMonth: string;
  clients: Client[];
  whatsAppConfig: WhatsAppConfig;
  serverWaConfigured?: boolean;
  onOpenDueCard?: (client: Client) => void;
  onClose: () => void;
}

export const DueReminderModal: React.FC<DueReminderModalProps> = ({
  businessLine,
  currentMonth,
  clients,
  whatsAppConfig,
  serverWaConfigured = false,
  onOpenDueCard,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('all');
  const [remindedMap, setRemindedMap] = useState<Record<string, string>>(() =>
    getRemindedTodayMap()
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sendingClientId, setSendingClientId] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [template, setTemplate] = useState<string>(
    'সম্মানিত {name}{fatherLine} (ID: {id}, ঠিকানা: {address}), আপনার {service} সংযোগের {month} মাসের বিল বাবদ মোট ৳{due} বকেয়া রয়েছে। সংযোগ সচল রাখতে দ্রুত বিল পরিশোধ করার অনুরোধ রইল। ধন্যবাদ — SCN ({office})'
  );

  const isDish = businessLine === 'dish';
  const today = new Date().toISOString().slice(0, 10);

  const dueClients = useMemo(
    () =>
      clients
        .filter((c) => c.status === 'active' && getClientTotalDue(c, currentMonth) > 0)
        .sort((a, b) => getClientTotalDue(b, currentMonth) - getClientTotalDue(a, currentMonth)),
    [clients, currentMonth]
  );

  const areas = useMemo(() => {
    const s = new Set<string>();
    dueClients.forEach((c) => c.area && s.add(c.area));
    return Array.from(s).sort();
  }, [dueClients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dueClients.filter((c) => {
      if (areaFilter !== 'all' && c.area !== areaFilter) return false;
      if (!q) return true;
      return (
        c.clientName.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.mobile.includes(q) ||
        c.pppoeUsername.toLowerCase().includes(q)
      );
    });
  }, [dueClients, areaFilter, search]);

  const totalDueSum = filtered.reduce((s, c) => s + getClientTotalDue(c, currentMonth), 0);
  const remindedTodayCount = filtered.filter((c) => remindedMap[c.id] === today).length;

  const buildMessage = (c: Client) => {
    const due = getClientTotalDue(c, currentMonth);
    const father = c.fatherName && c.fatherName.trim() !== '-' ? c.fatherName.trim() : '';
    const fatherLine = father ? ` (পিতা: ${father})` : '';
    const address = formatClientAddress(c);
    const websiteUrl = getPublicWebsiteUrl();
    const text = template
      .replace(/\{name\}/g, c.clientName)
      .replace(/\{father\}/g, father || '—')
      .replace(/\{fatherLine\}/g, fatherLine)
      .replace(/\{address\}/g, address)
      .replace(/\{id\}/g, c.id)
      .replace(/\{pppoe\}/g, c.pppoeUsername)
      .replace(/\{month\}/g, currentMonth)
      .replace(/\{due\}/g, String(due))
      .replace(/\{service\}/g, isDish ? 'Dish কেবল টিভি' : 'WiFi ইন্টারনেট')
      .replace(/\{office\}/g, whatsAppConfig.businessNumber || '01815528967')
      .replace(/\{website\}/g, websiteUrl);
    return text.includes(websiteUrl)
      ? text
      : `${text}\n🌐 ওয়েবসাইট ও অনলাইন বিল: ${websiteUrl}`;
  };

  const supportsFileShare = canShareReceiptFiles();

  const handleSendWhatsApp = async (c: Client, preferShareSheet = false) => {
    const phone = resolveClientWhatsAppNumber(c);
    const msg = buildMessage(c);
    const businessNum = whatsAppConfig.businessNumber || '01815528967';
    setSendingClientId(c.id);
    setStatusFeedback(null);

    try {
      if (serverWaConfigured && phone && !preferShareSheet) {
        const srvRes = await sendWhatsAppDueCardViaServer(
          c,
          currentMonth,
          businessNum,
          undefined,
          msg
        );
        if (srvRes.ok) {
          const next = markClientRemindedToday(c.id);
          setRemindedMap(next);
          setStatusFeedback(`✅ ${c.clientName}: ${srvRes.message}`);
          return;
        }
      }

      const generated = await generateDueCardJpg(c, currentMonth, businessNum);
      const res = await shareOrOpenWhatsAppWithDueCard(
        c,
        currentMonth,
        businessNum,
        generated,
        undefined,
        { customCaption: msg, preferShareSheet }
      );
      setStatusFeedback(`${c.clientName}: ${res.message}`);
      if (res.mode !== 'cancelled') {
        const next = markClientRemindedToday(c.id);
        setRemindedMap(next);
      }
    } catch {
      setStatusFeedback(`${c.clientName}-এর বকেয়া কার্ড JPG পাঠানো যায়নি।`);
    } finally {
      setSendingClientId(null);
    }
  };

  const handleCopyText = (c: Client) => {
    const msg = buildMessage(c);
    navigator.clipboard.writeText(msg);
    const next = markClientRemindedToday(c.id);
    setRemindedMap(next);
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/75 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
        <div
          className={`px-5 py-4 text-white flex items-center justify-between ${
            isDish ? 'bg-[#2d1054]' : 'bg-[#0f2347]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <BellRing className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-sm sm:text-base font-bold">
                বকেয়া রিমাইন্ডার সেন্টার ({isDish ? 'Dish' : 'WiFi'} · {currentMonth})
              </h2>
              <p className="text-xs text-slate-300 tabular-nums">
                বকেয়া গ্রাহক: {filtered.length} জন · মোট বকেয়া ৳{totalDueSum.toLocaleString('en-IN')} · আজ রিমাইন্ড: {remindedTodayCount} জন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Message Template Editor */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="font-bold text-slate-800">মেসেজ টেমপ্লেট (সাথে বকেয়া কার্ড JPG যাবে)</label>
              <span className="text-[11px] text-slate-500 font-mono">
                {'{name}'}, {'{id}'}, {'{month}'}, {'{due}'}, {'{service}'}, {'{office}'}
              </span>
            </div>
            <textarea
              rows={2}
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-600"
            />
          </div>

          {statusFeedback && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
              {statusFeedback}
            </div>
          )}

          {/* Search & Area Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নাম, আইডি বা মোবাইল খুঁজুন..."
                className="w-full min-h-[38px] bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 text-xs text-slate-900"
              />
            </div>
            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="min-h-[38px] bg-slate-50 border border-slate-200 rounded-lg px-3 text-xs font-semibold text-slate-800"
            >
              <option value="all">সকল এলাকা</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          {/* Client List */}
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
              এই মুহূর্তে রিমাইন্ডার দেওয়ার মতো কোনো বকেয়া গ্রাহক নেই।
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {filtered.map((c) => {
                const due = getClientTotalDue(c, currentMonth);
                const isReminded = remindedMap[c.id] === today;
                const isCopied = copiedId === c.id;
                const isSending = sendingClientId === c.id;

                return (
                  <div
                    key={c.id}
                    className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
                      isReminded ? 'bg-emerald-50/40' : 'bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span className="truncate">{c.clientName}</span>
                        {isReminded && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> আজ পাঠানো হয়েছে
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        <span className="font-mono">{c.id}</span> · {formatClientAddress(c)} · {c.mobile}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-sm font-bold text-rose-700 mr-1">
                        ৳{due.toLocaleString('en-IN')}
                      </span>
                      {onOpenDueCard && (
                        <button
                          type="button"
                          onClick={() => onOpenDueCard(c)}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileImage className="w-3.5 h-3.5" />
                          <span>JPG কার্ড</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyText(c)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>কপি হয়েছে</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>SMS কপি</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendWhatsApp(c, false)}
                        disabled={isSending}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{isSending ? 'প্রস্তুত হচ্ছে...' : 'সরাসরি চ্যাট'}</span>
                      </button>
                      {!serverWaConfigured && supportsFileShare && (
                        <button
                          type="button"
                          onClick={() => handleSendWhatsApp(c, true)}
                          disabled={isSending}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 disabled:opacity-60 text-emerald-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>JPG Share</span>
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
    </div>
  );
};
