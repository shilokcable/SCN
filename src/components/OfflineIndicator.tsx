import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="no-print bg-amber-500 text-slate-950 px-4 py-2 text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>অফলাইন মোড চালু — লোকাল ডেটা সংরক্ষিত আছে; ইন্টারনেট এলে Sheet সিঙ্ক করা যাবে।</span>
    </div>
  );
};
