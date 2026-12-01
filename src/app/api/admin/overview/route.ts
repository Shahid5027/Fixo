import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { toPublicUser } from "@/lib/auth";
import { SERVICE_CATEGORIES } from "@/lib/categories";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth(["admin"]);
  if (!auth.ok) return auth.response;

  const { db } = auth.ctx;
  const customers = db.users
    .filter((u) => u.role === "customer")
    .map((u) => ({
      ...toPublicUser(u),
      profile: db.customerProfiles.find((c) => c.userId === u.id) ?? null,
    }));

  const categoryCounts = SERVICE_CATEGORIES.map((cat) => ({
    categoryId: cat.id,
    name: cat.name,
    count: db.requests.filter((r) => r.category === cat.id).length,
  })).filter((c) => c.count > 0);

  const rejectedAllocationsCount = db.requests.reduce(
    (sum, r) =>
      sum +
      r.allocations.filter(
        (a) => a.status === "REJECTED" || a.status === "PRIORITY_EXPIRED"
      ).length,
    0
  );

  const metrics = {
    totalRegisteredVendors: db.vendorProfiles.length,
    approvedVendors: db.vendorProfiles.filter((v) => v.approvalStatus === "APPROVED" && !v.isSuspended).length,
    pendingVendorApprovals: db.vendorProfiles.filter((v) => v.approvalStatus === "PENDING").length,
    onlineVendors: db.vendorProfiles.filter((v) => v.isOnline && v.approvalStatus === "APPROVED" && !v.isSuspended).length,
    registeredCustomers: customers.length,
    totalServiceRequests: db.requests.length,
    activeRequests: db.requests.filter(
      (r) => !["COMPLETED", "CANCELLED"].includes(r.status)
    ).length,
    completedJobs: db.requests.filter((r) => r.status === "COMPLETED").length,
    cancelledRequests: db.requests.filter((r) => r.status === "CANCELLED").length,
    rejectedAttempts: rejectedAllocationsCount,
    noVendorAvailableCount: db.requests.filter((r) => r.status === "NO_VENDOR_AVAILABLE").length,
  };

  return NextResponse.json({
    metrics,
    categoryDistribution: categoryCounts,
    vendors: db.vendorProfiles,
    customers,
    requests: db.requests,
    activityLogs: db.activityLogs.slice(0, 60),
    version: db.version,
    lastUpdatedAt: db.lastUpdatedAt,
  });
}
