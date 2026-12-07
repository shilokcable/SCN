import React, { useEffect, useState } from 'react';
import { WhatsAppConfig } from '../types/isp';
import {
  MessageCircle,
  Save,
  X,
  CheckCircle2,
  Smartphone,
  Info,
  Download,
} from 'lucide-react';
import { downloadReceiptBlob, generateReceiptJpg } from '../utils/receiptImage';

interface WhatsAppSettingsModalProps {
  config: WhatsAppConfig;
  onSave: (updated: WhatsAppConfig) => void;
  onClose: () => void;
}

export const WhatsAppSettingsModal: React.FC<WhatsAppSettingsModalProps> = ({
  config,
  onSave,
  onClose,
}) => {
  const [form, setForm] = useState<WhatsAppConfig>({ ...config });
  const [serverStatus, setServerStatus] = useState<{
    checked: boolean;
    configured: boolean;
    provider: string;
  }>({ checked: false, configured: false, provider: 'none' });
  const [isGeneratingSample, setIsGeneratingSample] = useState(false);

  useEffect(() => {
    fetch('/api/whatsapp/status')
      .then((r) => r.json())
      .then((data: { configured?: boolean; provider?: string }) => {
        setServerStatus({
          checked: true,
          configured: Boolean(data.configured),
          provider: data.provider || 'none',
        });
      })
      .catch(() => {
        setServerStatus({ checked: true, configured: false, provider: 'none' });
      });
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(form);
    onClose();
  };

  const handleDownloadSampleJpg = async () => {
    setIsGeneratingSample(true);
    try {
      const sample = await generateReceiptJpg(
        {
          id: 'RCP-202611-0001',
          businessLine: 'wifi',
          clientId: 'SCN-0001',
          clientName: 'Sample Client',
          pppoeUsername: '192.168.10.10',
          collectorId: 'C1',
          collectorName: 'Sidul Barua',
          amount: 500,
          month: 'নভেম্বর ২০২৬',
          date: new Date().toISOString(),
          method: 'Cash',
          previousDueAtPayment: 500,
          newDueRemaining: 0,
          status: 'completed',
        },
        undefined
      );
      downloadReceiptBlob(sample.blob, sample.fileName);
    } finally {
      setIsGeneratingSample(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white border border-emerald-200 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        <div className="bg-gradient-to-r from-[#065f46] to-[#059669] text-white px-5 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="w-5 h-5 text-emerald-200" />
            <div>
              <h2 className="text-sm sm:text-base font-black">WhatsApp অটো JPG রশিদ সেটআপ</h2>
              <p className="text-[11px] text-emerald-100">
                বিল জমা হওয়ার সাথে সাথে গ্রাহকের WhatsApp-এ JPG রশিদ পাঠানো
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-emerald-100 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
          {/* Server Auto-Send Capability Indicator */}
          <div
            className={`p-3.5 rounded-2xl border flex items-start gap-2.5 ${
              serverStatus.configured
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            {serverStatus.configured ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <div className="font-black">
                {serverStatus.configured
                  ? `অটো WhatsApp Cloud API সক্রিয় (${serverStatus.provider})`
                  : 'বর্তমান মোড: ১-ক্লিক ডিরেক্ট JPG শেয়ার + WhatsApp চ্যাট'}
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">
                {serverStatus.configured
                  ? 'কালেক্টর বিল জমা দেওয়া মাত্র ব্যাকগ্রাউন্ডে সরাসরি আপনার বিজনেস WhatsApp থেকে গ্রাহকের WhatsApp নম্বরে JPG রশিদ চলে যাবে।'
                  : 'সাধারণ মোবাইল WhatsApp Business অ্যাপ সরাসরি ব্যাকগ্রাউন্ড অটো-সেন্ড সাপোর্ট করে না — তবে বিল নেওয়ার সাথে সাথেই এই অ্যাপ অফিশিয়াল .JPG রশিদ তৈরি করে ১-ক্লিকে WhatsApp Business-এ পাঠানোর অপশন দেবে।'}
              </p>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-800 mb-1 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
              <span>আপনার Business WhatsApp নম্বর</span>
            </label>
            <input
              type="text"
              value={form.businessNumber}
              onChange={(e) => setForm({ ...form, businessNumber: e.target.value })}
              placeholder="01815528967"
              className="w-full min-h-[42px] bg-[#f8fbff] border border-slate-300 rounded-xl px-3.5 py-2 font-mono font-bold text-slate-900"
              required
            />
            <span className="text-[10px] text-slate-500 mt-1 block">
              রশিদের JPG ও WhatsApp মেসেজের নিচে আপনার এই নম্বরটি হটলাইন হিসেবে যুক্ত থাকবে।
            </span>
          </div>

          <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={form.autoSendOnPayment}
              onChange={(e) => setForm({ ...form, autoSendOnPayment: e.target.checked })}
              className="mt-0.5 w-4 h-4 accent-emerald-600 shrink-0"
            />
            <div>
              <span className="font-extrabold text-slate-900 block">
                বিল এন্ট্রি করার সাথে সাথে WhatsApp JPG রশিদ পাঠান
              </span>
              <span className="text-[11px] text-slate-600">
                WhatsApp Cloud API / Gateway যুক্ত থাকলে বিনা ক্লিকে অটো চলে যাবে; নাহলে রশিদ স্ক্রিনে সরাসরি WhatsApp JPG Share বাটন ওপেন হবে।
              </span>
            </div>
          </label>

          {/* How to enable 100% Zero-Click Background Auto-Send */}
          <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-1.5 text-[11px] text-slate-700">
            <div className="font-extrabold text-[#092b6b]">
              ১০০% বিনা ক্লিকে Auto-Send চালু করতে চাইলে:
            </div>
            <p className="leading-relaxed">
              সার্ভার এনভায়রনমেন্টে (<code>.env</code>) আপনার অফিসিয়াল{' '}
              <strong>Meta WhatsApp Cloud API</strong>-এর{' '}
              <code>WHATSAPP_PHONE_NUMBER_ID</code> ও <code>WHATSAPP_ACCESS_TOKEN</code> অথবা{' '}
              <code>WHATSAPP_GATEWAY_URL</code> সেট করলেই প্রতিটি বিল পেমেন্টের সাথে সাথেই ব্যাকগ্রাউন্ডে গ্রাহকের WhatsApp-এ অটো JPG রশিদ চলে যাবে।
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={handleDownloadSampleJpg}
              disabled={isGeneratingSample}
              className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isGeneratingSample ? 'তৈরি হচ্ছে...' : 'টেস্ট JPG রশিদ দেখুন'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="min-h-[40px] flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold shadow cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>সেভ করুন</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
