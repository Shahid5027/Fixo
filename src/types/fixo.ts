export type UserRole = "customer" | "vendor" | "admin";

export type ServiceCategoryId =
  | "cleaning-services"
  | "plumbing"
  | "carpentry"
  | "electrical-services"
  | "junk-cleaning"
  | "software-help"
  | "hardware-help"
  | "pest-control"
  | "emergency-nurse"
  | "painting"
  | "welding"
  | "ac-repair"
  | "refrigerator-repair"
  | "car-washing";

export interface ServiceCategory {
  id: ServiceCategoryId;
  name: string;
  shortDesc: string;
  iconName: string;
  typicalPriceRange: string;
  typicalDuration: string;
}

export type RequestStatus =
  | "DRAFT"
  | "ANALYSING"
  | "PENDING_VENDOR"
  | "VENDOR_NOTIFIED"
  | "OPEN_POOL"
  | "ACCEPTED"
  | "VENDOR_RELEASED"
  | "CONSULTATION"
  | "HOME_VISIT_REQUESTED"
  | "INSPECTION"
  | "QUOTE_PENDING"
  | "NEGOTIATING"
  | "QUOTE_APPROVED"
  | "QUOTE_REJECTED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_VENDOR_AVAILABLE";

export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";
export type IdentityVerificationStatus = "UNVERIFIED" | "SUBMITTED" | "VERIFIED";

export interface User {
  id: string;
  email: string;
  passwordHash: string; // scrypt salt:hash
  name: string;
  phone: string;
  role: UserRole;
  resetTokenHash?: string;
  resetTokenExpiresAt?: string;
  createdAt: string;
}

export type PublicUser = Omit<
  User,
  "passwordHash" | "resetTokenHash" | "resetTokenExpiresAt"
>;

export interface SavedAddress {
  id: string;
  label: string;
  areaName: string;
  address: string;
  lat: number;
  lng: number;
  isDefault?: boolean;
  source: "GPS" | "MAP_PIN" | "MANUAL";
}

export interface CustomerProfile {
  userId: string;
  defaultArea: string;
  defaultAddress: string;
  lat: number;
  lng: number;
  savedAddresses: SavedAddress[];
}

export interface VendorLocation {
  areaName: string;
  address: string;
  lat: number;
  lng: number;
  updatedAt: string;
}

export interface VendorProfile {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  shopName: string;
  shopPhotoUrl: string;
  categories: ServiceCategoryId[];
  yearsExperience: number;
  location: VendorLocation;
  isOnline: boolean;
  isSuspended: boolean;
  maxActiveJobs: number;
  approvalStatus: ApprovalStatus;
  identityVerificationStatus: IdentityVerificationStatus;
  ratingAverage: number;
  ratingCount: number;
  completedJobsCount: number;
  createdAt: string;
}

export interface UploadedMedia {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: "image" | "video";
  url: string;
  storagePath: string;
  storageBackend: "SUPABASE_STORAGE" | "LOCAL_DISK";
  uploadedByUserId: string;
  createdAt: string;
}

export interface ToolSuggestion {
  id: string;
  name: string;
  available: boolean;
  isCustom?: boolean;
}

export interface MaterialSuggestion {
  id: string;
  name: string;
  estimatedCostInr: number;
  required: boolean;
  isCustom?: boolean;
}

export interface AIDiagnosis {
  id: string;
  requestId: string;
  identifiedProblem: string;
  detectedCategory: ServiceCategoryId;
  possibleCauses: string[];
  severity: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  estimatedCostMinInr: number;
  estimatedCostMaxInr: number;
  estimatedDurationMinutes: number;
  suggestedMaterials: MaterialSuggestion[];
  suggestedTools: ToolSuggestion[];
  repairPrecautions: string[];
  suggestedProcedure: string[];
  confidencePercent: number;
  engineMode: "RULE_ENGINE" | "GEMINI_VISION";
  disclaimer: string;
  createdAt: string;
}

export type AllocationStatus =
  | "NOTIFIED"
  | "PRIORITY_ACTIVE"
  | "PRIORITY_EXPIRED"
  | "REJECTED"
  | "ACCEPTED"
  | "RELEASED"
  | "CANCELLED";

export type AllocationMode =
  | "PRIORITY_WINDOW"
  | "OPEN_POOL"
  | "ASSIGNED"
  | "CANCELLED"
  | "NO_ELIGIBLE_VENDORS";

