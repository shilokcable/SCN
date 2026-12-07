import React from 'react';
import { BusinessLine, NoticeTarget, PortalNotice } from '../types/isp';
import { Megaphone } from 'lucide-react';

interface NoticeBannerProps {
  notices: PortalNotice[];
  viewer: 'login' | 'admin' | 'collector' | 'technician' | 'client';
  businessLine?: BusinessLine;
  compact?: boolean;
}

export function filterRelevantNotices(
  notices: PortalNotice[],
  viewer: 'login' | 'admin' | 'collector' | 'technician' | 'client',
  businessLine?: BusinessLine
): PortalNotice[] {
  return notices.filter((n) => {
    if (!n.isActive) return false;
    if (viewer === 'login' || viewer === 'admin') return true;
    if (n.target === 'all') return true;
    if (viewer === 'collector') {
      if (n.target === 'collector') return true;
      if (businessLine === 'wifi' && n.target === 'wifi') return true;
      if (businessLine === 'dish' && n.target === 'dish') return true;
      return false;
    }
    if (viewer === 'client') {
      if (n.target === 'client') return true;
      if (businessLine && n.target === businessLine) return true;
      return false;
    }
    if (viewer === 'technician') {
      return n.target === 'wifi' || n.target === 'dish';
    }
    return false;
  });
}

const TARGET_LABEL: Record<NoticeTarget, string> = {
  all: 'সকল পোর্টাল',
  collector: 'কালেক্টর',
  client: 'গ্রাহক',
  wifi: 'WiFi',
  dish: 'Dish',
};

export const NoticeBanner: React.FC<NoticeBannerProps> = ({
  notices,
  viewer,
  businessLine,
  compact = false,
}) => {
  const active = filterRelevantNotices(notices, viewer, businessLine);
  if (active.length === 0) return null;

  return (
    <div
      className={`rounded-xl border border-amber-200 bg-amber-50/90 text-amber-950 ${
        compact ? 'p-3' : 'p-3.5 sm:p-4'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5">
          <Megaphone className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-amber-950">
              নোটিশ বোর্ড · {active.length} টি সক্রিয়
            </span>
          </div>
          <div className="divide-y divide-amber-200/80 bg-white border border-amber-200/80 rounded-lg overflow-hidden">
            {active.map((n) => (
              <div key={n.id} className="px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{n.title}</span>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                    <span className="font-semibold text-amber-800">
                      {TARGET_LABEL[n.target] || 'সকল'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(n.createdAt).toLocaleDateString('en-GB')}</span>
                  </div>
                </div>
                <p className="text-slate-700 mt-1 whitespace-pre-line leading-relaxed">
                  {n.message}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
