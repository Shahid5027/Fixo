import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../auth";
import {
  advanceRequestPriority,
  buildHybridAllocations,
  PRIORITY_WINDOW_MS,
} from "../matching-engine";
import { assertValidTransition, canTransition } from "../state-machine";
import { runProblemDiagnosis } from "../ai-diagnosis";
import { FixoDatabase, ServiceRequest, VendorProfile } from "@/types/fixo";

function makeVendor(
  id: string,
  name: string,
  lat: number,
  lng: number,
  categories: VendorProfile["categories"]
): VendorProfile {
  return {
    id,
    userId: `user-${id}`,
    fullName: name,
    phone: "+91 90000 00000",
    shopName: `${name} Shop`,
    shopPhotoUrl: "",
    categories,
    yearsExperience: 5,
    location: {
      areaName: "Koramangala",
      address: "Test Street",
      lat,
      lng,
      updatedAt: new Date().toISOString(),
    },
    isOnline: true,
    isSuspended: false,
    maxActiveJobs: 3,
    approvalStatus: "APPROVED",
    identityVerificationStatus: "VERIFIED",
    ratingAverage: 4.8,
    ratingCount: 10,
    completedJobsCount: 12,
    createdAt: new Date().toISOString(),
  };
}

async function runTests() {
  // 1. Password hashing verification
  const hash = hashPassword("StrongPass123!");
  assert.equal(verifyPassword("StrongPass123!", hash), true);
  assert.equal(verifyPassword("WrongPass", hash), false);

  // 2. Hybrid simultaneous notification + 5-second priority window matching
  const custLat = 12.9352;
  const custLng = 77.6245;

  const vendors: VendorProfile[] = [
    makeVendor("v-plumber", "Plumber Closer", 12.9442, custLng, ["plumbing"]), // ~1 km
    makeVendor("v-elec-1", "Electrician 1", 12.9532, custLng, ["electrical-services"]), // ~2 km
    makeVendor("v-elec-2", "Electrician 2", 12.9712, custLng, ["electrical-services"]), // ~4 km
    {
      ...makeVendor("v-elec-pending", "Pending Elec", 12.94, custLng, ["electrical-services"]),
      approvalStatus: "PENDING",
    },
  ];

  const t0 = Date.now();
  const match = buildHybridAllocations({
    requestId: "req-1",
    category: "electrical-services",
    customerLat: custLat,
    customerLng: custLng,
    vendors,
    existingRequests: [],
    nowMs: t0,
  });

  assert.equal(match.eligibleAllocations.length, 2, "Only 2 approved online electricians match");
  assert.equal(match.eligibleAllocations[0].vendorId, "v-elec-1");
  assert.equal(match.eligibleAllocations[0].status, "PRIORITY_ACTIVE");
  assert.equal(match.eligibleAllocations[1].vendorId, "v-elec-2");
  assert.equal(match.eligibleAllocations[1].status, "NOTIFIED", "Second vendor notified simultaneously");

  const plumberAudit = match.auditTrail.find((a) => a.vendorId === "v-plumber");
  assert.ok(plumberAudit && !plumberAudit.eligible, "Plumber excluded for electrical request");

  // 3. Test 5-second server-side priority advancement -> Rank 2 -> OPEN_POOL
  const db: FixoDatabase = {
    version: 1,
    lastUpdatedAt: new Date(t0).toISOString(),
    users: [],
    customerProfiles: [],
    vendorProfiles: vendors,
    requests: [],
    notifications: [],
    activityLogs: [],
  };

  const req: ServiceRequest = {
    id: "req-1",
    customerId: "c1",
    customerName: "Cust",
    customerPhone: "999",
    title: "Fan fault",
    description: "Slow fan",
    category: "electrical-services",
    aiDetectedCategory: "electrical-services",
    categoryCorrectedByCustomer: false,
    media: [],
    location: {
      areaName: "Koramangala",
      address: "Addr",
      lat: custLat,
      lng: custLng,
      source: "GPS",
    },
    status: "VENDOR_NOTIFIED",
    allocationMode: "PRIORITY_WINDOW",
    priorityDurationMs: PRIORITY_WINDOW_MS,
    currentPriorityRank: 1,
    diagnosis: null,
    allocations: match.eligibleAllocations,
    currentPriorityVendorId: "v-elec-1",
    acceptedVendorId: null,
    consultation: null,
    homeVisitRequested: false,
    quote: null,
    review: null,
    cancellation: null,
    lastVendorRelease: null,
    timeline: [],
    createdAt: new Date(t0).toISOString(),
    updatedAt: new Date(t0).toISOString(),
  };

  // Before 5s: no change
  assert.equal(advanceRequestPriority(req, db, t0 + 3000), false);
  assert.equal(req.currentPriorityVendorId, "v-elec-1");

  // At 5.1s: moves to v-elec-2
  assert.equal(advanceRequestPriority(req, db, t0 + 5100), true);
  assert.equal(req.currentPriorityVendorId, "v-elec-2");
  assert.equal(req.allocations[0].status, "PRIORITY_EXPIRED");
  assert.equal(req.allocations[1].status, "PRIORITY_ACTIVE");

  // At 10.2s: moves to OPEN_POOL (not discarded!)
  assert.equal(advanceRequestPriority(req, db, t0 + 10200), true);
  assert.equal(req.status, "OPEN_POOL");
  assert.equal(req.allocationMode, "OPEN_POOL");

  // 4. State machine checks
  assert.equal(canTransition("DRAFT", "COMPLETED"), false);
  assert.equal(canTransition("QUOTE_PENDING", "NEGOTIATING"), true);
  assert.throws(() => assertValidTransition("CANCELLED", "ACCEPTED"));

  // 5. Rule engine fallback check
  const diag = await runProblemDiagnosis({
    requestId: "d1",
    description: "Bathroom tap is leaking water continuously",
    media: [],
  });
  assert.equal(diag.detectedCategory, "plumbing");

  console.log("All Fixo Phase 1-13 engine tests passed!");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
