export type BusinessLine = 'wifi' | 'dish';

export type ClientStatus = 'active' | 'inactive' | 'suspended';

export interface RouterConfig {
  ip: string;
  webPort?: string;
  username: string;
  password: string;
  wifiSsid: string;
  wifiPassword?: string;
  model: string;
  updatedBy?: 'admin' | 'client';
  lastClientSyncedAt?: string;
}

export interface ClientKYC {
  nidNumber: string;
  photoUrl: string;
  nidFrontUrl?: string;
  emergencyContact: string;
  occupation?: string;
  notes?: string;
}

export interface Client {
  id: string; // e.g. SCN-0001 (wifi) or DISH-0001 (dish)
  serial: number;
  businessLine?: BusinessLine;
  status: ClientStatus;
  inactiveReason?: string;
  connectionDate: string;
  connectionTime?: string; // HH:mm 24h local time e.g. "14:18"
  connectedAt?: string; // ISO timestamp when client was first connected/created
  ipAddress: string;
  pppoeUsername: string; // For Dish: Set-Top Box / Card ID or Line Code
  clientName: string;
  fatherName: string;
  address: string;
  area: string;
  subArea?: string;
  boxNo: string;
  onuMac?: string;
  oltPort?: string;
  onuRxPower?: number;
  tjBoxCode?: string;
  signalCheckedAt?: string;
  signalNote?: string;
  mobile: string;
  packageSpeed: string;
  monthlyFee: number;
  monthlyDiscount?: number;
  discountNote?: string;
  previousDue: number;
  currentMonthBill: number;
  paidThisMonth: number;
  advanceBalance?: number;
  lastPaymentDate?: string;
  lastPaymentCollector?: string;
  paidUntilMonth?: string;
  assignedCollectorId?: string;
  portalPassword?: string;
  billingExemptMonth?: string;
  billingExemptAmount?: number;
  billingStartMonth?: string;
  billingOffMonths?: string[];
  billingLedgerNote?: string;
  updatedAt?: number;
  router: RouterConfig;
  kyc: ClientKYC;
}

export interface Collector {
  id: string;
  name: string;
  phone: string;
  pin: string;
  avatar: string;
  areaAssigned: string;
}

export interface EditRequest {
  id: string;
  businessLine?: BusinessLine;
  receiptId: string;
  clientId: string;
  clientName: string;
  collectorId: string;
  collectorName: string;
  originalAmount: number;
  requestedAmount: number;
  reason: string;
  requestedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  adminFeedback?: string;
  reviewedAt?: string;
}

export interface CollectionRecord {
  id: string; // Receipt No e.g. RCP-202611-001
  businessLine?: BusinessLine;
  clientId: string;
  clientName: string;
  pppoeUsername: string;
  collectorId: string;
  collectorName: string;
  amount: number;
  month: string;
  date: string; // ISO string
  method: 'Cash' | 'bKash' | 'Nagad' | 'Bank';
  transactionId?: string;
  monthlyFeeAtPayment?: number;
  discountAtPayment?: number;
  previousDueBeforePayment?: number;
  previousDueAtPayment: number;
  advanceUsedAtPayment?: number;
  newDueRemaining: number;
  newAdvanceBalance?: number;
  status: 'completed' | 'edit_requested' | 'edited';
  paidUntilMonth?: string;
  settledWithDiscount?: boolean;
  notes?: string;
}

export type UserRole = 'admin' | 'collector_1' | 'collector_2' | 'collector' | 'technician' | 'client';

export function isCollectorUserRole(role: UserRole): boolean {
  return role === 'collector' || role === 'collector_1' || role === 'collector_2';
}

export interface WhatsAppConfig {
  businessNumber: string;
  autoSendOnPayment: boolean;
  includeQrNotice: boolean;
}

export interface WebsitePackageItem {
  id: string;
  line: BusinessLine;
  category: 'home' | 'heavy' | 'dish';
  name: string;
  speedLabel: string;
  fee: number;
  summary: string;
  highlights: string[];
  featured?: boolean;
  offerNote?: string;
}

export interface WebsitePosterItem {
  id: string;
  title: string;
  caption?: string;
  imageUrl: string; // compressed data:image/jpeg;base64,... or safe https:// URL
  isActive: boolean;
  createdAt: string;
}

export interface WebsiteSettings {
  companyName: string;
  taglineBn: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroBannerTag: string;
  heroBannerTitle: string;
  heroBannerPrice: string;
  hotlineNumber: string;
  paymentNumber: string;
  officeAddress: string;
  supportHours: string;
  websiteUrl?: string;
  facebookUrl: string;
  ftpMovieUrl: string;
  ftpTvPortalUrl: string;
  ftpTvApkUrl: string;
  offerEyebrow: string;
  offerTitle: string;
  offerDescription: string;
  offerMeta1: string;
  offerMeta2: string;
  packages: WebsitePackageItem[];
  galleryPosters?: WebsitePosterItem[];
  updatedAt?: number;
}

export type ComplaintStatus = 'pending' | 'in_progress' | 'solved' | 'not_solved';

export interface ComplaintComment {
  id: string;
  authorRole: UserRole;
  authorName: string;
  text: string;
  createdAt: string;
  type: 'complaint' | 'resolution' | 'not_solved_feedback' | 'note';
}

export interface Complaint {
  id: string;
  businessLine: BusinessLine;
  clientId: string;
  clientName: string;
  pppoeUsername: string;
  mobile: string;
  area: string;
  address: string;
  boxNo: string;
  title: string;
  description: string;
  priority: 'normal' | 'urgent';
  submittedByRole: UserRole;
  submittedByName: string;
  status: ComplaintStatus;
  createdAt: string;
  updatedAt: string;
  solvedAt?: string;
  solvedBy?: string;
  resolutionNote?: string;
  comments: ComplaintComment[];
}

