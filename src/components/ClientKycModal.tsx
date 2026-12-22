import React, { useState } from 'react';
import { Client, Collector } from '../types/isp';
import {
  getClientDiscountAmount,
  getClientTotalDue,
  getClientDueMonthsCount,
  isClientTwoOrMoreMonthsDue,
  getRouterManagementUrl,
} from '../utils/storage';
import { SCNLogo } from './SCNLogo';
import { ClientAvatar } from './ClientAvatar';
import { formatConnectionDateTimeBn } from '../utils/receiptImage';
import { formatClientAddress } from '../utils/institutionalBill';
import {
  X,
  ExternalLink,
  Router,
  Phone,
  MapPin,
  Shield,
  Eye,
  EyeOff,
  Copy,
  Check,
  AlertTriangle,
  Ban,
  MessageCircle,
  Clock,
  FileText,
  Calendar,
} from 'lucide-react';

interface ClientKycModalProps {
  client: Client;
  collectors?: Collector[];
  onClose: () => void;
  onEdit?: () => void;
  onOpenBillingLedger?: (client: Client) => void;
  onSendWelcomeCard?: (client: Client) => void;
  onViewStatement?: (client: Client) => void;
}

export const ClientKycModal: React.FC<ClientKycModalProps> = ({
  client,
  collectors = [],
  onClose,
  onEdit,
  onOpenBillingLedger,
  onSendWelcomeCard,
  onViewStatement,
}) => {
  const [showRouterPass, setShowRouterPass] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const isDish = client.businessLine === 'dish';
  const routerUrl = getRouterManagementUrl(client.router, client.ipAddress);
  const discountAmount = getClientDiscountAmount(client);
  const netMonthlyFee = Math.max(0, client.monthlyFee - discountAmount);
  const totalDue = getClientTotalDue(client);
  const isTwoPlusDue = isClientTwoOrMoreMonthsDue(client);
  const dueMonths = getClientDueMonthsCount(client);

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white border border-blue-200 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 text-white ${
            isDish
              ? 'bg-gradient-to-r from-[#4c1d95] to-[#6d28d9]'
              : 'bg-gradient-to-r from-[#0b3b8c] to-[#1354b8]'
          }`}
        >
          <div className="flex items-center gap-3">
            <SCNLogo variant="minimal" size="sm" showTagline={false} />
            <div>
              <h2 className="text-sm font-bold">
                {isDish ? 'ডিশ গ্রাহক প্রোফাইল' : 'গ্রাহক প্রোফাইল ও সম্পূর্ণ KYC রেকর্ড'}
              </h2>
              <span className="text-[11px] font-mono text-amber-300">
                {client.id} • {isDish ? `কার্ড নং: ${client.pppoeUsername}` : client.pppoeUsername}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            {onViewStatement && (
              <button
                type="button"
                onClick={() => onViewStatement(client)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                title="পেমেন্ট স্টেটমেন্ট দেখুন ও প্রিন্ট করুন"
              >
                <FileText className="w-3.5 h-3.5 text-amber-300" />
                <span>স্টেটমেন্ট</span>
              </button>
            )}
            {onSendWelcomeCard && (
              <button
                type="button"
                onClick={() => onSendWelcomeCard(client)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-[#052e16] text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                title="নতুন সংযোগের স্বাগতম মেসেজ ও Client App QR কার্ড WhatsApp-এ পাঠান"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>স্বাগতম ও App QR</span>
              </button>
            )}
            {onOpenBillingLedger && (
              <button
                type="button"
                onClick={() => onOpenBillingLedger(client)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                title="কালেক্টর, পেমেন্ট ও মাসভিত্তিক হিসাব এন্ট্রি করুন"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>পেমেন্ট ও হিসাব</span>
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#092b6b] text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
              >
                তথ্য এডিট
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1 rounded-lg text-sky-200 hover:text-white cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 text-xs max-h-[80vh] overflow-y-auto">
          <div
            className={`flex flex-col sm:flex-row items-center sm:items-start gap-4 p-4 rounded-2xl border ${
              isDish ? 'bg-purple-50/70 border-purple-200' : 'bg-[#eff6ff] border-blue-200'
            }`}
          >
            <ClientAvatar
              name={client.clientName}
              src={isDish ? '' : client.kyc.photoUrl}
              sizeClass="w-20 h-20 rounded-2xl"
              textClass="text-xl"
              accent={isDish ? 'purple' : 'blue'}
            />
            <div className="space-y-1.5 text-center sm:text-left flex-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h3 className="text-lg font-black text-[#092b6b]">{client.clientName}</h3>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold text-white ${
                    client.status === 'active' ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
                >
                  {client.status === 'active' ? '● সংযোগ চালু (ON)' : '● সংযোগ বন্ধ (OFF)'}
                </span>
                {isDish && isTwoPlusDue && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black">
                    <AlertTriangle className="w-3 h-3" />
                    <span>পরপর {dueMonths}+ মাস বকেয়া</span>
                  </span>
                )}
              </div>
              <p className="text-slate-600">
                পিতার নাম: <strong className="text-slate-900">{client.fatherName || '—'}</strong>
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 text-slate-700">
                <a
                  href={`tel:${client.mobile}`}
                  className="flex items-center gap-1 font-mono font-bold text-[#0d47a1] hover:underline"
                >
                  <Phone className="w-3 h-3" />
                  {client.mobile}
                </a>
                <span className="flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-blue-600" />
                  {formatClientAddress(client)}
                </span>
                <span className="flex items-center gap-1 text-emerald-800 font-semibold tabular-nums">
                  <Clock className="w-3 h-3 text-emerald-600" />
                  সংযোগ: {formatConnectionDateTimeBn(client).combinedBn}
                </span>
              </div>
            </div>
          </div>

          {isDish && client.status !== 'active' && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 flex items-center gap-2.5 text-rose-900">
              <Ban className="w-4 h-4 text-rose-600 shrink-0" />
              <div>
                <span className="text-[11px] font-bold block text-rose-700">লাইন বন্ধের কারণ (OFF Note):</span>
                <strong className="text-sm font-black">{client.inactiveReason || 'কারণ উল্লেখ করা হয়নি'}</strong>
              </div>
            </div>
          )}

          {isDish ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-[#f8fbff] rounded-xl border border-purple-200">
                <span className="text-[10px] text-slate-500 block">কার্ড নং / ID</span>
                <span className="font-mono font-black text-[#4c1d95] text-sm mt-0.5 block">
                  {client.pppoeUsername || client.id}
                </span>
                <span className="font-mono text-[10px] text-slate-500 block">{client.id}</span>
              </div>
              <div className="p-3 bg-[#f8fbff] rounded-xl border border-purple-200">
                <span className="text-[10px] text-slate-500 block">এলাকা ও ঠিকানা</span>
                <span className="font-bold text-slate-900 text-xs mt-0.5 block">
                  {formatClientAddress(client)}
                </span>
              </div>
              <div className="p-3 bg-[#f8fbff] rounded-xl border border-purple-200">
                <span className="text-[10px] text-slate-500 block">ডিশ প্যাকেজ</span>
                <span className="font-black text-emerald-700 text-sm mt-0.5 block">৳{netMonthlyFee} / মাস</span>
                <span className="text-[10px] text-purple-700 font-bold block">৳৫০০ জমায় ৩ মাস Paid</span>
              </div>
              <div className="p-3 bg-[#f8fbff] rounded-xl border border-purple-200">
                <span className="text-[10px] text-slate-500 block">কালেক্টর</span>
                <span className="font-bold text-slate-900 text-xs mt-0.5 block">
                  {collectors.find((c) => c.id === client.assignedCollectorId)?.name ||
                    client.assignedCollectorId ||
                    'Sidul Barua'}
                </span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-[#f8fbff] rounded-xl border border-blue-200">
                <span className="text-[10px] text-slate-500 block">প্যাকেজ</span>
                <span className="font-bold text-slate-900 text-sm mt-0.5 block">{client.packageSpeed}</span>
              </div>
              <div className="p-3 bg-[#f8fbff] rounded-xl border border-blue-200">
                <span className="text-[10px] text-slate-500 block">মাসিক বিল</span>
                <span className="font-black text-emerald-700 text-sm mt-0.5 block">৳{netMonthlyFee}</span>
                {discountAmount > 0 && (
                  <span className="text-[10px] text-emerald-800 font-bold block">
                    (৳{client.monthlyFee} − ৳{discountAmount} ছাড়)
                  </span>
                )}
              </div>
              <div className="p-3 bg-[#f8fbff] rounded-xl border border-blue-200">
                <span className="text-[10px] text-slate-500 block">আইপি / PPPoE</span>
                <span className="font-mono font-bold text-[#0d47a1] text-xs mt-0.5 block break-all">
                  {client.ipAddress}
                </span>
                {client.pppoeUsername && client.pppoeUsername !== client.ipAddress && (
                  <span className="font-mono text-[10px] text-slate-600 block break-all">
                    PPPoE: {client.pppoeUsername}
                  </span>
                )}
              </div>
              <div className="p-3 bg-[#f8fbff] rounded-xl border border-blue-200">
                <span className="text-[10px] text-slate-500 block">এলাকা ও বক্স/পাড়া</span>
                <span className="font-bold text-slate-800 text-xs mt-0.5 block">
                  {client.area}
                  {client.subArea?.trim() || client.boxNo?.trim()
                    ? ` · ${client.subArea?.trim() || client.boxNo?.trim()}`
                    : ''}
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 tabular-nums">
            <div>
              <span className="text-[10px] text-slate-500 block">পূর্ব বকেয়া</span>
              <span className="font-extrabold text-amber-700 text-sm mt-0.5 block">৳{client.previousDue || 0}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">চলতি মাসে জমা</span>
              <span className="font-extrabold text-emerald-700 text-sm mt-0.5 block">৳{client.paidThisMonth || 0}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">মোট বকেয়া</span>
              <span className={`font-black text-sm mt-0.5 block ${totalDue > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                {totalDue > 0 ? `৳${totalDue}` : 'পরিশোধিত (৳0)'}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">পেইড পর্যন্ত</span>
              <span className="font-bold text-purple-800 text-xs mt-0.5 block">
                {client.paidUntilMonth ? `${client.paidUntilMonth} পর্যন্ত` : 'নির্ধারিত নয়'}
              </span>
            </div>
          </div>

          {(client.billingLedgerNote || (client.billingOffMonths && client.billingOffMonths.length > 0)) && (
            <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 text-purple-950 space-y-1">
              <div className="font-extrabold text-[11px]">মাসভিত্তিক হিসাব সারাংশ:</div>
              {client.billingLedgerNote && <div className="font-bold">{client.billingLedgerNote}</div>}
              {client.billingOffMonths && client.billingOffMonths.length > 0 && (
                <div className="text-[11px] text-slate-700">
                  বন্ধ (OFF) থাকা মাসসমূহ: <strong>{client.billingOffMonths.join(', ')}</strong>
                </div>
              )}
            </div>
          )}

          {isDish && client.kyc?.notes && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
              <span className="font-bold text-slate-900">নোট: </span>
              <span>{client.kyc.notes}</span>
            </div>
          )}

          {!isDish && (
            <>
              <div className="p-4 rounded-2xl bg-[#eff6ff] border border-blue-300 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Router className="w-4 h-4 text-[#0d47a1]" />
                    <h4 className="font-extrabold text-[#092b6b] text-xs">রাউটার রিমোট অ্যাক্সেস</h4>
                  </div>
                  <a
                    href={routerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0b3b8c] hover:bg-blue-700 text-white text-xs font-bold transition"
                  >
                    <span>Router Manage</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 block">মডেল</span>
                    <span className="text-slate-900 font-bold">{client.router?.model || 'General Router'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">গেটওয়ে আইপি</span>
                    <span className="font-mono text-[#0d47a1] font-bold">
                      {client.router?.ip || '192.168.0.1'}
                      {client.router?.webPort ? `:${client.router.webPort}` : ''}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-500">ইউজারনেম</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(client.router?.username || client.pppoeUsername, 'user')}
                        className="text-[#0d47a1] p-0.5 cursor-pointer"
                      >
                        {copiedField === 'user' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                    <span className="font-mono text-slate-900 font-bold">
                      {client.router?.username || client.pppoeUsername}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-500">পাসওয়ার্ড</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(client.router?.password || client.pppoeUsername, 'pass')}
                          className="text-[#0d47a1] p-0.5 cursor-pointer"
                        >
                          {copiedField === 'pass' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowRouterPass(!showRouterPass)}
                          className="text-[#0d47a1] p-0.5 cursor-pointer"
                        >
                          {showRouterPass ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>
                    <span className="font-mono text-amber-700 font-black">
                      {showRouterPass ? client.router?.password || client.pppoeUsername : '••••••••'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-200 text-[11px]">
                  <span className="text-slate-600">
                    ওয়াইফাই SSID: <strong className="text-slate-900">{client.router?.wifiSsid || 'সেভ করা হয়নি'}</strong>
                  </span>
                  <span className="text-slate-600">
                    ওয়াইফাই কী:{' '}
                    <strong className="text-emerald-700 font-mono">
                      {client.router?.wifiPassword || 'সেভ করা হয়নি'}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#f8fbff] border border-blue-200 space-y-2">
                <h4 className="font-bold text-[#092b6b] text-xs flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-emerald-600" />
                  <span>জাতীয় পরিচয়পত্র ও জরুরি তথ্য</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500">এনআইডি নম্বর: </span>
                    <span className="font-mono font-bold text-[#0d47a1]">
                      {client.kyc.nidNumber || 'সংগৃহীত হয়নি'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">জরুরি যোগাযোগ: </span>
                    <span className="font-mono font-bold text-slate-900">
                      {client.kyc.emergencyContact || 'উল্লেখ নেই'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">পেশা: </span>
                    <span className="text-slate-900">{client.kyc.occupation || 'সেবাগ্রহীতা'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">কালেক্টর: </span>
                    <span className="text-slate-900 font-bold">
                      {collectors.find((c) => c.id === client.assignedCollectorId)?.name ||
                        client.assignedCollectorId ||
                        'Sidul Barua'}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