export interface VendorAllocation {
  id: string;
  requestId: string;
  vendorId: string;
  vendorName: string;
  shopName: string;
  rank: number;
  distanceKm: number;
  status: AllocationStatus;
  notifiedAt: string;
  windowStartsAt?: string;
  windowEndsAt?: string;
  respondedAt?: string;
  rejectionReason?: string;
}

export type CallLifecycleState =
  | "CALL_REQUESTED"
  | "RINGING"
  | "ACCEPTED"
  | "CONNECTING"
  | "CONNECTED"
  | "ENDED"
  | "REJECTED"
  | "MISSED"
  | "FAILED";

export interface WebRTCSignal {
  id: string;
  seq: number;
  senderRole: "customer" | "vendor";
  senderUserId: string;
  type: "offer" | "answer" | "ice-candidate" | "hangup";
  payload: unknown;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  senderRole: UserRole | "system";
  senderName: string;
  text: string;
  createdAt: string;
}

export interface Consultation {
  id: string;
  requestId: string;
  callState: CallLifecycleState;
  initiatorRole: "customer" | "vendor";
  requestedAt: string;
  acceptedAt?: string;
  connectedAt?: string;
  endedAt?: string;
  durationSeconds: number;
  outcome?: "REMOTE_ASSIST" | "HOME_VISIT";
  failureReason?: string;
  signals: WebRTCSignal[];
  messages: ChatMessage[];
}

export type QuoteStatus =
  | "PENDING"
  | "NEGOTIATING"
  | "APPROVED"
  | "REJECTED"
  | "CLOSED";

export interface NegotiationOffer {
  id: string;
  round: number;
  offeredBy: "vendor" | "customer";
  actorName: string;
  action: "INITIAL_QUOTE" | "COUNTER_OFFER" | "REVISED_QUOTE" | "ACCEPTED" | "REJECTED" | "CLOSED";
  labourChargesInr: number;
  materialChargesInr: number;
  additionalChargesInr: number;
  totalAmountInr: number;
  note: string;
  createdAt: string;
}

export interface RepairQuote {
  id: string;
  requestId: string;
  vendorId: string;
  labourChargesInr: number;
  materialChargesInr: number;
  additionalChargesInr: number;
  amountInr: number;
  breakdownNotes: string;
  validUntil: string;
  status: QuoteStatus;
  awaitingResponseFrom: "customer" | "vendor" | null;
  negotiationHistory: NegotiationOffer[];
  createdAt: string;
  updatedAt: string;
  respondedAt?: string;
}

export interface ServiceReview {
  id: string;
  requestId: string;
  customerId: string;
  vendorId: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  requestId?: string;
  actorRole: UserRole | "system";
  actorName: string;
  eventType: string;
  message: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  requestId?: string;
  read: boolean;
  createdAt: string;
}

export interface OrderCancellation {
  cancelledByRole: UserRole;
  cancelledByName: string;
  reason: string;
  previousStatus: RequestStatus;
  cancelledAt: string;
}

export interface VendorReleaseInfo {
  vendorId: string;
  vendorName: string;
  reason: string;
  releasedAt: string;
}

export interface ServiceRequest {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  title: string;
  description: string;
  category: ServiceCategoryId;
  aiDetectedCategory: ServiceCategoryId;
  categoryCorrectedByCustomer: boolean;
  media: UploadedMedia[];
  location: {
    areaName: string;
    address: string;
    lat: number;
    lng: number;
    source: "GPS" | "MAP_PIN" | "MANUAL";
  };
  status: RequestStatus;
  allocationMode: AllocationMode;
  priorityDurationMs: number;
  currentPriorityRank: number | null;
  diagnosis: AIDiagnosis | null;
  allocations: VendorAllocation[];
  currentPriorityVendorId: string | null;
  acceptedVendorId: string | null;
  consultation: Consultation | null;
  homeVisitRequested: boolean;
  quote: RepairQuote | null;
  review: ServiceReview | null;
  cancellation: OrderCancellation | null;
  lastVendorRelease: VendorReleaseInfo | null;
  timeline: ActivityLog[];
  createdAt: string;
  updatedAt: string;
}

export interface FixoDatabase {
  version: number;
  lastUpdatedAt: string;
  users: User[];
  customerProfiles: CustomerProfile[];
  vendorProfiles: VendorProfile[];
  requests: ServiceRequest[];
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
}
