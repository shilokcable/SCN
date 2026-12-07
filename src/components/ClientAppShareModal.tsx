import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Copy, Check, ExternalLink, Smartphone, Share2, Download } from 'lucide-react';

interface ClientAppShareModalProps {
  onClose: () => void;
}

export const ClientAppShareModal: React.FC<ClientAppShareModalProps> = ({ onClose }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const clientAppUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/client/` : '/client/';

  useEffect(() => {
    QRCode.toDataURL(clientAppUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#3b0764',
        light: '#ffffff',
      },
    })
      .then(setQrDataUrl)
      .catch((err) => console.error('QR generation failed:', err));
  }, [clientAppUrl]);

  const handleCopy = () => {
    navigator.clipboard.writeText(clientAppUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'SCN Client - গ্রাহক অ্যাপ',
          text: 'Shilok Cable Network গ্রাহক অ্যাপ ইনস্টল করুন (বিল, রশিদ ও সাপোর্ট):',
          url: clientAppUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    handleCopy();
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = 'SCN-Client-App-QR.png';
    link.click();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-purple-200 shadow-2xl overflow-hidden pb-safe">
        <div className="w-10 h-1.5 bg-purple-200 rounded-full mx-auto mt-3 sm:hidden" />

        <div className="bg-gradient-to-r from-[#3b0764] via-[#5b21b6] to-[#6d28d9] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/client-pwa-192x192.png"
              alt="SCN Client"
              className="w-10 h-10 rounded-xl border border-white/25 shadow"
            />
            <div>
              <h3 className="text-sm sm:text-base font-black">গ্রাহকের আলাদা Android App</h3>
              <p className="text-[11px] text-purple-200">SCN Client • অ্যাডমিন/কালেক্টর থেকে সম্পূর্ণ আলাদা</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 text-purple-950 space-y-1">
            <div className="font-extrabold flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-purple-700" />
              <span>গ্রাহকদের জন্য পৃথক অ্যাপ লিংক:</span>
            </div>
            <p className="text-[11px] text-purple-800">
              এই লিংকটি গ্রাহকদের দিলে তারা শুধু তাদের নিজস্ব <strong>SCN Client App</strong> দেখতে ও ফোনে ইনস্টল করতে পারবেন। এতে অ্যাডমিন, কালেক্টর বা টেকনিশিয়ান পোর্টাল থাকবে না।
            </p>
          </div>

          {/* QR Code */}
          <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-[#faf5ff] border border-purple-100">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="SCN Client App QR Code"
                className="w-44 h-44 rounded-xl border border-purple-200 bg-white p-2 shadow-xs"
              />
            ) : (
              <div className="w-44 h-44 rounded-xl bg-purple-100 animate-pulse" />
            )}
            <span className="text-[11px] font-bold text-purple-900 mt-2">
              গ্রাহক মোবাইল ক্যামেরা দিয়ে স্ক্যান করে অ্যাপ ইনস্টল করতে পারবেন
            </span>
          </div>

          {/* URL Copy Box */}
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <input
              type="text"
              readOnly
              value={clientAppUrl}
              className="flex-1 bg-transparent font-mono text-[11px] text-slate-800 focus:outline-none truncate"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[36px] px-3 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'কপিড' : 'কপি'}</span>
            </button>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>শেয়ার</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadQr}
              className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 rounded-xl bg-purple-100 hover:bg-purple-200 text-purple-900 font-bold cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>QR সেভ</span>
            </button>
            <a
              href="/client/"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#0b3b8c] hover:bg-blue-700 text-white font-bold"
            >
              <ExternalLink className="w-4 h-4" />
              <span>ওপেন</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
