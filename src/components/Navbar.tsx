import React from 'react';
import { UserRole, Collector, BusinessLine, isCollectorUserRole } from '../types/isp';
import { SCNLogo } from './SCNLogo';
import { PWAInstallButton } from './PWAInstallButton';
import {
  Calendar,
  Menu,
  FileSpreadsheet,
  Wifi,
  Tv,
  LogOut,
} from 'lucide-react';
import { AppTab } from './Sidebar';

interface NavbarProps {
  currentRole: UserRole;
  currentTab: AppTab;
  currentMonth: string;
  businessLine: BusinessLine;
  pendingRequestsCount: number;
  currentCollectorId: string;
  collectors: Collector[];
  isClientApp?: boolean;
  onSelectTab: (tab: AppTab) => void;
  onSelectRole: (role: UserRole) => void;
  onSwitchCollector: (id: string) => void;
  onSwitchBusinessLine: (line: BusinessLine) => void;
  onOpenGasModal: () => void;
  onOpenMobileMenu: () => void;
  onLogout: () => void;
  isSheetConnected?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentRole,
  currentMonth,
  businessLine,
  isClientApp = false,
  onSelectTab,
  onSwitchBusinessLine,
  onOpenGasModal,
  onOpenMobileMenu,
  onLogout,
  isSheetConnected = false,
}) => {
  // Only Admin switches freely inside the portal; Collectors stay strictly in their selected line
  const canSwitchBusiness = currentRole === 'admin';
  const isCollector = isCollectorUserRole(currentRole);

  const goHome = () => {
    if (currentRole === 'admin') onSelectTab('dashboard');
    else if (currentRole === 'technician') onSelectTab('technician');
    else if (currentRole === 'client') onSelectTab('client_portal');
    else onSelectTab('collector');
  };

  return (
    <header
      className={`no-print sticky top-0 z-30 text-white border-b pt-safe ${
        isClientApp
          ? 'bg-[#2e1065] border-purple-900/60'
          : 'bg-[#0b1f44] border-slate-800'
      }`}
    >
      {/* Compact Mobile Top Bar (< lg) */}
      <div className="lg:hidden h-[54px] px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/15 text-white cursor-pointer shrink-0 transition-colors"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={goHome}
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
          >
            <img
              src={isClientApp ? '/client-pwa-192x192.png' : '/pwa-192x192.png'}
              alt="SCN"
              className="w-8 h-8 rounded-lg border border-white/20 shrink-0"
            />
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight truncate text-white">
                {isClientApp ? 'SCN Client' : 'SCN Manager'}
              </div>
              <div className="text-[11px] text-slate-300 leading-tight truncate">{currentMonth}</div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canSwitchBusiness && (
            <div className="flex items-center p-0.5 rounded-lg bg-slate-900/60 border border-white/15">
              <button
                type="button"
                onClick={() => onSwitchBusinessLine('wifi')}
                className={`min-h-[34px] px-2.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  businessLine === 'wifi'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Wifi className="w-3 h-3" />
                <span>WiFi</span>
              </button>
              <button
                type="button"
                onClick={() => onSwitchBusinessLine('dish')}
                className={`min-h-[34px] px-2.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  businessLine === 'dish'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Tv className="w-3 h-3" />
                <span>Dish</span>
              </button>
            </div>
          )}

          {isCollector && (
            <span className="min-h-[32px] px-2.5 rounded-lg bg-white/10 border border-white/15 text-slate-100 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0">
              {businessLine === 'dish' ? <Tv className="w-3 h-3" /> : <Wifi className="w-3 h-3" />}
              <span>{businessLine === 'dish' ? 'Dish' : 'WiFi'}</span>
            </span>
          )}

          <PWAInstallButton variant="compact" appMode={isClientApp ? 'client' : 'manager'} />

          <button
            type="button"
            onClick={onLogout}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-rose-600 hover:bg-rose-500 text-white cursor-pointer transition-colors"
            title="লগআউট"
            aria-label="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Desktop Top Bar (lg+) */}
      <div className="hidden lg:flex relative z-10 px-6 py-2.5 items-center justify-between gap-6">
        <button
          type="button"
          onClick={goHome}
          className="cursor-pointer flex items-center gap-3 text-left whitespace-nowrap shrink-0"
        >
          {isClientApp ? (
            <div className="flex items-center gap-3">
              <img
                src="/client-pwa-192x192.png"
                alt="SCN Client"
                className="w-9 h-9 rounded-lg border border-white/20"
              />
              <div>
                <div className="font-bold text-sm leading-tight text-white">SCN Client Portal</div>
                <div className="text-[11px] text-purple-200">Shilok Cable Network</div>
              </div>
            </div>
          ) : (
            <SCNLogo variant="banner" size="md" showTagline={false} />
          )}
        </button>

        <div className="flex items-center gap-2.5 ml-auto shrink-0">
          {canSwitchBusiness && (
            <div className="flex items-center p-0.5 rounded-lg bg-slate-900/60 border border-white/15">
              <button
                type="button"
                onClick={() => onSwitchBusinessLine('wifi')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  businessLine === 'wifi'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>WiFi</span>
              </button>
              <button
                type="button"
                onClick={() => onSwitchBusinessLine('dish')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  businessLine === 'dish'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                <span>Dish</span>
              </button>
            </div>
          )}

          {isCollector && (
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-slate-100 text-xs font-semibold whitespace-nowrap shrink-0">
              {businessLine === 'dish' ? <Tv className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              <span>{businessLine === 'dish' ? 'Dish হিসাব' : 'WiFi হিসাব'}</span>
            </span>
          )}

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-slate-100 font-semibold text-xs whitespace-nowrap shrink-0">
            <Calendar className="w-3.5 h-3.5 text-slate-300" />
            <span>{currentMonth}</span>
          </div>

          <PWAInstallButton variant="compact" appMode={isClientApp ? 'client' : 'manager'} />

          {currentRole === 'admin' && (
            <button
              type="button"
              onClick={onOpenGasModal}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isSheetConnected
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
                  : 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/15'
              }`}
              title="Google Sheet & Apps Script URL সেটআপ"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span>{isSheetConnected ? 'Sheet Synced' : 'Script URL'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="লগআউট করুন"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
};
