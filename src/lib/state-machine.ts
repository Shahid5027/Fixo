import { RequestStatus } from "@/types/fixo";

export const ALLOWED_TRANSITIONS: Record<RequestStatus, RequestStatus[]> = {
  DRAFT: ["ANALYSING", "CANCELLED"],
  ANALYSING: ["PENDING_VENDOR", "VENDOR_NOTIFIED", "NO_VENDOR_AVAILABLE", "CANCELLED"],
  PENDING_VENDOR: ["VENDOR_NOTIFIED", "OPEN_POOL", "NO_VENDOR_AVAILABLE", "CANCELLED"],
  VENDOR_NOTIFIED: [
    "VENDOR_NOTIFIED",
    "OPEN_POOL",
    "ACCEPTED",
    "NO_VENDOR_AVAILABLE",
    "CANCELLED",
  ],
  OPEN_POOL: ["ACCEPTED", "CANCELLED", "NO_VENDOR_AVAILABLE"],
  ACCEPTED: [
    "CONSULTATION",
    "HOME_VISIT_REQUESTED",
    "INSPECTION",
    "QUOTE_PENDING",
    "IN_PROGRESS",
    "VENDOR_RELEASED",
    "CANCELLED",
  ],
  VENDOR_RELEASED: ["VENDOR_NOTIFIED", "OPEN_POOL", "NO_VENDOR_AVAILABLE", "CANCELLED"],
  CONSULTATION: [
    "HOME_VISIT_REQUESTED",
    "INSPECTION",
    "QUOTE_PENDING",
    "IN_PROGRESS",
    "COMPLETED",
    "VENDOR_RELEASED",
    "CANCELLED",
  ],
  HOME_VISIT_REQUESTED: [
    "INSPECTION",
    "QUOTE_PENDING",
    "CONSULTATION",
    "VENDOR_RELEASED",
    "CANCELLED",
  ],
  INSPECTION: ["QUOTE_PENDING", "CONSULTATION", "VENDOR_RELEASED", "CANCELLED"],
  QUOTE_PENDING: ["NEGOTIATING", "QUOTE_APPROVED", "QUOTE_REJECTED", "CANCELLED"],
  NEGOTIATING: ["NEGOTIATING", "QUOTE_PENDING", "QUOTE_APPROVED", "QUOTE_REJECTED", "CANCELLED"],
  QUOTE_APPROVED: ["IN_PROGRESS", "COMPLETED", "VENDOR_RELEASED", "CANCELLED"],
  QUOTE_REJECTED: ["QUOTE_PENDING", "NEGOTIATING", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
  NO_VENDOR_AVAILABLE: ["VENDOR_NOTIFIED", "OPEN_POOL", "CANCELLED"],
};

export function canTransition(from: RequestStatus, to: RequestStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertValidTransition(from: RequestStatus, to: RequestStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid state transition from ${from} to ${to}`);
  }
}

export const STATUS_LABELS: Record<RequestStatus, string> = {
  DRAFT: "Draft",
  ANALYSING: "AI Analysing",
  PENDING_VENDOR: "Finding Nearby Pros",
  VENDOR_NOTIFIED: "Priority Allocation Active",
  OPEN_POOL: "Open to Eligible Pros",
  ACCEPTED: "Professional Assigned",
  VENDOR_RELEASED: "Released by Professional",
  CONSULTATION: "Video Consultation",
  HOME_VISIT_REQUESTED: "Home Visit Scheduled",
  INSPECTION: "On-Site Inspection",
  QUOTE_PENDING: "Quotation Submitted",
  NEGOTIATING: "Quote Negotiation",
  QUOTE_APPROVED: "Quotation Approved",
  QUOTE_REJECTED: "Quotation Rejected",
  IN_PROGRESS: "Work In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  NO_VENDOR_AVAILABLE: "No Eligible Vendors Online",
};
