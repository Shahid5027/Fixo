import { NextResponse } from "next/server";
import { z } from "zod";
import { MediaPayloadSchema } from "@/lib/validation";
import { formatTimeShort, requireAuth } from "@/lib/api-helpers";
import { SERVICE_CATEGORIES, getCategoryName } from "@/lib/categories";
import { buildHybridAllocations } from "@/lib/matching-engine";
import { assertValidTransition } from "@/lib/state-machine";
import { mutateDb, sanitizeRequestForRole } from "@/lib/store";
import { AIDiagnosis, ServiceCategoryId, ServiceRequest } from "@/types/fixo";

export const dynamic = "force-dynamic";

const ValidCategories = SERVICE_CATEGORIES.map((c) => c.id) as [
  ServiceCategoryId,
  ...ServiceCategoryId[],
];

const CreateRequestSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().min(4).max(1500),
  selectedCategory: z.enum(ValidCategories),
  aiDetectedCategory: z.enum(ValidCategories),
  media: z.array(MediaPayloadSchema).max(5).default([]),
  location: z.object({
    areaName: z.string().min(2).max(100),
    address: z.string().min(4).max(240),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    source: z.enum(["GPS", "MAP_PIN", "MANUAL"]).default("MAP_PIN"),
  }),
  diagnosis: z.custom<AIDiagnosis>(),
});

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const { db, user, vendorProfile } = auth.ctx;
  const visibleRequests = db.requests
    .map((req) => sanitizeRequestForRole(req, user.role, user.id, vendorProfile))
    .filter((r): r is ServiceRequest => r !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return NextResponse.json({
    requests: visibleRequests,
    serverNowMs: Date.now(),
    version: db.version,
    lastUpdatedAt: db.lastUpdatedAt,
  });
}

export async function POST(request: Request) {
  const auth = await requireAuth(["customer"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = CreateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const requestId = `req-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;

    const created = await mutateDb(
      "REQUEST_CREATED",
      (db) => {
        const matching = buildHybridAllocations({
          requestId,
          category: data.selectedCategory,
          customerLat: data.location.lat,
          customerLng: data.location.lng,
          vendors: db.vendorProfiles,
          existingRequests: db.requests,
          nowMs,
        });

        const firstVendor = matching.eligibleAllocations[0] ?? null;

        let status: ServiceRequest["status"] = "DRAFT";
        assertValidTransition(status, "ANALYSING");
        status = "ANALYSING";
        assertValidTransition(status, "PENDING_VENDOR");
        status = "PENDING_VENDOR";

        const targetStatus: ServiceRequest["status"] = firstVendor
          ? "VENDOR_NOTIFIED"
          : "NO_VENDOR_AVAILABLE";
        assertValidTransition(status, targetStatus);
        status = targetStatus;

        const timeLabel = formatTimeShort(now);
        const categoryLabel = getCategoryName(data.selectedCategory);

        const timeline: ServiceRequest["timeline"] = [
          {
            id: `log-${nowMs}-1`,
            requestId,
            actorRole: "customer",
            actorName: auth.ctx.user.name,
            eventType: "REQUEST_CREATED",
            message: `${timeLabel} — Request submitted for ${categoryLabel} in ${data.location.areaName}.`,
            createdAt: now,
          },
          {
            id: `log-${nowMs}-2`,
            requestId,
            actorRole: "system",
            actorName: "Priority Engine",
            eventType: firstVendor ? "VENDORS_NOTIFIED" : "NO_VENDOR_AVAILABLE",
            message: firstVendor
              ? `${timeLabel} — Notified ${matching.eligibleAllocations.length} eligible professional(s) simultaneously. 5s priority acceptance given to ${firstVendor.vendorName} (${firstVendor.distanceKm} km away).`
              : `${timeLabel} — No online approved ${categoryLabel} professionals with open capacity found.`,
            createdAt: now,
          },
        ];

        const newReq: ServiceRequest = {
          id: requestId,
          customerId: auth.ctx.user.id,
          customerName: auth.ctx.user.name,
          customerPhone: auth.ctx.user.phone,
          title: data.title.trim(),
          description: data.description.trim(),
          category: data.selectedCategory,
          aiDetectedCategory: data.aiDetectedCategory,
          categoryCorrectedByCustomer: data.selectedCategory !== data.aiDetectedCategory,
          media: data.media,
          location: data.location,
          status,
          allocationMode: firstVendor ? "PRIORITY_WINDOW" : "NO_ELIGIBLE_VENDORS",
          priorityDurationMs: 5000,
          currentPriorityRank: firstVendor ? 1 : null,
          diagnosis: {
            ...data.diagnosis,
            id: `diag-${requestId}`,
            requestId,
          },
          allocations: matching.eligibleAllocations,
          currentPriorityVendorId: firstVendor ? firstVendor.vendorId : null,
          acceptedVendorId: null,
          consultation: null,
          homeVisitRequested: false,
          quote: null,
          review: null,
          cancellation: null,
          lastVendorRelease: null,
          timeline,
          createdAt: now,
          updatedAt: now,
        };

        db.requests.unshift(newReq);

        // Simultaneously notify ALL eligible vendors
        for (const alloc of matching.eligibleAllocations) {
          const vp = db.vendorProfiles.find((v) => v.id === alloc.vendorId);
          if (!vp) continue;
          db.notifications.unshift({
            id: `notif-${nowMs}-${vp.userId}`,
            userId: vp.userId,
            title:
              alloc.rank === 1
                ? "Priority Request (5s Window)"
                : `New ${categoryLabel} Request (Rank #${alloc.rank})`,
            message: `${newReq.title} · ${alloc.distanceKm} km away in ${data.location.areaName}`,
            requestId,
            read: false,
            createdAt: now,
          });
        }

        db.activityLogs.unshift({
          id: `act-${nowMs}`,
          requestId,
          actorRole: "customer",
          actorName: auth.ctx.user.name,
          eventType: "REQUEST_CREATED",
          message: `${categoryLabel} request created in ${data.location.areaName} (${matching.eligibleAllocations.length} eligible vendors notified)`,
          createdAt: now,
        });

        return { request: newReq, auditTrail: matching.auditTrail };
      },
      requestId
    );

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
