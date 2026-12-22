import React, { useState, useEffect, useRef } from 'react';
import {
  AppSyncState,
  BusinessLine,
  Client,
  ClientServiceRequest,
  Collector,
  CollectorSettlement,
  CollectionRecord,
  Complaint,
  ComplaintStatus,
  EditRequest,
  ExpenseRecord,
  InventoryCategory,
  InventoryItem,
  InventoryLog,
  MikrotikConfig,
  MonthlySnapshot,
  NoticeTarget,
  OnlinePaymentRequest,
  PortalNotice,
  PortalPasswords,
  UserRole,
  WebsiteSettings,
  WhatsAppConfig,
  isCollectorUserRole,
} from './types/isp';
import {
  AdminClientLedgerInput,
  applyAdminClientLedgerAndPayment,
  getClients,
  saveClients,
  getCollections,
  getEditRequests,
  saveEditRequests,
  updateCollectionRecord,
  deleteCollectionRecord,
  resetClientMonthlyCollection,
  resetCollectionsBatch,
  getCurrentMonth,
  autoRolloverIfNewMonth,
  getExpenses,
  addExpense,
  updateExpense,
  deleteExpense,
  getMonthlySnapshots,
  getNotices,
  createNotice,
  updateNotice,
  deleteNotice,
  getComplaints,
  createComplaint,
  updateComplaintStatus,
  addComplaintNotSolvedComment,
  getPortalPasswords,
  savePortalPasswords,
  getAreas,
  addArea,
  deleteArea,
  addSubAreaForArea,
  resequenceClientsByArea,
  resequenceAllClientsByArea,
  ensureCleanSlateOnce,
  ensureInitialDuesClearedOnce,
  ensureBoxNoSyncWithSubAreaOnce,
  clearAllDuesForBusinessLine,
  deleteClientById,
  clearAllClients,
  getCollectors,
  addCollector,
  updateCollector,
  deleteCollector,
  getWhatsAppConfig,
  saveWhatsAppConfig,
  getWebsiteSettings,
  saveWebsiteSettings,
  getEffectiveMonthlyBill,
  updateClientDiscount,
  syncAllWifiRoutersToPppoe,
  getAuthSession,
  saveAuthSession,
  clearAuthSession,
  hasPendingLocalMutation,
  SYNC_META_KEYS,
  getSettlements,
  createSettlement,
  verifySettlement,
  deleteSettlement,
  getInventory,
  getInventoryLogs,
  addInventoryItem,
  adjustInventoryStock,
  updateInventoryItemMinStock,
  deleteInventoryItem,
  getMikrotikConfig,
  saveMikrotikConfig,
  getOnlinePaymentRequests,
  submitOnlinePaymentRequest,
  reviewOnlinePaymentRequest,
  getServiceRequests,
  submitServiceRequest,
  reviewServiceRequest,
  applyRemoteStateSnapshot,
  exportFullStateSnapshot,
  getLastLocalMutationAt,
} from './utils/storage';
import { mergeAppSyncStates } from './utils/stateMerge';
import {
  checkServerVersionAndPull,
  flushPushStateToServerNow,
  pullServerState,
  pushCollectionDeltaToServer,
  schedulePushStateToServer,
  startLiveSync,
  stopLiveSync,
} from './utils/liveSync';
import { sendWhatsAppReceiptViaServer } from './utils/receiptImage';
import {
  compareMonths,
  getCalendarCurrentMonthBn,
  getDishCollectionMonthBn,
  getExpectedBillingMonthBn,
  parseMonthToSerial,
} from './utils/months';
import {
  getGasScriptUrl,
  saveGasScriptUrl,
  clearGasScriptUrl,
  saveGasScriptUrlToServer,
  fetchGasConfigStatusFromServer,
  getGasLastSync,
  setGasLastSync as persistGasLastSync,
  testGasConnection,
  pullFromGas,
  pushAllToGas,
  scheduleAutoBackupToGas,
  syncClientToGas,
  deleteClientFromGas,
  syncCollectionToGas,
  syncEditRequestToGas,
  syncReviewEditRequestToGas,
  syncComplaintToGas,
} from './utils/gasSync';
import { PortalLogin } from './components/PortalLogin';
import { Navbar } from './components/Navbar';
import { Sidebar, AppTab } from './components/Sidebar';
import { AdminDashboard } from './components/AdminDashboard';
import { ExcelSheetView } from './components/ExcelSheetView';
import { CollectorPortal } from './components/CollectorPortal';
import { MonthlyCollectionPrint } from './components/MonthlyCollectionPrint';
import { CombinedSummaryView } from './components/CombinedSummaryView';
import { ProfitSummaryReport, SummaryMonthRanges } from './components/ProfitSummaryReport';
import { getJanuaryOfMonthYear } from './utils/ledgerSummary';
import { ClientPortal } from './components/ClientPortal';
import { TechnicianPortal } from './components/TechnicianPortal';
import { ComplaintsManager } from './components/ComplaintsManager';
import { PaymentReceiptModal } from './components/PaymentReceiptModal';
import { DuePaymentCardModal } from './components/DuePaymentCardModal';
import { QuickDueEditModal } from './components/QuickDueEditModal';
import { ClientFormModal } from './components/ClientFormModal';
import { ClientKycModal } from './components/ClientKycModal';
import { EditRequestModal } from './components/EditRequestModal';
import { GoogleAppsScriptModal } from './components/GoogleAppsScriptModal';
import { PasswordSettingsModal } from './components/PasswordSettingsModal';
import { ClientAppShareModal } from './components/ClientAppShareModal';
import { AreaManagerModal } from './components/AreaManagerModal';
import { ExcelImportModal } from './components/ExcelImportModal';
import { CollectorManagerModal } from './components/CollectorManagerModal';
import { WhatsAppSettingsModal } from './components/WhatsAppSettingsModal';
import { DiscountManagerModal } from './components/DiscountManagerModal';
import { CollectionEditDeleteModal } from './components/CollectionEditDeleteModal';
import { RouterManagementModal } from './components/RouterManagementModal';
import { NoticeManagerModal } from './components/NoticeManagerModal';
import { WebsiteSettingsModal } from './components/WebsiteSettingsModal';
import { FacebookPhotoCardsModal } from './components/FacebookPhotoCardsModal';
import { CashSettlementModal } from './components/CashSettlementModal';
import { DueReminderModal } from './components/DueReminderModal';
import { InventoryManagerModal } from './components/InventoryManagerModal';
import { MikrotikSyncModal } from './components/MikrotikSyncModal';
import { InstitutionalBillModal } from './components/InstitutionalBillModal';
import { WelcomeClientModal } from './components/WelcomeClientModal';
import { DishOffReasonModal } from './components/DishOffReasonModal';
import { ClientStatementModal } from './components/ClientStatementModal';
import { PaymentAndServiceRequestsModal } from './components/PaymentAndServiceRequestsModal';
import { BillingAutomationModal } from './components/BillingAutomationModal';
import { BulkBroadcastModal } from './components/BulkBroadcastModal';
import { FiberOltMonitorModal } from './components/FiberOltMonitorModal';
import { DailyClosingBackupModal } from './components/DailyClosingBackupModal';
import { NoticeBanner } from './components/NoticeBanner';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CheckCircle2, Phone, Wifi } from 'lucide-react';

