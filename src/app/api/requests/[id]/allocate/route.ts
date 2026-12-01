import { NextResponse } from "next/server";
import { z } from "zod";
import { formatTimeShort, requireAuth } from "@/lib/api-helpers";
import {
  advanceRequestPriority,
  countVendorActiveJobs,
  PRIORITY_WINDOW_MS,
} from "@/lib/matching-engine";
import { assertValidTransition } from "@/lib/state-machine";
import { mutateDb, withRequestLock } from "@/lib/store";

const AllocateActionSchema = z.object({
  action: z.enum(["accept", "reject", "release"]),
  reason: z.string().max(240).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["vendor"]);
  if (!auth.ok) return auth.response;

  const vendorProfile = auth.ctx.vendorProfile;
  if (!vendorProfile) {
    return NextResponse.json({ error: "Vendor profile not found" }, { status: 403 });
  }

  const { id } = await context.params;

  try {
    const body = await request.json();
    const parsed = AllocateActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid allocation action" }, { status: 400 });
    }

    const result = await withRequestLock(id, async () =>
      mutateDb(
        "ALLOCATION_UPDATED",
        (db) => {
          const req = db.requests.find((r) => r.id === id);
          if (!req) {
            return { error: "Service request not found", status: 404 as const };
          }

          const nowMs = Date.now();
          const nowIso = new Date(nowMs).toISOString();
          const timeLabel = formatTimeShort(nowIso);

          // Always synchronize server-authoritative 5-second priority state before validating
          advanceRequestPriority(req, db, nowMs);

          if (req.status === "CANCELLED") {
            return {
              error: "This service request has been cancelled and cannot be modified",
              status: 409 as const,
            };
          }

          // Vendor releasing an already accepted job
          if (parsed.data.action === "release") {
            if (req.acceptedVendorId !== vendorProfile.id) {
              return {
                error: "Only the currently assigned vendor can release this job",
                status: 403 as const,
              };
            }
            if (["IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(req.status)) {
              return {
                error: `Cannot release job once status is ${req.status}`,
                status: 409 as const,
              };
            }

            const reason = parsed.data.reason?.trim() || "Vendor became unavailable";
            assertValidTransition(req.status, "VENDOR_RELEASED");
            req.status = "VENDOR_RELEASED";
            req.acceptedVendorId = null;
            req.allocationMode = "OPEN_POOL";
            req.currentPriorityVendorId = null;
            req.currentPriorityRank = null;
            req.lastVendorRelease = {
              vendorId: vendorProfile.id,
              vendorName: vendorProfile.fullName,
              reason,
              releasedAt: nowIso,
            };

            const alloc = req.allocations.find((a) => a.vendorId === vendorProfile.id);
            if (alloc) {
              alloc.status = "RELEASED";
              alloc.respondedAt = nowIso;
              alloc.rejectionReason = reason;
            }

            req.updatedAt = nowIso;
            req.timeline.push({
              id: `log-${nowMs}-rel`,
              requestId: req.id,
              actorRole: "vendor",
              actorName: vendorProfile.fullName,
              eventType: "VENDOR_RELEASED",
              message: `${timeLabel} — ${vendorProfile.fullName} released the request (${reason}). Customer may re-allocate or cancel.`,
              createdAt: nowIso,
            });

            db.notifications.unshift({
              id: `notif-${nowMs}-${req.customerId}`,
              userId: req.customerId,
              title: "Professional Released Request",
              message: `${vendorProfile.fullName} released "${req.title}". Open tracking to re-allocate or cancel.`,
              requestId: req.id,
              read: false,
              createdAt: nowIso,
            });

            return { request: req };
          }

          // ACCEPT or REJECT incoming request
          if (req.acceptedVendorId) {
            return {
              error: "This request has already been assigned to another professional",
              status: 409 as const,
            };
          }

          if (req.status !== "VENDOR_NOTIFIED" && req.status !== "OPEN_POOL") {
            return {
              error: `Request is ${req.status} and is no longer open for allocation`,
              status: 409 as const,
            };
          }

          const myAlloc = req.allocations.find(
            (a) => a.vendorId === vendorProfile.id
          );
          if (!myAlloc) {
            return {
              error: "You are not an eligible notified vendor for this request",
              status: 403 as const,
            };
          }

          if (myAlloc.status === "REJECTED" || myAlloc.status === "RELEASED") {
            return {
              error: "You already declined or released this request",
              status: 409 as const,
            };
          }

          if (parsed.data.action === "accept") {
            const liveVendor = db.vendorProfiles.find((v) => v.id === vendorProfile.id);
            if (!liveVendor || !liveVendor.isOnline || liveVendor.isSuspended || liveVendor.approvalStatus !== "APPROVED") {
              return {
                error: "Your vendor account must be online, approved, and active to accept jobs",
                status: 403 as const,
              };
            }

            const activeCount = countVendorActiveJobs(vendorProfile.id, db.requests);
            if (activeCount >= liveVendor.maxActiveJobs) {
              return {
                error: `Active job capacity reached (${activeCount}/${liveVendor.maxActiveJobs}). Complete or release an active job first.`,
                status: 409 as const,
              };
            }

            // Server-enforced priority check
            if (req.allocationMode === "PRIORITY_WINDOW") {
              if (
                myAlloc.status !== "PRIORITY_ACTIVE" ||
                req.currentPriorityVendorId !== vendorProfile.id
              ) {
                return {
                  error:
                    "Priority acceptance currently belongs to a closer professional. Please wait for your 5-second window.",
                  status: 409 as const,
                };
              }
            }

            // Atomic assignment
            assertValidTransition(req.status, "ACCEPTED");
            myAlloc.status = "ACCEPTED";
            myAlloc.respondedAt = nowIso;

            req.status = "ACCEPTED";
            req.allocationMode = "ASSIGNED";
            req.acceptedVendorId = vendorProfile.id;
            req.currentPriorityVendorId = null;
            req.currentPriorityRank = null;
            req.updatedAt = nowIso;

            const msg = `${timeLabel} — ${myAlloc.vendorName} (${myAlloc.distanceKm} km away) accepted the request.`;
            req.timeline.push({
              id: `log-${nowMs}-acc`,
              requestId: req.id,
              actorRole: "vendor",
              actorName: myAlloc.vendorName,
              eventType: "ACCEPTED",
              message: msg,
              createdAt: nowIso,
            });

            db.notifications.unshift({
              id: `notif-${nowMs}-${req.customerId}`,
              userId: req.customerId,
              title: "Professional Assigned",
              message: `${myAlloc.vendorName} (${myAlloc.shopName}) accepted "${req.title}".`,
              requestId: req.id,
              read: false,
              createdAt: nowIso,
            });

            db.activityLogs.unshift({
              id: `act-${nowMs}`,
              requestId: req.id,
              actorRole: "vendor",
              actorName: myAlloc.vendorName,
              eventType: "VENDOR_ACCEPTED",
              message: `${myAlloc.vendorName} accepted "${req.title}"`,
              createdAt: nowIso,
            });

            return { request: req };
          }

          // REJECT
          const hadPriority = myAlloc.status === "PRIORITY_ACTIVE";
          myAlloc.status = "REJECTED";
          myAlloc.respondedAt = nowIso;
          myAlloc.rejectionReason = parsed.data.reason?.trim() || "Declined by vendor";

          req.timeline.push({
            id: `log-${nowMs}-rej`,
            requestId: req.id,
            actorRole: "vendor",
            actorName: myAlloc.vendorName,
            eventType: "REJECTED",
            message: `${timeLabel} — ${myAlloc.vendorName} rejected the request (${myAlloc.rejectionReason}).`,
            createdAt: nowIso,
          });

          if (hadPriority && req.allocationMode === "PRIORITY_WINDOW") {
            const nextNotified = req.allocations.find((a) => a.status === "NOTIFIED");
            if (nextNotified) {
              const nextEndIso = new Date(nowMs + PRIORITY_WINDOW_MS).toISOString();
              nextNotified.status = "PRIORITY_ACTIVE";
              nextNotified.windowStartsAt = nowIso;
              nextNotified.windowEndsAt = nextEndIso;
              req.currentPriorityRank = nextNotified.rank;
              req.currentPriorityVendorId = nextNotified.vendorId;
              req.timeline.push({
                id: `log-${nowMs}-next`,
                requestId: req.id,
                actorRole: "system",
                actorName: "Priority Engine",
                eventType: "PRIORITY_MOVED",
                message: `${timeLabel} — 5s priority moved immediately to ${nextNotified.vendorName} (${nextNotified.distanceKm} km, Rank #${nextNotified.rank}).`,
                createdAt: nowIso,
              });
            } else {
              // No NOTIFIED vendors left — check if any PRIORITY_EXPIRED remain for OPEN_POOL
              const remainingOpen = req.allocations.some(
                (a) => a.status === "PRIORITY_EXPIRED"
              );
              if (remainingOpen) {
                assertValidTransition(req.status, "OPEN_POOL");
                req.status = "OPEN_POOL";
                req.allocationMode = "OPEN_POOL";
                req.currentPriorityRank = null;
                req.currentPriorityVendorId = null;
              } else {
                assertValidTransition(req.status, "NO_VENDOR_AVAILABLE");
                req.status = "NO_VENDOR_AVAILABLE";
                req.allocationMode = "NO_ELIGIBLE_VENDORS";
                req.currentPriorityRank = null;
                req.currentPriorityVendorId = null;
              }
            }
          } else if (req.allocationMode === "OPEN_POOL") {
            const anyRemaining = req.allocations.some(
              (a) => a.status === "PRIORITY_EXPIRED" || a.status === "NOTIFIED"
            );
            if (!anyRemaining) {
              assertValidTransition(req.status, "NO_VENDOR_AVAILABLE");
              req.status = "NO_VENDOR_AVAILABLE";
              req.allocationMode = "NO_ELIGIBLE_VENDORS";
            }
          }

          req.updatedAt = nowIso;
          return { request: req };
        },
        id
      )
    );

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update allocation";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
