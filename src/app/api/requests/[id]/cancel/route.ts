import { NextResponse } from "next/server";
import { z } from "zod";
import { formatTimeShort, requireAuth } from "@/lib/api-helpers";
import { assertValidTransition } from "@/lib/state-machine";
import { mutateDb, withRequestLock } from "@/lib/store";

const CancelSchema = z.object({
  reason: z.string().max(300).optional(),
  confirmInProgress: z.boolean().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["customer", "admin"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = CancelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid cancellation payload" }, { status: 400 });
    }

    const result = await withRequestLock(id, async () =>
      mutateDb(
        "REQUEST_CANCELLED",
        (db) => {
          const req = db.requests.find((r) => r.id === id);
          if (!req) return { error: "Service request not found", status: 404 as const };

          if (
            auth.ctx.user.role === "customer" &&
            req.customerId !== auth.ctx.user.id
          ) {
            return { error: "Access denied", status: 403 as const };
          }

          if (req.status === "COMPLETED" || req.status === "CANCELLED") {
            return {
              error: `Request is already ${req.status} and cannot be cancelled`,
              status: 409 as const,
            };
          }

          if (req.status === "IN_PROGRESS" && !parsed.data.confirmInProgress) {
            return {
              error: "Repair work has started. Explicit confirmation is required to cancel.",
              status: 409 as const,
            };
          }

          const nowMs = Date.now();
          const nowIso = new Date(nowMs).toISOString();
          const timeLabel = formatTimeShort(nowIso);
          const previousStatus = req.status;
          const reason = parsed.data.reason?.trim() || "Cancelled by customer";

          assertValidTransition(req.status, "CANCELLED");
          req.status = "CANCELLED";
          req.allocationMode = "CANCELLED";
          req.currentPriorityVendorId = null;
          req.currentPriorityRank = null;
          req.updatedAt = nowIso;

          for (const alloc of req.allocations) {
            if (
              alloc.status === "NOTIFIED" ||
              alloc.status === "PRIORITY_ACTIVE" ||
              alloc.status === "PRIORITY_EXPIRED"
            ) {
              alloc.status = "CANCELLED";
            }
          }

          if (req.consultation && !["ENDED", "REJECTED", "MISSED", "FAILED"].includes(req.consultation.callState)) {
            req.consultation.callState = "ENDED";
            req.consultation.endedAt = nowIso;
          }

          req.cancellation = {
            cancelledByRole: auth.ctx.user.role,
            cancelledByName: auth.ctx.user.name,
            reason,
            previousStatus,
            cancelledAt: nowIso,
          };

          req.timeline.push({
            id: `log-${nowMs}-cancel`,
            requestId: req.id,
            actorRole: auth.ctx.user.role,
            actorName: auth.ctx.user.name,
            eventType: "CANCELLED",
            message: `${timeLabel} — Service request cancelled by ${auth.ctx.user.name} (${reason}).`,
            createdAt: nowIso,
          });

          // Notify assigned vendor (or notified vendors)
          const notifyVendorIds = req.acceptedVendorId
            ? [req.acceptedVendorId]
            : req.allocations.map((a) => a.vendorId);

          for (const vid of notifyVendorIds) {
            const vp = db.vendorProfiles.find((v) => v.id === vid);
            if (!vp) continue;
            db.notifications.unshift({
              id: `notif-${nowMs}-${vp.userId}`,
              userId: vp.userId,
              title: "Request Cancelled",
              message: `"${req.title}" was cancelled (${reason}).`,
              requestId: req.id,
              read: false,
              createdAt: nowIso,
            });
          }

          db.activityLogs.unshift({
            id: `act-${nowMs}`,
            requestId: req.id,
            actorRole: auth.ctx.user.role,
            actorName: auth.ctx.user.name,
            eventType: "ORDER_CANCELLED",
            message: `"${req.title}" cancelled from ${previousStatus} (${reason})`,
            createdAt: nowIso,
          });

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
    const message = err instanceof Error ? err.message : "Cancellation failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
