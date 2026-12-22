import React, { useMemo, useState } from 'react';
import {
  X,
  Megaphone,
  MessageCircle,
  CheckCircle2,
  Copy,
  Download,
  Users,
} from 'lucide-react';
import { BusinessLine, Client, WhatsAppConfig } from '../types/isp';
import { getClientTotalDue, getPublicWebsiteUrl, getSubAreasForArea } from '../utils/storage';
import { formatClientAddress } from '../utils/institutionalBill';
import { formatBdWhatsAppNumber } from '../utils/receiptImage';

interface BulkBroadcastModalProps {
  clients: Client[];
  areas: string[];
  currentMonth: string;
  businessLine: BusinessLine;
  whatsAppConfig: WhatsAppConfig;
  onClose: () => void;
}

const TEMPLATES = [
  {
    id: 'due_notice',
    label: 'বকেয়া বিল স্মরণিকা',
    body: `আসসালামু আলাইকুম {name} ({id}),\nপিতার নাম: {father}\nঠিকানা: {address}\n\nআপনার {month} মাসের ইন্টারনেট বিল ও পূর্বের বকেয়া বাবদ মোট *৳{due}* বাকি রয়েছে। সংযোগ নিরবচ্ছিন্ন রাখতে অনুগ্রহ করে দ্রুত বিল পরিশোধ করুন।\n\nধন্যবাদান্তে,\nSCN - Shilok Cable Network\nঅফিস/বিকাশ: {office}`,
  },
  {
    id: 'maintenance',
    label: 'ফাইবার মেইনটেন্যান্স নোটিশ',
    body: `প্রিয় {name},\n{address} এলাকায় ফাইবার অপটিক মেইনটেন্যান্স কাজের জন্য আজ সাময়িকভাবে ইন্টারনেট সেবা বিঘ্নিত হতে পারে। কাজ শেষ হওয়া মাত্রই লাইন সচল হবে। সাময়িক অসুবিধার জন্য আমরা আন্তরিকভাবে দুঃখিত।\n\n- SCN (Shilok Cable Network)\nহেল্পলাইন: {office}`,
  },
  {
    id: 'eid_greeting',
    label: 'উৎসব / সাধারণ শুভেচ্ছা',
    body: `প্রিয় গ্রাহক {name} ({id}),\nSCN - Shilok Cable Network পরিবারের পক্ষ থেকে আপনাকে ও আপনার পরিবারকে জানাই আন্তরিক শুভেচ্ছা! দ্রুতগতির ইন্টারনেট ও যেকোনো সহায়তার জন্য আমাদের হেল্পলাইনে যোগাযোগ করুন: {office}`,
  },
];