export interface PortalPasswords {
  admin: string;
  collector_1: string;
  collector_2: string;
  technician: string;
  clientDefault: string;
}

export interface ExpenseRecord {
  id: string;
  businessLine: BusinessLine;
  month: string;
  date: string; // YYYY-MM-DD or ISO
  category: string;
  title: string;
  amount: number;
  addedBy: string;
  notes?: string;
}

export interface MonthlySnapshot {
  month: string;
  businessLine: BusinessLine;
  savedAt: string;
  totalClients: number;
  activeClients: number;
  totalExpected: number;
  totalCollected: number;
  totalExpense: number;
  netBalance: number;
  totalDue: number;
  clients: Client[];
  collections: CollectionRecord[];
  expenses: ExpenseRecord[];
}

export type NoticeTarget = 'all' | 'collector' | 'client' | 'wifi' | 'dish';

export interface PortalNotice {
  id: string;
  title: string;
  message: string;
  target: NoticeTarget;
  isActive: boolean;
  createdAt: string;
  createdBy: string;
}

export interface AuthSession {
  isAuthenticated: boolean;
  currentRole: UserRole;
  businessLine: BusinessLine;
  currentTab: string;
  currentCollectorId: string;
  loggedInClientId?: string;
}

export interface CollectorSettlement {
  id: string;
  businessLine: BusinessLine;
  month: string;
  date: string; // YYYY-MM-DD
  collectorId: string;
  collectorName: string;
  amount: number;
  status: 'pending' | 'verified';
  submittedBy: string;
  verifiedBy?: string;
  verifiedAt?: string;
  notes?: string;
  createdAt: string;
}

export type InventoryCategory =
  | 'ONU'
  | 'Router'
  | 'Fiber Cable'
  | 'Splitter / Box'
  | 'Set-Top Box'
  | 'Other';

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  unit: 'পিস' | 'মিটার' | 'রোল';
  totalQty: number;
  usedQty: number;
  minStock?: number;
  unitPrice: number;
  serialOrBrand?: string;
  notes?: string;
  updatedAt: string;
}

export interface BillingAutomationConfig {
  enabled: boolean;
  cutoffDay: number;
  autoMikrotikDisable: boolean;
  autoReconnectOnPay: boolean;
  lastCutoffRunAt?: string;
  lastCutoffCount?: number;
  lastCutoffDetails?: string;
}

export interface OnlinePaymentRequest {
  id: string;
  businessLine: BusinessLine;
  clientId: string;
  clientName: string;
  pppoeUsername: string;
  mobile: string;
  area: string;
  subArea?: string;
  month: string;
  amount: number;
  method: 'bKash' | 'Nagad' | 'Rocket' | 'Bank';
  transactionId: string;
  senderNumber: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
  receiptId?: string;
}

export interface ClientServiceRequest {
  id: string;
  businessLine: BusinessLine;
  clientId: string;
  clientName: string;
  pppoeUsername: string;
  mobile: string;
  area: string;
  requestType: 'package_change' | 'router_order';
  currentPackage?: string;
  requestedPackage?: string;
  requestedFee?: number;
  itemName?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  adminNote?: string;
}

export interface InventoryLog {
  id: string;
  itemId: string;
  itemName: string;
  action: 'stock_in' | 'issue_client' | 'return';
  qty: number;
  clientId?: string;
  clientName?: string;
  note?: string;
  date: string;
  actor: string;
}

export interface MikrotikConfig {
  host: string;
  port: string;
  username: string;
  password: string;
  useHttps: boolean;
  autoDisableOnOffStatus: boolean;
  lastSyncedAt?: string;
  ispPortalName?: string;
  ispPortalUrl?: string;
  ispPortalUsername?: string;
  oltBrand?: string;
  oltLocalIp?: string;
  perMacCost?: number;
}

export interface BusinessLedgerPayload {
  clients: Client[];
  collections: CollectionRecord[];
  editRequests: EditRequest[];
  expenses: ExpenseRecord[];
  settlements?: CollectorSettlement[];
  monthlySnapshots: MonthlySnapshot[];
  currentMonth: string;
  areas: string[];
  subAreas?: Record<string, string[]>;
}

export interface AppSyncState {
  wifi: BusinessLedgerPayload;
  dish: BusinessLedgerPayload;
  complaints: Complaint[];
  notices: PortalNotice[];
  collectors: Collector[];
  portalPasswords: PortalPasswords;
  whatsAppConfig: WhatsAppConfig;
  websiteSettings?: WebsiteSettings;
  inventory?: InventoryItem[];
  inventoryLogs?: InventoryLog[];
  mikrotikConfig?: MikrotikConfig;
  onlinePaymentRequests?: OnlinePaymentRequest[];
  serviceRequests?: ClientServiceRequest[];
  billingAutomationConfig?: BillingAutomationConfig;
  lastBackupAt?: string;
  gasScriptUrl?: string;
  initialDuesClearedV1?: boolean;
  clientUpdatedAt?: number;
  deletedIds?: {
    clients?: string[];
    collections?: string[];
    expenses?: string[];
    settlements?: string[];
    notices?: string[];
    inventory?: string[];
    collectors?: string[];
    wifiAreas?: string[];
    dishAreas?: string[];
    onlinePaymentRequests?: string[];
    serviceRequests?: string[];
  };
}

