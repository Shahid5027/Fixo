import { calculateDistanceKm } from "@/lib/bengaluru";
import { getCategoryName } from "@/lib/categories";
import { assertValidTransition } from "@/lib/state-machine";
import {
  FixoDatabase,
  ServiceCategoryId,
  ServiceRequest,
  VendorAllocation,
  VendorProfile,
} from "@/types/fixo";

export const PRIORITY_WINDOW_MS = 5000;

export interface EligibilityReason {
  vendorId: string;
  vendorName: string;
  shopName: string;
  eligible: boolean;
  distanceKm: number;
  reason: string;
}

export interface MatchingResult {
  eligibleAllocations: VendorAllocation[];
  auditTrail: EligibilityReason[];
}

export function countVendorActiveJobs(
  vendorId: string,
  requests: ServiceRequest[]
): number {
  return requests.filter(
    (r) =>
      r.acceptedVendorId === vendorId &&
      !["COMPLETED", "CANCELLED", "VENDOR_RELEASED"].includes(r.status)
  ).length;
}

/**
 * Hybrid Simultaneous Notification + 5-Second Priority Acceptance Engine:
 * 1. Excludes vendors who do not offer the category, are unapproved, suspended, offline, or at maxActiveJobs capacity.
 * 2. Calculates Haversine distance from customer location and sorts ascending.
 * 3. Notifies ALL eligible vendors simultaneously.
 * 4. Grants ONLY Rank #1 the initial 5-second priority acceptance window.
 */
export function buildHybridAllocations(params: {
  requestId: string;
  category: ServiceCategoryId;
  customerLat: number;
  customerLng: number;
  vendors: VendorProfile[];
  existingRequests: ServiceRequest[];
  nowMs: number;
  excludeVendorIds?: string[];
}): MatchingResult {
  const {
    requestId,
    category,
    customerLat,
    customerLng,
    vendors,
    existingRequests,
    nowMs,
    excludeVendorIds = [],
  } = params;

  const nowIso = new Date(nowMs).toISOString();
  const windowEndsIso = new Date(nowMs + PRIORITY_WINDOW_MS).toISOString();

  const auditTrail: EligibilityReason[] = [];
  const eligibleCandidates: Array<{ vendor: VendorProfile; distanceKm: number }> = [];

  for (const vendor of vendors) {
    const distanceKm = calculateDistanceKm(
      customerLat,
      customerLng,
      vendor.location.lat,
      vendor.location.lng
    );

    if (excludeVendorIds.includes(vendor.id)) {
      auditTrail.push({
        vendorId: vendor.id,
        vendorName: vendor.fullName,
        shopName: vendor.shopName,
        eligible: false,
        distanceKm,
        reason: "Excluded: vendor previously released this request",
      });
      continue;
    }

    if (!vendor.categories.includes(category)) {
      auditTrail.push({
        vendorId: vendor.id,
        vendorName: vendor.fullName,
        shopName: vendor.shopName,
        eligible: false,
        distanceKm,
        reason: `Excluded: does not provide ${getCategoryName(category)}`,
      });
      continue;
    }

    if (vendor.approvalStatus !== "APPROVED") {
      auditTrail.push({
        vendorId: vendor.id,
        vendorName: vendor.fullName,
        shopName: vendor.shopName,
        eligible: false,
        distanceKm,
        reason: `Excluded: approval status is ${vendor.approvalStatus}`,
      });
      continue;
    }

    if (vendor.isSuspended) {
      auditTrail.push({
        vendorId: vendor.id,
        vendorName: vendor.fullName,
        shopName: vendor.shopName,
        eligible: false,
        distanceKm,
        reason: "Excluded: account suspended",
      });
      continue;
    }

    if (!vendor.isOnline) {
      auditTrail.push({
        vendorId: vendor.id,
        vendorName: vendor.fullName,
        shopName: vendor.shopName,
        eligible: false,
        distanceKm,
        reason: "Excluded: vendor is offline",
      });
      continue;
    }

    const activeJobs = countVendorActiveJobs(vendor.id, existingRequests);
    if (activeJobs >= vendor.maxActiveJobs) {
      auditTrail.push({
        vendorId: vendor.id,
        vendorName: vendor.fullName,
        shopName: vendor.shopName,
        eligible: false,
        distanceKm,
        reason: `Excluded: at active capacity (${activeJobs}/${vendor.maxActiveJobs})`,
      });
      continue;
    }

    auditTrail.push({
      vendorId: vendor.id,
      vendorName: vendor.fullName,
      shopName: vendor.shopName,
      eligible: true,
      distanceKm,
      reason: `Eligible (${distanceKm} km away)`,
    });
    eligibleCandidates.push({ vendor, distanceKm });
  }

  eligibleCandidates.sort((a, b) => {
    if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    if (b.vendor.ratingAverage !== a.vendor.ratingAverage) {
      return b.vendor.ratingAverage - a.vendor.ratingAverage;
    }
    return b.vendor.completedJobsCount - a.vendor.completedJobsCount;
  });

  const eligibleAllocations: VendorAllocation[] = eligibleCandidates.map(
    ({ vendor, distanceKm }, index) => ({
      id: `alloc-${requestId}-${vendor.id}`,
      requestId,
      vendorId: vendor.id,
      vendorName: vendor.fullName,
      shopName: vendor.shopName,
      rank: index + 1,
      distanceKm,
      status: index === 0 ? "PRIORITY_ACTIVE" : "NOTIFIED",
      notifiedAt: nowIso,
      windowStartsAt: index === 0 ? nowIso : undefined,
      windowEndsAt: index === 0 ? windowEndsIso : undefined,
    })
  );

  return {
    eligibleAllocations,
    auditTrail: auditTrail.sort((a, b) => a.distanceKm - b.distanceKm),
  };
}