export const BulkBroadcastModal: React.FC<BulkBroadcastModalProps> = ({
  clients,
  areas,
  currentMonth,
  businessLine,
  whatsAppConfig,
  onClose,
}) => {
  const [selectedArea, setSelectedArea] = useState<string>('ALL');
  const [selectedSubArea, setSelectedSubArea] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'active' | 'due' | 'prev_due' | 'all'>('due');
  const [messageTemplate, setMessageTemplate] = useState<string>(TEMPLATES[0].body);
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());
  const [copiedFlag, setCopiedFlag] = useState(false);

  const subAreaOptions = useMemo(() => {
    if (selectedArea === 'ALL') return [];
    return getSubAreasForArea(selectedArea, businessLine);
  }, [selectedArea, businessLine]);

  const targetClients = useMemo(() => {
    return clients.filter((c) => {
      if (selectedArea !== 'ALL' && (c.area || '').trim() !== selectedArea) return false;
      if (
        selectedSubArea !== 'ALL' &&
        (c.subArea || '').trim().toLowerCase() !== selectedSubArea.trim().toLowerCase()
      ) {
        return false;
      }
      const due = getClientTotalDue(c, currentMonth);
      if (statusFilter === 'active') return c.status === 'active';
      if (statusFilter === 'due') return c.status === 'active' && due > 0;
      if (statusFilter === 'prev_due') return c.status === 'active' && (c.previousDue || 0) > 0;
      return true;
    });
  }, [clients, selectedArea, selectedSubArea, statusFilter, currentMonth]);

  const interpolateMessage = (client: Client): string => {
    const due = getClientTotalDue(client, currentMonth);
    const fullAddr = formatClientAddress(client);
    const father = client.fatherName && client.fatherName !== '-' ? client.fatherName : '-';
    const websiteUrl = getPublicWebsiteUrl();
    const text = messageTemplate
      .replace(/\{name\}/g, client.clientName)
      .replace(/\{id\}/g, client.id)
      .replace(/\{pppoe\}/g, client.pppoeUsername || client.id)
      .replace(/\{father\}/g, father)
      .replace(/\{address\}/g, fullAddr)
      .replace(/\{due\}/g, String(due))
      .replace(/\{month\}/g, currentMonth)
      .replace(/\{office\}/g, whatsAppConfig.businessNumber || '01815528967')
      .replace(/\{website\}/g, websiteUrl);
    return text.includes(websiteUrl)
      ? text
      : `${text}\n🌐 ওয়েবসাইট ও অনলাইন বিল: ${websiteUrl}`;
  };

  const handleMarkSent = (id: string) => {
    setSentIds((prev) => new Set(prev).add(id));
  };

  const handleCopyAllNumbers = async () => {
    const nums = targetClients
      .map((c) => formatBdWhatsAppNumber(c.mobile))
      .filter((n): n is string => Boolean(n));
    const unique = Array.from(new Set(nums)).join(', ');
    if (!unique) return;
    try {
      await navigator.clipboard.writeText(unique);
      setCopiedFlag(true);
      setTimeout(() => setCopiedFlag(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleDownloadCsv = () => {
    const headers = ['ID', 'Name', 'Mobile', 'WhatsApp', 'Area', 'SubArea', 'Due', 'Message'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = targetClients.map((c) =>
      [
        c.id,
        c.clientName,
        c.mobile,
        formatBdWhatsAppNumber(c.mobile) || '',
        c.area,
        c.subArea || '',
        getClientTotalDue(c, currentMonth),
        interpolateMessage(c),
      ]
        .map(esc)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SCN_Broadcast_List_${selectedArea}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewClient = targetClients[0] || clients[0];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#061838] via-[#0b3b8c] to-[#0f52ba] text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
              <Megaphone className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold">
                বাল্ক WhatsApp ব্রডকাস্ট ও নোটিশ সেন্টার
              </h2>
              <p className="text-xs text-blue-100">
                এলাকা, পাড়া বা বকেয়া ফিল্টার করে একসাথে সকল গ্রাহককে ব্যক্তিগত মেসেজ পাঠান
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 bg-slate-50/50">
          {/* Filters */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-600 mb-1">এলাকা নির্বাচন</label>
              <select
                value={selectedArea}
                onChange={(e) => {
                  setSelectedArea(e.target.value);
                  setSelectedSubArea('ALL');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800"
              >
                <option value="ALL">সকল এলাকা</option>
                {areas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-600 mb-1">সাব-এলাকা / পাড়া</label>
              <select
                value={selectedSubArea}
                disabled={selectedArea === 'ALL' || subAreaOptions.length === 0}
                onChange={(e) => setSelectedSubArea(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 disabled:bg-slate-100"
              >
                <option value="ALL">সকল পাড়া</option>
                {subAreaOptions.map((sa) => (
                  <option key={sa} value={sa}>
                    {sa}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-600 mb-1">টার্গেট গ্রাহক ধরন</label>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'active' | 'due' | 'prev_due' | 'all')
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800"
              >
                <option value="due">সক্রিয় বকেয়া গ্রাহক</option>
                <option value="prev_due">পূর্বের বকেয়া (২+ মাস)</option>
                <option value="active">সকল ACTIVE গ্রাহক</option>
                <option value="all">সকল গ্রাহক</option>
              </select>
            </div>

            <div className="flex flex-col justify-end gap-1.5">
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 font-black text-[#0b3b8c]">
                <span className="flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" /> টার্গেট:
                </span>
                <span className="tabular-nums">{targetClients.length} জন</span>
              </div>
            </div>
          </div>

          {/* Template Editor & Live Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-900">মেসেজ টেমপ্লেট</span>
                <div className="flex flex-wrap gap-1">
                  {TEMPLATES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setMessageTemplate(t.body)}
                      className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#0b3b8c] text-[11px] font-bold border border-blue-200 cursor-pointer"
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={6}
                value={messageTemplate}
                onChange={(e) => setMessageTemplate(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
              <div className="flex flex-wrap gap-1 text-[10px]">
                {['{name}', '{id}', '{pppoe}', '{father}', '{address}', '{due}', '{month}', '{office}'].map(
                  (tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setMessageTemplate((prev) => `${prev} ${tag}`)}
                      className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 font-mono font-bold text-slate-700 cursor-pointer"
                    >
                      {tag}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between space-y-3">
              <div>
                <div className="text-xs font-black text-slate-900 mb-2">
                  প্রিভিউ ({previewClient ? previewClient.clientName : 'উদাহরণ'})
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-slate-800 max-h-44 overflow-y-auto">
                  {previewClient ? interpolateMessage(previewClient) : messageTemplate}
                </pre>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyAllNumbers}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedFlag ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>নম্বর কপি হয়েছে</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>সব নম্বর কপি</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-[#0b3b8c] flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV লিস্ট</span>
                </button>
              </div>
            </div>
          </div>

          {/* Recipient Queue */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs font-extrabold text-slate-800">
              <span>গ্রাহক তালিকা ({targetClients.length} জন)</span>
              <span className="text-emerald-700 tabular-nums">
                পাঠানো হয়েছে: {sentIds.size} জন
              </span>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {targetClients.length === 0 ? (
                <div className="py-8 text-center text-xs font-bold text-slate-500">
                  এই ফিল্টারে কোনো গ্রাহক পাওয়া যায়নি।
                </div>
              ) : (
                targetClients.map((client) => {
                  const waDigits = formatBdWhatsAppNumber(client.mobile);
                  const due = getClientTotalDue(client, currentMonth);
                  const sent = sentIds.has(client.id);
                  const msg = interpolateMessage(client);
                  const href = waDigits
                    ? `https://api.whatsapp.com/send?phone=${waDigits}&text=${encodeURIComponent(
                        msg
                      )}`
                    : undefined;
                  return (
                    <div
                      key={client.id}
                      className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs ${
                        sent ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                          <span>
                            #{client.serial} · {client.clientName}
                          </span>
                          <span className="font-mono text-[11px] text-[#0b3b8c]">
                            ({client.pppoeUsername || client.id})
                          </span>
                          {sent && (
                            <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                              পাঠানো হয়েছে ✓
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {client.area}
                          {client.subArea ? ` (${client.subArea})` : ''} · {client.mobile} · বকেয়া: ৳
                          {due}
                        </div>
                      </div>

                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleMarkSent(client.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap ${
                            sent
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#25D366] hover:bg-[#1ebe5d] text-white'
                          }`}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>{sent ? 'আবার পাঠান' : 'WhatsApp পাঠান'}</span>
                        </a>
                      ) : (
                        <span className="text-[11px] text-rose-600 font-bold">
                          সঠিক মোবাইল নেই
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
