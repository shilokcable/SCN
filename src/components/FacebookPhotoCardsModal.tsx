import React, { useEffect, useState } from 'react';
import { WebsitePosterItem, WebsiteSettings } from '../types/isp';
import { compressImageToDataUrl } from '../utils/storage';
import {
  PROMO_CARD_TEMPLATES,
  PromoCardId,
  PromoCardRatio,
  buildFacebookPostCaption,
  renderFacebookPromoCard,
} from '../utils/facebookPromoCards';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Facebook,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Share2,
  Upload,
  X,
} from 'lucide-react';

interface FacebookPhotoCardsModalProps {
  isOpen: boolean;
  settings: WebsiteSettings;
  defaultHotline: string;
  areas: string[];
  activeClientCount: number;
  onPublishPoster?: (poster: WebsitePosterItem) => void;
  onClose: () => void;
}

export const FacebookPhotoCardsModal: React.FC<FacebookPhotoCardsModalProps> = ({
  isOpen,
  settings,
  defaultHotline,
  areas,
  activeClientCount,
  onPublishPoster,
  onClose,
}) => {
  const [selectedCard, setSelectedCard] = useState<PromoCardId>('packages');
  const [ratio, setRatio] = useState<PromoCardRatio>('square');
  const [customHeadline, setCustomHeadline] = useState('');
  const [customSubtext, setCustomSubtext] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [currentBlob, setCurrentBlob] = useState<Blob | null>(null);
  const [currentFileName, setCurrentFileName] = useState('');
  const [isRendering, setIsRendering] = useState(false);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [feedback, setFeedback] = useState('');

  const hotlineNumber = (settings.hotlineNumber || defaultHotline || '01815528967').trim();
  const paymentNumber = (settings.paymentNumber || hotlineNumber).trim();
  const fbUrl = settings.facebookUrl || 'https://www.facebook.com/sctv2jabed';

  const captionText = buildFacebookPostCaption({
    cardId: selectedCard,
    settings,
    hotlineNumber,
    paymentNumber,
    areas,
  });

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsRendering(true);
    setFeedback('');

    renderFacebookPromoCard({
      cardId: selectedCard,
      ratio,
      settings,
      hotlineNumber,
      paymentNumber,
      areas,
      activeClientCount,
      customHeadline,
      customSubtext,
    })
      .then((res) => {
        if (cancelled) return;
        setPreviewUrl(res.dataUrl);
        setCurrentBlob(res.blob);
        setCurrentFileName(res.fileName);
      })
      .catch(() => {
        if (!cancelled) setFeedback('ফটো কার্ড তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
      })
      .finally(() => {
        if (!cancelled) setIsRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    selectedCard,
    ratio,
    settings,
    hotlineNumber,
    paymentNumber,
    areas,
    activeClientCount,
    customHeadline,
    customSubtext,
  ]);

  if (!isOpen) return null;

  const triggerDownload = (dataUrl: string, fileName: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadCurrent = () => {
    if (!previewUrl) return;
    triggerDownload(previewUrl, currentFileName || `SCN_Facebook_${selectedCard}.png`);
    setFeedback('✅ HD ফটো কার্ড ডাউনলোড হয়েছে! এখন Facebook পেজে পোস্ট করুন।');
  };

  const handleDownloadAll = async () => {
    setIsDownloadingAll(true);
    setFeedback('');
    try {
      for (const tpl of PROMO_CARD_TEMPLATES) {
        const res = await renderFacebookPromoCard({
          cardId: tpl.id,
          ratio,
          settings,
          hotlineNumber,
          paymentNumber,
          areas,
          activeClientCount,
        });
        triggerDownload(res.dataUrl, res.fileName);
        await new Promise((r) => setTimeout(r, 320));
      }
      setFeedback('✅ ৫টি Facebook ফটো কার্ডই ডাউনলোড শুরু হয়েছে!');
    } catch {
      setFeedback('সবগুলো কার্ড ডাউনলোড করতে সমস্যা হয়েছে।');
    } finally {
      setIsDownloadingAll(false);
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(captionText);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2200);
    } catch {
      setFeedback('ক্যাপশন কপি করা যায়নি — নিচের বক্স থেকে ম্যানুয়ালি কপি করুন।');
    }
  };

  const handleNativeShare = async () => {
    if (!currentBlob) return;
    const file = new File([currentBlob], currentFileName || 'scn-facebook-card.png', {
      type: 'image/png',
    });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };
    try {
      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: `${settings.companyName} Facebook Card`,
          text: captionText,
        });
        return;
      }
    } catch {
      // user cancelled or unsupported
      return;
    }
    // Fallback: copy caption & download image
    await navigator.clipboard?.writeText(captionText).catch(() => {});
    handleDownloadCurrent();
    setFeedback('ক্যাপশন কপি ও ছবি ডাউনলোড হয়েছে — Facebook পেজে আপলোড করে দিন।');
  };

  const handlePublishCurrentToWebsite = async () => {
    if (!previewUrl || !onPublishPoster) return;
    if ((settings.galleryPosters || []).length >= 12) {
      setFeedback('গ্যালারিতে সর্বোচ্চ ১২টি ছবি রাখা যাবে। ওয়েবসাইট ও অফার → পোস্টার গ্যালারি থেকে পুরনো একটি মুছে দিন।');
      return;
    }
    setIsPublishing(true);
    setFeedback('');
    try {
      const compressed = await compressImageToDataUrl(previewUrl, 1080, 0.78);
      const tplMeta = PROMO_CARD_TEMPLATES.find((t) => t.id === selectedCard);
      onPublishPoster({
        id: `poster-${Date.now()}`,
        title: customHeadline.trim() || tplMeta?.label || 'অফার পোস্টার',
        caption: customSubtext.trim() || tplMeta?.shortDesc || undefined,
        imageUrl: compressed,
        isActive: true,
        createdAt: new Date().toISOString(),
      });
      setFeedback('✅ কার্ডটি মূল ওয়েবসাইটের পোস্টার গ্যালারিতে প্রকাশ করা হয়েছে!');
    } catch {
      setFeedback('ওয়েবসাইটে প্রকাশ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleUploadCustomCard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onPublishPoster) return;
    if (!file.type.startsWith('image/')) {
      setFeedback('শুধুমাত্র ছবির ফাইল (JPG, PNG, WebP) বেছে নিন।');
      return;
    }
    if ((settings.galleryPosters || []).length >= 12) {
      setFeedback('গ্যালারিতে সর্বোচ্চ ১২টি ছবি রাখা যাবে। ওয়েবসাইট ও অফার → পোস্টার গ্যালারি থেকে পুরনো একটি মুছে দিন।');
      return;
    }
    setIsPublishing(true);
    setFeedback('');
    try {
      const compressed = await compressImageToDataUrl(file, 1080, 0.78);
      onPublishPoster({
        id: `poster-${Date.now()}`,
        title: customHeadline.trim() || file.name.replace(/\.[^.]+$/, '') || 'অফার পোস্টার',
        caption: customSubtext.trim() || undefined,
        imageUrl: compressed,
        isActive: true,
        createdAt: new Date().toISOString(),
      });
      setFeedback('✅ আপনার সেভ করা ফটো কার্ড ওয়েবসাইটের গ্যালারিতে প্রকাশ করা হয়েছে!');
    } catch {
      setFeedback('ছবিটি আপলোড করতে সমস্যা হয়েছে।');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Facebook ফটো কার্ড স্টুডিও"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-6xl bg-white rounded-3xl shadow-2xl border border-blue-200 overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#082d6f] via-[#15459e] to-[#1877F2] px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Facebook className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black truncate">
                Facebook পেজের জন্য HD ফটো কার্ড
              </h2>
              <p className="text-[11px] sm:text-xs text-sky-100 truncate">
                আপনার লাইভ প্যাকেজ, অফার, bKash নম্বর ও ওয়েবসাইট QR সহ ৫টি রেডি ফটো কার্ড
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left controls & template picker */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#061d4a] flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-[#1877F2]" />
                    <span>কার্ড ডিজাইন বেছে নিন</span>
                  </span>
                  <div className="inline-flex bg-slate-100 p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setRatio('square')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        ratio === 'square' ? 'bg-white text-[#061d4a] shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      1:1 (Square)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRatio('portrait')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        ratio === 'portrait' ? 'bg-white text-[#061d4a] shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      4:5 (Portrait)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                  {PROMO_CARD_TEMPLATES.map((tpl) => {
                    const active = selectedCard === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setSelectedCard(tpl.id);
                          setCustomHeadline('');
                          setCustomSubtext('');
                        }}
                        className={`text-left p-2.5 rounded-xl border transition flex items-center gap-3 cursor-pointer ${
                          active
                            ? 'bg-blue-50 border-[#1877F2] ring-1 ring-[#1877F2]/30'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <img
                          src={tpl.imageUrl}
                          alt={tpl.label}
                          className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-200"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-slate-900 truncate">
                            {tpl.label}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{tpl.shortDesc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional custom headline override */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="text-xs font-extrabold text-[#061d4a]">
                  নিজের মতো লেখা বদলাতে চাইলে (ঐচ্ছিক)
                </div>
                <input
                  type="text"
                  value={customHeadline}
                  onChange={(e) => setCustomHeadline(e.target.value)}
                  placeholder="কাস্টম শিরোনাম (খালি রাখলে ডিফল্ট থাকবে)"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#1877F2]"
                />
                <input
                  type="text"
                  value={customSubtext}
                  onChange={(e) => setCustomSubtext(e.target.value)}
                  placeholder="কাস্টম সাব-টেক্সট / বিবরণ (ঐচ্ছিক)"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#1877F2]"
                />
              </div>

              {/* Ready Post Caption */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#061d4a]">
                    Facebook পোস্ট ক্যাপশন (রেডি)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCaption}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                  >
                    {copiedCaption ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>কপি হয়েছে</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>ক্যাপশন কপি</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={5}
                  value={captionText}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-[11px] text-slate-700 leading-relaxed resize-none"
                />
              </div>
            </div>

            {/* Right HD Live Preview & Actions */}
            <div className="lg:col-span-7 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-[#0b3b8c]" />
                    <span>লাইভ প্রিভিউ ({ratio === 'portrait' ? '1080×1350' : '1080×1080'} HD)</span>
                  </span>
                  <a
                    href={fbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#1877F2] hover:underline font-bold"
                  >
                    <span>Facebook পেজ খুলুন</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                <div className="relative rounded-2xl overflow-hidden bg-slate-900 flex items-center justify-center min-h-[320px]">
                  {isRendering && (
                    <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center z-10 text-white text-xs font-bold gap-2">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>HD কার্ড তৈরি হচ্ছে...</span>
                    </div>
                  )}
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt="Facebook promotional card preview"
                      className="w-full max-h-[540px] object-contain"
                    />
                  )}
                </div>

                {feedback && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold text-center">
                    {feedback}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadCurrent}
                    disabled={!previewUrl || isRendering}
                    className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>এই কার্ড ডাউনলোড</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    disabled={!currentBlob || isRendering}
                    className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#1464cc] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>শেয়ার করুন</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadAll}
                    disabled={isDownloadingAll}
                    className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    {isDownloadingAll ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Layers className="w-4 h-4" />
                    )}
                    <span>সব ৫টি ডাউনলোড</span>
                  </button>
                </div>

                {onPublishPoster && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-slate-200 mt-2">
                    <button
                      type="button"
                      onClick={handlePublishCurrentToWebsite}
                      disabled={!previewUrl || isRendering || isPublishing}
                      className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      {isPublishing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Globe className="w-4 h-4" />
                      )}
                      <span>এই কার্ড ওয়েবসাইটে প্রকাশ করুন</span>
                    </button>
                    <label className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>সেভ করা ছবি আপলোড করে প্রকাশ</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadCustomCard}
                        disabled={isPublishing}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
