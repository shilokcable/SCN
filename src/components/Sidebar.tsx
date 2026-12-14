import React from 'react';
import { UserRole, Collector, BusinessLine, isCollectorUserRole } from '../types/isp';
import { PWAInstallButton } from './PWAInstallButton';
import {
  LayoutDashboard,
  Users,
  DollarSign,
  BarChart3,
  Printer,
  Wifi,
  Tv,
  FileSpreadsheet,
  ShieldCheck,
  UserCircle2,
  X,
  Wrench,
  KeyRound,
  LogOut,
  Smartphone,
  UserCog,
  MessageCircle,
  Percent,
  Router,
  Megaphone,
  Layers,
  CalendarRange,
  Banknote,
  BellRing,
  Package,
  Building2,
  CreditCard,
  CalendarClock,
  Send,
  Activity,
  DatabaseBackup,
  History,
} from 'lucide-react';

export type AppTab =
  | 'dashboard'
  | 'excel'
  | 'collector'
  | 'print'
  | 'combined_summary'
  | 'summary_print'
  | 'client_portal'
  | 'complaints'
  | 'technician';

interface SidebarProps {
  currentRole: UserRole;
  currentTab: AppTab;
  businessLine: BusinessLine;
  pendingRequestsCount: number;
  openComplaintsCount: number;
  currentCollectorId: string;
  collectors: Collector[];
  isOpenMobile: boolean;
  isClientApp?: boolean;
  onCloseMobile: () => void;
  onSelectTab: (tab: AppTab) => void;
  onSelectRole: (role: UserRole) => void;
  onSwitchCollector: (id: string) => void;
  onSwitchBusinessLine: (line: BusinessLine) => void;
  onSwitchLineGate?: () => void;
  onOpenGasModal: () => void;
  onOpenPasswordModal: () => void;
  onOpenClientAppModal?: () => void;
  onOpenCollectorModal?: () => void;
  onOpenWhatsAppModal?: () => void;
  onOpenDiscountModal?: () => void;
  onOpenRouterModal?: () => void;
  onOpenNoticeModal?: () => void;
  onOpenSettlementModal?: () => void;
  onOpenReminderModal?: () => void;
  onOpenInventoryModal?: () => void;
  onOpenMikrotikModal?: () => void;
  onOpenInstitutionalBill?: () => void;
  pendingOnlineRequestsCount?: number;
  lowStockCount?: number;
  onOpenRequestsModal?: () => void;
  onOpenStatementModal?: () => void;
  onOpenBillingAutomationModal?: () => void;
  onOpenBroadcastModal?: () => void;
  onOpenFiberMonitorModal?: () => void;
  onOpenDailyClosingBackupModal?: () => void;
  onLogout: () => void;
}

