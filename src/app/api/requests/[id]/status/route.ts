import { NextResponse } from "next/server";
import { z } from "zod";
import { formatTimeShort, requireAuth } from "@/lib/api-helpers";
import { buildHybridAllocations } from "@/lib/matching-engine";
import { assertValidTransition } from "@/lib/state-machine";
import { mutateDb, withRequestLock } from "@/lib/store";

const StatusActionSchema = z.object({
  action: z.enum([
    "request_home_visit",
    "start_inspection",
    "start_repair",
    "complete_job",
    "reallocate",
  ]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["customer", "vendor", "admin"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const body = await request.json();
    const parsed = StatusActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid status action" }, { status: 400 });
    }

    const action = parsed.data.action;

    const outcome = await withRequestLock(id, async () =>
      mutateDb(
        "STATUS_UPDATED",
        (db) => {
          const req = db.requests.find((r) => r.id === id);
          if (!req) return { error: "Request not found", status: 404 as const };

          const isCustomer =
            auth.ctx.user.role === "customer" && req.customerId === auth.ctx.user.id;
          const isVendor =
            auth.ctx.user.role === "vendor" &&
            auth.ctx.vendorProfile?.id === req.acceptedVendorId;
          const isAdmin = auth.ctx.user.role === "admin";

          if (!isCustomer && !isVendor && !isAdmin) {
            return { error: "Not authorized for this request", status: 403 as const };
          }

          const nowMs = Date.now();
          const now = new Date(nowMs).toISOString();
          const timeLabel = formatTimeShort(now);

          if (action === "request_home_visit") {
            if (!isCustomer) return { error: "Customer only", status: 403 as const };
            assertValidTransition(req.status, "HOME_VISIT_REQUESTED");
            req.status = "HOME_VISIT_REQUESTED";
            req.homeVisitRequested = true;
            req.timeline.push({
              id: `log-${nowMs}`,
              requestId: req.id,
              actorRole: "customer",
              actorName: auth.ctx.user.name,
              eventType: "HOME_VISIT_REQUESTED",
              message: `${timeLabel} — Customer requested on-site home visit.`,
              createdAt: now,
            });
          } else if (action === "start_inspection") {
            if (!isVendor) return { error: "Vendor only", status: 403 as const };
            assertValidTransition(req.status, "INSPECTION");
            req.status = "INSPECTION";
            req.timeline.push({
              id: `log-${nowMs}`,
              requestId: req.id,
              actorRole: "vendor",
              actorName: auth.ctx.vendorProfile!.fullName,
              eventType: "INSPECTION",
              message: `${timeLabel} — Vendor arrived for physical inspection.`,
              createdAt: now,
            });
          } else if (action === "start_repair") {
            if (!isVendor) return { error: "Vendor only", status: 403 as const };
            if (req.quote && req.quote.status !== "APPROVED") {
              return {
                error: "Customer approval on the repair quotation is mandatory before starting work.",
                status: 409 as const,
              };
            }
            assertValidTransition(req.status, "IN_PROGRESS");
            req.status = "IN_PROGRESS";
            req.timeline.push({
              id: `log-${nowMs}`,
              requestId: req.id,
              actorRole: "vendor",
              actorName: auth.ctx.vendorProfile!.fullName,
              eventType: "IN_PROGRESS",
              message: `${timeLabel} — Repair work started.`,
              createdAt: now,
            });
          } else if (action === "complete_job") {
            if (!isVendor) return { error: "Vendor only", status: 403 as const };
            if (req.status === "QUOTE_PENDING" || req.status === "NEGOTIATING") {
              return {
                error: "Cannot complete job while quotation/negotiation awaits approval.",
                status: 409 as const,
              };
            }
            assertValidTransition(req.status, "COMPLETED");
            req.status = "COMPLETED";
            if (auth.ctx.vendorProfile) {
              const vp = db.vendorProfiles.find(
                (v) => v.id === auth.ctx.vendorProfile!.id
              );
              if (vp) vp.completedJobsCount += 1;
            }
            req.timeline.push({
              id: `log-${nowMs}`,
              requestId: req.id,
              actorRole: "vendor",
              actorName: auth.ctx.vendorProfile!.fullName,
              eventType: "COMPLETED",
              message: `${timeLabel} — Job marked completed by ${auth.ctx.vendorProfile!.fullName}.`,
              createdAt: now,
            });
            db.activityLogs.unshift({
              id: `act-${nowMs}`,
              requestId: req.id,
              actorRole: "vendor",
              actorName: auth.ctx.vendorProfile!.fullName,
              eventType: "JOB_COMPLETED",
              message: `${auth.ctx.vendorProfile!.fullName} completed "${req.title}"`,
              createdAt: now,
            });
          } else if (action === "reallocate") {
            if (!isCustomer && !isAdmin) {
              return {
                error: "Only customer or admin can trigger re-allocation",
                status: 403 as const,
              };
            }
            if (
              req.status !== "NO_VENDOR_AVAILABLE" &&
              req.status !== "VENDOR_RELEASED"
            ) {
              return {
                error: "Re-allocation only applies after release or when no vendor was available",
                status: 409 as const,
              };
            }
            const excludeIds = req.lastVendorRelease
              ? [req.lastVendorRelease.vendorId]
              : [];
            const matching = buildHybridAllocations({
              requestId: req.id,
              category: req.category,
              customerLat: req.location.lat,
              customerLng: req.location.lng,
              vendors: db.vendorProfiles,
              existingRequests: db.requests,
              nowMs,
              excludeVendorIds: excludeIds,
            });
            const first = matching.eligibleAllocations[0] ?? null;
            if (!first) {
              return {
                error: "No other eligible online vendors currently available",
                status: 409 as const,
              };
            }
            assertValidTransition(req.status, "VENDOR_NOTIFIED");
            req.allocations = matching.eligibleAllocations;
            req.status = "VENDOR_NOTIFIED";
            req.allocationMode = "PRIORITY_WINDOW";
            req.currentPriorityRank = 1;
            req.currentPriorityVendorId = first.vendorId;
            req.timeline.push({
              id: `log-${nowMs}`,
              requestId: req.id,
              actorRole: "system",
              actorName: "Priority Engine",
              eventType: "REALLOCATED",
              message: `${timeLabel} — Re-allocated: notified ${matching.eligibleAllocations.length} vendor(s); 5s priority to ${first.vendorName} (${first.distanceKm} km).`,
              createdAt: now,
            });
          }

          req.updatedAt = now;
          return { request: req };
        },
        id
      )
    );

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    return NextResponse.json(outcome);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update status";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
