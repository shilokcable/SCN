import React, { useState } from 'react';
import { Smartphone, Download, Share, PlusSquare, MoreVertical, CheckCircle2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'banner' | 'button';
  appMode?: 'manager' | 'client';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  appMode,
  className = '',
}) => {
  const { canPromptInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  const resolvedMode: 'manager' | 'client' =
    appMode ||
    (typeof window !== 'undefined' &&
    (window.location.pathname.startsWith('/client') ||
      new URLSearchParams(window.location.search).get('app') === 'client')
      ? 'client'
      : 'manager');

  const isClient = resolvedMode === 'client';
  const appIcon = isClient ? '/client-pwa-192x192.png' : '/pwa-192x192.png';
  const appTitle = isClient ? 'SCN Client Android App' : 'SCN Android App';

  if (isInstalled) return null;

  const handleClick = async () => {
    if (canPromptInstall) {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') {
        setShowGuideModal(true);
      }
    } else {
      setShowGuideModal(true);
    }
  };

  return (
    <>
      {variant === 'banner' ? (
        <button
          type="button"
          onClick={handleClick}
          className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl text-white shadow-md hover:brightness-110 transition cursor-pointer min-h-[52px] ${
            isClient
              ? 'bg-gradient-to-r from-[#3b0764] via-[#5b21b6] to-[#7c3aed]'
              : 'bg-gradient-to-r from-[#092b6b] via-[#1354b8] to-[#0284c7]'
          } ${className}`}
        >
          <div className="flex items-center gap-3 text-left min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold truncate">
                {isClient ? 'SCN Client App ইনস্টল করুন' : 'Android App ইনস্টল করুন (Install App)'}
              </div>
              <div className="text-[11px] text-sky-100 truncate">
                {isClient
                  ? 'বিল, রশিদ ও সাপোর্টের জন্য ফোনের হোম স্ক্রিনে সেভ করুন'
                  : canPromptInstall
                  ? 'এক ক্লিকে ফোনের হোম স্ক্রিনে ফুল-স্ক্রিন অ্যাপ হিসেবে সেভ করুন'
                  : 'অফলাইন সাপোর্ট ও দ্রুত বিলিংয়ের জন্য ফোনে ইনস্টল করুন'}
              </div>
            </div>
          </div>
          <span className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-400 text-[#092b6b] font-black text-xs flex items-center gap-1">
            <Download className="w-3.5 h-3.5" />
            <span>Install</span>
          </span>
        </button>
      ) : variant === 'button' ? (
        <button
          type="button"
          onClick={handleClick}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow transition cursor-pointer ${className}`}
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{isClient ? 'Install SCN Client App' : 'Install Android App'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          title="Android App হিসেবে ফোনে ইনস্টল করুন"
          className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#062052] text-xs font-black shadow transition cursor-pointer ${className}`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">App Install</span>
        </button>
      )}

      {showGuideModal && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-blue-200 shadow-2xl overflow-hidden animate-in slide-in-from-bottom-6 duration-200 pb-safe">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3 sm:hidden" />

            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-3">
                <img
                  src={appIcon}
                  alt={appTitle}
                  className="w-11 h-11 rounded-2xl shadow-sm border border-blue-100"
                />
                <div>
                  <h3 className="text-sm font-black text-[#092b6b]">{appTitle} ইনস্টল</h3>
                  <p className="text-[11px] text-slate-500">হোম স্ক্রিনে নেটিভ অ্যাপের মতো চালু করুন</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              {canPromptInstall ? (
                <div className="space-y-3">
                  <p className="font-semibold text-slate-700">
                    আপনার ব্রাউজার সরাসরি অ্যাপ ইনস্টলেশন সমর্থন করছে। নিচের বাটনে চাপ দিন:
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      await promptInstall();
                      setShowGuideModal(false);
                    }}
                    className={`w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl text-white font-black text-sm shadow-lg cursor-pointer ${
                      isClient
                        ? 'bg-gradient-to-r from-[#4c1d95] to-[#7c3aed]'
                        : 'bg-gradient-to-r from-[#0b3b8c] to-[#0284c7]'
                    }`}
                  >
                    <Download className="w-4 h-4" />
                    <span>এখনই ইনস্টল করুন</span>
                  </button>
                </div>
              ) : isIOS ? (
                <div className="space-y-3 bg-blue-50/70 p-4 rounded-2xl border border-blue-100">
                  <div className="font-extrabold text-[#092b6b] text-xs">iPhone / iPad (Safari):</div>
                  <div className="flex items-start gap-2.5">
                    <Share className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span>১. Safari-র নিচে <strong>Share</strong> বাটনে ট্যাপ করুন।</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <PlusSquare className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span>২. স্ক্রল করে <strong>"Add to Home Screen"</strong> সিলেক্ট করে Add দিন।</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 bg-blue-50/70 p-4 rounded-2xl border border-blue-100">
                  <div className="font-extrabold text-[#092b6b] text-xs">Android Chrome-এ ইনস্টল করার নিয়ম:</div>
                  <div className="flex items-start gap-2.5">
                    <MoreVertical className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span>১. ডানদিকে উপরে Chrome মেনু (<strong>⋮</strong>) আইকনে ট্যাপ করুন।</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Smartphone className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      ২. <strong>"Install app"</strong> অথবা <strong>"Add to Home screen"</strong> অপশনে ট্যাপ করে <strong>Install</strong> দিন।
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5 text-emerald-800 pt-1">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      ইনস্টল হয়ে গেলে ফোনের App Drawer-এ {isClient ? 'SCN Client' : 'SCN'} আইকন থেকে অফলাইনেও ব্যবহার করতে পারবেন।
                    </span>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs cursor-pointer"
              >
                ঠিক আছে, বুঝেছি
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