interface NavItem {
  id: string;
  label: string;
  sub: string;
  icon: React.ReactNode;
  active: boolean;
  badge?: number;
  onClick: () => void;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRole,
  currentTab,
  businessLine,
  pendingRequestsCount,
  openComplaintsCount,
  currentCollectorId,
  collectors,
  isOpenMobile,
  isClientApp = false,
  onCloseMobile,
  onSelectTab,
  onSwitchBusinessLine,
  onOpenGasModal,
  onOpenPasswordModal,
  onOpenClientAppModal,
  onOpenCollectorModal,
  onOpenWhatsAppModal,
  onOpenDiscountModal,
  onOpenRouterModal,
  onOpenNoticeModal,
  onOpenSettlementModal,
  onOpenReminderModal,
  onOpenInventoryModal,
  onOpenMikrotikModal,
  onOpenInstitutionalBill,
  pendingOnlineRequestsCount = 0,
  lowStockCount = 0,
  onOpenRequestsModal,
  onOpenStatementModal,
  onOpenBillingAutomationModal,
  onOpenBroadcastModal,
  onOpenFiberMonitorModal,
  onOpenDailyClosingBackupModal,
  onLogout,
}) => {
  const isAdmin = currentRole === 'admin';
  const isCollector = isCollectorUserRole(currentRole);
  const isTechnician = currentRole === 'technician';
  const isClient = currentRole === 'client';

  const currentColIdx = collectors.findIndex((c) => c.id === currentCollectorId);
  const activeCollectorObj = collectors[currentColIdx >= 0 ? currentColIdx : 0];

  const navGroups: NavGroup[] = [];

  if (isAdmin) {
    navGroups.push({
      title: 'মূল পরিচালনা',
      items: [
        {
          id: 'dashboard',
          label: 'Dashboard',
          sub: businessLine === 'dish' ? 'ডিশ লাইন ড্যাশবোর্ড' : 'WiFi ড্যাশবোর্ড',
          icon: <LayoutDashboard className="w-4 h-4" />,
          active: currentTab === 'dashboard',
          onClick: () => {
            onSelectTab('dashboard');
            onCloseMobile();
          },
        },
        {
          id: 'excel',
          label: 'Client Management',
          sub: 'এক্সেল ও KYC শিট',
          icon: <Users className="w-4 h-4" />,
          active: currentTab === 'excel',
          onClick: () => {
            onSelectTab('excel');
            onCloseMobile();
          },
        },
        {
          id: 'collector',
          label: 'Bill Collection',
          sub: `${collectors.length} জন কালেক্টর বিল আদায়`,
          icon: <DollarSign className="w-4 h-4" />,
          active: currentTab === 'collector',
          onClick: () => {
            onSelectTab('collector');
            onCloseMobile();
          },
        },
        {
          id: 'complaints',
          label: 'Complaints & Support',
          sub: 'অভিযোগ ও টেকনিশিয়ান',
          icon: <Wrench className="w-4 h-4" />,
          active: currentTab === 'complaints',
          badge: openComplaintsCount,
          onClick: () => {
            onSelectTab('complaints');
            onCloseMobile();
          },
        },
      ],
    });

    navGroups.push({
      title: 'হিসাব ও রিপোর্ট',
      items: [
        {
          id: 'combined_summary',
          label: 'WiFi + Dish সম্মিলিত হিসাব',
          sub: 'মাসিক গ্রাহক, আয়, খরচ ও বকেয়া',
          icon: <Layers className="w-4 h-4" />,
          active: currentTab === 'combined_summary',
          onClick: () => {
            onSelectTab('combined_summary');
            onCloseMobile();
          },
        },
        {
          id: 'summary_print',
          label: 'মাসিক আয়-ব্যয় ও লাভ সামারি',
          sub: 'Dish ও WiFi কাস্টম রেঞ্জ + PDF',
          icon: <CalendarRange className="w-4 h-4" />,
          active: currentTab === 'summary_print',
          onClick: () => {
            onSelectTab('summary_print');
            onCloseMobile();
          },
        },
        {
          id: 'print',
          label: 'Generate PDF',
          sub: 'মাসিক কালেকশন প্রিন্ট',
          icon: <Printer className="w-4 h-4" />,
          active: currentTab === 'print',
          onClick: () => {
            onSelectTab('print');
            onCloseMobile();
          },
        },
        {
          id: 'reports',
          label: 'Edit Approvals',
          sub: 'অনুমোদন ও রিপোর্ট',
          icon: <BarChart3 className="w-4 h-4" />,
          active: false,
          badge: pendingRequestsCount,
          onClick: () => {
            onSelectTab('dashboard');
            onCloseMobile();
          },
        },
      ],
    });

    const toolItems: NavItem[] = [];
    if (onOpenSettlementModal) {
      toolItems.push({
        id: 'cash_settlement',
        label: 'Cash Handover',
        sub: 'কালেক্টর দৈনিক ক্যাশ জমা',
        icon: <Banknote className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenSettlementModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenReminderModal) {
      toolItems.push({
        id: 'due_reminders',
        label: 'Due Reminders',
        sub: 'বকেয়া WhatsApp / SMS',
        icon: <BellRing className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenReminderModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenInstitutionalBill) {
      toolItems.push({
        id: 'institutional_bill',
        label: 'Institutional Bill',
        sub: 'প্রাতিষ্ঠানিক সীলযুক্ত ইনভয়েস',
        icon: <Building2 className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenInstitutionalBill();
          onCloseMobile();
        },
      });
    }
    if (onOpenRequestsModal) {
      toolItems.push({
        id: 'online_requests',
        label: 'Online Pay & Upgrades',
        sub: 'TrxID ও প্যাকেজ আবেদন যাচাই',
        icon: <CreditCard className="w-4 h-4" />,
        active: false,
        badge: pendingOnlineRequestsCount,
        onClick: () => {
          onOpenRequestsModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenStatementModal) {
      toolItems.push({
        id: 'client_statement',
        label: 'Client Statement',
        sub: '৬ মাস / ১২ মাস পেমেন্ট রিপোর্ট',
        icon: <History className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenStatementModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenBillingAutomationModal) {
      toolItems.push({
        id: 'billing_cutoff',
        label: 'Auto Cutoff Policy',
        sub: 'বকেয়া অটো সংযোগ বিচ্ছিন্ন',
        icon: <CalendarClock className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenBillingAutomationModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenBroadcastModal) {
      toolItems.push({
        id: 'bulk_broadcast',
        label: 'Bulk WhatsApp',
        sub: 'এলাকা/বকেয়া ভিত্তিক মেসেজ',
        icon: <Send className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenBroadcastModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenFiberMonitorModal) {
      toolItems.push({
        id: 'fiber_monitor',
        label: 'Fiber & OLT Signal',
        sub: 'ONU Rx dBm ও TJ-Box ম্যাপ',
        icon: <Activity className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenFiberMonitorModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenDailyClosingBackupModal) {
      toolItems.push({
        id: 'daily_closing_backup',
        label: 'Closing & Backup',
        sub: 'দৈনিক ক্যাশ + JSON ব্যাকআপ',
        icon: <DatabaseBackup className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenDailyClosingBackupModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenInventoryModal) {
      toolItems.push({
        id: 'inventory_stock',
        label: 'Stock & Inventory',
        sub: 'ONU · রাউটার · তার স্টক',
        icon: <Package className="w-4 h-4" />,
        active: false,
        badge: lowStockCount,
        onClick: () => {
          onOpenInventoryModal();
          onCloseMobile();
        },
      });
    }
    if (businessLine === 'wifi' && onOpenMikrotikModal) {
      toolItems.push({
        id: 'mikrotik_sync',
        label: 'MikroTik ও OLT পোর্টাল',
        sub: 'PPPoE সিঙ্ক, OLT ও MAC',
        icon: <Router className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenMikrotikModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenDiscountModal) {
      toolItems.push({
        id: 'discount_manager',
        label: 'Client Discounts',
        sub: 'মাসিক ডিসকাউন্ট ও ছাড়',
        icon: <Percent className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenDiscountModal();
          onCloseMobile();
        },
      });
    }
    if (businessLine === 'wifi' && onOpenRouterModal) {
      toolItems.push({
        id: 'router_manager',
        label: 'Router Management',
        sub: 'PPPoE লগইন ও WiFi SSID',
        icon: <Router className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenRouterModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenCollectorModal) {
      toolItems.push({
        id: 'collector_manager',
        label: 'Collectors Manage',
        sub: 'নাম পরিবর্তন ও নতুন যোগ',
        icon: <UserCog className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenCollectorModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenNoticeModal) {
      toolItems.push({
        id: 'notices',
        label: 'Notice Board',
        sub: 'মূল পোর্টাল নোটিশ',
        icon: <Megaphone className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenNoticeModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenWhatsAppModal) {
      toolItems.push({
        id: 'whatsapp_jpg',
        label: 'WhatsApp Auto JPG',
        sub: 'অটো JPG পেমেন্ট রশিদ',
        icon: <MessageCircle className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenWhatsAppModal();
          onCloseMobile();
        },
      });
    }
    if (onOpenClientAppModal) {
      toolItems.push({
        id: 'client_app_qr',
        label: 'Client Android App',
        sub: 'গ্রাহকের আলাদা অ্যাপ ও QR',
        icon: <Smartphone className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenClientAppModal();
          onCloseMobile();
        },
      });
    }
    toolItems.push(
      {
        id: 'passwords',
        label: 'Portal Passwords',
        sub: '৪টি পোর্টালের পাসওয়ার্ড',
        icon: <KeyRound className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenPasswordModal();
          onCloseMobile();
        },
      },
      {
        id: 'gas',
        label: 'Google Sheet / Script',
        sub: 'Script URL ও সিঙ্ক',
        icon: <FileSpreadsheet className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenGasModal();
          onCloseMobile();
        },
      }
    );

    navGroups.push({
      title: 'টুলস ও সেটিংস',
      items: toolItems,
    });
  } else if (isCollector) {
    navGroups.push({
      title: 'কালেক্টর পোর্টাল',
      items: [
        {
          id: 'collector',
          label: 'Bill Collection',
          sub: businessLine === 'dish' ? 'ডিশ বিল আদায়' : 'WiFi বিল আদায়',
          icon: <DollarSign className="w-4 h-4" />,
          active: currentTab === 'collector',
          onClick: () => {
            onSelectTab('collector');
            onCloseMobile();
          },
        },
        {
          id: 'complaints',
          label: 'Complaints & Support',
          sub: businessLine === 'dish' ? 'ডিশ অভিযোগ ও স্ট্যাটাস' : 'WiFi অভিযোগ ও স্ট্যাটাস',
          icon: <Wrench className="w-4 h-4" />,
          active: currentTab === 'complaints',
          badge: openComplaintsCount,
          onClick: () => {
            onSelectTab('complaints');
            onCloseMobile();
          },
        },
        {
          id: 'print',
          label: 'Collection Sheet PDF',
          sub: 'মাসিক কালেকশন প্রিন্ট',
          icon: <Printer className="w-4 h-4" />,
          active: currentTab === 'print',
          onClick: () => {
            onSelectTab('print');
            onCloseMobile();
          },
        },
      ],
    });
  } else if (isTechnician) {
    const techItems: NavItem[] = [
      {
        id: 'technician',
        label: 'Service Complaints',
        sub: 'অভিযোগ সমাধান প্যানেল',
        icon: <Wrench className="w-4 h-4" />,
        active: currentTab === 'technician',
        badge: openComplaintsCount,
        onClick: () => {
          onSelectTab('technician');
          onCloseMobile();
        },
      },
    ];
    if (onOpenFiberMonitorModal) {
      techItems.push({
        id: 'tech_fiber_monitor',
        label: 'Fiber & OLT Signal',
        sub: 'ONU Rx dBm ও TJ-Box ম্যাপ',
        icon: <Activity className="w-4 h-4" />,
        active: false,
        onClick: () => {
          onOpenFiberMonitorModal();
          onCloseMobile();
        },
      });
    }
    navGroups.push({
      title: 'টেকনিশিয়ান পোর্টাল',
      items: techItems,
    });
  } else if (isClient) {
    navGroups.push({
      title: 'গ্রাহক অ্যাকাউন্ট',
      items: [
        {
          id: 'client_portal',
          label: 'Client Self-Service',
          sub: 'বিল, রাউটার, FTP টিভি ও সাপোর্ট',
          icon: <Wifi className="w-4 h-4" />,
          active: currentTab === 'client_portal',
          onClick: () => {
            onSelectTab('client_portal');
            onCloseMobile();
          },
        },
      ],
    });
  }

  const sidebarContent = (
    <aside
      className={`w-72 lg:w-64 h-full flex flex-col justify-between text-white border-r select-none overflow-y-auto pb-safe ${
        isClientApp
          ? 'bg-[#091c3d] border-blue-950/70'
          : 'bg-[#0f2347] border-slate-800'
      }`}
    >
      <div>
        {/* Mobile close header */}
        <div className="flex lg:hidden items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <img
              src={isClientApp ? '/client-pwa-192x192.png' : '/pwa-192x192.png'}
              alt="SCN"
              className="w-7 h-7 rounded-lg"
            />
            <span className="font-bold text-sm tracking-wide">
              {isClientApp ? 'SCN Client App' : 'SCN App Menu'}
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Role Card */}
        <div className="p-4 border-b border-white/10 bg-black/15">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white text-[#0f2347] flex items-center justify-center shrink-0">
              <UserCircle2 className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-white truncate">
                {currentRole === 'admin' && 'Admin'}
                {isCollector && (activeCollectorObj?.name || 'Bill Collector')}
                {currentRole === 'technician' && 'Technician'}
                {currentRole === 'client' && 'SCN Client'}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {currentRole === 'admin' && 'প্রধান অ্যাডমিন'}
                {isCollector && `Collector (${activeCollectorObj?.id || currentCollectorId})`}
                {currentRole === 'technician' && 'সার্ভিস টেকনিশিয়ান'}
                {currentRole === 'client' && 'গ্রাহক অ্যাকাউন্ট'}
              </div>
            </div>
          </div>

          {/* Admin: Instant WiFi / Dish switcher */}
          {isAdmin && (
            <div className="mt-3 pt-3 border-t border-white/10">
              <div className="text-[11px] text-slate-300 font-medium mb-1.5">সক্রিয় হিসাব:</div>
              <div className="grid grid-cols-2 gap-1.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    onSwitchBusinessLine('wifi');
                    onCloseMobile();
                  }}
                  className={`min-h-[38px] flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                    businessLine === 'wifi'
                      ? 'bg-white text-slate-900'
                      : 'bg-white/10 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  <Wifi className="w-3.5 h-3.5" />
                  <span>WiFi</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSwitchBusinessLine('dish');
                    onCloseMobile();
                  }}
                  className={`min-h-[38px] flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                    businessLine === 'dish'
                      ? 'bg-white text-slate-900'
                      : 'bg-white/10 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  <Tv className="w-3.5 h-3.5" />
                  <span>Dish</span>
                </button>
              </div>
            </div>
          )}

          {/* Collector: Strictly displays ONLY active line */}
          {isCollector && (
            <div className="mt-3 pt-3 border-t border-white/10">
              <div className="min-h-[36px] flex items-center justify-center gap-2 py-1.5 px-3 rounded-lg bg-white/10 text-white text-xs font-bold">
                {businessLine === 'dish' ? <Tv className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
                <span>{businessLine === 'dish' ? 'সক্রিয়: Dish হিসাব' : 'সক্রিয়: WiFi হিসাব'}</span>
              </div>
            </div>
          )}
        </div>

        {/* Grouped Navigation Links */}
        <nav className="p-2.5 space-y-4">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-2.5 pt-1 text-[11px] font-semibold text-slate-400">
                {group.title}
              </div>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={`w-full min-h-[42px] flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    item.active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={item.active ? 'text-white' : 'text-slate-300'}>{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold leading-tight truncate">{item.label}</div>
                      <div className={`text-[10px] truncate ${item.active ? 'text-blue-100' : 'text-slate-400'}`}>
                        {item.sub}
                      </div>
                    </div>
                  </div>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-bold text-[10px] tabular-nums shrink-0">
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}

          <div className="pt-1 px-1 space-y-1.5 border-t border-white/10">
            <PWAInstallButton
              variant="button"
              appMode={isClientApp ? 'client' : 'manager'}
              className="w-full"
            />

            <button
              type="button"
              onClick={() => {
                onLogout();
                onCloseMobile();
              }}
              className="w-full min-h-[42px] flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-rose-200 hover:bg-rose-500/20 hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-rose-300" />
              <div>
                <div className="text-xs font-semibold leading-tight">
                  {isClientApp ? 'Logout' : 'Switch Role / Logout'}
                </div>
                <div className="text-[10px] text-rose-200/75">লগআউট করুন</div>
              </div>
            </button>
          </div>
        </nav>
      </div>

      {/* Bottom Brand Summary */}
      <div className="p-3.5 m-3 rounded-xl bg-white/5 border border-white/10">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300 mb-1">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>
            {isClientApp
              ? 'SCN Client Care'
              : businessLine === 'dish'
              ? 'SCN Dish Network'
              : 'SCN Fiber Net'}
          </span>
        </div>
        <div className="font-signature text-lg text-amber-300 leading-none">
          সবার জন্য ইন্টারনেট
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="no-print hidden lg:block shrink-0">{sidebarContent}</div>

      {isOpenMobile && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs" onClick={onCloseMobile}></div>
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
