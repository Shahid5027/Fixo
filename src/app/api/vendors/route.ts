import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSessionPayload();
  const db = await getDb();

  const vendors = db.vendorProfiles
    .filter((v) =>
      session?.role === "admin"
        ? true
        : v.approvalStatus === "APPROVED" && !v.isSuspended
    )
    .map((v) => ({
      id: v.id,
      fullName: v.fullName,
      shopName: v.shopName,
      shopPhotoUrl: v.shopPhotoUrl,
      categories: v.categories,
      yearsExperience: v.yearsExperience,
      location: v.location,
      isOnline: v.isOnline,
      isSuspended: v.isSuspended,
      maxActiveJobs: v.maxActiveJobs,
      approvalStatus: v.approvalStatus,
      identityVerificationStatus: v.identityVerificationStatus,
      ratingAverage: v.ratingAverage,
      ratingCount: v.ratingCount,
      completedJobsCount: v.completedJobsCount,
    }));

  return NextResponse.json({ vendors });
}