export default function App() {
  ensureCleanSlateOnce();
  const isClientApp =
    typeof window !== 'undefined' &&
    (window.location.pathname.startsWith('/client') ||
      new URLSearchParams(window.location.search).get('app') === 'client');
  const initialSession = getAuthSession();
  const initialBusinessLine: BusinessLine =
    isClientApp || initialSession?.currentRole === 'client'
      ? 'wifi'
      : initialSession?.businessLine || 'wifi';
  const initialCollectors = getCollectors();
  // Auth & Business Line states (persisted across refresh)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(
    Boolean(initialSession?.isAuthenticated)
  );
  const [pendingBusinessChoiceRole, setPendingBusinessChoiceRole] = useState<
    'admin' | 'collector_1' | 'collector_2' | 'collector' | null
  >(null);
  const [pendingCollectorId, setPendingCollectorId] = useState<string>('');
  const [businessLine, setBusinessLine] = useState<BusinessLine>(initialBusinessLine);
  const [currentRole, setCurrentRole] = useState<UserRole>(
    initialSession?.currentRole || 'admin'
  );
  const [currentTab, setCurrentTab] = useState<AppTab>(
    (initialSession?.currentTab as AppTab) || 'dashboard'
  );
  const [collectors, setCollectors] = useState<Collector[]>(initialCollectors);
  const [currentCollectorId, setCurrentCollectorId] = useState<string>(
    initialSession?.currentCollectorId || initialCollectors[0]?.id || 'C1'
  );
  const [loggedInClient, setLoggedInClient] = useState<Client | null>(() => {
    if (initialSession?.currentRole === 'client' && initialSession.loggedInClientId) {
      return (
        getClients(initialBusinessLine).find((c) => c.id === initialSession.loggedInClientId) || null
      );
    }
    return null;
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Active Ledger State (isolated per businessLine: 'wifi' vs 'dish')
  const [clients, setClients] = useState<Client[]>(() => getClients(initialBusinessLine));
  const [areas, setAreas] = useState<string[]>(() => getAreas(initialBusinessLine));
  const [collections, setCollections] = useState<CollectionRecord[]>(() =>
    getCollections(initialBusinessLine)
  );
  const [editRequests, setEditRequests] = useState<EditRequest[]>(() =>
    getEditRequests(initialBusinessLine)
  );
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() =>
    getExpenses(initialBusinessLine)
  );
  const [settlements, setSettlements] = useState<CollectorSettlement[]>(() =>
    getSettlements(initialBusinessLine)
  );
  const [monthlySnapshots, setMonthlySnapshots] = useState<MonthlySnapshot[]>(() =>
    getMonthlySnapshots(initialBusinessLine)
  );
  const [currentMonth, setMonth] = useState<string>(() => getCurrentMonth(initialBusinessLine));
  const [printMonth, setPrintMonth] = useState<string>(() => getCurrentMonth(initialBusinessLine));
  const [summaryRanges, setSummaryRanges] = useState<SummaryMonthRanges>(() => {
    const calMonth = getCalendarCurrentMonthBn();
    const dishDefaultMonth = getExpectedBillingMonthBn('dish');
    return {
      dishFrom: getJanuaryOfMonthYear(dishDefaultMonth),
      dishTo: dishDefaultMonth,
      wifiFrom: getJanuaryOfMonthYear(calMonth),
      wifiTo: calMonth,
    };
  });

  // Shared across business lines
  const [complaints, setComplaints] = useState<Complaint[]>(() => getComplaints());
  const [notices, setNotices] = useState<PortalNotice[]>(() => getNotices());
  const [inventory, setInventory] = useState<InventoryItem[]>(() => getInventory());
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>(() => getInventoryLogs());
  const [mikrotikConfig, setMikrotikConfig] = useState<MikrotikConfig>(() => getMikrotikConfig());
  const [whatsAppConfig, setWhatsAppConfig] = useState<WhatsAppConfig>(() => getWhatsAppConfig());
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSettings>(() => getWebsiteSettings());
  const [portalPasswords, setPortalPasswords] = useState<PortalPasswords>(() =>
    getPortalPasswords()
  );
  const [onlinePaymentRequests, setOnlinePaymentRequests] = useState<OnlinePaymentRequest[]>(() =>
    getOnlinePaymentRequests()
  );
  const [serviceRequests, setServiceRequests] = useState<ClientServiceRequest[]>(() =>
    getServiceRequests()
  );

  // Modals
  const [receiptModalData, setReceiptModalData] = useState<CollectionRecord | null>(null);
  const [dueCardClient, setDueCardClient] = useState<Client | null>(null);
  const [dueEditClient, setDueEditClient] = useState<Client | null>(null);
  const [isNewPaymentModal, setIsNewPaymentModal] = useState(false);
  const [serverWaConfigured, setServerWaConfigured] = useState(false);
  const [receiptAutoSendStatus, setReceiptAutoSendStatus] = useState<{
    ok: boolean;
    configured: boolean;
    message: string;
  } | null>(null);
  const [isAddClientModalOpen, setIsAddClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientFormFocusSection, setClientFormFocusSection] = useState<'profile' | 'billing'>('profile');
  const [kycClient, setKycClient] = useState<Client | null>(null);
  const [dishOffTargetClient, setDishOffTargetClient] = useState<Client | null>(null);
  const [isGasModalOpen, setIsGasModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isClientShareModalOpen, setIsClientShareModalOpen] = useState(false);
  const [isAreaModalOpen, setIsAreaModalOpen] = useState(false);
  const [isExcelImportModalOpen, setIsExcelImportModalOpen] = useState(false);
  const [isCollectorModalOpen, setIsCollectorModalOpen] = useState(false);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false);
  const [isRouterModalOpen, setIsRouterModalOpen] = useState(false);
  const [isNoticeModalOpen, setIsNoticeModalOpen] = useState(false);
  const [isWebsiteSettingsModalOpen, setIsWebsiteSettingsModalOpen] = useState(false);
  const [isFacebookCardsModalOpen, setIsFacebookCardsModalOpen] = useState(false);
  const [isSettlementModalOpen, setIsSettlementModalOpen] = useState(false);
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [isInventoryModalOpen, setIsInventoryModalOpen] = useState(false);
  const [isMikrotikModalOpen, setIsMikrotikModalOpen] = useState(false);
  const [isInstitutionalBillOpen, setIsInstitutionalBillOpen] = useState(false);
  const [institutionalBillClient, setInstitutionalBillClient] = useState<Client | null>(null);
  const [statementClient, setStatementClient] = useState<Client | null>(null);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [isRequestsModalOpen, setIsRequestsModalOpen] = useState(false);
  const [isBillingAutoModalOpen, setIsBillingAutoModalOpen] = useState(false);
  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
  const [isFiberMonitorModalOpen, setIsFiberMonitorModalOpen] = useState(false);
  const [isClosingBackupModalOpen, setIsClosingBackupModalOpen] = useState(false);
  const [welcomeCardState, setWelcomeCardState] = useState<{
    client: Client;
    isNewClient: boolean;
  } | null>(null);
  const [mikrotikSessionPassword, setMikrotikSessionPassword] = useState('');
  const [editingCollectionRecord, setEditingCollectionRecord] = useState<CollectionRecord | null>(null);
  const [editRequestModalData, setEditRequestModalData] = useState<{
    receipt: CollectionRecord;
    request?: EditRequest;
  } | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [gasScriptUrl, setGasScriptUrl] = useState<string>(() => getGasScriptUrl());
  const [gasLastSync, setGasLastSync] = useState<string | null>(() => getGasLastSync());
  const [gasEnvConfigured, setGasEnvConfigured] = useState<boolean>(true);
  const [gasOutdatedScript, setGasOutdatedScript] = useState<boolean>(false);
  const [isRecheckingGas, setIsRecheckingGas] = useState<boolean>(false);
  const [dismissedEnvHint, setDismissedEnvHint] = useState<boolean>(false);
  const [dismissedOutdatedHint, setDismissedOutdatedHint] = useState<boolean>(() => {
    try {
      return localStorage.getItem('scn_dismissed_outdated_gas_hint_v1') === '1';
    } catch {
      return false;
    }
  });

  const businessLineRef = useRef<BusinessLine>(businessLine);
  businessLineRef.current = businessLine;
  const loggedInClientRef = useRef<Client | null>(loggedInClient);
  loggedInClientRef.current = loggedInClient;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadLedger = (line: BusinessLine) => {
    setClients(getClients(line));
    setAreas(getAreas(line));
    setCollections(getCollections(line));
    setEditRequests(getEditRequests(line));
    setExpenses(getExpenses(line));
    setSettlements(getSettlements(line));
    setMonthlySnapshots(getMonthlySnapshots(line));
    const m = getCurrentMonth(line);
    setMonth(m);
    setPrintMonth(m);
  };

  const reloadAllFromStorage = () => {
    const line = businessLineRef.current;
    loadLedger(line);
    setComplaints(getComplaints());
    setNotices(getNotices());
    setInventory(getInventory());
    setInventoryLogs(getInventoryLogs());
    setMikrotikConfig(getMikrotikConfig());
    setCollectors(getCollectors());
    setPortalPasswords(getPortalPasswords());
    setWhatsAppConfig(getWhatsAppConfig());
    setWebsiteSettings(getWebsiteSettings());
    setOnlinePaymentRequests(getOnlinePaymentRequests());
    setServiceRequests(getServiceRequests());
    const currentGasUrl = getGasScriptUrl();
    if (currentGasUrl) {
      setGasScriptUrl(currentGasUrl);
    }
    setGasLastSync(getGasLastSync());
    if (loggedInClientRef.current) {
      const updatedSelf = getClients(line).find((c) => c.id === loggedInClientRef.current?.id);
      if (updatedSelf) setLoggedInClient(updatedSelf);
    }
  };

  // Keep auth session persisted across page refreshes & pull latest server version on tab switch
  useEffect(() => {
    if (isAuthenticated && !pendingBusinessChoiceRole) {
      saveAuthSession({
        isAuthenticated: true,
        currentRole,
        businessLine,
        currentTab,
        currentCollectorId,
        loggedInClientId: loggedInClient?.id,
      });
      void checkServerVersionAndPull();
    }
  }, [
    isAuthenticated,
    pendingBusinessChoiceRole,
    currentRole,
    businessLine,
    currentTab,
    currentCollectorId,
    loggedInClient?.id,
  ]);

  // Automatic 1st-of-month rollover check (BD time) + Live Multi-Device WebSocket Sync
  useEffect(() => {
    ensureCleanSlateOnce();
    reloadAllFromStorage();

    const runAutoRolloverCheck = (notify: boolean) => {
      const wifiRoll = autoRolloverIfNewMonth('wifi');
      const dishRoll = autoRolloverIfNewMonth('dish');
      if (wifiRoll.rolledOver || dishRoll.rolledOver) {
        reloadAllFromStorage();
        schedulePushStateToServer(80);
        if (notify) {
          const activeRoll = businessLineRef.current === 'dish' ? dishRoll : wifiRoll;
          if (activeRoll.rolledOver && !activeRoll.clampedBack) {
            const extra =
              businessLineRef.current === 'dish'
                ? ` (${getDishCollectionMonthBn(activeRoll.toMonth)}-এ আদায়)`
                : '';
            showToast(`নতুন মাসের ১ তারিখ অটো রোলওভার সম্পন্ন: ${activeRoll.toMonth}${extra}`);
          }
        }
      }
    };

    startLiveSync(() => {
      reloadAllFromStorage();
      runAutoRolloverCheck(false);
    }).then(async () => {
      const serverGasCfg = await fetchGasConfigStatusFromServer();
      setGasEnvConfigured(serverGasCfg.envConfigured);

      let activeGasUrl = getGasScriptUrl();
      if (!activeGasUrl && serverGasCfg.gasScriptUrl) {
        activeGasUrl = serverGasCfg.gasScriptUrl;
        saveGasScriptUrl(activeGasUrl);
        setGasScriptUrl(activeGasUrl);
      } else if (activeGasUrl && !serverGasCfg.gasScriptUrl) {
        void saveGasScriptUrlToServer(activeGasUrl);
      }

      // Auto-restore & merge from Google Sheet if local is empty OR Sheet holds more clients OR more collections!
      if (activeGasUrl) {
        const localTotalClients = getClients('wifi').length + getClients('dish').length;
        const localTotalCollections = getCollections('wifi').length + getCollections('dish').length;
        const ping = await testGasConnection(activeGasUrl);
        if (ping.ok) {
          setGasOutdatedScript(Boolean(ping.isOutdatedScript));
          const sheetTotalClients = ping.totalClientsCount ?? 0;
          const sheetTotalCollections = ping.collectionsCount ?? 0;
          const sheetUpdatedAt = ping.stateUpdatedAt ?? 0;
          const localUpdatedAt = getLastLocalMutationAt();
          const sheetIsNewer =
            sheetUpdatedAt > 0 && localUpdatedAt > 0 && sheetUpdatedAt > localUpdatedAt + 5000;
          if (
            localTotalClients === 0 ||
            sheetTotalClients > localTotalClients ||
            sheetTotalCollections > localTotalCollections ||
            Boolean(ping.isOutdatedScript) ||
            sheetIsNewer
          ) {
            const pulled = await pullFromGas(activeGasUrl, { mergeWithLocal: true });
            if (pulled.ok && pulled.data) {
              reloadAllFromStorage();
              setGasLastSync(getGasLastSync());
              schedulePushStateToServer(0);
              showToast('Google Sheet থেকে সর্বশেষ সকল ডেটা অটো লোড হয়েছে!');
            }
          } else if (
            localTotalClients > sheetTotalClients ||
            localTotalCollections > sheetTotalCollections
          ) {
            // Local device has newer entries that haven't reached Sheet yet -> push up immediately!
            scheduleAutoBackupToGas(150);
          }
        }
      }

      const didClearInitialDues = ensureInitialDuesClearedOnce();
      const didSyncBoxNo = ensureBoxNoSyncWithSubAreaOnce();
      if (didClearInitialDues || didSyncBoxNo) {
        reloadAllFromStorage();
        schedulePushStateToServer(0);
        if (didSyncBoxNo && activeGasUrl) {
          scheduleAutoBackupToGas(150);
        }
      }
      runAutoRolloverCheck(true);
    });

    const rolloverInterval = window.setInterval(() => {
      runAutoRolloverCheck(true);
    }, 5 * 60 * 1000);

    const handleVisibilityDateCheck = () => {
      if (document.visibilityState === 'visible') {
        runAutoRolloverCheck(true);
        const activeUrl = getGasScriptUrl();
        if (activeUrl) {
          void testGasConnection(activeUrl).then((ping) => {
            if (ping.ok) {
              setGasOutdatedScript(Boolean(ping.isOutdatedScript));
            }
          });
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityDateCheck);

    const handleCrossTabStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === SYNC_META_KEYS.PENDING_PUSH ||
        e.key === SYNC_META_KEYS.LAST_MUTATION_AT
      ) {
        return;
      }
      reloadAllFromStorage();
    };
    window.addEventListener('storage', handleCrossTabStorage);

    fetch('/api/whatsapp/status')
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => {
        setServerWaConfigured(Boolean(d.configured));
      })
      .catch(() => {
        setServerWaConfigured(false);
      });

    return () => {
      window.clearInterval(rolloverInterval);
      document.removeEventListener('visibilitychange', handleVisibilityDateCheck);
      window.removeEventListener('storage', handleCrossTabStorage);
      stopLiveSync();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwitchBusinessLine = (line: BusinessLine) => {
    setBusinessLine(line);
    loadLedger(line);
    void checkServerVersionAndPull(true);
    showToast(
      line === 'dish'
        ? 'Dish (কেবল টিভি) হিসাবে প্রবেশ করা হয়েছে।'
        : 'WiFi (ইন্টারনেট) হিসাবে প্রবেশ করা হয়েছে।'
    );
  };

  const handleLoginSuccess = (
    role: UserRole,
    options?: { client?: Client; businessLine?: BusinessLine; collectorId?: string }
  ) => {
    if (role === 'admin' || isCollectorUserRole(role)) {
      setCurrentRole(role);
      const resolvedColId =
        options?.collectorId ||
        (role === 'collector_2' ? collectors[1]?.id : collectors[0]?.id) ||
        'C1';
      if (isCollectorUserRole(role)) {
        setCurrentCollectorId(resolvedColId);
        setPendingCollectorId(resolvedColId);
      } else {
        setPendingCollectorId('');
      }
      setPendingBusinessChoiceRole(role as 'admin' | 'collector_1' | 'collector_2' | 'collector');
      return;
    }

    if (role === 'technician') {
      setCurrentRole('technician');
      setCurrentTab('technician');
      setIsAuthenticated(true);
      reloadAllFromStorage();
      void pullServerState(true);
      showToast('Technician পোর্টালে স্বাগতম!');
      return;
    }

    if (role === 'client' && options?.client) {
      const line: BusinessLine = 'wifi';
      setBusinessLine(line);
      loadLedger(line);
      const freshClient =
        getClients(line).find((c) => c.id === options.client?.id) || options.client;
      setLoggedInClient(freshClient);
      setCurrentRole('client');
      setCurrentTab('client_portal');
      setIsAuthenticated(true);
      void pullServerState(true);
      showToast(`স্বাগতম, ${freshClient.clientName}!`);
    }
  };

  const handleSelectBusinessAfterLogin = (line: BusinessLine) => {
    if (!pendingBusinessChoiceRole) return;
    setBusinessLine(line);
    loadLedger(line);
    setComplaints(getComplaints());
    setNotices(getNotices());
    setCollectors(getCollectors());
    setPortalPasswords(getPortalPasswords());
    setWhatsAppConfig(getWhatsAppConfig());
    setWebsiteSettings(getWebsiteSettings());
    setCurrentRole(pendingBusinessChoiceRole);
    if (pendingBusinessChoiceRole === 'admin') {
      setCurrentTab('dashboard');
    } else {
      const resolvedColId =
        pendingCollectorId ||
        (pendingBusinessChoiceRole === 'collector_2' ? collectors[1]?.id : collectors[0]?.id) ||
        'C1';
      setCurrentCollectorId(resolvedColId);
      setCurrentTab('collector');
    }
    setPendingBusinessChoiceRole(null);
    setPendingCollectorId('');
    setIsAuthenticated(true);
    void pullServerState(true);
    showToast(
      `${line === 'dish' ? 'Dish লাইন' : 'WiFi ইন্টারনেট'} হিসাবে লগইন সম্পন্ন।`
    );
  };

  const handleLogout = () => {
    void flushPushStateToServerNow();
    clearAuthSession();
    setMikrotikSessionPassword('');
    setIsAuthenticated(false);
    setPendingBusinessChoiceRole(null);
    setPendingCollectorId('');
    setLoggedInClient(null);
    setDueEditClient(null);
    setIsMobileSidebarOpen(false);
    reloadAllFromStorage();
  };

  const handleSelectRole = (role: UserRole) => {
    setCurrentRole(role);
    if (role === 'collector_1') {
      setCurrentCollectorId(collectors[0]?.id || 'C1');
      setCurrentTab('collector');
    } else if (role === 'collector_2') {
      setCurrentCollectorId(collectors[1]?.id || collectors[0]?.id || 'C2');
      setCurrentTab('collector');
    } else if (role === 'collector') {
      setCurrentTab('collector');
    } else if (role === 'technician') {
      setCurrentTab('technician');
    } else if (role === 'client') {
      setCurrentTab('client_portal');
    } else if (role === 'admin') {
      setCurrentTab('dashboard');
    }
  };

  const handleSwitchCollector = (id: string) => {
    setCurrentCollectorId(id);
    const colObj = collectors.find((c) => c.id === id);
    if (currentRole !== 'admin') {
      setCurrentRole(id === 'C1' ? 'collector_1' : id === 'C2' ? 'collector_2' : 'collector');
    }
    showToast(`সক্রিয় কালেক্টর: ${colObj ? `${colObj.name} (${colObj.id})` : id}`);
  };

  const handleUpdateClient = (updated: Client) => {
    const stamped: Client = { ...updated, updatedAt: Date.now() };
    const line = stamped.businessLine || businessLine;
    const list = getClients(line);
    const updatedList = list.map((c) => (c.id === stamped.id ? stamped : c));
    saveClients(updatedList, line);
    if (line === businessLine) {
      setClients(updatedList);
    }
    if (loggedInClient?.id === stamped.id) {
      setLoggedInClient(stamped);
    }
    showToast(`${stamped.clientName}-এর তথ্য হালনাগাদ করা হয়েছে।`);
    schedulePushStateToServer(0);
    syncClientToGas(stamped, line).then((res) => {
      if (res?.ok) setGasLastSync(persistGasLastSync());
    });
  };

  const handleToggleClientStatus = (client: Client) => {
    const line = client.businessLine || businessLine;
    if (line === 'dish' && client.status === 'active') {
      setDishOffTargetClient(client);
      return;
    }
    const newStatus = client.status === 'active' ? 'inactive' : 'active';
    const updated: Client = {
      ...client,
      status: newStatus,
      inactiveReason: newStatus === 'active' ? undefined : client.inactiveReason,
      currentMonthBill: getEffectiveMonthlyBill({ ...client, status: newStatus }),
    };
    handleUpdateClient(updated);

    if (
      line === 'wifi' &&
      currentRole === 'admin' &&
      mikrotikConfig.autoDisableOnOffStatus &&
      client.pppoeUsername?.trim()
    ) {
      fetch('/api/mikrotik/toggle-pppoe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': portalPasswords.admin,
        },
        body: JSON.stringify({
          host: mikrotikConfig.host,
          port: mikrotikConfig.port,
          username: mikrotikConfig.username,
          password: mikrotikSessionPassword,
          useHttps: mikrotikConfig.useHttps,
          pppoeUsername: client.pppoeUsername.trim(),
          action: newStatus === 'active' ? 'enable' : 'disable',
        }),
      })
        .then(async (res) => {
          const data = (await res.json()) as { ok?: boolean; message?: string };
          if (res.ok && data.ok) {
            showToast(
              newStatus === 'active'
                ? `MikroTik-এ PPPoE (${client.pppoeUsername}) Enable হয়েছে।`
                : `MikroTik-এ PPPoE (${client.pppoeUsername}) Disable হয়েছে।`
            );
          } else if (data.message) {
            showToast(`MikroTik সিঙ্ক সতর্কতা: ${data.message}`);
          }
        })
        .catch(() => {
          // non-fatal network error
        });
    }
  };

  const handleSaveClientDiscount = (
    clientId: string,
    discountAmount: number,
    discountNote?: string
  ) => {
    const { clients: updatedList, updatedClient } = updateClientDiscount(
      clientId,
      discountAmount,
      discountNote,
      businessLine
    );
    setClients(updatedList);
    if (updatedClient) {
      if (loggedInClient?.id === updatedClient.id) {
        setLoggedInClient(updatedClient);
      }
      if (discountAmount > 0) {
        const netBill = Math.max(0, updatedClient.monthlyFee - (updatedClient.monthlyDiscount || 0));
        showToast(
          `${updatedClient.clientName}-এর মাসিক ডিসকাউন্ট ৳${updatedClient.monthlyDiscount} সেট করা হয়েছে (নেট বিল: ৳${netBill}/মাস)।`
        );
      } else {
        showToast(`${updatedClient.clientName}-এর মাসিক ডিসকাউন্ট ডিলিট করা হয়েছে।`);
      }
      schedulePushStateToServer(0);
      syncClientToGas(updatedClient, businessLine).then((res) => {
        if (res?.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleBulkSyncRoutersPppoe = (overwriteCustom: boolean) => {
    const { clients: updatedList, updatedCount } = syncAllWifiRoutersToPppoe(overwriteCustom);
    if (businessLine === 'wifi') {
      setClients(updatedList);
    }
    showToast(
      updatedCount > 0
        ? `${updatedCount} জন গ্রাহকের Router User ও Password = PPPoE ID সেট করা হয়েছে!`
        : 'সব গ্রাহকের রাউটার লগইন ইতিমধ্যেই PPPoE অনুযায়ী সেট করা আছে।'
    );
    if (updatedCount > 0) {
      schedulePushStateToServer(0);
    }
    if (updatedCount > 0 && gasScriptUrl) {
      pushAllToGas(gasScriptUrl, {
        wifi: {
          clients: getClients('wifi'),
          collections: getCollections('wifi'),
          editRequests: getEditRequests('wifi'),
          currentMonth: getCurrentMonth('wifi'),
        },
        dish: {
          clients: getClients('dish'),
          collections: getCollections('dish'),
          editRequests: getEditRequests('dish'),
          currentMonth: getCurrentMonth('dish'),
        },
        complaints: getComplaints(),
      }).then((res) => {
        if (res.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleSaveClientModal = (
    clientToSave: Client,
    options?: { insertAfterClientId?: string }
  ) => {
    const stampedClient: Client = { ...clientToSave, updatedAt: Date.now() };
    const line = stampedClient.businessLine || businessLine;
    const currentList = getClients(line);
    const matchId = editingClient?.id || stampedClient.id;
    const exists = currentList.some((c) => c.id === matchId);

    if (stampedClient.area) {
      addArea(stampedClient.area, line);
      if (stampedClient.subArea) {
        addSubAreaForArea(stampedClient.area, stampedClient.subArea, line);
      }
    }

    const updatedList = resequenceClientsByArea(
      currentList,
      getAreas(line),
      stampedClient,
      options?.insertAfterClientId,
      matchId
    );

    const finalClient =
      updatedList.find((c) => c.id === stampedClient.id) || stampedClient;

    saveClients(updatedList, line);
    if (line === businessLine) {
      setClients(updatedList);
      setAreas(getAreas(line));
    }
    if (kycClient?.id === matchId) {
      setKycClient(finalClient);
    }
    if (loggedInClient?.id === matchId) {
      setLoggedInClient(finalClient);
    }
    showToast(
      exists
        ? `ক্লায়েন্ট ${finalClient.clientName} আপডেট সম্পন্ন।`
        : `নতুন ক্লায়েন্ট ${finalClient.clientName} যুক্ত হয়েছে।`
    );

    setIsAddClientModalOpen(false);
    setEditingClient(null);
    if (!exists) {
      setWelcomeCardState({ client: finalClient, isNewClient: true });
    }
    schedulePushStateToServer(0);
    if (gasScriptUrl) {
      pushAllToGas(gasScriptUrl, {
        wifi: {
          clients: getClients('wifi'),
          collections: getCollections('wifi'),
          editRequests: getEditRequests('wifi'),
          currentMonth: getCurrentMonth('wifi'),
        },
        dish: {
          clients: getClients('dish'),
          collections: getCollections('dish'),
          editRequests: getEditRequests('dish'),
          currentMonth: getCurrentMonth('dish'),
        },
        complaints: getComplaints(),
      }).then((res) => {
        if (res.ok) setGasLastSync(getGasLastSync());
      });
    } else {
      syncClientToGas(finalClient, line).then((res) => {
        if (res?.ok) setGasLastSync(persistGasLastSync());
      });
    }
  };

  const handleResequenceClientsByArea = (targetLine: BusinessLine = businessLine) => {
    const reordered = resequenceAllClientsByArea(targetLine);
    if (targetLine === businessLine) {
      setClients(reordered);
      setAreas(getAreas(targetLine));
    }
    const lineLabel = targetLine === 'dish' ? 'ডিশ' : 'WiFi';
    showToast(`সকল ${lineLabel} গ্রাহক এলাকা অনুযায়ী ১ থেকে সিরিয়ালে সাজানো হয়েছে।`);
    schedulePushStateToServer(0);
    if (gasScriptUrl) {
      pushAllToGas(gasScriptUrl, {
        wifi: {
          clients: getClients('wifi'),
          collections: getCollections('wifi'),
          editRequests: getEditRequests('wifi'),
          currentMonth: getCurrentMonth('wifi'),
        },
        dish: {
          clients: getClients('dish'),
          collections: getCollections('dish'),
          editRequests: getEditRequests('dish'),
          currentMonth: getCurrentMonth('dish'),
        },
        complaints: getComplaints(),
      }).then((res) => {
        if (res.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleDeleteClient = (clientToDelete: Client) => {
    const label = clientToDelete.pppoeUsername
      ? `${clientToDelete.clientName} (${clientToDelete.pppoeUsername})`
      : clientToDelete.clientName;
    if (!window.confirm(`আপনি কি "${label}" কে স্থায়ীভাবে ডিলিট করতে চান?`)) {
      return;
    }

    const line = clientToDelete.businessLine || businessLine;
    const updatedList = deleteClientById(clientToDelete.id, line);
    if (line === businessLine) {
      setClients(updatedList);
    }
    if (loggedInClient?.id === clientToDelete.id) {
      setLoggedInClient(null);
    }
    if (kycClient?.id === clientToDelete.id) {
      setKycClient(null);
    }
    if (dueEditClient?.id === clientToDelete.id) {
      setDueEditClient(null);
    }
    if (editingClient?.id === clientToDelete.id) {
      setEditingClient(null);
      setIsAddClientModalOpen(false);
    }
    showToast(`${clientToDelete.clientName}-কে তালিকা থেকে ডিলিট করা হয়েছে এবং সিরিয়াল অটো আপডেট হয়েছে।`);
    schedulePushStateToServer(0);
    deleteClientFromGas(clientToDelete.id, line).then((res) => {
      if (res?.ok) setGasLastSync(getGasLastSync());
      if (gasScriptUrl) {
        pushAllToGas(gasScriptUrl, {
          wifi: {
            clients: getClients('wifi'),
            collections: getCollections('wifi'),
            editRequests: getEditRequests('wifi'),
            currentMonth: getCurrentMonth('wifi'),
          },
          dish: {
            clients: getClients('dish'),
            collections: getCollections('dish'),
            editRequests: getEditRequests('dish'),
            currentMonth: getCurrentMonth('dish'),
          },
          complaints: getComplaints(),
        }).then((pushRes) => {
          if (pushRes.ok) setGasLastSync(getGasLastSync());
        });
      }
    });
  };

  const handleClearAllClients = () => {
    const lineLabel = businessLine === 'dish' ? 'Dish লাইন' : 'WiFi ইন্টারনেট';
    if (
      !window.confirm(
        `সতর্কতা! আপনি কি [${lineLabel}]-এর সব গ্রাহক (${clients.length} জন) স্থায়ীভাবে ডিলিট করতে চান?`
      )
    ) {
      return;
    }

    clearAllClients(businessLine);
    setClients([]);
    setEditingClient(null);
    setKycClient(null);
    setIsAddClientModalOpen(false);
    showToast(`[${lineLabel}]-এর সব গ্রাহক ডিলিট করা হয়েছে।`);
    schedulePushStateToServer(0);

    if (gasScriptUrl) {
      pushAllToGas(gasScriptUrl, {
        wifi: {
          clients: getClients('wifi'),
          collections: getCollections('wifi'),
          editRequests: getEditRequests('wifi'),
          currentMonth: getCurrentMonth('wifi'),
        },
        dish: {
          clients: getClients('dish'),
          collections: getCollections('dish'),
          editRequests: getEditRequests('dish'),
          currentMonth: getCurrentMonth('dish'),
        },
        complaints: getComplaints(),
      }).then((res) => {
        if (res.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleClearAllDues = () => {
    const lineLabel = businessLine === 'dish' ? 'Dish লাইন' : 'WiFi ইন্টারনেট';
    if (
      !window.confirm(
        `আপনি কি [${lineLabel}]-এর সব গ্রাহকের বকেয়া (Due) মুছে ৳০ করতে চান?\n\nপ্রথম মাস হিসেবে এরপর কারো বকেয়া থাকলে ম্যানুয়ালি এন্ট্রি করতে পারবেন।`
      )
    ) {
      return;
    }

    const updated = clearAllDuesForBusinessLine(businessLine);
    setClients(updated);
    if (loggedInClient) {
      const updatedSelf = updated.find((c) => c.id === loggedInClient.id);
      if (updatedSelf) setLoggedInClient(updatedSelf);
    }
    showToast(`[${lineLabel}]-এর সব বকেয়া ৳০ করা হয়েছে।`);
    schedulePushStateToServer(0);
  };

  const handleAddArea = (areaName: string) => {
    const updatedAreas = addArea(areaName, businessLine);
    setAreas(updatedAreas);
    schedulePushStateToServer(0);
    if (gasScriptUrl) {
      scheduleAutoBackupToGas(150);
    }
    showToast(`এলাকা "${areaName}" সেভ করা হয়েছে।`);
  };

  const handleDeleteArea = (areaName: string) => {
    const updatedAreas = deleteArea(areaName, businessLine);
    setAreas(updatedAreas);
    schedulePushStateToServer(0);
    if (gasScriptUrl) {
      scheduleAutoBackupToGas(150);
    }
    showToast(`এলাকা "${areaName}" স্থায়ীভাবে মুছে ফেলা হয়েছে।`);
  };

  const handleBulkImportClients = (
    newClients: Client[],
    discoveredAreas: string[],
    updatedExistingClients: Client[] = []
  ) => {
    const currentList = getClients(businessLine);
    const updatesById = new Map(updatedExistingClients.map((uc) => [uc.id, { ...uc, businessLine, updatedAt: Date.now() }]));
    const updatedBaseList = currentList.map((existing) => updatesById.get(existing.id) || existing);

    const existingIds = new Set(updatedBaseList.map((c) => c.id));
    const prefix = businessLine === 'dish' ? 'DISH' : 'SCN';
    let counter = updatedBaseList.length + 1;

    const normalizedClients = newClients.map((nc) => {
      let uniqueId = nc.id;
      while (existingIds.has(uniqueId)) {
        uniqueId = `${prefix}-${String(counter++).padStart(4, '0')}`;
      }
      existingIds.add(uniqueId);
      return { ...nc, id: uniqueId, businessLine, updatedAt: Date.now() };
    });

    const updatedList = [...updatedBaseList, ...normalizedClients];
    saveClients(updatedList, businessLine);
    discoveredAreas.forEach((a) => addArea(a, businessLine));

    setClients(updatedList);
    setAreas(getAreas(businessLine));
    setIsExcelImportModalOpen(false);
    schedulePushStateToServer(0);

    const updatedCount = updatesById.size;
    const addedCount = normalizedClients.length;
    const lineLabel = businessLine === 'dish' ? 'Dish' : 'WiFi';
    showToast(
      updatedCount > 0 && addedCount > 0
        ? `[${lineLabel}] Excel থেকে ${updatedCount} জন আপডেট ও ${addedCount} জন নতুন গ্রাহক যুক্ত হয়েছে!`
        : updatedCount > 0
        ? `[${lineLabel}] Excel থেকে ${updatedCount} জন গ্রাহকের নাম ও তথ্য আপডেট হয়েছে!`
        : `[${lineLabel}] Excel থেকে ${addedCount} জন গ্রাহক সফলভাবে যুক্ত হয়েছে!`
    );

    if (gasScriptUrl) {
      pushAllToGas(gasScriptUrl, {
        wifi: {
          clients: getClients('wifi'),
          collections: getCollections('wifi'),
          editRequests: getEditRequests('wifi'),
          currentMonth: getCurrentMonth('wifi'),
        },
        dish: {
          clients: getClients('dish'),
          collections: getCollections('dish'),
          editRequests: getEditRequests('dish'),
          currentMonth: getCurrentMonth('dish'),
        },
        complaints: getComplaints(),
      }).then((res) => {
        if (res.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleCollectionSuccess = (receipt: CollectionRecord) => {
    const isNewReceipt = !collections.some((c) => c.id === receipt.id);
    const latestClients = getClients(businessLine);
    const matchedClient = latestClients.find((c) => c.id === receipt.clientId);
    setCollections(getCollections(businessLine));
    setClients(latestClients);
    setReceiptAutoSendStatus(null);

    const isSidulCollectorPortal =
      currentRole === 'collector_1' ||
      (currentTab === 'collector' &&
        (currentCollector.id.trim().toUpperCase() === 'C1' ||
          currentCollector.name.trim().toLowerCase().includes('sidul')));

    // For Sidul Barua (Collector 1), skip the WhatsApp/Receipt popup right after collection so he returns
    // immediately to the main collection list (he can still open Receipt/WhatsApp anytime later).
    // Collector 2 (Jabed) keeps the normal post-collection popup flow.
    if (isNewReceipt && isSidulCollectorPortal) {
      setIsNewPaymentModal(false);
      setReceiptModalData(null);
      showToast(`✅ ${receipt.clientName}-এর ৳${receipt.amount} বিল জমা হয়েছে!`);
    } else {
      setIsNewPaymentModal(isNewReceipt);
      setReceiptModalData(receipt);
      showToast(`রশিদ #${receipt.id} প্রস্তুত হয়েছে।`);
    }

    if (isNewReceipt) {
      void pushCollectionDeltaToServer(receipt, matchedClient, businessLine);
      schedulePushStateToServer(180);
      syncCollectionToGas(receipt, businessLine).then((res) => {
        if (res?.ok) setGasLastSync(getGasLastSync());
      });

      if (!isSidulCollectorPortal && whatsAppConfig.autoSendOnPayment && serverWaConfigured) {
        sendWhatsAppReceiptViaServer(receipt, matchedClient, whatsAppConfig.businessNumber).then(
          (waRes) => {
            setReceiptAutoSendStatus(waRes);
            if (waRes.ok) {
              showToast('✅ গ্রাহকের WhatsApp-এ JPG রশিদ অটো পাঠানো হয়েছে!');
            }
          }
        );
      }
    }
  };

  const handleSubmitEditRequest = (data: Omit<EditRequest, 'id' | 'requestedAt' | 'status'>) => {
    const newReq: EditRequest = {
      ...data,
      businessLine,
      id: `REQ-${Date.now().toString().slice(-4)}`,
      requestedAt: new Date().toISOString(),
      status: 'pending',
    };

    const updated = [newReq, ...editRequests];
    setEditRequests(updated);
    saveEditRequests(updated, businessLine);
    schedulePushStateToServer(0);
    showToast('অ্যাডমিনের নিকট এডিট রিকোয়েস্ট পাঠানো হয়েছে।');
    syncEditRequestToGas(newReq, businessLine).then((res) => {
      if (res?.ok) setGasLastSync(getGasLastSync());
    });
  };

  const handleApproveRejectEditRequest = (
    requestId: string,
    newStatus: 'approved' | 'rejected',
    newAmount?: number
  ) => {
    const reqIndex = editRequests.findIndex((r) => r.id === requestId);
    if (reqIndex === -1) return;

    const req = { ...editRequests[reqIndex] };
    req.status = newStatus;
    req.reviewedAt = new Date().toISOString();

    if (newStatus === 'approved' && newAmount !== undefined) {
      req.requestedAmount = newAmount;
      const updateRes = updateCollectionRecord(
        {
          receiptId: req.receiptId,
          newAmount,
        },
        businessLine
      );
      if (updateRes.success) {
        const updatedClients = getClients(businessLine);
        setCollections(getCollections(businessLine));
        setClients(updatedClients);
        if (updateRes.receipt && receiptModalData?.id === req.receiptId) {
          setReceiptModalData(updateRes.receipt);
        }
      }
      showToast(`অনুরোধ অনুমোদিত! নতুন পরিমাণ ৳${newAmount} সংরক্ষিত হয়েছে।`);
    } else {
      showToast('অনুরোধ প্রত্যাখ্যান করা হয়েছে।');
    }

    const updatedReqs = [...editRequests];
    updatedReqs[reqIndex] = req;
    setEditRequests(updatedReqs);
    saveEditRequests(updatedReqs, businessLine);
    setEditRequestModalData(null);
    schedulePushStateToServer(0);
    syncReviewEditRequestToGas(requestId, newStatus, businessLine, newAmount).then((res) => {
      if (res?.ok) setGasLastSync(getGasLastSync());
    });
  };

  const handleSaveCollectionEdit = (data: {
    receiptId: string;
    newAmount: number;
    method: 'Cash' | 'bKash' | 'Nagad' | 'Bank';
    transactionId?: string;
    paidUntilMonth?: string;
    settleRemainingDue?: boolean;
    notes?: string;
    collectorId?: string;
    collectorName?: string;
  }) => {
    const res = updateCollectionRecord(data, businessLine);
    if (!res.success || !res.receipt) {
      showToast(res.message);
      return;
    }

    const updatedClients = getClients(businessLine);
    const matchedClient = updatedClients.find((c) => c.id === res.receipt!.clientId);
    setCollections(getCollections(businessLine));
    setClients(updatedClients);
    if (receiptModalData?.id === res.receipt.id) {
      setReceiptModalData(res.receipt);
    }
    showToast(res.message);
    void pushCollectionDeltaToServer(res.receipt, matchedClient, businessLine);
    schedulePushStateToServer(180);

    if (gasScriptUrl) {
      pushAllToGas(gasScriptUrl, {
        wifi: {
          clients: getClients('wifi'),
          collections: getCollections('wifi'),
          editRequests: getEditRequests('wifi'),
          currentMonth: getCurrentMonth('wifi'),
        },
        dish: {
          clients: getClients('dish'),
          collections: getCollections('dish'),
          editRequests: getEditRequests('dish'),
          currentMonth: getCurrentMonth('dish'),
        },
        complaints: getComplaints(),
      }).then((syncRes) => {
        if (syncRes.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleDeleteCollection = (receiptId: string) => {
    const res = deleteCollectionRecord(receiptId, businessLine);
    if (!res.success) {
      showToast(res.message);
      return;
    }

    setCollections(getCollections(businessLine));
    setClients(getClients(businessLine));
    setEditRequests(getEditRequests(businessLine));
    if (receiptModalData?.id === receiptId) {
      setReceiptModalData(null);
    }
    showToast(res.message);
    schedulePushStateToServer(0);

    if (gasScriptUrl) {
      pushAllToGas(gasScriptUrl, {
        wifi: {
          clients: getClients('wifi'),
          collections: getCollections('wifi'),
          editRequests: getEditRequests('wifi'),
          currentMonth: getCurrentMonth('wifi'),
        },
        dish: {
          clients: getClients('dish'),
          collections: getCollections('dish'),
          editRequests: getEditRequests('dish'),
          currentMonth: getCurrentMonth('dish'),
        },
        complaints: getComplaints(),
      }).then((syncRes) => {
        if (syncRes.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleResetClientBill = (client: Client, includeAllMonths = false) => {
    const line = client.businessLine || businessLine;
    const activeMonth = getCurrentMonth(line);
    const res = resetClientMonthlyCollection(client.id, activeMonth, line, { includeAllMonths });
    if (!res.success) {
      showToast(res.message);
      return;
    }

    if (line === businessLine) {
      setCollections(getCollections(line));
      setClients(getClients(line));
      setEditRequests(getEditRequests(line));
    }
    if (res.updatedClient) {
      if (editingClient?.id === client.id) {
        setEditingClient(res.updatedClient);
      }
      if (kycClient?.id === client.id) {
        setKycClient(res.updatedClient);
      }
      if (loggedInClient?.id === client.id) {
        setLoggedInClient(res.updatedClient);
      }
    }
    if (
      receiptModalData?.clientId === client.id &&
      (includeAllMonths || receiptModalData.month === activeMonth)
    ) {
      setReceiptModalData(null);
    }
    showToast(res.message);
    schedulePushStateToServer(0);

    if (gasScriptUrl) {
      pushAllToGas(gasScriptUrl, {
        wifi: {
          clients: getClients('wifi'),
          collections: getCollections('wifi'),
          editRequests: getEditRequests('wifi'),
          currentMonth: getCurrentMonth('wifi'),
        },
        dish: {
          clients: getClients('dish'),
          collections: getCollections('dish'),
          editRequests: getEditRequests('dish'),
          currentMonth: getCurrentMonth('dish'),
        },
        complaints: getComplaints(),
      }).then((syncRes) => {
        if (syncRes.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleResetCollectionEntry = (receipt: CollectionRecord) => {
    const line = receipt.businessLine || businessLine;
    const res = deleteCollectionRecord(receipt.id, line);
    if (!res.success) {
      showToast(res.message);
      return;
    }

    const updatedClients = getClients(line);
    if (line === businessLine) {
      setCollections(getCollections(line));
      setClients(updatedClients);
      setEditRequests(getEditRequests(line));
    }
    const refreshedClient = updatedClients.find((c) => c.id === receipt.clientId);
    if (refreshedClient) {
      if (editingClient?.id === refreshedClient.id) setEditingClient(refreshedClient);
      if (kycClient?.id === refreshedClient.id) setKycClient(refreshedClient);
      if (loggedInClient?.id === refreshedClient.id) setLoggedInClient(refreshedClient);
    }
    if (receiptModalData?.id === receipt.id) {
      setReceiptModalData(null);
    }
    showToast(res.message);
    schedulePushStateToServer(0);

    if (gasScriptUrl) {
      pushAllToGas(gasScriptUrl, {
        wifi: {
          clients: getClients('wifi'),
          collections: getCollections('wifi'),
          editRequests: getEditRequests('wifi'),
          currentMonth: getCurrentMonth('wifi'),
        },
        dish: {
          clients: getClients('dish'),
          collections: getCollections('dish'),
          editRequests: getEditRequests('dish'),
          currentMonth: getCurrentMonth('dish'),
        },
        complaints: getComplaints(),
      }).then((syncRes) => {
        if (syncRes.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleResetCollectionsBatch = (receipts: CollectionRecord[]) => {
    if (!receipts.length) return;
    const targetIds = new Set(receipts.map((r) => r.id));
    const res = resetCollectionsBatch(
      receipts.map((r) => r.id),
      businessLine
    );
    if (!res.success) {
      showToast(res.message);
      return;
    }

    const updatedClients = getClients(businessLine);
    setCollections(getCollections(businessLine));
    setClients(updatedClients);
    setEditRequests(getEditRequests(businessLine));
    if (editingClient) {
      const refreshed = updatedClients.find((c) => c.id === editingClient.id);
      if (refreshed) setEditingClient(refreshed);
    }
    if (kycClient) {
      const refreshed = updatedClients.find((c) => c.id === kycClient.id);
      if (refreshed) setKycClient(refreshed);
    }
    if (loggedInClient) {
      const refreshed = updatedClients.find((c) => c.id === loggedInClient.id);
      if (refreshed) setLoggedInClient(refreshed);
    }
    if (receiptModalData && targetIds.has(receiptModalData.id)) {
      setReceiptModalData(null);
    }
    showToast(res.message);
    schedulePushStateToServer(0);

    if (gasScriptUrl) {
      pushAllToGas(gasScriptUrl, {
        wifi: {
          clients: getClients('wifi'),
          collections: getCollections('wifi'),
          editRequests: getEditRequests('wifi'),
          currentMonth: getCurrentMonth('wifi'),
        },
        dish: {
          clients: getClients('dish'),
          collections: getCollections('dish'),
          editRequests: getEditRequests('dish'),
          currentMonth: getCurrentMonth('dish'),
        },
        complaints: getComplaints(),
      }).then((syncRes) => {
        if (syncRes.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleApplyClientBillingLedger = (
    targetClient: Client,
    ledgerInput: Omit<AdminClientLedgerInput, 'clientId' | 'businessLine' | 'activeMonth'>
  ) => {
    const line = targetClient.businessLine || businessLine;
    const activeMonth = getCurrentMonth(line);
    const res = applyAdminClientLedgerAndPayment({
      ...ledgerInput,
      clientId: targetClient.id,
      businessLine: line,
      activeMonth,
    });

    if (!res.success || !res.updatedClient) {
      showToast(res.message);
      return;
    }

    if (line === businessLine) {
      setClients(getClients(line));
      setCollections(getCollections(line));
    }
    if (editingClient?.id === targetClient.id) {
      setEditingClient(res.updatedClient);
    }
    if (kycClient?.id === targetClient.id) {
      setKycClient(res.updatedClient);
    }
    if (loggedInClient?.id === targetClient.id) {
      setLoggedInClient(res.updatedClient);
    }

    showToast(res.message);

    if (res.receipt) {
      void pushCollectionDeltaToServer(res.receipt, res.updatedClient, line);
      schedulePushStateToServer(150);
    } else {
      schedulePushStateToServer(0);
    }

    if (gasScriptUrl) {
      pushAllToGas(gasScriptUrl, {
        wifi: {
          clients: getClients('wifi'),
          collections: getCollections('wifi'),
          editRequests: getEditRequests('wifi'),
          currentMonth: getCurrentMonth('wifi'),
        },
        dish: {
          clients: getClients('dish'),
          collections: getCollections('dish'),
          editRequests: getEditRequests('dish'),
          currentMonth: getCurrentMonth('dish'),
        },
        complaints: getComplaints(),
      }).then((syncRes) => {
        if (syncRes.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  // ============== EXPENSE & NOTICE HANDLERS ==============
  const handleAddExpense = (data: {
    month: string;
    date: string;
    category: string;
    title: string;
    amount: number;
    notes?: string;
  }) => {
    const updated = addExpense(
      {
        ...data,
        addedBy: getCurrentActorName(),
      },
      businessLine
    );
    setExpenses(updated);
    schedulePushStateToServer(0);
    showToast(`খরচ "${data.title}" (৳${data.amount}) সেভ করা হয়েছে।`);
  };

  const handleUpdateExpense = (expense: ExpenseRecord) => {
    const updated = updateExpense(expense, businessLine);
    setExpenses(updated);
    schedulePushStateToServer(0);
    showToast(`খরচ "${expense.title}" আপডেট করা হয়েছে।`);
  };

  const handleDeleteExpense = (expenseId: string) => {
    const updated = deleteExpense(expenseId, businessLine);
    setExpenses(updated);
    schedulePushStateToServer(0);
    showToast('খরচের ভাউচার ডিলিট করা হয়েছে।');
  };

  const handleCreateNotice = (data: {
    title: string;
    message: string;
    target: NoticeTarget;
  }) => {
    const updated = createNotice({
      ...data,
      createdBy: getCurrentActorName(),
    });
    setNotices(updated);
    schedulePushStateToServer(0);
    showToast('নতুন নোটিশ প্রকাশ করা হয়েছে (সবাই দেখতে পাবে)।');
  };

  const handleToggleNotice = (notice: PortalNotice) => {
    const updated = updateNotice(notice);
    setNotices(updated);
    schedulePushStateToServer(0);
    showToast(notice.isActive ? 'নোটিশ চালু করা হয়েছে।' : 'নোটিশ সাময়িকভাবে বন্ধ করা হয়েছে।');
  };

  const handleDeleteNotice = (noticeId: string) => {
    const updated = deleteNotice(noticeId);
    setNotices(updated);
    schedulePushStateToServer(0);
    showToast('নোটিশ ডিলিট করা হয়েছে।');
  };

  // ============== COMPLAINT HANDLERS ==============
  const getCurrentActorName = (): string => {
    if (currentRole === 'admin') return 'Admin (প্রধান অ্যাডমিন)';
    if (isCollectorUserRole(currentRole)) {
      const col = collectors.find((c) => c.id === currentCollectorId);
      return col?.name || collectors[0]?.name || 'Bill Collector';
    }
    if (currentRole === 'technician') return 'SCN টেকনিশিয়ান';
    return loggedInClient?.clientName || 'Client';
  };

  const handleCreateComplaint = (data: {
    businessLine: BusinessLine;
    client: Client;
    title: string;
    description: string;
    priority: 'normal' | 'urgent';
  }) => {
    const created = createComplaint({
      ...data,
      submittedByRole: currentRole,
      submittedByName: getCurrentActorName(),
    });
    setComplaints(getComplaints());
    schedulePushStateToServer(0);
    showToast(`অভিযোগ #${created.id} টেকনিশিয়ানের পোর্টালে পাঠানো হয়েছে!`);
    syncComplaintToGas(created).then((res) => {
      if (res?.ok) setGasLastSync(getGasLastSync());
    });
  };

  const handleUpdateComplaintStatus = (
    complaintId: string,
    status: ComplaintStatus,
    resolutionNote?: string
  ) => {
    const updatedList = updateComplaintStatus(
      complaintId,
      status,
      currentRole,
      getCurrentActorName(),
      resolutionNote
    );
    setComplaints(updatedList);
    schedulePushStateToServer(0);
    const updatedItem = updatedList.find((c) => c.id === complaintId);
    showToast(
      status === 'solved'
        ? `অভিযোগ #${complaintId} Solve Success হিসেবে চিহ্নিত হয়েছে!`
        : `অভিযোগ #${complaintId} আপডেট করা হয়েছে।`
    );
    if (updatedItem) {
      syncComplaintToGas(updatedItem).then((res) => {
        if (res?.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleNotSolvedComment = (complaintId: string, clientName: string, commentText: string) => {
    const updatedList = addComplaintNotSolvedComment(complaintId, clientName, commentText);
    setComplaints(updatedList);
    schedulePushStateToServer(0);
    const updatedItem = updatedList.find((c) => c.id === complaintId);
    showToast(`মন্তব্যসহ অভিযোগ #${complaintId} আবার টেকনিশিয়ানের কাছে পাঠানো হয়েছে!`);
    if (updatedItem) {
      syncComplaintToGas(updatedItem).then((res) => {
        if (res?.ok) setGasLastSync(getGasLastSync());
      });
    }
  };

  const handleSavePasswords = (updated: PortalPasswords) => {
    savePortalPasswords(updated);
    setPortalPasswords(updated);
    const syncedCollectors = collectors.map((col) => {
      if (col.id === 'C1') return { ...col, pin: updated.collector_1 };
      if (col.id === 'C2') return { ...col, pin: updated.collector_2 };
      return col;
    });
    setCollectors(syncedCollectors);
    syncedCollectors.forEach((col) => {
      if (col.id === 'C1' || col.id === 'C2') updateCollector(col);
    });
    schedulePushStateToServer(0);
    showToast('পোর্টাল পাসওয়ার্ড আপডেট করা হয়েছে এবং সব ডিভাইসে সিঙ্ক হয়েছে!');
  };

  // Show Login / Business Choice Gate if not fully entered
  if (!isAuthenticated || pendingBusinessChoiceRole) {
    return (
      <>
        {toastMessage && (
          <div className="no-print fixed top-4 right-4 z-50">
            <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#092b6b] border border-sky-400 text-white text-xs font-bold shadow-2xl">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{toastMessage}</span>
            </div>
          </div>
        )}
        <PortalLogin
          collectors={collectors}
          passwords={portalPasswords}
          wifiClients={getClients('wifi')}
          dishClients={getClients('dish')}
          wifiAreas={getAreas('wifi')}
          dishAreas={getAreas('dish')}
          currentMonthWifi={getCurrentMonth('wifi')}
          currentMonthDish={getCurrentMonth('dish')}
          businessNumber={whatsAppConfig.businessNumber}
          websiteSettings={websiteSettings}
          notices={notices}
          clientOnlyMode={isClientApp}
          pendingRoleForBusinessChoice={pendingBusinessChoiceRole}
          pendingCollectorId={pendingCollectorId}
          onLoginSuccess={handleLoginSuccess}
          onSelectBusinessAfterLogin={handleSelectBusinessAfterLogin}
          onCancelBusinessSelection={() => {
            setPendingBusinessChoiceRole(null);
            setPendingCollectorId('');
          }}
          onSubmitOnlinePayment={(payload) => {
            const res = submitOnlinePaymentRequest(payload);
            if (res.success) {
              setOnlinePaymentRequests(getOnlinePaymentRequests());
              schedulePushStateToServer(0);
              showToast(res.message);
            }
            return { success: res.success, message: res.message };
          }}
        />
      </>
    );
  }

  const currentColIdx = collectors.findIndex((c) => c.id === currentCollectorId);
  const currentCollector = collectors[currentColIdx >= 0 ? currentColIdx : 0];
  const pendingCount = editRequests.filter((r) => r.status === 'pending').length;
  const pendingOnlinePayCount = onlinePaymentRequests.filter((r) => r.status === 'pending').length;
  const pendingServiceReqCount = serviceRequests.filter((r) => r.status === 'pending').length;
  const lowStockCount = inventory.filter((item) => {
    const remaining = Math.max(0, item.totalQty - item.usedQty);
    const threshold = item.minStock !== undefined ? item.minStock : 3;
    return threshold > 0 && remaining <= threshold;
  }).length;
  const isCollectorRole = isCollectorUserRole(currentRole);
  const openComplaintsCount = complaints.filter((c) =>
    isCollectorRole ? c.businessLine === businessLine && c.status !== 'solved' : c.status !== 'solved'
  ).length;

  const handleOpenStatement = (targetClient?: Client) => {
    const chosen = targetClient || clients[0] || null;
    if (!chosen) {
      showToast('স্টেটমেন্ট দেখানোর মতো কোনো গ্রাহক তালিকায় নেই।');
      return;
    }
    setStatementClient(chosen);
    setIsStatementOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col font-sans">
      <OfflineIndicator />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="no-print fixed top-16 sm:top-4 right-3 sm:right-4 left-3 sm:left-auto z-50 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#092b6b] border border-sky-400 text-white text-xs font-bold shadow-2xl">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* Top Banner Header */}
      <Navbar
        currentRole={currentRole}
        currentTab={currentTab}
        currentMonth={currentMonth}
        businessLine={businessLine}
        pendingRequestsCount={pendingCount}
        currentCollectorId={currentCollectorId}
        collectors={collectors}
        isClientApp={isClientApp}
        onSelectTab={setCurrentTab}
        onSelectRole={handleSelectRole}
        onSwitchCollector={handleSwitchCollector}
        onSwitchBusinessLine={handleSwitchBusinessLine}
        onOpenGasModal={() => setIsGasModalOpen(true)}
        onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
        onLogout={handleLogout}
        isSheetConnected={Boolean(gasScriptUrl)}
      />

      {/* Body Wrapper */}
      <div
        className={`flex-1 flex min-h-0 ${
          receiptModalData ||
          dueCardClient ||
          isInstitutionalBillOpen ||
          welcomeCardState ||
          isStatementOpen ||
          isClosingBackupModalOpen
            ? 'no-print'
            : ''
        }`}
      >
        <Sidebar
          currentRole={currentRole}
          currentTab={currentTab}
          businessLine={businessLine}
          pendingRequestsCount={pendingCount}
          openComplaintsCount={openComplaintsCount}
          currentCollectorId={currentCollectorId}
          collectors={collectors}
          isOpenMobile={isMobileSidebarOpen}
          isClientApp={isClientApp}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onSelectTab={setCurrentTab}
          onSelectRole={handleSelectRole}
          onSwitchCollector={handleSwitchCollector}
          onSwitchBusinessLine={handleSwitchBusinessLine}
          onSwitchLineGate={() => {
            if (isCollectorRole) {
              setIsAuthenticated(false);
              setPendingCollectorId(currentCollectorId);
              setPendingBusinessChoiceRole(
                currentRole as 'admin' | 'collector_1' | 'collector_2' | 'collector'
              );
            }
          }}
          onOpenGasModal={() => setIsGasModalOpen(true)}
          onOpenPasswordModal={() => setIsPasswordModalOpen(true)}
          onOpenClientAppModal={() => setIsClientShareModalOpen(true)}
          onOpenCollectorModal={() => setIsCollectorModalOpen(true)}
          onOpenWhatsAppModal={() => setIsWhatsAppModalOpen(true)}
          onOpenDiscountModal={() => setIsDiscountModalOpen(true)}
          onOpenRouterModal={() => setIsRouterModalOpen(true)}
          onOpenNoticeModal={() => setIsNoticeModalOpen(true)}
          onOpenSettlementModal={() => setIsSettlementModalOpen(true)}
          onOpenReminderModal={() => setIsReminderModalOpen(true)}
          onOpenInventoryModal={() => setIsInventoryModalOpen(true)}
          onOpenMikrotikModal={() => setIsMikrotikModalOpen(true)}
          onOpenInstitutionalBill={() => {
            setInstitutionalBillClient(null);
            setIsInstitutionalBillOpen(true);
          }}
          pendingOnlineRequestsCount={pendingOnlinePayCount + pendingServiceReqCount}
          lowStockCount={lowStockCount}
          onOpenRequestsModal={() => setIsRequestsModalOpen(true)}
          onOpenStatementModal={() => handleOpenStatement()}
          onOpenBillingAutomationModal={() => setIsBillingAutoModalOpen(true)}
          onOpenBroadcastModal={() => setIsBroadcastModalOpen(true)}
          onOpenFiberMonitorModal={() => setIsFiberMonitorModalOpen(true)}
          onOpenDailyClosingBackupModal={() => setIsClosingBackupModalOpen(true)}
          onLogout={handleLogout}
        />

        <main className="flex-1 min-w-0 overflow-x-hidden pb-20 lg:pb-10">
          {currentRole === 'admin' &&
            (!gasScriptUrl ||
              (gasOutdatedScript && !dismissedOutdatedHint) ||
              (!gasEnvConfigured && !dismissedEnvHint)) && (
            <div className="no-print mx-3 sm:mx-6 mt-3 mb-1">
              <div
                className={`rounded-2xl border px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                  !gasScriptUrl
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                <div className="leading-snug">
                  {!gasScriptUrl ? (
                    <span>
                      <strong>ক্লাউড সিঙ্ক সতর্কতা:</strong> এই ব্রাউজার/লিঙ্কে এখনো Google Sheet সংযুক্ত নেই। নতুন আপডেট ও কালেকশন স্থায়ী রাখতে Google Sheet সংযুক্ত করুন।
                    </span>
                  ) : gasOutdatedScript ? (
                    <span>
                      <strong>ঐচ্ছিক Apps Script আপডেট:</strong> সংযুক্ত লিংকে পুরোনো <code>Code.gs</code> চলছে (ডেটা সিঙ্ক চালু আছে)। যদি <em>New deployment</em> দিয়ে নতুন <code>/exec</code> লিংক বানিয়ে থাকেন, তবে সেই নতুন লিংকটি Google Sheet সিঙ্কে সেভ করুন; অথবা <em>Manage deployments → Edit → New version → Deploy</em> দিন।
                    </span>
                  ) : (
                    <span>
                      <strong>স্থায়ী ডাটা সেভ টিপস:</strong> AI Studio-র <em>Settings → Secrets</em>-এ <code className="px-1 py-0.5 rounded bg-amber-100 font-bold">SCN_GAS_SCRIPT_URL</code> সেভ করলে রাতভর সার্ভার রিস্টার্ট বা নতুন Publish-এও কোনো ডাটা হারাবে না।
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {gasScriptUrl && gasOutdatedScript && (
                    <button
                      type="button"
                      disabled={isRecheckingGas}
                      onClick={async () => {
                        setIsRecheckingGas(true);
                        const res = await testGasConnection(gasScriptUrl);
                        setIsRecheckingGas(false);
                        if (res.ok && !res.isOutdatedScript) {
                          setGasOutdatedScript(false);
                          showToast('✅ নতুন Code.gs সক্রিয় পাওয়া গেছে!');
                        } else if (res.ok) {
                          showToast('এখনো এই /exec লিংকে পুরোনো Code.gs দেখাচ্ছে। নতুন deployment লিংক পেস্ট করুন অথবা বন্ধ করুন চাপুন।');
                        } else {
                          showToast(res.message);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl font-bold text-[11px] bg-white border border-amber-400 text-amber-900 hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
                    >
                      {isRecheckingGas ? 'চেক হচ্ছে...' : 'আবার যাচাই করুন'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsGasModalOpen(true)}
                    className={`px-3 py-1.5 rounded-xl font-bold text-[11px] text-white cursor-pointer ${
                      !gasScriptUrl
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-amber-600 hover:bg-amber-700'
                    }`}
                  >
                    {!gasScriptUrl ? 'Google Sheet সংযুক্ত করুন' : 'সেটআপ দেখুন'}
                  </button>
                  {gasScriptUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        if (gasOutdatedScript) {
                          setDismissedOutdatedHint(true);
                          try {
                            localStorage.setItem('scn_dismissed_outdated_gas_hint_v1', '1');
                          } catch {
                            // ignore
                          }
                        } else {
                          setDismissedEnvHint(true);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-amber-900 hover:bg-amber-200/60 cursor-pointer"
                    >
                      বন্ধ করুন
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {currentTab === 'dashboard' && currentRole === 'admin' && (
            <AdminDashboard
              businessLine={businessLine}
              clients={clients}
              collectors={collectors}
              collections={collections}
              editRequests={editRequests}
              expenses={expenses}
              monthlySnapshots={monthlySnapshots}
              complaints={complaints}
              notices={notices}
              currentMonth={currentMonth}
              onNavigateToExcel={() => setCurrentTab('excel')}
              onNavigateToPrint={(monthArg) => {
                setPrintMonth(monthArg || currentMonth);
                setCurrentTab('print');
              }}
              onNavigateToCollector={(cId) => {
                handleSwitchCollector(cId);
                setCurrentTab('collector');
              }}
              onNavigateToComplaints={() => setCurrentTab('complaints')}
              onOpenEditModal={(receipt, req) => {
                setEditRequestModalData({ receipt, request: req });
              }}
              onAddClient={() => {
                setEditingClient(null);
                setClientFormFocusSection('profile');
                setIsAddClientModalOpen(true);
              }}
              onEditClient={(client) => {
                setEditingClient(client);
                setClientFormFocusSection('profile');
                setIsAddClientModalOpen(true);
              }}
              onOpenClientBilling={(client) => {
                setEditingClient(client);
                setClientFormFocusSection('billing');
                setIsAddClientModalOpen(true);
              }}
              onViewClientKYC={(client) => setKycClient(client)}
              onToggleClientStatus={handleToggleClientStatus}
              onDeleteClient={handleDeleteClient}
              onViewReceipt={(receipt) => {
                setReceiptAutoSendStatus(null);
                setIsNewPaymentModal(false);
                setReceiptModalData(receipt);
              }}
              onOpenGasModal={() => setIsGasModalOpen(true)}
              onOpenClientAppModal={() => setIsClientShareModalOpen(true)}
              onOpenExcelImport={() => setIsExcelImportModalOpen(true)}
              onOpenAreaManager={() => setIsAreaModalOpen(true)}
              onOpenCollectorManager={() => setIsCollectorModalOpen(true)}
              onOpenWhatsAppModal={() => setIsWhatsAppModalOpen(true)}
              onOpenDiscountManager={() => setIsDiscountModalOpen(true)}
              onOpenRouterManager={() => setIsRouterModalOpen(true)}
              onOpenNoticeModal={() => setIsNoticeModalOpen(true)}
              onOpenWebsiteSettingsModal={() => setIsWebsiteSettingsModalOpen(true)}
              onOpenFacebookCardsModal={() => setIsFacebookCardsModalOpen(true)}
              onOpenSettlementModal={() => setIsSettlementModalOpen(true)}
              onOpenReminderModal={() => setIsReminderModalOpen(true)}
              onOpenInventoryModal={() => setIsInventoryModalOpen(true)}
              onOpenMikrotikModal={() => setIsMikrotikModalOpen(true)}
              onOpenInstitutionalBill={(clientArg) => {
                setInstitutionalBillClient(clientArg || null);
                setIsInstitutionalBillOpen(true);
              }}
              onEditOrDeleteCollection={(record) => setEditingCollectionRecord(record)}
              onViewDueCard={(client) => setDueCardClient(client)}
              onEditClientDue={(client) => setDueEditClient(client)}
              onResetClientBill={(clientArg) => handleResetClientBill(clientArg, false)}
              onResetCollectionEntry={handleResetCollectionEntry}
              onResetCollectionsBatch={handleResetCollectionsBatch}
              onClearAllDues={handleClearAllDues}
              pendingOnlinePayCount={pendingOnlinePayCount}
              pendingServiceReqCount={pendingServiceReqCount}
              lowStockCount={lowStockCount}
              onViewStatement={(clientArg) => handleOpenStatement(clientArg)}
              onOpenPaymentServiceRequests={() => setIsRequestsModalOpen(true)}
              onOpenBillingAutomation={() => setIsBillingAutoModalOpen(true)}
              onOpenBulkBroadcast={() => setIsBroadcastModalOpen(true)}
              onOpenFiberMonitor={() => setIsFiberMonitorModalOpen(true)}
              onOpenDailyClosingBackup={() => setIsClosingBackupModalOpen(true)}
              onAddExpense={handleAddExpense}
              onUpdateExpense={handleUpdateExpense}
              onDeleteExpense={handleDeleteExpense}
            />
          )}

          {currentTab === 'excel' && currentRole === 'admin' && (
            <ExcelSheetView
              businessLine={businessLine}
              clients={clients}
              areas={areas}
              currentMonth={currentMonth}
              onUpdateClient={handleUpdateClient}
              onToggleClientStatus={handleToggleClientStatus}
              onAddClient={() => {
                setEditingClient(null);
                setIsAddClientModalOpen(true);
              }}
              onEditClient={(client) => {
                setEditingClient(client);
                setIsAddClientModalOpen(true);
              }}
              onDeleteClient={handleDeleteClient}
              onClearAllClients={handleClearAllClients}
              onViewClientKYC={(client) => setKycClient(client)}
              onOpenExcelImport={() => setIsExcelImportModalOpen(true)}
              onOpenAreaManager={() => setIsAreaModalOpen(true)}
              onOpenDiscountManager={() => setIsDiscountModalOpen(true)}
              onViewDueCard={(client) => setDueCardClient(client)}
              onEditClientDue={(client) => setDueEditClient(client)}
              onClearAllDues={handleClearAllDues}
              onViewStatement={(clientArg) => handleOpenStatement(clientArg)}
            />
          )}

          {currentTab === 'collector' && (
            <CollectorPortal
              currentCollector={currentCollector}
              collectors={collectors}
              isAdminViewing={currentRole === 'admin'}
              businessLine={businessLine}
              clients={clients}
              areas={areas}
              collections={collections}
              settlements={settlements}
              complaints={complaints}
              notices={notices}
              currentMonth={currentMonth}
              onCollectionSuccess={handleCollectionSuccess}
              onSubmitCashHandover={(data) => {
                const updated = createSettlement(
                  {
                    month: currentMonth,
                    date: new Date().toISOString().slice(0, 10),
                    collectorId: currentCollector.id,
                    collectorName: currentCollector.name,
                    amount: data.amount,
                    submittedBy: currentCollector.name,
                    notes: data.notes,
                    autoVerify: false,
                  },
                  businessLine
                );
                setSettlements(updated);
                schedulePushStateToServer(0);
                showToast(`৳${data.amount} ক্যাশ হ্যান্ডওভার এন্ট্রি অ্যাডমিনের কাছে পাঠানো হয়েছে।`);
              }}
              onEditOrDeleteCollection={(record) => {
                if (currentRole !== 'admin' && record.collectorId !== currentCollector.id) {
                  showToast('আপনি কেবল আপনার নিজের কালেকশন এন্ট্রি এডিট বা ডিলিট করতে পারবেন।');
                  return;
                }
                setEditingCollectionRecord(record);
              }}
              onSwitchCollector={currentRole === 'admin' ? handleSwitchCollector : undefined}
              onOpenDueCard={(client) => setDueCardClient(client)}
              onCreateComplaint={handleCreateComplaint}
            />
          )}

          {currentTab === 'complaints' && (
            <ComplaintsManager
              activeBusinessLine={businessLine}
              wifiClients={getClients('wifi')}
              dishClients={getClients('dish')}
              complaints={complaints}
              currentRole={currentRole}
              actorName={getCurrentActorName()}
              onCreateComplaint={handleCreateComplaint}
            />
          )}

          {currentTab === 'technician' && (
            <>
              <div className="max-w-7xl mx-auto px-3 sm:px-5 pt-3">
                <NoticeBanner notices={notices} viewer="technician" compact />
              </div>
              <TechnicianPortal
                complaints={complaints}
                onUpdateStatus={handleUpdateComplaintStatus}
                onOpenFiberMonitor={() => setIsFiberMonitorModalOpen(true)}
              />
            </>
          )}

          {currentTab === 'print' && (() => {
            const calendarMonth = getCalendarCurrentMonthBn();
            const isAdminUser = currentRole === 'admin';
            const targetPrintMonth = isAdminUser ? printMonth || currentMonth : currentMonth;
            const printSnap =
              isAdminUser && targetPrintMonth !== currentMonth
                ? monthlySnapshots.find((s) => s.month === targetPrintMonth)
                : null;
            const printAvailableMonths = isAdminUser
              ? Array.from(
                  new Set([
                    currentMonth,
                    ...monthlySnapshots.map((s) => s.month),
                    ...collections.map((c) => c.month),
                    ...expenses.map((e) => e.month),
                  ].filter(Boolean))
                )
                  .filter((m) => {
                    const cmp = compareMonths(m, calendarMonth);
                    return cmp === null || cmp <= 0;
                  })
                  .sort((a, b) => (parseMonthToSerial(b) ?? 0) - (parseMonthToSerial(a) ?? 0))
              : [currentMonth];

            return (
              <MonthlyCollectionPrint
                businessLine={businessLine}
                clients={printSnap ? printSnap.clients : clients}
                areas={areas}
                collectors={collectors}
                expenses={printSnap ? printSnap.expenses : expenses}
                currentMonth={targetPrintMonth}
                isAdmin={isAdminUser}
                availableMonths={printAvailableMonths}
                onSelectMonth={isAdminUser ? setPrintMonth : undefined}
                onResequenceByArea={
                  isAdminUser ? () => handleResequenceClientsByArea(businessLine) : undefined
                }
                onAreasOrderChange={(nextAreas) => {
                  setAreas(nextAreas);
                  schedulePushStateToServer(0);
                  if (gasScriptUrl) {
                    scheduleAutoBackupToGas(150);
                  }
                }}
                onSubAreasOrderChange={() => {
                  schedulePushStateToServer(0);
                  if (gasScriptUrl) {
                    scheduleAutoBackupToGas(150);
                  }
                }}
                onBack={() =>
                  setCurrentTab(currentRole === 'admin' ? 'dashboard' : 'collector')
                }
              />
            );
          })()}

          {currentTab === 'combined_summary' && currentRole === 'admin' && (
            <CombinedSummaryView
              businessLine={businessLine}
              clients={clients}
              collections={collections}
              expenses={expenses}
              monthlySnapshots={monthlySnapshots}
              collectors={collectors}
              currentMonth={currentMonth}
              onSwitchBusinessLine={handleSwitchBusinessLine}
              onNavigateToProfitSummary={() => setCurrentTab('summary_print')}
              onBack={() => setCurrentTab('dashboard')}
            />
          )}

          {currentTab === 'summary_print' && currentRole === 'admin' && (
            <ProfitSummaryReport
              mode="print"
              activeBusinessLine={businessLine}
              activeCurrentMonth={currentMonth}
              activeCollections={collections}
              activeExpenses={expenses}
              activeMonthlySnapshots={monthlySnapshots}
              collectors={collectors}
              ranges={summaryRanges}
              onChangeRanges={setSummaryRanges}
              onBack={() => setCurrentTab('dashboard')}
            />
          )}

          {currentTab === 'client_portal' && (
            <>
              <div className="max-w-6xl mx-auto px-3 sm:px-5 pt-3">
                <NoticeBanner notices={notices} viewer="client" businessLine="wifi" compact />
              </div>
              <ClientPortal
                clients={businessLine === 'wifi' ? clients : getClients('wifi')}
                collections={businessLine === 'wifi' ? collections : getCollections('wifi')}
                currentMonth={businessLine === 'wifi' ? currentMonth : getCurrentMonth('wifi')}
                businessLine="wifi"
                isClientApp={isClientApp || currentRole === 'client'}
                businessNumber={whatsAppConfig.businessNumber}
                initialClient={loggedInClient}
                complaints={complaints}
                onlinePaymentRequests={onlinePaymentRequests}
                serviceRequests={serviceRequests}
                onUpdateClient={handleUpdateClient}
                onViewReceipt={(receipt) => {
                  setReceiptAutoSendStatus(null);
                  setIsNewPaymentModal(false);
                  setReceiptModalData(receipt);
                }}
                onViewDueCard={(client) => setDueCardClient(client)}
                onCreateComplaint={handleCreateComplaint}
                onSubmitNotSolvedComment={handleNotSolvedComment}
                onSubmitOnlinePayment={(payload) => {
                  const res = submitOnlinePaymentRequest({
                    ...payload,
                    businessLine: 'wifi',
                  });
                  if (res.success) {
                    setOnlinePaymentRequests(getOnlinePaymentRequests());
                    schedulePushStateToServer(0);
                    showToast(res.message);
                  }
                  return { success: res.success, message: res.message };
                }}
                onSubmitServiceRequest={(payload) => {
                  const res = submitServiceRequest(payload);
                  if (res.success) {
                    setServiceRequests(getServiceRequests());
                    schedulePushStateToServer(0);
                    showToast(res.message);
                  }
                  return { success: res.success, message: res.message };
                }}
              />
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {receiptModalData && (
        <PaymentReceiptModal
          receipt={receiptModalData}
          client={clients.find((c) => c.id === receiptModalData.clientId)}
          whatsAppConfig={whatsAppConfig}
          serverWaConfigured={serverWaConfigured}
          autoSendStatus={receiptAutoSendStatus}
          isNewPayment={isNewPaymentModal}
          onClose={() => {
            setReceiptModalData(null);
            setIsNewPaymentModal(false);
            setReceiptAutoSendStatus(null);
          }}
        />
      )}

      {dueCardClient && (
        <DuePaymentCardModal
          client={dueCardClient}
          currentMonth={currentMonth}
          whatsAppConfig={whatsAppConfig}
          serverWaConfigured={serverWaConfigured}
          onClose={() => setDueCardClient(null)}
        />
      )}

      {isInstitutionalBillOpen && (
        <InstitutionalBillModal
          initialClient={institutionalBillClient}
          clients={clients}
          currentMonth={currentMonth}
          whatsAppConfig={whatsAppConfig}
          serverWaConfigured={serverWaConfigured}
          onClose={() => {
            setIsInstitutionalBillOpen(false);
            setInstitutionalBillClient(null);
          }}
        />
      )}

      {dueEditClient && (
        <QuickDueEditModal
          client={dueEditClient}
          currentMonth={currentMonth}
          onSave={(updated) => {
            handleUpdateClient(updated);
            setDueEditClient(null);
          }}
          onClose={() => setDueEditClient(null)}
        />
      )}

      {isAddClientModalOpen && (
        <ClientFormModal
          businessLine={businessLine}
          currentMonth={currentMonth}
          client={editingClient}
          allClients={clients}
          collections={collections}
          totalClientsCount={clients.length}
          areas={areas}
          collectors={collectors}
          isAdmin={currentRole === 'admin'}
          focusSection={clientFormFocusSection}
          onAddArea={handleAddArea}
          onOpenAreaManager={() => setIsAreaModalOpen(true)}
          onViewKyc={
            editingClient
              ? () => {
                  const target = editingClient;
                  setIsAddClientModalOpen(false);
                  setEditingClient(null);
                  setKycClient(target);
                }
              : undefined
          }
          onApplyBillingLedger={
            editingClient
              ? (ledgerInput) => handleApplyClientBillingLedger(editingClient, ledgerInput)
              : undefined
          }
          onResetCollection={
            editingClient ? () => handleResetClientBill(editingClient, true) : undefined
          }
          onSave={handleSaveClientModal}
          onDelete={currentRole === 'admin' ? handleDeleteClient : undefined}
          onClose={() => {
            setIsAddClientModalOpen(false);
            setEditingClient(null);
            setClientFormFocusSection('profile');
          }}
        />
      )}

      {isAreaModalOpen && (
        <AreaManagerModal
          businessLine={businessLine}
          areas={areas}
          clients={clients}
          onAddArea={handleAddArea}
          onDeleteArea={handleDeleteArea}
          onClose={() => setIsAreaModalOpen(false)}
        />
      )}

      {isExcelImportModalOpen && (
        <ExcelImportModal
          businessLine={businessLine}
          existingClients={clients}
          areas={areas}
          onImportClients={handleBulkImportClients}
          onClose={() => setIsExcelImportModalOpen(false)}
        />
      )}

      {welcomeCardState && (
        <WelcomeClientModal
          client={welcomeCardState.client}
          whatsAppConfig={whatsAppConfig}
          serverWaConfigured={serverWaConfigured}
          isNewClient={welcomeCardState.isNewClient}
          onClose={() => setWelcomeCardState(null)}
        />
      )}

      {kycClient && (
        <ClientKycModal
          client={kycClient}
          collectors={collectors}
          onClose={() => setKycClient(null)}
          onOpenBillingLedger={
            currentRole === 'admin'
              ? (targetClient) => {
                  setEditingClient(targetClient);
                  setClientFormFocusSection('billing');
                  setKycClient(null);
                  setIsAddClientModalOpen(true);
                }
              : undefined
          }
          onEdit={() => {
            setEditingClient(kycClient);
            setClientFormFocusSection('profile');
            setKycClient(null);
            setIsAddClientModalOpen(true);
          }}
          onSendWelcomeCard={(targetClient) => {
            setKycClient(null);
            setWelcomeCardState({ client: targetClient, isNewClient: false });
          }}
          onViewStatement={(targetClient) => {
            setKycClient(null);
            handleOpenStatement(targetClient);
          }}
        />
      )}

      {dishOffTargetClient && (
        <DishOffReasonModal
          client={dishOffTargetClient}
          onConfirm={(reason) => {
            const target = dishOffTargetClient;
            setDishOffTargetClient(null);
            handleUpdateClient({
              ...target,
              status: 'inactive',
              inactiveReason: reason,
              currentMonthBill: 0,
            });
          }}
          onCancel={() => setDishOffTargetClient(null)}
        />
      )}

      {editRequestModalData && (
        <EditRequestModal
          receipt={editRequestModalData.receipt}
          collectorName={currentCollector.name}
          collectorId={currentCollector.id}
          existingRequest={editRequestModalData.request}
          isAdmin={currentRole === 'admin'}
          onClose={() => setEditRequestModalData(null)}
          onSubmitRequest={handleSubmitEditRequest}
          onApproveReject={handleApproveRejectEditRequest}
          onDeleteReceipt={currentRole === 'admin' ? handleDeleteCollection : undefined}
        />
      )}

      {editingCollectionRecord && (
        <CollectionEditDeleteModal
          receipt={editingCollectionRecord}
          businessLine={businessLine}
          collectors={collectors}
          onSaveEdit={handleSaveCollectionEdit}
          onDelete={handleDeleteCollection}
          onClose={() => setEditingCollectionRecord(null)}
        />
      )}

      {isCollectorModalOpen && currentRole === 'admin' && (
        <CollectorManagerModal
          collectors={collectors}
          onAddCollector={(data) => {
            const updated = addCollector(data);
            setCollectors(updated);
            setPortalPasswords(getPortalPasswords());
            schedulePushStateToServer(0);
            showToast(`নতুন কালেক্টর "${data.name}" যোগ করা হয়েছে!`);
          }}
          onUpdateCollector={(updatedCol) => {
            const updated = updateCollector(updatedCol);
            setCollectors(updated);
            setPortalPasswords(getPortalPasswords());
            schedulePushStateToServer(0);
            showToast(`কালেক্টর "${updatedCol.name}" আপডেট হয়েছে।`);
          }}
          onDeleteCollector={(colId) => {
            const updated = deleteCollector(colId);
            setCollectors(updated);
            setPortalPasswords(getPortalPasswords());
            if (currentCollectorId === colId && updated[0]) {
              setCurrentCollectorId(updated[0].id);
            }
            schedulePushStateToServer(0);
            showToast('কালেক্টর তালিকা থেকে বাদ দেওয়া হয়েছে।');
          }}
          onClose={() => setIsCollectorModalOpen(false)}
        />
      )}

      {isWhatsAppModalOpen && (
        <WhatsAppSettingsModal
          config={whatsAppConfig}
          onSave={(updatedCfg) => {
            const saved = saveWhatsAppConfig(updatedCfg);
            setWhatsAppConfig(saved);
            schedulePushStateToServer(0);
            showToast('WhatsApp অটো JPG রশিদ সেটিংস সেভ করা হয়েছে!');
          }}
          onClose={() => setIsWhatsAppModalOpen(false)}
        />
      )}

      {isDiscountModalOpen && currentRole === 'admin' && (
        <DiscountManagerModal
          businessLine={businessLine}
          clients={clients}
          onSaveDiscount={handleSaveClientDiscount}
          onClose={() => setIsDiscountModalOpen(false)}
        />
      )}

      {isRouterModalOpen && currentRole === 'admin' && businessLine === 'wifi' && (
        <RouterManagementModal
          clients={clients}
          onUpdateClient={handleUpdateClient}
          onBulkSyncPppoe={handleBulkSyncRoutersPppoe}
          onClose={() => setIsRouterModalOpen(false)}
        />
      )}

      {isNoticeModalOpen && currentRole === 'admin' && (
        <NoticeManagerModal
          notices={notices}
          onCreateNotice={handleCreateNotice}
          onToggleNotice={handleToggleNotice}
          onDeleteNotice={handleDeleteNotice}
          onClose={() => setIsNoticeModalOpen(false)}
        />
      )}

      {isWebsiteSettingsModalOpen && currentRole === 'admin' && (
        <WebsiteSettingsModal
          isOpen={isWebsiteSettingsModalOpen}
          settings={websiteSettings}
          defaultHotline={whatsAppConfig.businessNumber || '01815528967'}
          onClose={() => setIsWebsiteSettingsModalOpen(false)}
          onSave={(updated) => {
            const saved = saveWebsiteSettings(updated);
            setWebsiteSettings(saved);
            schedulePushStateToServer(0);
            showToast('ওয়েবসাইটের তথ্য ও অফার আপডেট করা হয়েছে এবং সব ডিভাইসে সিঙ্ক হয়েছে!');
          }}
        />
      )}

      {isFacebookCardsModalOpen && currentRole === 'admin' && (() => {
        const allWifi = getClients('wifi');
        const allDish = getClients('dish');
        const activeCount =
          allWifi.filter((c) => c.status === 'active').length +
          allDish.filter((c) => c.status === 'active').length;
        const areaSet = new Set<string>();
        [
          ...getAreas('wifi'),
          ...getAreas('dish'),
          ...allWifi.map((c) => c.area || ''),
          ...allDish.map((c) => c.area || ''),
        ].forEach((a) => {
          const clean = a.trim();
          if (clean.length >= 2) areaSet.add(clean);
        });
        return (
          <FacebookPhotoCardsModal
            isOpen={isFacebookCardsModalOpen}
            settings={websiteSettings}
            defaultHotline={whatsAppConfig.businessNumber || '01815528967'}
            areas={Array.from(areaSet)}
            activeClientCount={activeCount}
            onPublishPoster={(poster) => {
              const updated = {
                ...websiteSettings,
                galleryPosters: [poster, ...(websiteSettings.galleryPosters || [])].slice(0, 12),
                updatedAt: Date.now(),
              };
              const saved = saveWebsiteSettings(updated);
              setWebsiteSettings(saved);
              schedulePushStateToServer(0);
              showToast('ফটো কার্ডটি মূল ওয়েবসাইটের গ্যালারিতে প্রকাশ করা হয়েছে!');
            }}
            onClose={() => setIsFacebookCardsModalOpen(false)}
          />
        );
      })()}

      {isSettlementModalOpen && currentRole === 'admin' && (
        <CashSettlementModal
          businessLine={businessLine}
          currentMonth={currentMonth}
          collectors={collectors}
          collections={collections}
          settlements={settlements}
          onCreateSettlement={(data) => {
            const updated = createSettlement(
              {
                ...data,
                submittedBy: getCurrentActorName(),
                autoVerify: true,
              },
              businessLine
            );
            setSettlements(updated);
            schedulePushStateToServer(0);
            showToast(`${data.collectorName}-এর ৳${data.amount} ক্যাশ হ্যান্ডওভার গ্রহণ করা হয়েছে।`);
          }}
          onVerifySettlement={(id) => {
            const updated = verifySettlement(id, getCurrentActorName(), businessLine);
            setSettlements(updated);
            schedulePushStateToServer(0);
            showToast('ক্যাশ হ্যান্ডওভার অ্যাপ্রুভ করা হয়েছে!');
          }}
          onDeleteSettlement={(id) => {
            const updated = deleteSettlement(id, businessLine);
            setSettlements(updated);
            schedulePushStateToServer(0);
            showToast('ক্যাশ হ্যান্ডওভার রেকর্ড ডিলিট করা হয়েছে।');
          }}
          onClose={() => setIsSettlementModalOpen(false)}
        />
      )}

      {isReminderModalOpen && currentRole === 'admin' && (
        <DueReminderModal
          businessLine={businessLine}
          currentMonth={currentMonth}
          clients={clients}
          whatsAppConfig={whatsAppConfig}
          serverWaConfigured={serverWaConfigured}
          onOpenDueCard={(target) => {
            setIsReminderModalOpen(false);
            setDueCardClient(target);
          }}
          onClose={() => setIsReminderModalOpen(false)}
        />
      )}

      {isInventoryModalOpen && currentRole === 'admin' && (
        <InventoryManagerModal
          items={inventory}
          logs={inventoryLogs}
          clients={[...getClients('wifi'), ...getClients('dish')]}
          onAddItem={(data: {
            name: string;
            category: InventoryCategory;
            unit: 'পিস' | 'মিটার' | 'রোল';
            totalQty: number;
            minStock?: number;
            unitPrice: number;
            serialOrBrand?: string;
            notes?: string;
          }) => {
            const res = addInventoryItem({
              ...data,
              actor: getCurrentActorName(),
            });
            setInventory(res.items);
            setInventoryLogs(res.logs);
            schedulePushStateToServer(0);
            showToast(`নতুন স্টক "${data.name}" (${data.totalQty} ${data.unit}) যোগ হয়েছে!`);
          }}
          onAdjustStock={(data) => {
            const res = adjustInventoryStock({
              ...data,
              actor: getCurrentActorName(),
            });
            setInventory(res.items);
            setInventoryLogs(res.logs);
            schedulePushStateToServer(0);
            showToast('স্টক ও মালামাল হিসাব আপডেট করা হয়েছে।');
          }}
          onUpdateMinStock={(itemId, minStock) => {
            const updated = updateInventoryItemMinStock(itemId, minStock);
            setInventory(updated);
            schedulePushStateToServer(0);
            showToast(`সতর্কতা সীমা (Min Stock: ${minStock}) আপডেট করা হয়েছে।`);
          }}
          onDeleteItem={(itemId) => {
            const updated = deleteInventoryItem(itemId);
            setInventory(updated);
            schedulePushStateToServer(0);
            showToast('আইটেমটি ইনভেন্টরি থেকে ডিলিট করা হয়েছে।');
          }}
          onClose={() => setIsInventoryModalOpen(false)}
        />
      )}

      {isStatementOpen && statementClient && currentRole === 'admin' && (
        <ClientStatementModal
          client={statementClient}
          allClients={clients}
          collections={collections}
          monthlySnapshots={monthlySnapshots}
          currentMonth={currentMonth}
          businessLine={businessLine}
          onSelectClient={(nextClient) => setStatementClient(nextClient)}
          onClose={() => {
            setIsStatementOpen(false);
            setStatementClient(null);
          }}
        />
      )}

      {isRequestsModalOpen && currentRole === 'admin' && (
        <PaymentAndServiceRequestsModal
          onlineRequests={onlinePaymentRequests}
          serviceRequests={serviceRequests}
          onApprovePayment={(reqId) => {
            const res = reviewOnlinePaymentRequest({
              requestId: reqId,
              decision: 'approved',
              reviewerName: getCurrentActorName(),
            });
            reloadAllFromStorage();
            schedulePushStateToServer(0);
            showToast(res.message);
            if (res.success && res.receipt) {
              setReceiptAutoSendStatus(null);
              setIsNewPaymentModal(true);
              setReceiptModalData(res.receipt);
              if (whatsAppConfig.autoSendOnPayment && serverWaConfigured) {
                sendWhatsAppReceiptViaServer(
                  res.receipt,
                  res.client,
                  whatsAppConfig.businessNumber
                ).then((waRes) => setReceiptAutoSendStatus(waRes));
              }
            }
          }}
          onRejectPayment={(reqId, reason) => {
            const res = reviewOnlinePaymentRequest({
              requestId: reqId,
              decision: 'rejected',
              reviewerName: getCurrentActorName(),
              rejectionReason: reason,
            });
            setOnlinePaymentRequests(getOnlinePaymentRequests());
            schedulePushStateToServer(0);
            showToast(res.message);
          }}
          onApproveService={(reqId, note) => {
            const res = reviewServiceRequest({
              requestId: reqId,
              decision: 'approved',
              reviewerName: getCurrentActorName(),
              adminNote: note,
            });
            reloadAllFromStorage();
            schedulePushStateToServer(0);
            showToast(res.message);
          }}
          onRejectService={(reqId, note) => {
            const res = reviewServiceRequest({
              requestId: reqId,
              decision: 'rejected',
              reviewerName: getCurrentActorName(),
              adminNote: note,
            });
            setServiceRequests(getServiceRequests());
            schedulePushStateToServer(0);
            showToast(res.message);
          }}
          onViewReceiptId={(receiptId) => {
            const found =
              collections.find((c) => c.id === receiptId) ||
              getCollections('wifi').find((c) => c.id === receiptId) ||
              getCollections('dish').find((c) => c.id === receiptId);
            if (found) {
              setIsRequestsModalOpen(false);
              setReceiptAutoSendStatus(null);
              setIsNewPaymentModal(false);
              setReceiptModalData(found);
            } else {
              showToast('রিসিপ্টটি পাওয়া যায়নি।');
            }
          }}
          onClose={() => setIsRequestsModalOpen(false)}
        />
      )}

      {isBillingAutoModalOpen && currentRole === 'admin' && (
        <BillingAutomationModal
          clients={clients}
          currentMonth={currentMonth}
          businessLine={businessLine}
          onRefresh={() => {
            reloadAllFromStorage();
            schedulePushStateToServer(0);
          }}
          onClose={() => setIsBillingAutoModalOpen(false)}
        />
      )}

      {isBroadcastModalOpen && currentRole === 'admin' && (
        <BulkBroadcastModal
          clients={clients}
          areas={areas}
          currentMonth={currentMonth}
          businessLine={businessLine}
          whatsAppConfig={whatsAppConfig}
          onClose={() => setIsBroadcastModalOpen(false)}
        />
      )}

      {isFiberMonitorModalOpen &&
        (currentRole === 'admin' || currentRole === 'technician') && (
          <FiberOltMonitorModal
            clients={currentRole === 'technician' ? getClients('wifi') : clients}
            areas={currentRole === 'technician' ? getAreas('wifi') : areas}
            businessLine={currentRole === 'technician' ? 'wifi' : businessLine}
            onRefresh={() => {
              reloadAllFromStorage();
              schedulePushStateToServer(0);
            }}
            onClose={() => setIsFiberMonitorModalOpen(false)}
          />
        )}

      {isClosingBackupModalOpen && currentRole === 'admin' && (
        <DailyClosingBackupModal
          businessLine={businessLine}
          collections={collections}
          monthlySnapshots={monthlySnapshots}
          expenses={expenses}
          settlements={settlements}
          onStateRestored={() => {
            reloadAllFromStorage();
            schedulePushStateToServer(0);
            showToast('সিস্টেম ব্যাকআপ সফলভাবে রিস্টোর ও সিঙ্ক হয়েছে!');
          }}
          onClose={() => setIsClosingBackupModalOpen(false)}
        />
      )}

      {isMikrotikModalOpen && currentRole === 'admin' && businessLine === 'wifi' && (
        <MikrotikSyncModal
          clients={clients}
          currentMonth={currentMonth}
          config={mikrotikConfig}
          adminPassword={portalPasswords.admin}
          sessionPassword={mikrotikSessionPassword}
          onSessionPasswordChange={setMikrotikSessionPassword}
          onSaveConfig={(cfg) => {
            const saved = saveMikrotikConfig(cfg);
            setMikrotikConfig(saved);
            schedulePushStateToServer(0);
            showToast('MikroTik ও OLT পোর্টাল সেটিংস সেভ হয়েছে।');
          }}
          onUpdateClient={handleUpdateClient}
          onToggleClientStatus={handleToggleClientStatus}
          onImportFromMikrotik={(newClients) => {
            handleBulkImportClients(newClients, ['Shilok Main']);
          }}
          onClose={() => setIsMikrotikModalOpen(false)}
        />
      )}

      {isPasswordModalOpen && currentRole === 'admin' && (
        <PasswordSettingsModal
          passwords={portalPasswords}
          onSave={handleSavePasswords}
          onClose={() => setIsPasswordModalOpen(false)}
        />
      )}

      {isClientShareModalOpen && (
        <ClientAppShareModal onClose={() => setIsClientShareModalOpen(false)} />
      )}

      {isGasModalOpen && (
        <GoogleAppsScriptModal
          scriptUrl={gasScriptUrl}
          lastSync={gasLastSync}
          envConfigured={gasEnvConfigured}
          isOutdatedScript={gasOutdatedScript}
          onSaveScriptUrl={async (url) => {
            const res = await testGasConnection(url);
            if (res.ok) {
              setGasOutdatedScript(Boolean(res.isOutdatedScript));
              saveGasScriptUrl(url);
              setGasScriptUrl(url);
              await saveGasScriptUrlToServer(url);
              const localTotalClients = getClients('wifi').length + getClients('dish').length;
              const localTotalCollections =
                getCollections('wifi').length + getCollections('dish').length;
              const sheetTotalClients = res.totalClientsCount ?? 0;
              const sheetTotalCollections = res.collectionsCount ?? 0;
              if (
                localTotalClients === 0 ||
                sheetTotalClients > localTotalClients ||
                sheetTotalCollections > localTotalCollections
              ) {
                const pulled = await pullFromGas(url);
                if (pulled.ok && pulled.data) {
                  reloadAllFromStorage();
                  setGasLastSync(getGasLastSync());
                  schedulePushStateToServer(0);
                  showToast(pulled.message);
                  return { ok: true, message: pulled.message };
                }
              } else {
                schedulePushStateToServer(0);
              }
              showToast('Google Sheet Script URL সফলভাবে সংযুক্ত হয়েছে!');
            }
            return { ok: res.ok, message: res.message };
          }}
          onImportJsonBackup={async (snapshot) => {
            if (!snapshot || typeof snapshot !== 'object' || !snapshot.wifi || !Array.isArray(snapshot.wifi.clients)) {
              return { ok: false, message: 'ব্যাকআপ ফাইলের ডেটা ফরম্যাট সঠিক নয়।' };
            }
            const merged = mergeAppSyncStates(exportFullStateSnapshot(), snapshot);
            applyRemoteStateSnapshot(merged);
            reloadAllFromStorage();
            schedulePushStateToServer(0);
            scheduleAutoBackupToGas(100);
            const totalC = merged.wifi.clients.length + merged.dish.clients.length;
            const totalCol = merged.wifi.collections.length + merged.dish.collections.length;
            showToast(`ব্যাকআপ রিস্টোর সম্পন্ন! (${totalC} জন গ্রাহক, ${totalCol} টি কালেকশন)`);
            return {
              ok: true,
              message: `রিস্টোর সম্পন্ন! WiFi + Dish মিলিয়ে ${totalC} জন গ্রাহক এবং ${totalCol} টি কালেকশন লোড ও সিঙ্ক হয়েছে।`,
            };
          }}
          onClearScriptUrl={() => {
            clearGasScriptUrl();
            setGasScriptUrl('');
            setGasLastSync(null);
            void saveGasScriptUrlToServer('');
            schedulePushStateToServer(0);
            showToast('Google Sheet সংযোগ বিচ্ছিন্ন করা হয়েছে।');
          }}
          onPullFromSheet={async () => {
            if (!gasScriptUrl) {
              return { ok: false, message: 'আগে Script URL সেভ করুন।' };
            }
            const res = await pullFromGas(gasScriptUrl);
            if (res.ok && res.data) {
              reloadAllFromStorage();
              setGasLastSync(getGasLastSync());
              schedulePushStateToServer(0);
              showToast(res.message);
            }
            return { ok: res.ok, message: res.message };
          }}
          onPushToSheet={async () => {
            if (!gasScriptUrl) {
              return { ok: false, message: 'আগে Script URL সেভ করুন।' };
            }
            const res = await pushAllToGas(gasScriptUrl, {
              wifi: {
                clients: getClients('wifi'),
                collections: getCollections('wifi'),
                editRequests: getEditRequests('wifi'),
                currentMonth: getCurrentMonth('wifi'),
              },
              dish: {
                clients: getClients('dish'),
                collections: getCollections('dish'),
                editRequests: getEditRequests('dish'),
                currentMonth: getCurrentMonth('dish'),
              },
              complaints: getComplaints(),
            });
            if (res.ok) {
              setGasLastSync(getGasLastSync());
              showToast(res.message);
            }
            return res;
          }}
          onClose={() => setIsGasModalOpen(false)}
        />
      )}

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        currentRole={currentRole}
        currentTab={currentTab}
        openComplaintsCount={openComplaintsCount}
        pendingRequestsCount={pendingCount}
        onSelectTab={setCurrentTab}
        onOpenMenu={() => setIsMobileSidebarOpen(true)}
      />

      {/* Corporate Navy Footer (Desktop) */}
      <footer className="no-print hidden lg:block mt-auto bg-[#0b1f44] text-slate-200 py-3 px-6 border-t border-slate-800">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-medium text-slate-300">
            <Wifi className="w-4 h-4 text-sky-400" />
            <span>SCN – Shilok Cable Network · WiFi &amp; Dish Management © 2026</span>
          </div>

          <div className="font-signature text-lg text-amber-300 leading-none">
            সবার জন্য ইন্টারনেট
          </div>

          <div className="flex items-center gap-2 font-semibold text-slate-200 tabular-nums">
            <Phone className="w-3.5 h-3.5 text-emerald-400" />
            <span>Hotline: 01815528967 · 01819-876543</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
