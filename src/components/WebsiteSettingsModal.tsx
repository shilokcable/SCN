import React, { useState } from 'react';
import { WebsitePackageItem, WebsitePosterItem, WebsiteSettings } from '../types/isp';
import {
  DEFAULT_WEBSITE_SETTINGS,
  compressImageToDataUrl,
  sanitizeWebsiteUrl,
} from '../utils/storage';
import {
  Globe,
  X,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Sparkles,
  Wifi,
  Link2,
  LayoutTemplate,
  Star,
  AlertCircle,
  Image as ImageIcon,
  Upload,
  Eye,
  EyeOff,
} from 'lucide-react';

interface WebsiteSettingsModalProps {
  isOpen: boolean;
  settings: WebsiteSettings;
  defaultHotline: string;
  onClose: () => void;
  onSave: (updated: WebsiteSettings) => void;
}

type SettingsTab = 'general' | 'offers' | 'packages' | 'gallery' | 'links';

export const WebsiteSettingsModal: React.FC<WebsiteSettingsModalProps> = ({
  isOpen,
  settings,
  defaultHotline,
  onClose,
  onSave,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('offers');
  const [draft, setDraft] = useState<WebsiteSettings>(() => ({
    ...DEFAULT_WEBSITE_SETTINGS,
    ...settings,
    packages: (settings.packages || DEFAULT_WEBSITE_SETTINGS.packages).map((p) => ({
      ...p,
      highlights: [...(p.highlights || [])],
    })),
    galleryPosters: (settings.galleryPosters || []).map((g) => ({ ...g })),
  }));
  const [confirmReset, setConfirmReset] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isUploadingPoster, setIsUploadingPoster] = useState(false);
  const [newPosterTitle, setNewPosterTitle] = useState('');
  const [newPosterCaption, setNewPosterCaption] = useState('');

  if (!isOpen) return null;

  const updateField = <K extends keyof WebsiteSettings>(key: K, value: WebsiteSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updatePackage = (index: number, patch: Partial<WebsitePackageItem>) => {
    setDraft((prev) => {
      const next = [...prev.packages];
      next[index] = { ...next[index], ...patch };
      return { ...prev, packages: next };
    });
  };

  const handleAddPackage = () => {
    const newPkg: WebsitePackageItem = {
      id: `pkg-${Date.now()}`,
      line: 'wifi',
      category: 'home',
      name: 'নতুন প্যাকেজ',
      speedLabel: '30 Mbps',
      fee: 600,
      summary: 'নতুন হাই-স্পিড অপটিক্যাল ফাইবার প্যাকেজ।',
      highlights: ['আনলিমিটেড ডেটা', 'ফ্রি BDIX ও FTP সার্ভার'],
      featured: false,
      offerNote: '',
    };
    setDraft((prev) => ({ ...prev, packages: [...prev.packages, newPkg] }));
  };

  const handleDeletePackage = (index: number) => {
    if (draft.packages.length <= 1) {
      setErrorMsg('অন্তত ১টি প্যাকেজ ওয়েবসাইটে রাখতে হবে।');
      return;
    }
    setErrorMsg('');
    setDraft((prev) => ({
      ...prev,
      packages: prev.packages.filter((_, i) => i !== index),
    }));
  };

  const handleUploadPosterFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('শুধুমাত্র ছবির ফাইল (JPG, PNG, WebP) নির্বাচন করুন।');
      return;
    }
    const existing = draft.galleryPosters || [];
    if (existing.length >= 12) {
      setErrorMsg('সর্বোচ্চ ১২টি ফটো কার্ড রাখা যাবে। নতুন যোগ করতে পুরনো একটি মুছে দিন।');
      return;
    }
    setErrorMsg('');
    setIsUploadingPoster(true);
    try {
      const compressed = await compressImageToDataUrl(file, 1080, 0.78);
      const item: WebsitePosterItem = {
        id: `poster-${Date.now()}`,
        title: newPosterTitle.trim() || file.name.replace(/\.[^.]+$/, '') || 'অফার পোস্টার',
        caption: newPosterCaption.trim() || undefined,
        imageUrl: compressed,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      setDraft((prev) => ({
        ...prev,
        galleryPosters: [item, ...(prev.galleryPosters || [])],
      }));
      setNewPosterTitle('');
      setNewPosterCaption('');
    } catch {
      setErrorMsg('ছবিটি প্রসেস করা যায়নি। অন্য একটি ছবি দিয়ে চেষ্টা করুন।');
    } finally {
      setIsUploadingPoster(false);
    }
  };

  const handleTogglePoster = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      galleryPosters: (prev.galleryPosters || []).map((p) =>
        p.id === id ? { ...p, isActive: !p.isActive } : p
      ),
    }));
  };

  const handleDeletePoster = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      galleryPosters: (prev.galleryPosters || []).filter((p) => p.id !== id),
    }));
  };

  const handleResetDefaults = () => {
    setDraft({
      ...DEFAULT_WEBSITE_SETTINGS,
      packages: DEFAULT_WEBSITE_SETTINGS.packages.map((p) => ({
        ...p,
        highlights: [...p.highlights],
      })),
      galleryPosters: (draft.galleryPosters || []).map((g) => ({ ...g })),
    });
    setConfirmReset(false);
    setErrorMsg('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!draft.companyName.trim()) {
      setErrorMsg('কোম্পানির নাম লিখুন।');
      setActiveTab('general');
      return;
    }
    if (!draft.heroTitle.trim()) {
      setErrorMsg('হিরো শিরোনাম লিখুন।');
      setActiveTab('general');
      return;
    }
    if (draft.packages.length === 0) {
      setErrorMsg('অন্তত ১টি প্যাকেজ যোগ করুন।');
      setActiveTab('packages');
      return;
    }

    const cleaned: WebsiteSettings = {
      ...draft,
      companyName: draft.companyName.trim(),
      taglineBn: draft.taglineBn.trim(),
      heroEyebrow: draft.heroEyebrow.trim(),
      heroTitle: draft.heroTitle.trim(),
      heroSubtitle: draft.heroSubtitle.trim(),
      heroBannerTag: draft.heroBannerTag.trim(),
      heroBannerTitle: draft.heroBannerTitle.trim(),
      heroBannerPrice: draft.heroBannerPrice.trim(),
      hotlineNumber: draft.hotlineNumber.trim(),
      paymentNumber: draft.paymentNumber.trim(),
      officeAddress: draft.officeAddress.trim() || DEFAULT_WEBSITE_SETTINGS.officeAddress,
      supportHours: draft.supportHours.trim(),
      websiteUrl: draft.websiteUrl ? sanitizeWebsiteUrl(draft.websiteUrl, '') : '',
      facebookUrl: sanitizeWebsiteUrl(draft.facebookUrl, DEFAULT_WEBSITE_SETTINGS.facebookUrl),
      ftpMovieUrl: sanitizeWebsiteUrl(draft.ftpMovieUrl, DEFAULT_WEBSITE_SETTINGS.ftpMovieUrl),
      ftpTvPortalUrl: sanitizeWebsiteUrl(draft.ftpTvPortalUrl, DEFAULT_WEBSITE_SETTINGS.ftpTvPortalUrl),
      ftpTvApkUrl: sanitizeWebsiteUrl(draft.ftpTvApkUrl, DEFAULT_WEBSITE_SETTINGS.ftpTvApkUrl),
      offerEyebrow: draft.offerEyebrow.trim(),
      offerTitle: draft.offerTitle.trim(),
      offerDescription: draft.offerDescription.trim(),
      offerMeta1: draft.offerMeta1.trim(),
      offerMeta2: draft.offerMeta2.trim(),
      packages: draft.packages.map((p, i) => ({
        ...p,
        id: p.id || `pkg-${i + 1}`,
        name: p.name.trim() || p.speedLabel.trim() || `প্যাকেজ ${i + 1}`,
        speedLabel: p.speedLabel.trim() || p.name.trim(),
        fee: Math.max(0, Math.round(Number(p.fee) || 0)),
        summary: p.summary.trim(),
        offerNote: p.offerNote?.trim() || undefined,
        highlights: (p.highlights || []).map((h) => h.trim()).filter(Boolean),
      })),
      galleryPosters: (draft.galleryPosters || []).slice(0, 12),
      updatedAt: Date.now(),
    };

    onSave(cleaned);
    onClose();
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'offers', label: 'বিশেষ অফার', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'packages', label: `প্যাকেজসমূহ (${draft.packages.length})`, icon: <Wifi className="w-4 h-4" /> },
    {
      id: 'gallery',
      label: `পোস্টার গ্যালারি (${(draft.galleryPosters || []).length})`,
      icon: <ImageIcon className="w-4 h-4" />,
    },
    { id: 'general', label: 'হিরো ও সাধারণ', icon: <LayoutTemplate className="w-4 h-4" /> },
    { id: 'links', label: 'লিংক ও ঠিকানা', icon: <Link2 className="w-4 h-4" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="ওয়েবসাইট সেটিংস"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-blue-200 overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#082d6f] to-[#0b4ca8] px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black truncate">ওয়েবসাইট সেটিংস ও অফার এডিটর</h2>
              <p className="text-[11px] sm:text-xs text-sky-200 truncate">
                অফার, প্যাকেজের দাম, হিরো লেখা, Facebook ও ঠিকানা পরিবর্তন করে সাথে সাথে লাইভ করুন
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

        {/* Tabs */}
        <div className="px-4 sm:px-6 pt-3 pb-0 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-bold rounded-t-xl border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#0b3b8c] border-[#0b3b8c]'
                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-white">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* TAB: OFFERS */}
          {activeTab === 'offers' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-slate-700 leading-relaxed">
                এখানে পরিবর্তন করলে মূল ওয়েবসাইটের <strong>চলমান অফার ও সেবাসমূহ</strong> অংশের প্রধান অফার কার্ডটি সাথে সাথে আপডেট হয়ে যাবে। (জরুরি ঘোষণা বা ব্যানারের জন্য নোটিশ বোর্ডও ব্যবহার করতে পারবেন।)
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ছোট উপ-শিরোনাম (Eyebrow)
                </label>
                <input
                  type="text"
                  value={draft.offerEyebrow}
                  onChange={(e) => updateField('offerEyebrow', e.target.value)}
                  placeholder="যেমন: ০১. বিশেষ অফার ও রাউটার সহায়তা"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#0b3b8c]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  অফারের প্রধান শিরোনাম
                </label>
                <input
                  type="text"
                  value={draft.offerTitle}
                  onChange={(e) => updateField('offerTitle', e.target.value)}
                  placeholder="যেমন: ডিশ ৩ মাসের অফার এবং নতুন সংযোগে সহজ রাউটার সেটআপ"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:border-[#0b3b8c]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  অফারের বিস্তারিত বিবরণ
                </label>
                <textarea
                  rows={4}
                  value={draft.offerDescription}
                  onChange={(e) => updateField('offerDescription', e.target.value)}
                  placeholder="অফারের শর্ত, মেয়াদ ও সুবিধাগুলো লিখুন..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm leading-relaxed focus:outline-none focus:border-[#0b3b8c]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    হাইলাইট পয়েন্ট ১
                  </label>
                  <input
                    type="text"
                    value={draft.offerMeta1}
                    onChange={(e) => updateField('offerMeta1', e.target.value)}
                    placeholder="যেমন: ডিশ বান্ডেল: ৳500 / ৩ মাস"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#0b3b8c]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    হাইলাইট পয়েন্ট ২
                  </label>
                  <input
                    type="text"
                    value={draft.offerMeta2}
                    onChange={(e) => updateField('offerMeta2', e.target.value)}
                    placeholder="যেমন: ফ্রি রাউটার কনফিগারেশন"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#0b3b8c]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB: PACKAGES */}
          {activeTab === 'packages' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  এখানে প্যাকেজের নাম, স্পিড, মাসিক ফি, অফার নোট ও সুবিধাসমূহ পরিবর্তন করুন। প্রতি লাইনে একটি সুবিধা লিখুন।
                </p>
                <button
                  type="button"
                  onClick={handleAddPackage}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>নতুন প্যাকেজ যোগ</span>
                </button>
              </div>

              <div className="space-y-4">
                {draft.packages.map((pkg, idx) => (
                  <div
                    key={pkg.id}
                    className={`p-4 rounded-2xl border space-y-3 ${
                      pkg.featured ? 'bg-blue-50/60 border-blue-300' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-[#0b3b8c]">
                          প্যাকেজ #{idx + 1}
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(pkg.featured)}
                            onChange={(e) => updatePackage(idx, { featured: e.target.checked })}
                            className="accent-[#0b3b8c]"
                          />
                          <Star className="w-3.5 h-3.5 text-amber-500" />
                          <span>হাইলাইট / জনপ্রিয়</span>
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeletePackage(idx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>মুছুন</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">ধরন</label>
                        <select
                          value={pkg.line}
                          onChange={(e) => {
                            const line = e.target.value === 'dish' ? 'dish' : 'wifi';
                            updatePackage(idx, {
                              line,
                              category: line === 'dish' ? 'dish' : pkg.category === 'dish' ? 'home' : pkg.category,
                            });
                          }}
                          className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                        >
                          <option value="wifi">WiFi ইন্টারনেট</option>
                          <option value="dish">Dish কেবল টিভি</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">ক্যাটাগরি</label>
                        <select
                          value={pkg.category}
                          onChange={(e) =>
                            updatePackage(idx, {
                              category: e.target.value as 'home' | 'heavy' | 'dish',
                            })
                          }
                          className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                        >
                          <option value="home">হোম WiFi</option>
                          <option value="heavy">হেভি ও গেমিং</option>
                          <option value="dish">ডিশ টিভি</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">স্পিড / শিরোনাম</label>
                        <input
                          type="text"
                          value={pkg.speedLabel}
                          onChange={(e) => updatePackage(idx, { speedLabel: e.target.value })}
                          placeholder="যেমন: 50 Mbps"
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">মাসিক ফি (৳)</label>
                        <input
                          type="number"
                          min={0}
                          value={pkg.fee}
                          onChange={(e) => updatePackage(idx, { fee: Number(e.target.value) })}
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          প্যাকেজের পূর্ণ নাম (ফর্ম ড্রপডাউনের জন্য)
                        </label>
                        <input
                          type="text"
                          value={pkg.name}
                          onChange={(e) => updatePackage(idx, { name: e.target.value })}
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          অফার নোট (ঐচ্ছিক, যেমন: সর্বাধিক জনপ্রিয়)
                        </label>
                        <input
                          type="text"
                          value={pkg.offerNote || ''}
                          onChange={(e) => updatePackage(idx, { offerNote: e.target.value })}
                          placeholder="খালি রাখলে কিছু দেখাবে না"
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">ছোট বিবরণ</label>
                      <input
                        type="text"
                        value={pkg.summary}
                        onChange={(e) => updatePackage(idx, { summary: e.target.value })}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        সুবিধাসমূহ (প্রতি লাইনে একটি করে লিখুন)
                      </label>
                      <textarea
                        rows={3}
                        value={(pkg.highlights || []).join('\n')}
                        onChange={(e) =>
                          updatePackage(idx, {
                            highlights: e.target.value.split('\n'),
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs leading-relaxed"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: GENERAL & HERO */}
          {activeTab === 'general' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">কোম্পানির নাম</label>
                  <input
                    type="text"
                    value={draft.companyName}
                    onChange={(e) => updateField('companyName', e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:border-[#0b3b8c]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ট্যাগলাইন (বাংলা)</label>
                  <input
                    type="text"
                    value={draft.taglineBn}
                    onChange={(e) => updateField('taglineBn', e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#0b3b8c]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  হিরো উপ-শিরোনাম (অবস্থান / সংক্ষিপ্ত পরিচয়)
                </label>
                <input
                  type="text"
                  value={draft.heroEyebrow}
                  onChange={(e) => updateField('heroEyebrow', e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#0b3b8c]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  হিরো প্রধান শিরোনাম
                </label>
                <input
                  type="text"
                  value={draft.heroTitle}
                  onChange={(e) => updateField('heroTitle', e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold focus:outline-none focus:border-[#0b3b8c]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  হিরো বিবরণ
                </label>
                <textarea
                  rows={3}
                  value={draft.heroSubtitle}
                  onChange={(e) => updateField('heroSubtitle', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm leading-relaxed focus:outline-none focus:border-[#0b3b8c]"
                />
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-extrabold text-[#061d4a]">ডানপাশের হিরো ছবির নিচের লেখা</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">ছোট লেবেল</label>
                    <input
                      type="text"
                      value={draft.heroBannerTag}
                      onChange={(e) => updateField('heroBannerTag', e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">ব্যানার শিরোনাম</label>
                    <input
                      type="text"
                      value={draft.heroBannerTitle}
                      onChange={(e) => updateField('heroBannerTitle', e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">শুরুর মূল্য</label>
                    <input
                      type="text"
                      value={draft.heroBannerPrice}
                      onChange={(e) => updateField('heroBannerPrice', e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: LINKS & CONTACT */}
          {activeTab === 'links' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    হটলাইন ও WhatsApp নম্বর (খালি রাখলে {defaultHotline} ব্যবহৃত হবে)
                  </label>
                  <input
                    type="text"
                    value={draft.hotlineNumber}
                    onChange={(e) => updateField('hotlineNumber', e.target.value)}
                    placeholder={defaultHotline}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0b3b8c]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    bKash / Nagad / Rocket পেমেন্ট নম্বর (খালি রাখলে হটলাইন ব্যবহৃত হবে)
                  </label>
                  <input
                    type="text"
                    value={draft.paymentNumber}
                    onChange={(e) => updateField('paymentNumber', e.target.value)}
                    placeholder={draft.hotlineNumber || defaultHotline}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#0b3b8c]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">অফিসের ঠিকানা</label>
                <input
                  type="text"
                  value={draft.officeAddress}
                  onChange={(e) => updateField('officeAddress', e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#0b3b8c]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">সাপোর্ট সময়</label>
                <input
                  type="text"
                  value={draft.supportHours}
                  onChange={(e) => updateField('supportHours', e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#0b3b8c]"
                />
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-extrabold text-[#061d4a]">ওয়েবসাইট, সোশ্যাল ও বিনোদন লিংকসমূহ</div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    মূল ওয়েবসাইট লিংক (সকল WhatsApp বিল ও রশিদ SMS-এ স্বয়ংক্রিয়ভাবে যুক্ত হবে)
                  </label>
                  <input
                    type="url"
                    value={draft.websiteUrl || ''}
                    onChange={(e) => updateField('websiteUrl', e.target.value)}
                    placeholder={typeof window !== 'undefined' ? window.location.origin : 'https://...'}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Facebook পেজ লিংক</label>
                  <input
                    type="url"
                    value={draft.facebookUrl}
                    onChange={(e) => updateField('facebookUrl', e.target.value)}
                    placeholder="https://www.facebook.com/sctv2jabed"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">FTP মুভি সার্ভার লিংক</label>
                    <input
                      type="url"
                      value={draft.ftpMovieUrl}
                      onChange={(e) => updateField('ftpMovieUrl', e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Live TV পোর্টাল লিংক</label>
                    <input
                      type="url"
                      value={draft.ftpTvPortalUrl}
                      onChange={(e) => updateField('ftpTvPortalUrl', e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">LIVE.apk ডাউনলোড লিংক</label>
                    <input
                      type="url"
                      value={draft.ftpTvApkUrl}
                      onChange={(e) => updateField('ftpTvApkUrl', e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: POSTER GALLERY */}
          {activeTab === 'gallery' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-3">
                <div className="text-xs font-extrabold text-[#061d4a]">
                  ফোন বা কম্পিউটারে সেভ করা যেকোনো ফটো কার্ড ওয়েবসাইটে আপলোড করুন
                </div>
                <p className="text-xs text-slate-600">
                  আপলোড করার সাথে সাথে ছবিটি স্বয়ংক্রিয়ভাবে অপ্টিমাইজ হয়ে যাবে এবং নিচের <strong>সংরক্ষণ ও লাইভ করুন</strong> বাটনে চাপলে মূল ওয়েবসাইটের গ্যালারিতে সবাই দেখতে ও শেয়ার করতে পারবে। (সর্বোচ্চ ১২টি ছবি)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newPosterTitle}
                    onChange={(e) => setNewPosterTitle(e.target.value)}
                    placeholder="ছবির শিরোনাম (যেমন: ঈদ স্পেশাল অফার)"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="text"
                    value={newPosterCaption}
                    onChange={(e) => setNewPosterCaption(e.target.value)}
                    placeholder="ছোট বিবরণ / ক্যাপশন (ঐচ্ছিক)"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>
                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-xs font-bold cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{isUploadingPoster ? 'আপলোড হচ্ছে...' : 'গ্যালারি থেকে ফটো কার্ড বেছে নিন'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadPosterFile}
                    disabled={isUploadingPoster}
                    className="hidden"
                  />
                </label>
              </div>

              {(draft.galleryPosters || []).length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                  এখনো কোনো সেভ করা ফটো কার্ড আপলোড করা হয়নি। উপর থেকে ছবি আপলোড করুন অথবা <strong>Facebook ফটো কার্ড</strong> স্টুডিও থেকে এক ক্লিকেই প্রকাশ করুন।
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(draft.galleryPosters || []).map((poster) => (
                    <div
                      key={poster.id}
                      className={`p-3 rounded-2xl border flex gap-3 ${
                        poster.isActive ? 'bg-white border-slate-200' : 'bg-slate-100 border-slate-200 opacity-70'
                      }`}
                    >
                      <img
                        src={poster.imageUrl}
                        alt={poster.title}
                        className="w-20 h-20 rounded-xl object-cover shrink-0 border border-slate-200"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <input
                          type="text"
                          value={poster.title}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              galleryPosters: (prev.galleryPosters || []).map((g) =>
                                g.id === poster.id ? { ...g, title: e.target.value } : g
                              ),
                            }))
                          }
                          className="w-full px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-bold"
                        />
                        <input
                          type="text"
                          value={poster.caption || ''}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              galleryPosters: (prev.galleryPosters || []).map((g) =>
                                g.id === poster.id ? { ...g, caption: e.target.value } : g
                              ),
                            }))
                          }
                          placeholder="ছোট ক্যাপশন (ঐচ্ছিক)"
                          className="w-full px-2.5 py-1 rounded-lg border border-slate-200 text-[11px]"
                        />
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => handleTogglePoster(poster.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
                          >
                            {poster.isActive ? (
                              <>
                                <Eye className="w-3.5 h-3.5 text-emerald-600" />
                                <span>দেখাচ্ছে</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                                <span>লুকানো</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePoster(poster.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-[11px] font-bold text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>মুছুন</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ডিফল্টে রিসেট</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-2">
                <span className="text-xs font-bold text-rose-700">নিশ্চিত?</span>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                >
                  হ্যাঁ, রিসেট
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                >
                  না
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-bold cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0b3b8c] hover:bg-[#082d6f] text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>সংরক্ষণ ও লাইভ করুন</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
