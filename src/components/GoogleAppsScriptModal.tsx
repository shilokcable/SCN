import React, { useState, useEffect } from 'react';
import {
  X,
  Copy,
  Check,
  FileCode,
  FileSpreadsheet,
  HelpCircle,
  Sparkles,
  Link2,
  RefreshCw,
  UploadCloud,
  DownloadCloud,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Download,
  Upload,
} from 'lucide-react';
import codeGsRaw from '../../google_apps_script/Code.gs?raw';
import { validateGasScriptUrl } from '../utils/gasSync';
import { exportFullStateSnapshot } from '../utils/storage';
import { AppSyncState } from '../types/isp';

interface GoogleAppsScriptModalProps {
  scriptUrl: string;
  lastSync: string | null;
  envConfigured?: boolean;
  isOutdatedScript?: boolean;
  onSaveScriptUrl: (url: string) => Promise<{ ok: boolean; message: string }>;
  onClearScriptUrl: () => void;
  onPullFromSheet: () => Promise<{ ok: boolean; message: string }>;
  onPushToSheet: () => Promise<{ ok: boolean; message: string }>;
  onImportJsonBackup: (snapshot: Partial<AppSyncState>) => Promise<{ ok: boolean; message: string }>;
  onClose: () => void;
}

export const GoogleAppsScriptModal: React.FC<GoogleAppsScriptModalProps> = ({
  scriptUrl,
  lastSync,
  envConfigured = false,
  isOutdatedScript = false,
  onSaveScriptUrl,
  onClearScriptUrl,
  onPullFromSheet,
  onPushToSheet,
  onImportJsonBackup,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'sync' | 'guide' | 'codegs' | 'indexhtml'>('sync');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState(scriptUrl);
  const [isBusy, setIsBusy] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(
    null
  );

  useEffect(() => {
    setUrlInput(scriptUrl);
  }, [scriptUrl]);

  const copyCode = (code: string, key: string) => {
    navigator.clipboard.writeText(code);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleSaveAndTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateGasScriptUrl(urlInput);
    if (!check.valid) {
      setStatusFeedback({ type: 'error', text: check.error || 'অবৈধ URL' });
      return;
    }

    setIsBusy(true);
    setStatusFeedback(
      check.warning ? { type: 'warning', text: check.warning } : null
    );

    const res = await onSaveScriptUrl(urlInput.trim());
    setIsBusy(false);
    setStatusFeedback({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handlePull = async () => {
    setIsBusy(true);
    setStatusFeedback(null);
    const res = await onPullFromSheet();
    setIsBusy(false);
    setStatusFeedback({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handlePush = async () => {
    setIsBusy(true);
    setStatusFeedback(null);
    const res = await onPushToSheet();
    setIsBusy(false);
    setStatusFeedback({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handleDisconnect = () => {
    onClearScriptUrl();
    setUrlInput('');
    setStatusFeedback({
      type: 'warning',
      text: 'Google Sheet সংযোগ বিচ্ছিন্ন করা হয়েছে। এখন শুধু লোকাল ব্রাউজারে ডেটা সেভ হবে।',
    });
  };

  const handleDownloadJsonBackup = () => {
    try {
      const snap = exportFullStateSnapshot();
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `SCN_Backup_${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusFeedback({
        type: 'success',
        text: `সম্পূর্ণ ব্যাকআপ ফাইল (SCN_Backup_${stamp}.json) ডাউনলোড হয়েছে! (${snap.wifi.clients.length + snap.dish.clients.length} জন গ্রাহক, ${snap.wifi.collections.length + snap.dish.collections.length} টি কালেকশন)`,
      });
    } catch {
      setStatusFeedback({ type: 'error', text: 'ব্যাকআপ ফাইল তৈরি করা যায়নি।' });
    }
  };

  const handleRestoreJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<AppSyncState>;
      const res = await onImportJsonBackup(parsed);
      setStatusFeedback({
        type: res.ok ? 'success' : 'error',
        text: res.message,
      });
    } catch {
      setStatusFeedback({ type: 'error', text: 'সঠিক SCN JSON ব্যাকআপ ফাইল নয়।' });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white border border-blue-200 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#0b3b8c] to-[#1354b8] text-white">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500 text-white shadow">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold flex flex-wrap items-center gap-2">
                <span>Google Sheet সিঙ্ক ও Apps Script</span>
                {scriptUrl ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-[#062052] text-[10px] font-black">
                    Connected
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#092b6b] text-[10px] font-black">
                    Not Connected
                  </span>
                )}
              </h2>
              <span className="text-xs text-sky-100">
                আপনার Google Apps Script Web App URL পেস্ট করে সরাসরি Google Sheet-এ ডেটা সেভ ও লোড করুন
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-sky-200 hover:text-white hover:bg-white/15 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap border-b border-blue-200 bg-[#f8fbff] px-4 sm:px-6 gap-1 sm:gap-2">
          <button
            onClick={() => setActiveTab('sync')}
            className={`py-3 px-3 sm:px-4 font-bold text-xs flex items-center gap-2 border-b-2 transition cursor-pointer ${
              activeTab === 'sync'
                ? 'border-[#0b3b8c] text-[#092b6b]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Link2 className="w-4 h-4" />
            <span>Script URL সেটআপ ও সিঙ্ক</span>
          </button>

          <button
            onClick={() => setActiveTab('guide')}
            className={`py-3 px-3 sm:px-4 font-bold text-xs flex items-center gap-2 border-b-2 transition cursor-pointer ${
              activeTab === 'guide'
                ? 'border-[#0b3b8c] text-[#092b6b]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>সেটআপ গাইড</span>
          </button>

          <button
            onClick={() => setActiveTab('codegs')}
            className={`py-3 px-3 sm:px-4 font-bold text-xs flex items-center gap-2 border-b-2 transition cursor-pointer ${
              activeTab === 'codegs'
                ? 'border-[#0b3b8c] text-[#092b6b]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileCode className="w-4 h-4" />
            <span>Code.gs (সম্পূর্ণ)</span>
          </button>

          <button
            onClick={() => setActiveTab('indexhtml')}
            className={`py-3 px-3 sm:px-4 font-bold text-xs flex items-center gap-2 border-b-2 transition cursor-pointer ${
              activeTab === 'indexhtml'
                ? 'border-[#0b3b8c] text-[#092b6b]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileCode className="w-4 h-4" />
            <span>Index.html</span>
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 max-h-[75vh] overflow-y-auto text-xs space-y-4">
          {activeTab === 'sync' && (
            <div className="space-y-4">
              {/* Connection Status Card */}
              <div
                className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  scriptUrl
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-[#eff6ff] border-blue-200 text-[#092b6b]'
                }`}
              >
                <div className="flex items-start gap-3">
                  {scriptUrl ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Sparkles className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-extrabold text-sm">
                      {scriptUrl ? 'Google Sheet অটো-সিঙ্ক ও ক্লাউড ব্যাকআপ চালু আছে' : 'Google Sheet সংযোগ করুন'}
                    </div>
                    <p className="text-slate-600 mt-0.5">
                      {scriptUrl
                        ? 'অ্যাপের সকল ডেটা (গ্রাহক, বিল, ডিসকাউন্ট, খরচ, OLT/MAC, পাসওয়ার্ড) অটোমেটিক আপনার Google Sheet-এ ব্যাকআপ থাকে।'
                        : 'Apps Script থেকে পাওয়া Web App URL (/exec) নিচের বক্সে পেস্ট করুন।'}
                    </p>
                    {lastSync && (
                      <div className="text-[11px] font-semibold text-emerald-700 mt-1">
                        সর্বশেষ সিঙ্ক: {new Date(lastSync).toLocaleString('bn-BD')}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Paste URL Form */}
              <form onSubmit={handleSaveAndTest} className="space-y-3 bg-[#f8fbff] p-4 rounded-2xl border border-blue-200">
                <label className="block font-extrabold text-[#092b6b] text-xs">
                  Google Apps Script Web App URL পেস্ট করুন:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    className="flex-1 bg-white border border-blue-300 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
                    required
                  />
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b3b8c] hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-xs shadow transition cursor-pointer shrink-0"
                  >
                    {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    <span>সেভ ও টেস্ট করুন</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  নোট: অবশ্যই <strong>Deploy → New deployment → Web app</strong> (Who has access: <strong>Anyone</strong>) থেকে পাওয়া <code>.../exec</code> লিংকটি দিন। প্রথমে <strong>Code.gs</strong> ট্যাব থেকে আপডেটেড কোড কপি করে আপনার Google Apps Script-এ সেভ করে Deploy করবেন।
                </p>
                {urlInput.trim() && (
                  <div
                    className={`mt-2 p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      envConfigured
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-amber-50 border-amber-300 text-amber-950'
                    }`}
                  >
                    <div className="text-[11px] leading-relaxed">
                      {envConfigured ? (
                        <>
                          <strong>স্থায়ী ক্লাউড লিংক সক্রিয় (Secrets Set):</strong>{' '}
                          <code className="px-1 py-0.5 rounded bg-emerald-100 font-bold">SCN_GAS_SCRIPT_URL</code>{' '}
                          সার্ভারে স্থায়ীভাবে সেভ আছে। রাতভর সার্ভার রিস্টার্ট বা নতুন Publish হলেও অটো ডেটা লোড হবে।
                        </>
                      ) : (
                        <>
                          <strong>অতিরিক্ত সুরক্ষা (সকালের ডেটা হারানো রোধে):</strong> AI Studio-র{' '}
                          <em>Settings → Secrets / Environment Variables</em>-এ{' '}
                          <code className="px-1 py-0.5 rounded bg-amber-100 font-bold">SCN_GAS_SCRIPT_URL</code>{' '}
                          নাম দিয়ে এই URL-টি একবার সেভ রাখুন, এবং <strong>Code.gs</strong> ট্যাব থেকে সর্বশেষ কোডটি Apps Script-এ Deploy করুন। তাহলে রাতভর সার্ভার বন্ধ থাকলেও বা নতুন Publish করলেও কোনো ডেটা হারাবে না!
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => copyCode(urlInput.trim(), 'gas_env_url')}
                      className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-white font-bold text-[11px] shrink-0 cursor-pointer ${
                        envConfigured ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700'
                      }`}
                    >
                      {copiedKey === 'gas_env_url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'gas_env_url' ? 'URL কপি হয়েছে' : 'URL কপি করুন'}</span>
                    </button>
                  </div>
                )}
              </form>

              {/* Feedback Message */}
              {statusFeedback && (
                <div
                  className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs font-semibold ${
                    statusFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : statusFeedback.type === 'warning'
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  {statusFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{statusFeedback.text}</span>
                </div>
              )}

              {/* Outdated Code.gs Deployment Alert */}
              {scriptUrl && isOutdatedScript && (
                <div className="p-3.5 rounded-2xl border border-rose-300 bg-rose-50 text-rose-950 text-[11px] leading-relaxed flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>গুরুত্বপূর্ণ: আপনার সংযুক্ত লিংকে এখনো পুরোনো Code.gs চালু আছে!</strong>
                    <p className="mt-0.5 text-rose-900">
                      Google Apps Script-এ কোড শুধু Save করলে বা নতুন Deployment বানালে পুরোনো লিংক আপডেট হয় না।{' '}
                      <strong>Code.gs (সম্পূর্ণ)</strong> ট্যাব থেকে কোড কপি করে Apps Script-এ পেস্ট করার পর:{' '}
                      <strong>Deploy → Manage deployments → Edit (পেন্সিল আইকন) → Version: New version → Deploy</strong>{' '}
                      করুন (অথবা New deployment করে থাকলে নতুন <code>/exec</code> লিংকটি ওপরের বক্সে পেস্ট করে সেভ করুন)।
                    </p>
                  </div>
                </div>
              )}

              {/* Sync Action Buttons */}
              {scriptUrl && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handlePull}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs shadow transition cursor-pointer"
                  >
                    {isBusy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <DownloadCloud className="w-4 h-4" />}
                    <span>Sheet থেকে ডেটা আনুন (Pull)</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handlePush}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white font-bold text-xs shadow transition cursor-pointer"
                  >
                    {isBusy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
                    <span>অ্যাপের ডেটা Sheet-এ পাঠান (Push)</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleDisconnect}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 font-bold text-xs transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>URL মুছুন / বিচ্ছিন্ন করুন</span>
                  </button>
                </div>
              )}

              {/* Offline File Backup & Restore */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="font-extrabold text-slate-900 text-xs">
                    নিরাপদ ফাইল ব্যাকআপ (অফলাইন / ফোন-পিসি কপি)
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    প্রতিদিন শেষে ১ ক্লিকে সম্পূর্ণ ডাটার JSON ব্যাকআপ ফাইল ডাউনলোড করে রাখতে পারবেন এবং যেকোনো সময় রিস্টোর করতে পারবেন।
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadJsonBackup}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ব্যাকআপ ডাউনলোড</span>
                  </button>
                  <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-[11px] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>ফাইল থেকে রিস্টোর</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleRestoreJsonFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'guide' && (
            <div className="space-y-4 text-slate-700">
              <div className="p-4 rounded-2xl bg-[#eff6ff] border border-blue-200 text-[#092b6b] flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <p>
                  <strong>ফ্রি ক্লাউড ডাটাবেজ:</strong> আপনি কোনো সার্ভার খরচ ছাড়াই Google Sheets-কে এই অ্যাপের লাইভ ডাটাবেজ হিসেবে ব্যবহার করতে পারবেন।
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-[#f8fbff] border border-blue-200 space-y-1.5">
                  <span className="text-[#092b6b] font-extrabold block text-sm">১. গুগল স্প্রেডশিট খুলুন</span>
                  <p className="text-slate-600">
                    ব্রাউজারে{' '}
                    <a href="https://sheets.new" target="_blank" rel="noreferrer" className="text-blue-600 underline font-bold">
                      sheets.new
                    </a>{' '}
                    ওপেন করুন এবং নাম দিন <strong>SCN Shilok Cable Network</strong>।
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-[#f8fbff] border border-blue-200 space-y-1.5">
                  <span className="text-[#092b6b] font-extrabold block text-sm">২. Code.gs পেস্ট করে initDatabase চালান</span>
                  <p className="text-slate-600">
                    <strong>Extensions → Apps Script</strong>-এ গিয়ে পাশের <strong>Code.gs (সম্পূর্ণ)</strong> ট্যাব থেকে কোড কপি করে বসান, Save করুন এবং <strong>initDatabase</strong> Run করুন।
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-[#f8fbff] border border-blue-200 space-y-1.5">
                  <span className="text-[#092b6b] font-extrabold block text-sm">৩. Web App হিসেবে Deploy করুন</span>
                  <p className="text-slate-600">
                    <strong>Deploy → New deployment → Web app</strong> সিলেক্ট করুন। <strong>Execute as: Me</strong> এবং <strong>Who has access: Anyone</strong> দিয়ে Deploy করুন।
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-[#f8fbff] border border-blue-200 space-y-1.5">
                  <span className="text-[#092b6b] font-extrabold block text-sm">৪. URL কপি করে এখানে পেস্ট করুন</span>
                  <p className="text-slate-600">
                    প্রাপ্ত <code>https://script.google.com/macros/s/.../exec</code> লিংকটি কপি করে প্রথম ট্যাবে (<strong>Script URL সেটআপ ও সিঙ্ক</strong>) পেস্ট করে <strong>সেভ ও টেস্ট করুন</strong>।
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'codegs' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600">
                  সম্পূর্ণ গুগল অ্যাপস স্ক্রিপ্ট ব্যাকএন্ড (Code.gs — Web API + Sheet Sync সহ):
                </span>
                <button
                  onClick={() => copyCode(codeGsRaw, 'codegs')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0b3b8c] hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
                >
                  {copiedKey === 'codegs' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'codegs' ? 'সম্পূর্ণ Code.gs কপি হয়েছে!' : 'সম্পূর্ণ Code.gs কপি করুন'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-2xl bg-slate-900 font-mono text-[11px] text-sky-300 max-h-96 overflow-y-auto whitespace-pre">
                {codeGsRaw}
              </pre>
            </div>
          )}

          {activeTab === 'indexhtml' && (
            <div className="p-4 rounded-2xl bg-[#f8fbff] border border-blue-200 text-slate-700 space-y-2">
              <p className="font-bold text-[#092b6b]">
                আপনি যদি সরাসরি Google Apps Script-এর ভেতরেই UI হোস্ট করতে চান, তবে <code>/google_apps_script/Index.html</code> ফাইলটি Apps Script-এ যোগ করতে পারেন।
              </p>
              <p className="text-slate-600">
                আর এই ওয়েব অ্যাপের সাথে Google Sheet কানেক্ট করতে শুধু <strong>Code.gs</strong> ফাইলটি Deploy করে তার Web App URL প্রথম ট্যাবে পেস্ট করলেই হবে—<code>Index.html</code> ছাড়াও কাজ করবে।
              </p>
            </div>
          )}
        </div>

        <div className="p-4 bg-[#f8fbff] border-t border-blue-200 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            ফাইল: <code>/google_apps_script/Code.gs</code> ও <code>Index.html</code>
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#0b3b8c] hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
          >
            বন্ধ করুন
          </button>
        </div>
      </div>
    </div>
  );
};