/**
 * Server-authoritative state advancement for 5-second priority windows.
 * Returns true if the request state changed.
 */
export function advanceRequestPriority(
  req: ServiceRequest,
  db: FixoDatabase,
  nowMs: number
): boolean {
  if (
    req.allocationMode !== "PRIORITY_WINDOW" ||
    req.acceptedVendorId ||
    req.status === "CANCELLED"
  ) {
    return false;
  }

  let changed = false;

  // Loop in case multiple 5s windows elapsed between ticks/requests
  while (req.allocationMode === "PRIORITY_WINDOW") {
    const activeAlloc = req.allocations.find(
      (a) => a.status === "PRIORITY_ACTIVE"
    );

    if (!activeAlloc) {
      // Promote next NOTIFIED vendor or transition to OPEN_POOL
      const nextNotified = req.allocations.find((a) => a.status === "NOTIFIED");
      if (nextNotified) {
        const startIso = new Date(nowMs).toISOString();
        const endIso = new Date(nowMs + PRIORITY_WINDOW_MS).toISOString();
        nextNotified.status = "PRIORITY_ACTIVE";
        nextNotified.windowStartsAt = startIso;
        nextNotified.windowEndsAt = endIso;
        req.currentPriorityRank = nextNotified.rank;
        req.currentPriorityVendorId = nextNotified.vendorId;
        req.updatedAt = startIso;
        changed = true;
      } else {
        transitionToOpenPoolOrNoVendor(req, db, nowMs);
        changed = true;
      }
      break;
    }

    const windowEndsMs = activeAlloc.windowEndsAt
      ? Date.parse(activeAlloc.windowEndsAt)
      : 0;

    if (nowMs < windowEndsMs) {
      break;
    }

    // Current 5-second window expired on server clock!
    const expiredAtMs = windowEndsMs || nowMs;
    const expiredAtIso = new Date(expiredAtMs).toISOString();
    activeAlloc.status = "PRIORITY_EXPIRED";
    activeAlloc.respondedAt = expiredAtIso;

    req.timeline.push({
      id: `log-${expiredAtMs}-${activeAlloc.rank}-exp`,
      requestId: req.id,
      actorRole: "system",
      actorName: "Priority Engine",
      eventType: "PRIORITY_EXPIRED",
      message: `5s priority window expired for ${activeAlloc.vendorName} (${activeAlloc.distanceKm} km).`,
      createdAt: expiredAtIso,
    });

    const nextNotified = req.allocations.find((a) => a.status === "NOTIFIED");
    if (nextNotified) {
      const nextStartMs = Math.min(nowMs, expiredAtMs);
      const nextStartIso = new Date(nextStartMs).toISOString();
      const nextEndIso = new Date(nextStartMs + PRIORITY_WINDOW_MS).toISOString();

      nextNotified.status = "PRIORITY_ACTIVE";
      nextNotified.windowStartsAt = nextStartIso;
      nextNotified.windowEndsAt = nextEndIso;
      req.currentPriorityRank = nextNotified.rank;
      req.currentPriorityVendorId = nextNotified.vendorId;
      req.updatedAt = nextStartIso;

      req.timeline.push({
        id: `log-${nextStartMs}-${nextNotified.rank}-prio`,
        requestId: req.id,
        actorRole: "system",
        actorName: "Priority Engine",
        eventType: "PRIORITY_MOVED",
        message: `5s acceptance priority moved to ${nextNotified.vendorName} (${nextNotified.distanceKm} km, Rank #${nextNotified.rank}).`,
        createdAt: nextStartIso,
      });

      changed = true;
      // Continue loop in case this next window also already elapsed
    } else {
      transitionToOpenPoolOrNoVendor(req, db, expiredAtMs);
      changed = true;
      break;
    }
  }

  return changed;
}

