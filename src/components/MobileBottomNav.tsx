import React from 'react';
import { UserRole, isCollectorUserRole } from '../types/isp';
import { AppTab } from './Sidebar';
import {
  LayoutDashboard,
  Users,
  Wallet,
  Wrench,
  Menu,
  Printer,
  UserCheck,
} from 'lucide-react';

interface MobileBottomNavProps {
  currentRole: UserRole;
  currentTab: AppTab;
  openComplaintsCount: number;
  pendingRequestsCount: number;
  onSelectTab: (tab: AppTab) => void;
  onOpenMenu: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentRole,
  currentTab,
  openComplaintsCount,
  pendingRequestsCount,
  onSelectTab,
  onOpenMenu,
}) => {
  const isAdmin = currentRole === 'admin';
  const isCollector = isCollectorUserRole(currentRole);
  const isTechnician = currentRole === 'technician';

  type NavItem = {
    id: string;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    badge?: number;
    onClick: () => void;
  };

  let items: NavItem[] = [];

  if (isAdmin) {
    items = [
      {
        id: 'dashboard',
        label: 'হোম',
        icon: <LayoutDashboard className="w-5 h-5" />,
        active: currentTab === 'dashboard',
        badge: pendingRequestsCount,
        onClick: () => onSelectTab('dashboard'),
      },
      {
        id: 'excel',
        label: 'গ্রাহক',
        icon: <Users className="w-5 h-5" />,
        active: currentTab === 'excel',
        onClick: () => onSelectTab('excel'),
      },
      {
        id: 'collector',
        label: 'বিল আদায়',
        icon: <Wallet className="w-5 h-5" />,
        active: currentTab === 'collector',
        onClick: () => onSelectTab('collector'),
      },
      {
        id: 'complaints',
        label: 'অভিযোগ',
        icon: <Wrench className="w-5 h-5" />,
        active: currentTab === 'complaints',
        badge: openComplaintsCount,
        onClick: () => onSelectTab('complaints'),
      },
      {
        id: 'more',
        label: 'আরও',
        icon: <Menu className="w-5 h-5" />,
        active: currentTab === 'print',
        onClick: onOpenMenu,
      },
    ];
  } else if (isCollector) {
    items = [
      {
        id: 'collector',
        label: 'বিল আদায়',
        icon: <Wallet className="w-5 h-5" />,
        active: currentTab === 'collector',
        onClick: () => onSelectTab('collector'),
      },
      {
        id: 'complaints',
        label: 'অভিযোগ',
        icon: <Wrench className="w-5 h-5" />,
        active: currentTab === 'complaints',
        badge: openComplaintsCount,
        onClick: () => onSelectTab('complaints'),
      },
      {
        id: 'print',
        label: 'রিপোর্ট',
        icon: <Printer className="w-5 h-5" />,
        active: currentTab === 'print',
        onClick: () => onSelectTab('print'),
      },
      {
        id: 'more',
        label: 'মেনু',
        icon: <Menu className="w-5 h-5" />,
        active: false,
        onClick: onOpenMenu,
      },
    ];
  } else if (isTechnician) {
    items = [
      {
        id: 'technician',
        label: 'সার্ভিস কিউ',
        icon: <Wrench className="w-5 h-5" />,
        active: currentTab === 'technician',
        badge: openComplaintsCount,
        onClick: () => onSelectTab('technician'),
      },
      {
        id: 'more',
        label: 'মেনু / অ্যাকাউন্ট',
        icon: <Menu className="w-5 h-5" />,
        active: false,
        onClick: onOpenMenu,
      },
    ];
  } else {
    items = [
      {
        id: 'client_portal',
        label: 'আমার অ্যাকাউন্ট',
        icon: <UserCheck className="w-5 h-5" />,
        active: currentTab === 'client_portal',
        onClick: () => onSelectTab('client_portal'),
      },
      {
        id: 'more',
        label: 'মেনু / লগআউট',
        icon: <Menu className="w-5 h-5" />,
        active: false,
        onClick: onOpenMenu,
      },
    ];
  }

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe shadow-[0_-4px_20px_rgba(9,43,107,0.08)]"
    >
      <div
        className="grid items-center h-[58px] max-w-lg mx-auto"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            className={`relative min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer ${
              item.active ? 'text-[#0b3b8c]' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {item.active && (
              <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#0b3b8c]" />
            )}
            <div className="relative flex items-center justify-center">
              {item.icon}
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center tabular-nums">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </div>
            <span className={`text-[10px] leading-none tracking-tight truncate max-w-full ${item.active ? 'font-extrabold' : 'font-semibold'}`}>
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </nav>
  );
};
