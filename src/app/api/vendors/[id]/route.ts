import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/api-helpers";
import { SERVICE_CATEGORIES } from "@/lib/categories";
import { mutateDb } from "@/lib/store";
import { ServiceCategoryId } from "@/types/fixo";

const ValidCategories = SERVICE_CATEGORIES.map((c) => c.id) as [
  ServiceCategoryId,
  ...ServiceCategoryId[],
];

const PatchVendorSchema = z.object({
  isOnline: z.boolean().optional(),
  maxActiveJobs: z.number().int().min(1).max(10).optional(),
  shopName: z.string().min(2).max(100).optional(),
  categories: z.array(z.enum(ValidCategories)).min(1).optional(),
  location: z
    .object({
      areaName: z.string().min(2).max(100),
      address: z.string().min(4).max(240),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .optional(),
  approvalStatus: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  isSuspended: z.boolean().optional(),
  identityVerificationStatus: z
    .enum(["UNVERIFIED", "SUBMITTED", "VERIFIED"])
    .optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["vendor", "admin"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const body = await request.json();
    const parsed = PatchVendorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid vendor update payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const isAdmin = auth.ctx.user.role === "admin";
    const isSelfVendor =
      auth.ctx.user.role === "vendor" && auth.ctx.vendorProfile?.id === id;

    if (!isAdmin && !isSelfVendor) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    if (
      (data.approvalStatus ||
        typeof data.isSuspended === "boolean" ||
        data.identityVerificationStatus) &&
      !isAdmin
    ) {
      return NextResponse.json(
        { error: "Only Admin can modify vendor approval, suspension, or verification" },
        { status: 403 }
      );
    }

    const outcome = await mutateDb("VENDOR_UPDATED", (db) => {
      const vendor = db.vendorProfiles.find((v) => v.id === id);
      if (!vendor) return { error: "Vendor not found", status: 404 as const };

      const now = new Date().toISOString();

      if (typeof data.isOnline === "boolean") {
        vendor.isOnline = data.isOnline;
      }
      if (typeof data.maxActiveJobs === "number") {
        vendor.maxActiveJobs = data.maxActiveJobs;
      }
      if (data.shopName) {
        vendor.shopName = data.shopName.trim();
      }
      if (data.categories) {
        vendor.categories = data.categories;
      }
      if (data.location) {
        vendor.location = {
          areaName: data.location.areaName.trim(),
          address: data.location.address.trim(),
          lat: data.location.lat,
          lng: data.location.lng,
          updatedAt: now,
        };
      }

      if (data.approvalStatus && isAdmin) {
        vendor.approvalStatus = data.approvalStatus;
        if (
          data.approvalStatus === "APPROVED" &&
          vendor.identityVerificationStatus !== "VERIFIED"
        ) {
          vendor.identityVerificationStatus = "VERIFIED";
        }
        db.activityLogs.unshift({
          id: `act-${Date.now()}`,
          actorRole: "admin",
          actorName: auth.ctx.user.name,
          eventType: "VENDOR_APPROVAL",
          message: `Admin marked ${vendor.fullName} (${vendor.shopName}) as ${data.approvalStatus}`,
          createdAt: now,
        });
      }

      if (typeof data.isSuspended === "boolean" && isAdmin) {
        vendor.isSuspended = data.isSuspended;
      }

      if (data.identityVerificationStatus && isAdmin) {
        vendor.identityVerificationStatus = data.identityVerificationStatus;
      }

      return { vendor };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    return NextResponse.json(outcome);
  } catch {
    return NextResponse.json({ error: "Failed to update vendor" }, { status: 400 });
  }
}