function transitionToOpenPoolOrNoVendor(
  req: ServiceRequest,
  db: FixoDatabase,
  atMs: number
): void {
  const atIso = new Date(atMs).toISOString();
  const remainingCount = req.allocations.filter(
    (a) => a.status === "PRIORITY_EXPIRED" || a.status === "NOTIFIED"
  ).length;

  if (remainingCount > 0) {
    assertValidTransition(req.status, "OPEN_POOL");
    req.status = "OPEN_POOL";
    req.allocationMode = "OPEN_POOL";
    req.currentPriorityRank = null;
    req.currentPriorityVendorId = null;
    req.updatedAt = atIso;

    req.timeline.push({
      id: `log-${atMs}-openpool`,
      requestId: req.id,
      actorRole: "system",
      actorName: "Priority Engine",
      eventType: "OPEN_POOL",
      message: `All 5s priority windows elapsed. Request remains open to all ${remainingCount} remaining eligible vendor(s) on first-come acceptance.`,
      createdAt: atIso,
    });

    db.activityLogs.unshift({
      id: `act-${atMs}-openpool`,
      requestId: req.id,
      actorRole: "system",
      actorName: "Priority Engine",
      eventType: "OPEN_POOL",
      message: `"${req.title}" entered Open Pool after priority windows elapsed`,
      createdAt: atIso,
    });
  } else {
    assertValidTransition(req.status, "NO_VENDOR_AVAILABLE");
    req.status = "NO_VENDOR_AVAILABLE";
    req.allocationMode = "NO_ELIGIBLE_VENDORS";
    req.currentPriorityRank = null;
    req.currentPriorityVendorId = null;
    req.updatedAt = atIso;

    req.timeline.push({
      id: `log-${atMs}-novend`,
      requestId: req.id,
      actorRole: "system",
      actorName: "Priority Engine",
      eventType: "NO_VENDOR_AVAILABLE",
      message: "All eligible vendors declined this request. Request stays open for retry or cancellation.",
      createdAt: atIso,
    });
  }
}
